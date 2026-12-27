-- Awards. An admin picks every winner by hand; nothing here ever fills one in. Safe to run again.
-- `p_seen` is the award's `updated_at` as the admin's screen had it, or null for one not chosen yet. If another
-- admin was faster the change is refused, so nobody announces a name they haven't seen.

-- Chooses or corrects a winner, and announces it in the same transaction if asked. An announced award stays
-- announced: only withdraw_award makes it private again.
create or replace function public.save_award(
  p_kind text, p_match smallint, p_team smallint, p_player uuid, p_note text, p_announce boolean, p_seen timestamptz, p_actor uuid
) returns public.awards
language plpgsql security definer set search_path = '' as $$
declare a public.awards; old public.awards; m public.matches; p public.players; is_new boolean; action text;
begin
  perform private.need_organizer(p_actor);
  if p_announce is null or (p_kind = 'motm') is distinct from (p_match is not null)
     or (p_kind in ('winner', 'runner-up')) is distinct from (p_team is not null)
     or (p_team is null) = (p_player is null) then
    perform private.fail('invalid_input');
  end if;
  if p_match is not null then m := private.lock_match(p_match); end if;

  select * into old from public.awards where kind = p_kind and match_id is not distinct from p_match for update;
  is_new := not found;
  if old.updated_at is distinct from p_seen or (old.announced_at is not null and not p_announce) then
    perform private.fail('award_changed');
  end if;

  if p_match is not null and m.status <> 'finished' then perform private.fail('match_not_finished'); end if;
  if p_player is not null then
    select * into p from public.players where id = p_player;
    -- Someone who has left the squad can keep an award, but not be given one.
    if not found or (p.removed_at is not null and p_player is distinct from old.player_id) then perform private.fail('player_not_found'); end if;
    if p_match is not null and (p.team_id in (m.home_team_id, m.away_team_id)) is not true then
      perform private.fail('player_not_in_match');
    end if;
  end if;

  begin
    if is_new then
      insert into public.awards (kind, match_id, team_id, player_id, note, announced_at, updated_at)
        values (p_kind, p_match, p_team, p_player, nullif(btrim(p_note), ''), case when p_announce then now() end, clock_timestamp())
        returning * into a;
    else
      update public.awards set team_id = p_team, player_id = p_player, note = nullif(btrim(p_note), ''),
          announced_at = case when p_announce then coalesce(announced_at, now()) end, updated_at = clock_timestamp()
        where id = old.id returning * into a;
    end if;
  exception
    when unique_violation then perform private.fail('award_changed');
    when check_violation or foreign_key_violation then perform private.fail('invalid_input');
  end;

  action := case when old.announced_at is not null then 'correct_award' when p_announce then 'announce_award' else 'choose_award' end;
  perform private.log(p_actor, action, case when p_match is null then 'award:' || p_kind else 'match:' || p_match end,
    case when is_new then null else to_jsonb(old) end, to_jsonb(a));
  return a;
end $$;

-- Back to "To be announced" for everyone. The choice is kept for admins.
create or replace function public.withdraw_award(p_award uuid, p_seen timestamptz, p_actor uuid) returns public.awards
language plpgsql security definer set search_path = '' as $$
declare a public.awards; old public.awards;
begin
  perform private.need_organizer(p_actor);
  select * into old from public.awards where id = p_award for update;
  if not found or old.updated_at is distinct from p_seen or old.announced_at is null then perform private.fail('award_changed'); end if;
  update public.awards set announced_at = null, updated_at = clock_timestamp() where id = p_award returning * into a;
  perform private.log(p_actor, 'withdraw_award', case when a.match_id is null then 'award:' || a.kind else 'match:' || a.match_id end,
    to_jsonb(old), to_jsonb(a));
  return a;
end $$;

revoke all on function public.save_award(text, smallint, smallint, uuid, text, boolean, timestamptz, uuid) from public, anon, authenticated;
grant execute on function public.save_award(text, smallint, smallint, uuid, text, boolean, timestamptz, uuid) to service_role;
revoke all on function public.withdraw_award(uuid, timestamptz, uuid) from public, anon, authenticated;
grant execute on function public.withdraw_award(uuid, timestamptz, uuid) to service_role;
