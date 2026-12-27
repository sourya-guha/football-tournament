-- At half time an organizer opens the gambles (p_actor). From the second half on the server opens any that are left.
drop function public.open_due_gamble(uuid, public.gamble_pick);
create function public.open_due_gamble(p_gamble uuid, p_pick public.gamble_pick, p_actor uuid default null) returns public.gambles
language plpgsql security definer set search_path = '' as $$
declare m public.matches; g public.gambles;
begin
  if p_actor is not null then perform private.need_organizer(p_actor); end if;
  select * into g from public.gambles where id = p_gamble;
  if not found then perform private.fail('gamble_not_found'); end if;
  m := private.lock_match(g.match_id);
  if m.status not in ('second_half', 'penalties', 'finished') and not (m.status = 'half_time' and p_actor is not null) then
    perform private.fail('match_not_half_time');
  end if;
  select * into g from public.gambles where id = p_gamble for update;
  if not found or g.voided_at is not null or g.locked_at is null then perform private.fail('gamble_not_found'); end if;
  if g.opened_at is not null then return g; end if;
  update public.gambles set opened_at = clock_timestamp(), opened_pick = p_pick where id = p_gamble returning * into g;
  perform private.log(p_actor, 'open_gamble', 'match:' || g.match_id, null, jsonb_build_object('team_id', g.team_id, 'pick', p_pick));
  return g;
end $$;
revoke all on function public.open_due_gamble(uuid, public.gamble_pick, uuid) from public, anon, authenticated;
grant execute on function public.open_due_gamble(uuid, public.gamble_pick, uuid) to service_role;
