-- As before, and a change of goalkeeper must say who goes in goal.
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
     or (p_type = 'keeper' and p_player is null)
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
