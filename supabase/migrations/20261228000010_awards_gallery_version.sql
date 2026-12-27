-- Tables for awards, the gallery and instant scores. Functions that change them come in later migrations.
alter table public.teams add column poster_hidden boolean not null default false;

create table public.awards (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('winner', 'runner-up', 'mvp', 'golden-boot', 'golden-glove', 'playmaker', 'defender', 'motm')),
  match_id smallint references public.matches (id),          -- Man of the Match only
  team_id smallint references public.teams (id),             -- Winner and Runner-up only
  player_id uuid references public.players (id),             -- everything else
  note text check (char_length(note) <= 120),
  announced_at timestamptz,                                  -- null: chosen, but still private
  updated_at timestamptz not null default now(),
  check ((kind = 'motm') = (match_id is not null)),
  check ((kind in ('winner', 'runner-up')) = (team_id is not null)),
  check ((team_id is null) <> (player_id is null))
);
create unique index one_award_per_kind on public.awards (kind) where match_id is null;
create unique index one_award_per_match on public.awards (match_id) where match_id is not null;

create table public.gallery_photos (
  id uuid primary key default gen_random_uuid(),
  small_path text not null,
  large_path text not null,
  width integer not null check (width between 1 and 10000),  -- of the large copy
  height integer not null check (height between 1 and 10000),
  caption text not null default '' check (char_length(caption) <= 120),
  position integer not null default 0,
  added_by uuid references auth.users (id) on delete set null,
  added_at timestamptz not null default now(),
  removed_at timestamptz
);

create table public.live_version (                           -- raised on every public change
  only_row boolean primary key default true check (only_row),
  version bigint not null default 1
);
insert into public.live_version default values;

do $$
declare t text;
begin
  foreach t in array array['awards', 'gallery_photos', 'live_version'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('gallery', 'gallery', true, 2097152, array['image/jpeg', 'image/png', 'image/webp']);

-- Raises the version once for each transaction that changes something public. Deferred to the end, when the
-- transaction already holds every other lock it needs, so waiting for this row can never deadlock.
create function private.raise_live_version() returns trigger
language plpgsql set search_path = '' as $$
begin
  if coalesce(current_setting('bbc.version_raised', true), '') <> 'yes' then
    update public.live_version set version = version + 1 where only_row;
    perform set_config('bbc.version_raised', 'yes', true);
  end if;
  return null;
end $$;
revoke all on function private.raise_live_version() from public, anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array['teams', 'players', 'matches', 'lineups', 'match_events', 'gambles', 'tiebreak_tosses', 'awards'] loop
    execute format('create constraint trigger raise_live_version after insert or update or delete on public.%I
      deferrable initially deferred for each row execute function private.raise_live_version()', t);
  end loop;
end $$;
