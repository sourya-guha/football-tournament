-- Puts back a backup made on the knockouts page (scripts/restore-backup.mjs). All or nothing.
-- Accounts are left alone: people keep their logins and roles.
create function public.restore_backup(p_backup jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_backup->>'format' is distinct from 'bbc-backup-1'
     or jsonb_array_length(p_backup->'teams') <> 6 or jsonb_array_length(p_backup->'matches') <> 13 then
    raise exception 'not_a_backup';
  end if;
  delete from public.gamble_attempts where true;
  delete from public.processed_requests where true;
  delete from public.tiebreak_tosses where true;
  delete from public.gambles where true;
  delete from public.match_events where true;
  delete from public.lineups where true;
  delete from public.matches where true;
  delete from public.players where true;

  update public.teams t set colour = b.colour
    from jsonb_populate_recordset(null::public.teams, p_backup->'teams') b where b.id = t.id;
  insert into public.players select * from jsonb_populate_recordset(null::public.players, p_backup->'players');
  insert into public.matches select * from jsonb_populate_recordset(null::public.matches, p_backup->'matches');
  insert into public.lineups select * from jsonb_populate_recordset(null::public.lineups, p_backup->'lineups');
  -- Whoever recorded something may no longer have an account.
  insert into public.match_events
    select (jsonb_populate_record(e, jsonb_build_object('created_by', u.id))).*
    from jsonb_populate_recordset(null::public.match_events, p_backup->'match_events') e
    left join auth.users u on u.id = e.created_by;
  insert into public.gambles select * from jsonb_populate_recordset(null::public.gambles, p_backup->'gambles');
  insert into public.tiebreak_tosses (winning_order, recorded_by, recorded_at)
    select t.winning_order, u.id, t.recorded_at
    from jsonb_populate_recordset(null::public.tiebreak_tosses, p_backup->'tiebreak_tosses') t
    left join auth.users u on u.id = t.recorded_by order by t.id;
  insert into public.audit_log (actor, action, target) values (null, 'restore_backup', 'tournament');
end $$;

revoke all on function public.restore_backup(jsonb) from public, anon, authenticated;
grant execute on function public.restore_backup(jsonb) to service_role;
