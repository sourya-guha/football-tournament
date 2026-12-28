-- Every gamble locks when the tournament's first match kicks off: nobody can place or change one after that. The one
-- exception is a captain whose gamble a walkover cancelled, who may place a new one, once.

create or replace function public.save_gamble(
  p_match smallint, p_team smallint, p_actor uuid, p_ciphertext text, p_salt text, p_iv text, p_commitment text
) returns public.gambles
language plpgsql security definer set search_path = '' as $$
declare m public.matches; g public.gambles; has_gamble boolean;
begin
  if not exists (select 1 from public.profiles where user_id = p_actor and role = 'captain' and team_id = p_team) then
    perform private.fail('not_allowed');
  end if;
  -- All group matches, always in the same order: waits for whichever is starting right now.
  perform 1 from public.matches where stage = 'group' order by id for update;
  m := private.lock_match(p_match);
  if m.stage <> 'group' then perform private.fail('not_group_match'); end if;
  if (p_team in (m.home_team_id, m.away_team_id)) is not true then perform private.fail('team_not_in_match'); end if;
  -- Two saves for different matches would otherwise race past each other.
  perform 1 from public.teams where id = p_team for no key update;
  select * into g from public.gambles where team_id = p_team and voided_at is null for update;
  has_gamble := found;
  if exists (select 1 from public.matches where h1_started_at is not null)
     and (has_gamble or not exists (select 1 from public.gambles where team_id = p_team and voided_at is not null)) then
    perform private.fail('gamble_final');
  end if;
  if m.status <> 'scheduled' then perform private.fail('gamble_locked'); end if;
  if has_gamble then
    if g.locked_at is not null then perform private.fail('gamble_used'); end if;
    delete from public.gambles where id = g.id;
  end if;
  insert into public.gambles (match_id, team_id, ciphertext, salt, iv, commitment, placed_by)
    values (p_match, p_team, p_ciphertext, p_salt, p_iv, p_commitment, p_actor) returning * into g;
  return g;
end $$;

-- As before, except for whom it warns about: the last chance is now the first kickoff, for all six teams at once.
create or replace function public.start_match(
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
    if not exists (select 1 from public.matches where h1_started_at is not null) then
      select string_agg(t.id::text, ',' order by t.id) into missing
      from public.teams t
      where not exists (select 1 from public.gambles g where g.team_id = t.id);
    else
      -- Only a captain whose gamble a walkover cancelled can still place one, up to the team's last match.
      select string_agg(t.id::text, ',' order by t.id) into missing
      from public.teams t
      where t.id in (m.home_team_id, m.away_team_id)
        and exists (select 1 from public.gambles g where g.team_id = t.id)
        and not exists (select 1 from public.gambles g where g.team_id = t.id and g.voided_at is null)
        and not exists (select 1 from public.matches o
          where o.stage = 'group' and o.id <> m.id and o.status <> 'finished'
            and t.id in (o.home_team_id, o.away_team_id));
    end if;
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
