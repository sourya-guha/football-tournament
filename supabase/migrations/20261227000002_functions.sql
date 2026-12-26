-- Every change to a match, squad, gamble or role is one function here, so each is one transaction.
-- Only service_role may call them, and each checks the acting user's role again.
-- Errors are short stable codes; src/lib/server/errors.ts turns them into sentences.
-- Lock order is always match rows by ascending id, then anything else.

create schema private;                            -- helpers, not reachable through the API
revoke all on schema private from public;

-- ---------------------------------------------------------------- accounts

create function private.sync_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    insert into public.profiles (user_id, email, display_name)
    values (new.id, coalesce(new.email, ''),
            left(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', ''), 80))
    on conflict (user_id) do nothing;
  else
    update public.profiles set email = coalesce(new.email, '') where user_id = new.id;
  end if;
  return new;
end $$;
create trigger create_profile after insert on auth.users
  for each row execute function private.sync_profile();
create trigger update_profile_email after update of email on auth.users
  for each row execute function private.sync_profile();
insert into public.profiles (user_id, email)      -- accounts made before this migration
  select id, coalesce(email, '') from auth.users on conflict (user_id) do nothing;

-- ---------------------------------------------------------------- helpers

create function private.fail(p_code text, p_detail text default null) returns void
language plpgsql set search_path = '' as $$
begin
  raise exception using errcode = 'P0001', message = p_code, detail = coalesce(p_detail, '');
end $$;

create function private.need_organizer(p_actor uuid) returns void
language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from public.profiles where user_id = p_actor and role in ('organizer', 'admin')) then
    perform private.fail('not_allowed');
  end if;
end $$;

create function private.log(p_actor uuid, p_action text, p_target text, p_before jsonb, p_after jsonb) returns void
language sql set search_path = '' as $$
  insert into public.audit_log (actor, action, target, before, after)
  values (p_actor, p_action, p_target, p_before, p_after);
$$;

create function private.lock_match(p_match smallint) returns public.matches
language plpgsql set search_path = '' as $$
declare m public.matches;
begin
  select * into m from public.matches where id = p_match for update;
  if not found then perform private.fail('match_not_found'); end if;
  return m;
end $$;

-- The only place SQL counts goals. Same meaning as src/lib/types.ts: own goals count for the
-- opponent, shootout kicks are separate, and a walkover is 3-0 whatever was recorded.
create function private.match_result(p_match smallint)
returns table (home integer, away integer, shootout_home integer, shootout_away integer, winner smallint)
language sql stable set search_path = '' as $$
  with counted as (
    select m.home_team_id h, m.away_team_id a, m.walkover_winner_id w,
      count(*) filter (where (e.type in ('goal', 'penalty_goal') and e.team_id = m.home_team_id)
                          or (e.type = 'own_goal' and e.team_id = m.away_team_id)) gh,
      count(*) filter (where (e.type in ('goal', 'penalty_goal') and e.team_id = m.away_team_id)
                          or (e.type = 'own_goal' and e.team_id = m.home_team_id)) ga,
      count(*) filter (where e.type = 'shootout_scored' and e.team_id = m.home_team_id) sh,
      count(*) filter (where e.type = 'shootout_scored' and e.team_id = m.away_team_id) sa
    from public.matches m
    left join public.match_events e on e.match_id = m.id and e.voided_at is null
    where m.id = p_match
    group by m.id
  )
  select (case when w is null then gh when w = h then 3 else 0 end)::integer,
         (case when w is null then ga when w = a then 3 else 0 end)::integer,
         sh::integer, sa::integer,
         case when w is not null then w
              when gh <> ga then case when gh > ga then h else a end
              when sh <> sa then case when sh > sa then h else a end end
  from counted;
$$;

create function private.fill_slot(p_match smallint, p_home boolean, p_team smallint) returns void
language plpgsql set search_path = '' as $$
declare m public.matches; current_team smallint;
begin
  m := private.lock_match(p_match);
  current_team := case when p_home then m.home_team_id else m.away_team_id end;
  if current_team is not distinct from p_team then return; end if;
  if m.status <> 'scheduled' then perform private.fail('later_match_started'); end if;
  delete from public.lineups where match_id = p_match and team_id = current_team;
  if p_home then
    update public.matches set home_team_id = p_team, version = version + 1 where id = p_match;
  else
    update public.matches set away_team_id = p_team, version = version + 1 where id = p_match;
  end if;
end $$;

-- Puts winners and losers into the next knockout matches, or takes them out when a match is reopened.
create function private.sync_knockout(p_match smallint) returns void
language plpgsql set search_path = '' as $$
declare m public.matches; w smallint; l smallint;
begin
  select * into m from public.matches where id = p_match;
  if m.stage in ('group', 'final') and m.status <> 'finished' then return; end if;
  if m.stage = 'group' then return; end if;
  if m.status = 'finished' then
    select r.winner into w from private.match_result(p_match) r;
    if w is null then perform private.fail('no_winner'); end if;
    l := case when w = m.home_team_id then m.away_team_id else m.home_team_id end;
  end if;
  if m.stage = 'q1' then
    perform private.fill_slot(12::smallint, true, l);
    perform private.fill_slot(13::smallint, true, w);
  elsif m.stage = 'eliminator' then
    perform private.fill_slot(12::smallint, false, w);
  elsif m.stage = 'q2' then
    perform private.fill_slot(13::smallint, false, w);
  end if;
end $$;

-- Changes the console may queue offline carry a request id. A repeat answers with the current state
-- instead of running again. The row is saved with the change, so a refused request can be tried again.
create table public.processed_requests (
  id uuid primary key,
  action text not null,
  target text not null,
  at timestamptz not null default now()
);
alter table public.processed_requests enable row level security;
revoke all on public.processed_requests from anon, authenticated;
grant all on public.processed_requests to service_role;

create function private.is_repeat(p_request uuid, p_action text, p_target text) returns boolean
language plpgsql set search_path = '' as $$
begin
  if p_request is null then return false; end if;
  insert into public.processed_requests (id, action, target) values (p_request, p_action, p_target) on conflict do nothing;
  if found then return false; end if;
  if not exists (select 1 from public.processed_requests where id = p_request and action = p_action and target = p_target) then
    perform private.fail('request_id_conflict');
  end if;
  return true;
end $$;

-- ---------------------------------------------------------------- match states

create function public.start_match(
  p_match smallint, p_expected_version integer, p_actor uuid, p_accept_missing_gamble boolean default false
) returns public.matches
language plpgsql security definer set search_path = '' as $$
declare m public.matches; old jsonb; team smallint; missing text;
begin
  perform private.need_organizer(p_actor);
  m := private.lock_match(p_match);
  if m.version is distinct from p_expected_version then perform private.fail('stale_version'); end if;
  if m.status <> 'scheduled' then perform private.fail('match_not_scheduled'); end if;
  if m.home_team_id is null or m.away_team_id is null then perform private.fail('teams_unknown'); end if;
  if exists (select 1 from public.matches where status in ('first_half', 'half_time', 'second_half', 'penalties')) then
    perform private.fail('another_match_live');
  end if;
  foreach team in array array[m.home_team_id, m.away_team_id] loop
    if (select count(*) <> 6 or count(*) filter (where l.is_keeper) <> 1 or count(p.removed_at) > 0
        from public.lineups l join public.players p on p.id = l.player_id
        where l.match_id = m.id and l.team_id = team and l.is_starter) then
      perform private.fail('lineup_incomplete', team::text);
    end if;
  end loop;

  update public.gambles set locked_at = clock_timestamp()
    where match_id = m.id and locked_at is null and voided_at is null;
  if m.stage = 'group' and not coalesce(p_accept_missing_gamble, false) then
    select string_agg(t.id::text, ',' order by t.id) into missing
    from public.teams t
    where t.id in (m.home_team_id, m.away_team_id)
      and not exists (select 1 from public.gambles g where g.team_id = t.id and g.voided_at is null)
      and not exists (select 1 from public.matches o
        where o.stage = 'group' and o.id <> m.id and o.status <> 'finished'
          and t.id in (o.home_team_id, o.away_team_id));
    if missing is not null then perform private.fail('gamble_missing', missing); end if;
  end if;

  old := to_jsonb(m);
  begin
    update public.matches set status = 'first_half', h1_started_at = clock_timestamp(), version = version + 1
      where id = m.id returning * into m;
  exception when unique_violation then perform private.fail('another_match_live');
  end;
  perform private.log(p_actor, 'start_match', 'match:' || m.id, old, to_jsonb(m));
  return m;
end $$;

-- Half Time, Second Half, Full Time and the end of a shootout. These can be queued offline, so they
-- take the time they happened and a request id.
create function private.advance(
  p_action text, p_match smallint, p_expected_version integer, p_actor uuid, p_occurred_at timestamptz, p_request_id uuid
) returns public.matches
language plpgsql set search_path = '' as $$
declare m public.matches; old jsonb; previous timestamptz; t timestamptz; needed public.match_status; level boolean;
begin
  perform private.need_organizer(p_actor);
  m := private.lock_match(p_match);
  if private.is_repeat(p_request_id, p_action, 'match:' || p_match) then return m; end if;
  if m.version is distinct from p_expected_version then perform private.fail('stale_version'); end if;

  needed := case p_action when 'end_first_half' then 'first_half' when 'start_second_half' then 'half_time'
                          when 'end_second_half' then 'second_half' else 'penalties' end;
  if m.status <> needed then perform private.fail('match_not_' || needed); end if;
  previous := case p_action when 'end_first_half' then m.h1_started_at when 'start_second_half' then m.h1_ended_at
                            when 'end_second_half' then m.h2_started_at
                            -- later than full time, which is how a shootout is recognised afterwards
                            else m.h2_ended_at + interval '1 millisecond' end;
  t := greatest(previous, least(coalesce(p_occurred_at, clock_timestamp()), clock_timestamp()));

  old := to_jsonb(m);
  if p_action = 'end_first_half' then
    update public.matches set status = 'half_time', h1_ended_at = t, version = version + 1
      where id = p_match returning * into m;
  elsif p_action = 'start_second_half' then
    update public.matches set status = 'second_half', h2_started_at = t, version = version + 1
      where id = p_match returning * into m;
  elsif p_action = 'end_second_half' then
    select r.home = r.away into level from private.match_result(p_match) r;
    if m.stage <> 'group' and level then
      update public.matches set status = 'penalties', h2_ended_at = t, version = version + 1
        where id = p_match returning * into m;
    else
      update public.matches set status = 'finished', h2_ended_at = t, finished_at = t, version = version + 1
        where id = p_match returning * into m;
    end if;
  else
    update public.matches set status = 'finished', finished_at = t, version = version + 1
      where id = p_match returning * into m;
  end if;
  if m.status = 'finished' then perform private.sync_knockout(p_match); end if;
  perform private.log(p_actor, p_action, 'match:' || p_match, old,
    to_jsonb(m) || jsonb_build_object('requested_at', p_occurred_at));
  return m;
end $$;

create function public.end_first_half(p_match smallint, p_expected_version integer, p_actor uuid, p_occurred_at timestamptz default null, p_request_id uuid default null)
returns public.matches language sql security definer set search_path = '' as $$
  select private.advance('end_first_half', p_match, p_expected_version, p_actor, p_occurred_at, p_request_id); $$;
create function public.start_second_half(p_match smallint, p_expected_version integer, p_actor uuid, p_occurred_at timestamptz default null, p_request_id uuid default null)
returns public.matches language sql security definer set search_path = '' as $$
  select private.advance('start_second_half', p_match, p_expected_version, p_actor, p_occurred_at, p_request_id); $$;
create function public.end_second_half(p_match smallint, p_expected_version integer, p_actor uuid, p_occurred_at timestamptz default null, p_request_id uuid default null)
returns public.matches language sql security definer set search_path = '' as $$
  select private.advance('end_second_half', p_match, p_expected_version, p_actor, p_occurred_at, p_request_id); $$;
create function public.finish_shootout(p_match smallint, p_expected_version integer, p_actor uuid, p_occurred_at timestamptz default null, p_request_id uuid default null)
returns public.matches language sql security definer set search_path = '' as $$
  select private.advance('finish_shootout', p_match, p_expected_version, p_actor, p_occurred_at, p_request_id); $$;

create function public.set_walkover(p_match smallint, p_expected_version integer, p_winner smallint, p_actor uuid)
returns public.matches
language plpgsql security definer set search_path = '' as $$
declare m public.matches; old jsonb;
begin
  perform private.need_organizer(p_actor);
  m := private.lock_match(p_match);
  if m.version is distinct from p_expected_version then perform private.fail('stale_version'); end if;
  if m.status = 'finished' then perform private.fail('match_finished'); end if;
  if m.home_team_id is null or m.away_team_id is null then perform private.fail('teams_unknown'); end if;
  if p_winner is null or p_winner not in (m.home_team_id, m.away_team_id) then perform private.fail('team_not_in_match'); end if;
  old := to_jsonb(m);
  update public.matches set status = 'finished', walkover_winner_id = p_winner, finished_at = clock_timestamp(), version = version + 1
    where id = p_match returning * into m;
  -- The same instant marks these as voided by the walkover, so undo can bring them back.
  update public.gambles set voided_at = m.finished_at where match_id = p_match and voided_at is null;
  perform private.sync_knockout(p_match);
  perform private.log(p_actor, 'set_walkover', 'match:' || p_match, old, to_jsonb(m));
  return m;
end $$;

-- One step back. Never unlocks a gamble.
create function public.undo_match_state(p_match smallint, p_expected_version integer, p_actor uuid)
returns public.matches
language plpgsql security definer set search_path = '' as $$
declare m public.matches; old jsonb; target public.match_status; voided uuid[];
begin
  perform private.need_organizer(p_actor);
  m := private.lock_match(p_match);
  if m.version is distinct from p_expected_version then perform private.fail('stale_version'); end if;
  if m.status = 'scheduled' then perform private.fail('nothing_to_undo'); end if;
  old := to_jsonb(m);

  if m.walkover_winner_id is not null then
    target := case when m.h1_started_at is null then 'scheduled' when m.h1_ended_at is null then 'first_half'
                   when m.h2_started_at is null then 'half_time' when m.h2_ended_at is null then 'second_half'
                   else 'penalties' end;
    update public.gambles g set voided_at = null
      where g.match_id = p_match and g.voided_at = m.finished_at
        and not exists (select 1 from public.gambles n where n.team_id = g.team_id and n.voided_at is null);
    m.walkover_winner_id := null;
  else
    target := case m.status when 'first_half' then 'scheduled' when 'half_time' then 'first_half'
                            when 'second_half' then 'half_time' when 'penalties' then 'second_half'
                            else case when m.finished_at > m.h2_ended_at then 'penalties' else 'second_half' end end;
    if target = 'scheduled' then m.h1_started_at := null;
    elsif target = 'first_half' then m.h1_ended_at := null;
    elsif target = 'half_time' then m.h2_started_at := null;
    elsif target = 'second_half' then m.h2_ended_at := null;
    end if;
    -- A match that has not kicked off has no events, and one still in play has no shootout.
    if target = 'scheduled' or m.status = 'penalties' then
      with gone as (
        update public.match_events set voided_at = clock_timestamp()
        where match_id = p_match and voided_at is null
          and (target = 'scheduled' or type in ('shootout_scored', 'shootout_missed'))
        returning id)
      select array_agg(id) into voided from gone;
    end if;
  end if;

  begin
    update public.matches set status = target, finished_at = null, walkover_winner_id = m.walkover_winner_id,
      h1_started_at = m.h1_started_at, h1_ended_at = m.h1_ended_at,
      h2_started_at = m.h2_started_at, h2_ended_at = m.h2_ended_at, version = version + 1
      where id = p_match returning * into m;
  exception when unique_violation then perform private.fail('another_match_live');
  end;
  if old ->> 'status' = 'finished' then
    if m.stage = 'group' then                     -- the confirmed table no longer stands
      perform private.fill_slot(10::smallint, true, null);
      perform private.fill_slot(10::smallint, false, null);
      perform private.fill_slot(11::smallint, true, null);
      perform private.fill_slot(11::smallint, false, null);
    else
      perform private.sync_knockout(p_match);
    end if;
  end if;
  perform private.log(p_actor, 'undo_match_state', 'match:' || p_match, old,
    to_jsonb(m) || jsonb_build_object('voided_events', voided));
  return m;
end $$;

-- ---------------------------------------------------------------- match settings
-- These do not change `version`, so they never make a queued Half Time or Full Time look stale.

create function public.set_stoppage(p_match smallint, p_half smallint, p_seconds integer, p_actor uuid, p_request_id uuid default null)
returns public.matches
language plpgsql security definer set search_path = '' as $$
declare m public.matches; old jsonb;
begin
  perform private.need_organizer(p_actor);
  m := private.lock_match(p_match);
  if private.is_repeat(p_request_id, 'set_stoppage', 'match:' || p_match) then return m; end if;
  if (p_half = 1 and m.status <> 'first_half') or (p_half = 2 and m.status <> 'second_half') then
    perform private.fail('half_not_in_play');
  end if;
  if p_half is null or p_half not in (1, 2) or p_seconds is null or p_seconds not between 0 and 3600 then
    perform private.fail('invalid_input');
  end if;
  old := to_jsonb(m);
  update public.matches set h1_stoppage_s = case when p_half = 1 then p_seconds else h1_stoppage_s end,
                            h2_stoppage_s = case when p_half = 2 then p_seconds else h2_stoppage_s end
    where id = p_match returning * into m;
  perform private.log(p_actor, 'set_stoppage', 'match:' || p_match, old, to_jsonb(m));
  return m;
end $$;

create function private.set_plan(
  p_action text, p_match smallint, p_actor uuid, p_delay integer, p_break integer, p_label text, p_half_length integer
) returns public.matches
language plpgsql set search_path = '' as $$
declare m public.matches; old jsonb;
begin
  perform private.need_organizer(p_actor);
  m := private.lock_match(p_match);
  if m.status <> 'scheduled' then perform private.fail('match_not_scheduled'); end if;
  if (p_action = 'set_delay' and (p_delay is null or p_delay not between -120 and 600))
     or (p_action = 'set_break' and (p_break is null or p_break not between 0 and 300))
     or (p_action = 'set_half_length' and (p_half_length is null or p_half_length not between 60 and 3600)) then
    perform private.fail('invalid_input');
  end if;
  old := to_jsonb(m);
  update public.matches set
    delay_min = coalesce(p_delay, delay_min),
    break_before_min = coalesce(p_break, break_before_min),
    break_label = case when p_action = 'set_break' then nullif(btrim(p_label), '') else break_label end,
    half_length_s = coalesce(p_half_length, half_length_s)
    where id = p_match returning * into m;
  perform private.log(p_actor, p_action, 'match:' || p_match, old, to_jsonb(m));
  return m;
end $$;

create function public.set_delay(p_match smallint, p_minutes integer, p_actor uuid)
returns public.matches language sql security definer set search_path = '' as $$
  select private.set_plan('set_delay', p_match, p_actor, p_minutes, null, null, null); $$;
create function public.set_break(p_match smallint, p_minutes integer, p_label text, p_actor uuid)
returns public.matches language sql security definer set search_path = '' as $$
  select private.set_plan('set_break', p_match, p_actor, null, p_minutes, p_label, null); $$;
create function public.set_half_length(p_match smallint, p_seconds integer, p_actor uuid)
returns public.matches language sql security definer set search_path = '' as $$
  select private.set_plan('set_half_length', p_match, p_actor, null, null, null, p_seconds); $$;

-- An unfinished line-up may be saved; Start Match insists on six starters and one keeper.
create function public.set_lineup(
  p_match smallint, p_team smallint, p_starters uuid[], p_keeper uuid, p_bench uuid[], p_actor uuid
) returns setof public.lineups
language plpgsql security definer set search_path = '' as $$
declare
  m public.matches; old jsonb;
  starters uuid[] := coalesce(p_starters, '{}'); everyone uuid[] := coalesce(p_starters, '{}') || coalesce(p_bench, '{}');
begin
  perform private.need_organizer(p_actor);
  m := private.lock_match(p_match);
  if m.status <> 'scheduled' then perform private.fail('match_not_scheduled'); end if;
  if p_team is null or (p_team in (m.home_team_id, m.away_team_id)) is not true then perform private.fail('team_not_in_match'); end if;
  -- Also catches repeats and nulls, because each player row matches at most once.
  if (select count(*) from public.players where id = any (everyone) and team_id = p_team and removed_at is null) <> cardinality(everyone) then
    perform private.fail('player_not_in_team');
  end if;
  if cardinality(starters) > 6 or (p_keeper is not null and not p_keeper = any (starters)) then
    perform private.fail('invalid_lineup');
  end if;
  select jsonb_agg(to_jsonb(l)) into old from public.lineups l where match_id = p_match and team_id = p_team;
  delete from public.lineups where match_id = p_match and team_id = p_team;
  insert into public.lineups (match_id, team_id, player_id, is_starter, is_keeper)
    select p_match, p_team, id, id = any (starters), id is not distinct from p_keeper from unnest(everyone) id;
  perform private.log(p_actor, 'set_lineup', 'match:' || p_match, old,
    jsonb_build_object('team_id', p_team, 'starters', starters, 'keeper', p_keeper, 'bench', p_bench));
  return query select * from public.lineups where match_id = p_match and team_id = p_team;
end $$;

-- ---------------------------------------------------------------- events

create function private.check_event(
  m public.matches, p_team smallint, p_type public.event_type, p_player uuid, p_related uuid, p_half smallint, p_clock_ms integer
) returns void
language plpgsql set search_path = '' as $$
begin
  if p_team is null or (p_team in (m.home_team_id, m.away_team_id)) is not true then perform private.fail('team_not_in_match'); end if;
  if p_type is null or p_half is null or p_half not in (1, 2) or p_clock_ms is null or p_clock_ms not between 0 and 14400000 then
    perform private.fail('invalid_event');
  end if;
  if m.status = 'scheduled' or m.h1_started_at is null or (p_half = 2 and m.h2_started_at is null) then
    perform private.fail('match_not_started');
  end if;
  if p_type in ('shootout_scored', 'shootout_missed')
     and not (m.status = 'penalties' or (m.status = 'finished' and coalesce(m.finished_at > m.h2_ended_at, false))) then
    perform private.fail('match_not_penalties');
  end if;
  if (p_type = 'sub' and (p_player is null or p_related is null))
     or (p_related is not null and p_type not in ('goal', 'penalty_goal', 'sub'))
     or p_player = p_related then
    perform private.fail('invalid_event');
  end if;
  if exists (select 1 from unnest(array[p_player, p_related]) wanted
             where wanted is not null and not exists (select 1 from public.players p where p.id = wanted and p.team_id = p_team)) then
    perform private.fail('player_not_in_team');
  end if;
end $$;

create function public.record_event(
  p_id uuid, p_match smallint, p_team smallint, p_type public.event_type, p_player uuid, p_related uuid,
  p_half smallint, p_clock_ms integer, p_occurred_at timestamptz, p_actor uuid
) returns public.match_events
language plpgsql security definer set search_path = '' as $$
declare m public.matches; e public.match_events;
begin
  perform private.need_organizer(p_actor);
  if p_id is null then perform private.fail('invalid_event'); end if;
  m := private.lock_match(p_match);
  select * into e from public.match_events where id = p_id;
  if not found then
    perform private.check_event(m, p_team, p_type, p_player, p_related, p_half, p_clock_ms);
    insert into public.match_events (id, match_id, team_id, type, player_id, related_player_id, half, clock_ms, occurred_at, created_by)
      values (p_id, p_match, p_team, p_type, p_player, p_related, p_half, p_clock_ms,
              least(coalesce(p_occurred_at, clock_timestamp()), clock_timestamp()), p_actor)
      on conflict (id) do nothing returning * into e;
    if found then
      if m.status = 'finished' then perform private.sync_knockout(p_match); end if;
      perform private.log(p_actor, 'record_event', 'event:' || p_id, null, to_jsonb(e));
      return e;
    end if;
    select * into e from public.match_events where id = p_id;
  end if;
  if e.match_id <> p_match then perform private.fail('event_id_conflict'); end if;
  return e;                                       -- already recorded: a retry
end $$;

create function private.lock_event(p_id uuid) returns public.match_events
language plpgsql set search_path = '' as $$
declare e public.match_events;
begin
  select * into e from public.match_events where id = p_id;
  if not found then perform private.fail('event_not_found'); end if;
  perform private.lock_match(e.match_id);
  select * into e from public.match_events where id = p_id for update;
  return e;
end $$;

create function public.edit_event(
  p_id uuid, p_team smallint, p_type public.event_type, p_player uuid, p_related uuid,
  p_half smallint, p_clock_ms integer, p_actor uuid, p_request_id uuid default null
) returns public.match_events
language plpgsql security definer set search_path = '' as $$
declare m public.matches; e public.match_events; old jsonb;
begin
  perform private.need_organizer(p_actor);
  e := private.lock_event(p_id);
  if private.is_repeat(p_request_id, 'edit_event', 'event:' || p_id) then return e; end if;
  if e.voided_at is not null then perform private.fail('event_voided'); end if;
  select * into m from public.matches where id = e.match_id;
  perform private.check_event(m, p_team, p_type, p_player, p_related, p_half, p_clock_ms);
  old := to_jsonb(e);
  update public.match_events set team_id = p_team, type = p_type, player_id = p_player, related_player_id = p_related,
    half = p_half, clock_ms = p_clock_ms where id = p_id returning * into e;
  if m.status = 'finished' then perform private.sync_knockout(m.id); end if;
  perform private.log(p_actor, 'edit_event', 'event:' || p_id, old, to_jsonb(e));
  return e;
end $$;

create function private.set_voided(p_action text, p_id uuid, p_void boolean, p_actor uuid, p_request_id uuid) returns public.match_events
language plpgsql set search_path = '' as $$
declare m public.matches; e public.match_events; old jsonb;
begin
  perform private.need_organizer(p_actor);
  e := private.lock_event(p_id);
  if private.is_repeat(p_request_id, p_action, 'event:' || p_id) then return e; end if;
  if (e.voided_at is not null) = p_void then return e; end if;      -- already so
  select * into m from public.matches where id = e.match_id;
  if not p_void then
    perform private.check_event(m, e.team_id, e.type, e.player_id, e.related_player_id, e.half, e.clock_ms);
  end if;
  old := to_jsonb(e);
  update public.match_events set voided_at = case when p_void then clock_timestamp() end where id = p_id returning * into e;
  if m.status = 'finished' then perform private.sync_knockout(m.id); end if;
  perform private.log(p_actor, p_action, 'event:' || p_id, old, to_jsonb(e));
  return e;
end $$;
create function public.void_event(p_id uuid, p_actor uuid, p_request_id uuid default null)
returns public.match_events language sql security definer set search_path = '' as $$
  select private.set_voided('void_event', p_id, true, p_actor, p_request_id); $$;
create function public.restore_event(p_id uuid, p_actor uuid, p_request_id uuid default null)
returns public.match_events language sql security definer set search_path = '' as $$
  select private.set_voided('restore_event', p_id, false, p_actor, p_request_id); $$;

-- ---------------------------------------------------------------- gambles

-- Deliberately writes no audit entry and says nothing about which gamble it replaced:
-- organizers can read the audit log and must not learn that a gamble exists.
create function public.save_gamble(
  p_match smallint, p_team smallint, p_actor uuid, p_ciphertext text, p_salt text, p_iv text, p_commitment text
) returns public.gambles
language plpgsql security definer set search_path = '' as $$
declare m public.matches; g public.gambles;
begin
  if not exists (select 1 from public.profiles where user_id = p_actor and role = 'captain' and team_id = p_team) then
    perform private.fail('not_allowed');
  end if;
  m := private.lock_match(p_match);
  if m.stage <> 'group' then perform private.fail('not_group_match'); end if;
  if (p_team in (m.home_team_id, m.away_team_id)) is not true then perform private.fail('team_not_in_match'); end if;
  if m.status <> 'scheduled' then perform private.fail('gamble_locked'); end if;
  -- Two saves for different matches would otherwise race past each other.
  perform 1 from public.teams where id = p_team for no key update;
  -- Waits if that gamble's own match is starting right now, then sees it locked.
  select * into g from public.gambles where team_id = p_team and voided_at is null for update;
  if found then
    if g.locked_at is not null then perform private.fail('gamble_used'); end if;
    delete from public.gambles where id = g.id;
  end if;
  insert into public.gambles (match_id, team_id, ciphertext, salt, iv, commitment)
    values (p_match, p_team, p_ciphertext, p_salt, p_iv, p_commitment) returning * into g;
  return g;
end $$;

create function private.openable_gamble(p_gamble uuid, p_actor uuid) returns public.gambles
language plpgsql set search_path = '' as $$
declare m public.matches; g public.gambles;
begin
  select * into g from public.gambles where id = p_gamble;
  if not found then perform private.fail('gamble_not_found'); end if;
  if not exists (select 1 from public.profiles where user_id = p_actor
      and (role in ('organizer', 'admin') or (role = 'captain' and team_id = g.team_id))) then
    perform private.fail('not_allowed');
  end if;
  m := private.lock_match(g.match_id);
  if m.status <> 'half_time' then perform private.fail('match_not_half_time'); end if;
  select * into g from public.gambles where id = p_gamble for update;
  if not found or g.voided_at is not null or g.locked_at is null then perform private.fail('gamble_not_found'); end if;
  if g.opened_at is not null then perform private.fail('gamble_already_open'); end if;
  return g;
end $$;

-- Called before each try, so parallel guesses cannot slip past the limit. A right code clears the
-- entries through open_gamble; a wrong one leaves its entry behind.
create function public.record_gamble_attempt(p_gamble uuid, p_actor uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.openable_gamble(p_gamble, p_actor);
  if (select count(*) from public.gamble_attempts
      where gamble_id = p_gamble and attempted_at > clock_timestamp() - interval '10 minutes') >= 10 then
    perform private.fail('too_many_attempts');
  end if;
  insert into public.gamble_attempts (gamble_id, attempted_at) values (p_gamble, clock_timestamp());
end $$;

create function public.open_gamble(p_gamble uuid, p_actor uuid, p_pick public.gamble_pick) returns public.gambles
language plpgsql security definer set search_path = '' as $$
declare g public.gambles;
begin
  perform private.openable_gamble(p_gamble, p_actor);
  update public.gambles set opened_at = clock_timestamp(), opened_pick = p_pick where id = p_gamble returning * into g;
  delete from public.gamble_attempts where gamble_id = p_gamble;
  perform private.log(p_actor, 'open_gamble', 'match:' || g.match_id, null,
    jsonb_build_object('team_id', g.team_id, 'pick', p_pick));
  return g;
end $$;

-- ---------------------------------------------------------------- squads

create function private.need_squad_editor(p_actor uuid, p_team smallint) returns void
language plpgsql set search_path = '' as $$
declare p public.profiles;
begin
  select * into p from public.profiles where user_id = p_actor;
  if p.role in ('organizer', 'admin') then return; end if;
  if (p.role = 'captain' and p.team_id = p_team) is not true then perform private.fail('not_allowed'); end if;
  if exists (select 1 from public.matches where h1_started_at is not null) then perform private.fail('squad_locked'); end if;
end $$;

create function public.save_player(
  p_player uuid, p_team smallint, p_name text, p_jersey_no smallint, p_position text, p_batch_year smallint, p_actor uuid
) returns public.players
language plpgsql security definer set search_path = '' as $$
declare p public.players; old jsonb;
begin
  perform private.need_squad_editor(p_actor, p_team);
  if p_player is not null then
    select * into p from public.players where id = p_player and team_id = p_team and removed_at is null for update;
    if not found then perform private.fail('player_not_found'); end if;
    old := to_jsonb(p);
  end if;
  begin
    if p_player is null then
      insert into public.players (team_id, name, jersey_no, position, batch_year)
        values (p_team, btrim(p_name), p_jersey_no, p_position, p_batch_year) returning * into p;
    else
      update public.players set name = btrim(p_name), jersey_no = p_jersey_no, position = p_position, batch_year = p_batch_year
        where id = p_player returning * into p;
    end if;
  exception when unique_violation then perform private.fail('jersey_taken');
  end;
  perform private.log(p_actor, 'save_player', 'player:' || p.id, old, to_jsonb(p));
  return p;
end $$;

create function public.set_player_photo(p_player uuid, p_photo_path text, p_actor uuid) returns public.players
language plpgsql security definer set search_path = '' as $$
declare p public.players; old jsonb;
begin
  select * into p from public.players where id = p_player and removed_at is null for update;
  if not found then perform private.fail('player_not_found'); end if;
  perform private.need_squad_editor(p_actor, p.team_id);
  old := to_jsonb(p);
  update public.players set photo_path = p_photo_path where id = p_player returning * into p;
  perform private.log(p_actor, 'set_player_photo', 'player:' || p_player, old, to_jsonb(p));
  return p;
end $$;

create function public.remove_player(p_player uuid, p_actor uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.players; old jsonb;
begin
  perform 1 from public.matches where status = 'scheduled' order by id for update;
  select * into p from public.players where id = p_player for update;
  if not found then perform private.fail('player_not_found'); end if;
  perform private.need_squad_editor(p_actor, p.team_id);
  if p.removed_at is not null then return; end if;
  old := to_jsonb(p);
  delete from public.lineups l using public.matches m
    where l.player_id = p_player and m.id = l.match_id and m.status = 'scheduled';
  update public.players set removed_at = clock_timestamp() where id = p_player returning * into p;
  perform private.log(p_actor, 'remove_player', 'player:' || p_player, old, to_jsonb(p));
end $$;

-- ---------------------------------------------------------------- roles, toss, bracket

create function public.set_role(p_target uuid, p_role public.app_role, p_team smallint, p_actor uuid)
returns public.profiles
language plpgsql security definer set search_path = '' as $$
declare p public.profiles; old jsonb;
begin
  perform 1 from public.profiles where role = 'admin' order by user_id for update;
  if not exists (select 1 from public.profiles where user_id = p_actor and role = 'admin') then perform private.fail('not_allowed'); end if;
  select * into p from public.profiles where user_id = p_target for update;
  if not found then perform private.fail('user_not_found'); end if;
  if p_role is null then perform private.fail('invalid_input'); end if;
  if p_role = 'captain' and not exists (select 1 from public.teams where id = p_team) then perform private.fail('captain_needs_team'); end if;
  if p.role = 'admin' and p_role <> 'admin'
     and not exists (select 1 from public.profiles where role = 'admin' and user_id <> p_target) then
    perform private.fail('last_admin');
  end if;
  old := jsonb_build_object('role', p.role, 'team_id', p.team_id);
  begin
    update public.profiles set role = p_role, team_id = case when p_role = 'captain' then p_team end
      where user_id = p_target returning * into p;
  exception when unique_violation then perform private.fail('team_has_captain');
  end;
  perform private.log(p_actor, 'set_role', 'profile:' || p_target, old, jsonb_build_object('role', p.role, 'team_id', p.team_id));
  return p;
end $$;

create function private.need_team_order(p_order smallint[], p_least integer) returns void
language plpgsql set search_path = '' as $$
begin
  if p_order is null or cardinality(p_order) < p_least
     or (select count(*) from public.teams where id = any (p_order)) <> cardinality(p_order) then
    perform private.fail('invalid_order');
  end if;
end $$;

create function public.record_toss(p_order smallint[], p_actor uuid) returns public.tiebreak_tosses
language plpgsql security definer set search_path = '' as $$
declare t public.tiebreak_tosses;
begin
  perform private.need_organizer(p_actor);
  perform private.need_team_order(p_order, 2);
  insert into public.tiebreak_tosses (winning_order, recorded_by) values (p_order, p_actor) returning * into t;
  perform private.log(p_actor, 'record_toss', 'toss:' || t.id, null, to_jsonb(t));
  return t;
end $$;

-- p_order is the final table, best first. May be repeated until either match starts.
create function public.confirm_bracket(p_order smallint[], p_actor uuid) returns setof public.matches
language plpgsql security definer set search_path = '' as $$
begin
  perform private.need_organizer(p_actor);
  perform private.need_team_order(p_order, 4);
  perform 1 from public.matches where id <= 11 order by id for update;
  if exists (select 1 from public.matches where stage = 'group' and status <> 'finished') then
    perform private.fail('group_stage_unfinished');
  end if;
  if exists (select 1 from public.matches where id in (10, 11) and status <> 'scheduled') then
    perform private.fail('later_match_started');
  end if;
  -- Line-ups survive only for teams that stay in the same match.
  delete from public.lineups where (match_id = 10 and team_id not in (p_order[1], p_order[2]))
                                or (match_id = 11 and team_id not in (p_order[3], p_order[4]));
  update public.matches set home_team_id = p_order[1], away_team_id = p_order[2], version = version + 1 where id = 10;
  update public.matches set home_team_id = p_order[3], away_team_id = p_order[4], version = version + 1 where id = 11;
  perform private.log(p_actor, 'confirm_bracket', 'bracket', null, jsonb_build_object('order', p_order));
  return query select * from public.matches where id in (10, 11) order by id;
end $$;

-- ---------------------------------------------------------------- who may call these

-- Postgres lets everyone execute new functions, and a per-schema default cannot take that away,
-- so a migration that adds a function must repeat this block. tests/db/security.test.ts checks.
do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p
           where p.pronamespace in ('public'::regnamespace, 'private'::regnamespace) loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace loop
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
