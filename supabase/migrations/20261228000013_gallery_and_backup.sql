-- Gallery pictures, and a restore that also brings back awards, the gallery list and hidden posters.
-- Safe to run again.

-- ---------------------------------------------------------------- gallery

-- `p_id` is made in the admin's browser, so trying again after a lost answer can't add the picture twice.
create or replace function public.add_gallery_photo(
  p_id uuid, p_small_path text, p_large_path text, p_width integer, p_height integer, p_caption text, p_actor uuid
) returns public.gallery_photos
language plpgsql security definer set search_path = '' as $$
declare g public.gallery_photos;
begin
  perform private.need_organizer(p_actor);
  begin
    insert into public.gallery_photos (id, small_path, large_path, width, height, caption, added_by)
      values (p_id, p_small_path, p_large_path, p_width, p_height, btrim(coalesce(p_caption, '')), p_actor)
      on conflict (id) do nothing returning * into g;
  exception when check_violation or not_null_violation then perform private.fail('invalid_input');
  end;
  if g.id is null then
    select * into g from public.gallery_photos where id = p_id and removed_at is null;
    if not found then perform private.fail('picture_not_found'); end if;
    return g;
  end if;
  perform private.log(p_actor, 'add_picture', 'picture:' || g.id, null, to_jsonb(g));
  return g;
end $$;

create or replace function public.set_gallery_caption(p_photo uuid, p_caption text, p_actor uuid) returns public.gallery_photos
language plpgsql security definer set search_path = '' as $$
declare g public.gallery_photos; old public.gallery_photos;
begin
  perform private.need_organizer(p_actor);
  select * into old from public.gallery_photos where id = p_photo and removed_at is null for update;
  if not found then perform private.fail('picture_not_found'); end if;
  if old.caption = btrim(coalesce(p_caption, '')) then return old; end if;
  begin
    update public.gallery_photos set caption = btrim(coalesce(p_caption, '')) where id = p_photo returning * into g;
  exception when check_violation then perform private.fail('invalid_input');
  end;
  perform private.log(p_actor, 'edit_caption', 'picture:' || g.id, to_jsonb(old), to_jsonb(g));
  return g;
end $$;

-- The row stays, for the change log. The server deletes the two files afterwards.
create or replace function public.remove_gallery_photo(p_photo uuid, p_actor uuid) returns public.gallery_photos
language plpgsql security definer set search_path = '' as $$
declare g public.gallery_photos; old public.gallery_photos;
begin
  perform private.need_organizer(p_actor);
  select * into old from public.gallery_photos where id = p_photo and removed_at is null for update;
  if not found then perform private.fail('picture_not_found'); end if;
  update public.gallery_photos set removed_at = now() where id = p_photo returning * into g;
  perform private.log(p_actor, 'delete_picture', 'picture:' || g.id, to_jsonb(old), to_jsonb(g));
  return g;
end $$;

-- Open gallery pages hear about changes the same way as scores do.
drop trigger if exists raise_live_version on public.gallery_photos;
create constraint trigger raise_live_version after insert or update or delete on public.gallery_photos
  deferrable initially deferred for each row execute function private.raise_live_version();

-- ---------------------------------------------------------------- restore

create or replace function private.has_file(p_bucket text, p_path text) returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from storage.objects where bucket_id = p_bucket and name = p_path);
$$;

-- Puts back a backup made on the knockouts page (scripts/restore-backup.mjs). All or nothing.
-- Accounts are left alone. A backup lists pictures but doesn't hold their files, so whatever points at a file
-- that no longer exists is left off the site, and the answer says which.
-- 'bbc-backup-1' was made before awards and the gallery were included: the gallery and hidden posters then stay
-- as they are, and so does each award whose player, and whose finished match, is in the backup.
drop function if exists public.restore_backup(jsonb);
create function public.restore_backup(p_backup jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  old_format boolean := p_backup->>'format' is not distinct from 'bbc-backup-1';
  kept_awards jsonb;
  awards_before integer;
  report jsonb;
  missing_pictures jsonb := '[]';
  missing_photos jsonb;
  unlisted integer := 0;
begin
  if (old_format or p_backup->>'format' is not distinct from 'bbc-backup-2') is not true
     or jsonb_array_length(p_backup->'teams') is distinct from 6 or jsonb_array_length(p_backup->'matches') is distinct from 13
     or (not old_format and (jsonb_typeof(p_backup->'awards') is distinct from 'array'
                             or jsonb_typeof(p_backup->'gallery_photos') is distinct from 'array')) then
    raise exception 'not_a_backup';
  end if;

  select coalesce(jsonb_agg(to_jsonb(a)), '[]'), count(*) into kept_awards, awards_before from public.awards a;
  delete from public.awards where true;
  delete from public.gamble_attempts where true;
  delete from public.processed_requests where true;
  delete from public.tiebreak_tosses where true;
  delete from public.gambles where true;
  delete from public.match_events where true;
  delete from public.lineups where true;
  delete from public.matches where true;
  delete from public.players where true;

  update public.teams t set colour = b.colour, poster_hidden = coalesce(b.poster_hidden, t.poster_hidden)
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

  if jsonb_typeof(p_backup->'awards') = 'array' then
    insert into public.awards select * from jsonb_populate_recordset(null::public.awards, p_backup->'awards');
  else
    insert into public.awards select a.* from jsonb_populate_recordset(null::public.awards, kept_awards) a
      where (a.player_id is null or exists (select 1 from public.players p where p.id = a.player_id))
        and (a.match_id is null or exists (select 1 from public.matches m where m.id = a.match_id and m.status = 'finished'));
  end if;

  if jsonb_typeof(p_backup->'gallery_photos') = 'array' then
    select count(*) into unlisted from public.gallery_photos g where g.removed_at is null and not exists (
      select 1 from jsonb_populate_recordset(null::public.gallery_photos, p_backup->'gallery_photos') b
      where b.id = g.id and b.removed_at is null);
    delete from public.gallery_photos where true;
    insert into public.gallery_photos
      select (jsonb_populate_record(g, jsonb_build_object('added_by', u.id))).*
      from jsonb_populate_recordset(null::public.gallery_photos, p_backup->'gallery_photos') g
      left join auth.users u on u.id = g.added_by;
    with gone as (
      update public.gallery_photos g set removed_at = now()
        where g.removed_at is null and not (private.has_file('gallery', g.small_path) and private.has_file('gallery', g.large_path))
        returning g.id, g.caption, g.added_at)
    select coalesce(jsonb_agg(jsonb_build_object('id', id, 'caption', caption) order by added_at), '[]') into missing_pictures from gone;
  end if;

  with gone as (
    update public.players p set photo_path = null
      where p.photo_path is not null and not private.has_file('photos', p.photo_path)
      returning p.name, p.team_id, p.jersey_no)
  select coalesce(jsonb_agg(name order by team_id, jersey_no), '[]') into missing_photos from gone;

  select jsonb_build_object(
    'awards', (select count(*) from public.awards),
    'awards_dropped', case when p_backup ? 'awards' then 0 else awards_before - (select count(*) from public.awards) end,
    'pictures', (select count(*) from public.gallery_photos where removed_at is null),
    'missing_pictures', missing_pictures, 'missing_player_photos', missing_photos, 'unlisted_pictures', unlisted) into report;
  insert into public.audit_log (actor, action, target, after) values (null, 'restore_backup', 'tournament', report);
  return report;
end $$;

do $$
declare f text;
begin
  foreach f in array array[
    'public.add_gallery_photo(uuid, text, text, integer, integer, text, uuid)', 'public.set_gallery_caption(uuid, text, uuid)',
    'public.remove_gallery_photo(uuid, uuid)', 'public.restore_backup(jsonb)'] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
revoke all on function private.has_file(text, text) from public, anon, authenticated;
