-- Gambles open by themselves once the first half is over. The server seals them with a key that is not in the
-- database (GAMBLE_KEY), so reading these tables still does not give a pick away. Captains no longer have codes.
alter table public.gambles alter column commitment drop not null;
-- Only this account is shown its own pick: an admin could otherwise make themselves captain to look.
alter table public.gambles add column placed_by uuid;

create or replace function public.save_gamble(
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
  insert into public.gambles (match_id, team_id, ciphertext, salt, iv, commitment, placed_by)
    values (p_match, p_team, p_ciphertext, p_salt, p_iv, p_commitment, p_actor) returning * into g;
  return g;
end $$;

-- The server calls this by itself, several times at once if several people are watching.
create function public.open_due_gamble(p_gamble uuid, p_pick public.gamble_pick) returns public.gambles
language plpgsql security definer set search_path = '' as $$
declare m public.matches; g public.gambles;
begin
  select * into g from public.gambles where id = p_gamble;
  if not found then perform private.fail('gamble_not_found'); end if;
  m := private.lock_match(g.match_id);
  if m.status not in ('half_time', 'second_half', 'penalties', 'finished') then perform private.fail('match_not_half_time'); end if;
  select * into g from public.gambles where id = p_gamble for update;
  if not found or g.voided_at is not null or g.locked_at is null then perform private.fail('gamble_not_found'); end if;
  if g.opened_at is not null then return g; end if;
  update public.gambles set opened_at = clock_timestamp(), opened_pick = p_pick where id = p_gamble returning * into g;
  perform private.log(null, 'open_gamble', 'match:' || g.match_id, null, jsonb_build_object('team_id', g.team_id, 'pick', p_pick));
  return g;
end $$;
revoke all on function public.open_due_gamble(uuid, public.gamble_pick) from public, anon, authenticated;
grant execute on function public.open_due_gamble(uuid, public.gamble_pick) to service_role;

-- gamble_attempts stays, unused, because restore_backup clears it.
drop function public.open_gamble(uuid, uuid, public.gamble_pick);
drop function public.record_gamble_attempt(uuid, uuid);
drop function private.openable_gamble(uuid, uuid);
