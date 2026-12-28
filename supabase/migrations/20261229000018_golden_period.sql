-- The organizers' playing rules: a knockout that is level at full time has a 2-minute Golden Period, and only then
-- penalties. After a red card the team may have a sixth player again after 10 minutes.
--
-- The Golden Period keeps the status second_half, so everything that asks whether a match is being played still
-- works: h2_ended_at set means full time was called, and golden_started_at that the period is under way.
alter table public.matches add column golden_started_at timestamptz, add column golden_ended_at timestamptz;

-- Accounts people make themselves with a password: nobody has checked that the email is theirs.
alter table public.profiles add column email_unchecked boolean not null default false;

create function private.had_shootout(m public.matches) returns boolean
language sql immutable set search_path = '' as $$
  select m.status = 'finished' and m.walkover_winner_id is null
    and coalesce(m.finished_at > coalesce(m.golden_ended_at, m.h2_ended_at), false); $$;

create or replace function private.advance(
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
                          when 'finish_shootout' then 'penalties' else 'second_half' end;
  if m.status <> needed then perform private.fail('match_not_' || needed); end if;
  -- Full time, the wait for the Golden Period and the period itself all have the status second_half.
  if (p_action = 'end_second_half' and m.h2_ended_at is not null)
     or (p_action = 'start_golden' and (m.h2_ended_at is null or m.golden_started_at is not null))
     or (p_action = 'end_golden' and m.h2_ended_at is null) then
    perform private.fail('match_not_golden');
  end if;
  if m.stage <> 'group' then
    select r.home = r.away into level from private.match_result(p_match) r;
  end if;
  -- Without a level score there is nothing to play for; with one, the period has to be played.
  if (p_action = 'start_golden' and level is not true) or (p_action = 'end_golden' and m.golden_started_at is null and level) then
    perform private.fail('match_not_golden');
  end if;
  previous := case p_action when 'end_first_half' then m.h1_started_at when 'start_second_half' then m.h1_ended_at
                            when 'end_second_half' then m.h2_started_at
                            when 'start_golden' then m.h2_ended_at
                            when 'end_golden' then coalesce(m.golden_started_at, m.h2_ended_at)
                            -- later than the play before it, which is how a shootout is recognised afterwards
                            else coalesce(m.golden_ended_at, m.h2_ended_at) + interval '1 millisecond' end;
  t := greatest(previous, least(coalesce(p_occurred_at, clock_timestamp()), clock_timestamp()));

  old := to_jsonb(m);
  if p_action = 'end_first_half' then
    update public.matches set status = 'half_time', h1_ended_at = t, version = version + 1
      where id = p_match returning * into m;
  elsif p_action = 'start_second_half' then
    update public.matches set status = 'second_half', h2_started_at = t, version = version + 1
      where id = p_match returning * into m;
  elsif p_action = 'end_second_half' then
    if level then
      update public.matches set h2_ended_at = t, version = version + 1 where id = p_match returning * into m;
    else
      update public.matches set status = 'finished', h2_ended_at = t, finished_at = t, version = version + 1
        where id = p_match returning * into m;
    end if;
  elsif p_action = 'start_golden' then
    update public.matches set golden_started_at = t, version = version + 1 where id = p_match returning * into m;
  elsif p_action = 'end_golden' then
    if m.golden_started_at is null then               -- a correction after full time settled it
      update public.matches set status = 'finished', finished_at = h2_ended_at, version = version + 1
        where id = p_match returning * into m;
    else
      update public.matches set status = case when level then 'penalties' else 'finished' end::public.match_status,
        golden_ended_at = t, finished_at = case when not level then t end, version = version + 1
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

create function public.start_golden(p_match smallint, p_expected_version integer, p_actor uuid, p_occurred_at timestamptz default null, p_request_id uuid default null)
returns public.matches language sql security definer set search_path = '' as $$
  select private.advance('start_golden', p_match, p_expected_version, p_actor, p_occurred_at, p_request_id); $$;
create function public.end_golden(p_match smallint, p_expected_version integer, p_actor uuid, p_occurred_at timestamptz default null, p_request_id uuid default null)
returns public.matches language sql security definer set search_path = '' as $$
  select private.advance('end_golden', p_match, p_expected_version, p_actor, p_occurred_at, p_request_id); $$;

create or replace function public.undo_match_state(p_match smallint, p_expected_version integer, p_actor uuid)
returns public.matches
language plpgsql security definer set search_path = '' as $$
declare m public.matches; old jsonb; target public.match_status; voided uuid[]; from_ms double precision;
begin
  perform private.need_organizer(p_actor);
  m := private.lock_match(p_match);
  if m.version is distinct from p_expected_version then perform private.fail('stale_version'); end if;
  if m.status = 'scheduled' then perform private.fail('nothing_to_undo'); end if;
  old := to_jsonb(m);

  if m.walkover_winner_id is not null then
    target := case when m.h1_started_at is null then 'scheduled' when m.h1_ended_at is null then 'first_half'
                   when m.h2_started_at is null then 'half_time' when m.golden_ended_at is null then 'second_half'
                   else 'penalties' end;
    update public.gambles g set voided_at = null
      where g.match_id = p_match and g.voided_at = m.finished_at
        and not exists (select 1 from public.gambles n where n.team_id = g.team_id and n.voided_at is null);
    m.walkover_winner_id := null;
  else
    target := case m.status when 'first_half' then 'scheduled' when 'half_time' then 'first_half'
                            when 'second_half' then case when m.h2_ended_at is null then 'half_time' else 'second_half' end
                            when 'penalties' then 'second_half'
                            else case when private.had_shootout(m) then 'penalties' else 'second_half' end end;
    if target = 'scheduled' then m.h1_started_at := null;
    elsif target = 'first_half' then m.h1_ended_at := null;
    elsif target = 'half_time' then m.h2_started_at := null;
    elsif target = 'second_half' then
      if m.golden_ended_at is not null then m.golden_ended_at := null;
      elsif m.golden_started_at is not null then
        from_ms := extract(epoch from m.golden_started_at - m.h2_started_at) * 1000;
        m.golden_started_at := null;
      else m.h2_ended_at := null;
      end if;
    end if;
    -- What was recorded in a match, a Golden Period or a shootout that never happened goes with it.
    if target = 'scheduled' or m.status = 'penalties' or from_ms is not null then
      with gone as (
        update public.match_events set voided_at = clock_timestamp()
        where match_id = p_match and voided_at is null
          and (target = 'scheduled'
               or (from_ms is not null and half = 2 and clock_ms >= floor(from_ms))
               or (from_ms is null and type in ('shootout_scored', 'shootout_missed')))
        returning id)
      select array_agg(id) into voided from gone;
    end if;
  end if;

  begin
    update public.matches set status = target, finished_at = null, walkover_winner_id = m.walkover_winner_id,
      h1_started_at = m.h1_started_at, h1_ended_at = m.h1_ended_at,
      h2_started_at = m.h2_started_at, h2_ended_at = m.h2_ended_at,
      golden_started_at = m.golden_started_at, golden_ended_at = m.golden_ended_at, version = version + 1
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

create or replace function private.check_event(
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
     and not (m.status = 'penalties' or private.had_shootout(m)) then
    perform private.fail('match_not_penalties');
  end if;
  if (p_type = 'sub' and (p_player is null or p_related is null))
     or (p_related is not null and p_type not in ('goal', 'penalty_goal', 'sub'))
     -- The same player off and on is a player coming back after a red card.
     or (p_player = p_related and p_type <> 'sub') then
    perform private.fail('invalid_event');
  end if;
  if exists (select 1 from unnest(array[p_player, p_related]) wanted
             where wanted is not null and not exists (select 1 from public.players p where p.id = wanted and p.team_id = p_team)) then
    perform private.fail('player_not_in_team');
  end if;
end $$;

do $$
declare f text;
begin
  foreach f in array array['start_golden', 'end_golden'] loop
    execute format('revoke all on function public.%I(smallint, integer, uuid, timestamptz, uuid) from public, anon, authenticated', f);
    execute format('grant execute on function public.%I(smallint, integer, uuid, timestamptz, uuid) to service_role', f);
  end loop;
end $$;
revoke all on function private.had_shootout(public.matches) from public, anon, authenticated;
