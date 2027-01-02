-- Golden Boot and Best Defender can be shared by two players. `player2_id` is the second one. Safe to run again.
alter table public.awards add column if not exists player2_id uuid references public.players (id);
alter table public.awards drop constraint if exists second_winner;
alter table public.awards add constraint second_winner
  check (player2_id is null or (kind in ('golden-boot', 'defender') and player_id is not null and player2_id <> player_id));

-- As before, with the second winner last and optional, so that the site's previous version can go on calling it.
drop function if exists public.save_award(text, smallint, smallint, uuid, text, boolean, timestamptz, uuid);
create or replace function public.save_award(
  p_kind text, p_match smallint, p_team smallint, p_player uuid, p_note text, p_announce boolean, p_seen timestamptz, p_actor uuid,
  p_player2 uuid default null
) returns public.awards
language plpgsql security definer set search_path = '' as $$
declare a public.awards; old public.awards; m public.matches; p public.players; is_new boolean; action text; who uuid;
begin
  perform private.need_organizer(p_actor);
  if p_announce is null or (p_kind = 'motm') is distinct from (p_match is not null)
     or (p_kind in ('winner', 'runner-up')) is distinct from (p_team is not null)
     or (p_team is null) = (p_player is null)
     or (p_player2 is not null and (p_kind not in ('golden-boot', 'defender') or p_player2 = p_player)) then
    perform private.fail('invalid_input');
  end if;
  if p_match is not null then m := private.lock_match(p_match); end if;

  select * into old from public.awards where kind = p_kind and match_id is not distinct from p_match for update;
  is_new := not found;
  if old.updated_at is distinct from p_seen or (old.announced_at is not null and not p_announce) then
    perform private.fail('award_changed');
  end if;

  if p_match is not null and m.status <> 'finished' then perform private.fail('match_not_finished'); end if;
  foreach who in array array_remove(array[p_player, p_player2], null) loop
    select * into p from public.players where id = who;
    -- Someone who has left the squad can keep an award, but not be given one.
    if not found or (p.removed_at is not null and who is distinct from old.player_id and who is distinct from old.player2_id) then
      perform private.fail('player_not_found');
    end if;
    if p_match is not null and (p.team_id in (m.home_team_id, m.away_team_id)) is not true then
      perform private.fail('player_not_in_match');
    end if;
  end loop;

  begin
    if is_new then
      insert into public.awards (kind, match_id, team_id, player_id, player2_id, note, announced_at, updated_at)
        values (p_kind, p_match, p_team, p_player, p_player2, nullif(btrim(p_note), ''), case when p_announce then now() end, clock_timestamp())
        returning * into a;
    else
      update public.awards set team_id = p_team, player_id = p_player, player2_id = p_player2, note = nullif(btrim(p_note), ''),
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
revoke all on function public.save_award(text, smallint, smallint, uuid, text, boolean, timestamptz, uuid, uuid) from public, anon, authenticated;
grant execute on function public.save_award(text, smallint, smallint, uuid, text, boolean, timestamptz, uuid, uuid) to service_role;
-- The API must see the new signature at once.
notify pgrst, 'reload schema';
