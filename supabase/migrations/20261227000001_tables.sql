-- Tables only. Functions, triggers and seed data live in later migrations / seed.sql.
-- Access model: browsers never touch these tables. RLS is on with no policies, and anon and
-- authenticated have no grants. Server code uses the service role after checking the user's role.

create type public.app_role as enum ('viewer', 'captain', 'organizer', 'admin');
create type public.match_stage as enum ('group', 'q1', 'eliminator', 'q2', 'final');
create type public.match_status as enum
  ('scheduled', 'first_half', 'half_time', 'second_half', 'penalties', 'finished');
create type public.event_type as enum (
  'goal', 'penalty_goal', 'penalty_miss', 'own_goal', 'shot', 'shot_on_target', 'save', 'foul',
  'yellow', 'red', 'corner', 'offside', 'sub', 'possession', 'shootout_scored', 'shootout_missed');
create type public.gamble_pick as enum ('win', 'loss');

create table public.teams (
  id smallint primary key,
  name text not null unique,
  short_name text not null unique check (char_length(short_name) between 2 and 4),
  group_name text not null check (group_name in ('A', 'B')),
  captain_name text not null,
  colour text check (colour ~ '^#[0-9A-Fa-f]{6}$')
);

create table public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  display_name text not null default '',
  role public.app_role not null default 'viewer',
  team_id smallint references public.teams (id),
  created_at timestamptz not null default now(),
  check ((role = 'captain') = (team_id is not null))
);
create unique index one_captain_per_team on public.profiles (team_id) where role = 'captain';

create table public.players (
  id uuid primary key default gen_random_uuid(),
  team_id smallint not null references public.teams (id),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  photo_path text,
  jersey_no smallint not null check (jersey_no between 0 and 99),
  position text not null check (position in ('GK', 'DEF', 'MID', 'FWD')),
  batch_year smallint check (batch_year between 1950 and 2030),
  removed_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index one_jersey_per_team on public.players (team_id, jersey_no) where removed_at is null;

create table public.matches (
  id smallint primary key,                       -- 1-9 group, 10 q1, 11 eliminator, 12 q2, 13 final
  stage public.match_stage not null,
  home_team_id smallint references public.teams (id),
  away_team_id smallint references public.teams (id),
  status public.match_status not null default 'scheduled',
  planned_at timestamptz not null,
  delay_min smallint not null default 0,         -- pushes this match and all later ones
  break_before_min smallint not null default 0 check (break_before_min >= 0),
  break_label text,
  half_length_s integer not null default 780 check (half_length_s between 60 and 3600),
  h1_started_at timestamptz,
  h1_ended_at timestamptz,
  h2_started_at timestamptz,
  h2_ended_at timestamptz,
  finished_at timestamptz,
  h1_stoppage_s integer not null default 0 check (h1_stoppage_s >= 0),
  h2_stoppage_s integer not null default 0 check (h2_stoppage_s >= 0),
  walkover_winner_id smallint references public.teams (id),
  version integer not null default 0,
  check (home_team_id is null or home_team_id <> away_team_id),
  check (walkover_winner_id is null or walkover_winner_id in (home_team_id, away_team_id))
);
-- Matches are played one at a time.
create unique index one_live_match on public.matches ((true))
  where status in ('first_half', 'half_time', 'second_half', 'penalties');

create table public.lineups (
  match_id smallint not null references public.matches (id) on delete cascade,
  team_id smallint not null references public.teams (id),
  player_id uuid not null references public.players (id),
  is_starter boolean not null,
  is_keeper boolean not null default false,
  primary key (match_id, player_id)
);
create unique index one_starting_keeper on public.lineups (match_id, team_id) where is_keeper and is_starter;

create table public.match_events (
  id uuid primary key,                           -- made by the console, so retries are harmless
  match_id smallint not null references public.matches (id),
  team_id smallint not null references public.teams (id),
  type public.event_type not null,
  player_id uuid references public.players (id),
  related_player_id uuid references public.players (id),  -- assister, or player coming on
  half smallint not null check (half in (1, 2)),
  clock_ms integer not null check (clock_ms >= 0),        -- time elapsed within that half
  occurred_at timestamptz not null,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  voided_at timestamptz
);
create index match_events_by_match on public.match_events (match_id, half, clock_ms);

create table public.gambles (
  id uuid primary key default gen_random_uuid(),
  match_id smallint not null references public.matches (id),
  team_id smallint not null references public.teams (id),
  ciphertext text not null,
  salt text not null,
  iv text not null,
  commitment text not null,
  created_at timestamptz not null default now(),
  locked_at timestamptz,
  opened_at timestamptz,
  opened_pick public.gamble_pick,
  voided_at timestamptz,
  check ((opened_at is null) = (opened_pick is null)),
  check (opened_at is null or locked_at is not null)
);
create unique index one_active_gamble_per_team on public.gambles (team_id) where voided_at is null;

create table public.gamble_attempts (            -- wrong codes only; the code is never stored
  id bigint generated always as identity primary key,
  gamble_id uuid not null references public.gambles (id) on delete cascade,
  attempted_at timestamptz not null default now()
);

create table public.tiebreak_tosses (
  id bigint generated always as identity primary key,
  winning_order smallint[] not null,             -- team ids, best first
  recorded_by uuid references auth.users (id) on delete set null,
  recorded_at timestamptz not null default now()
);

create table public.audit_log (
  id bigint generated always as identity primary key,
  actor uuid references auth.users (id) on delete set null,
  action text not null,
  target text not null,
  before jsonb,
  after jsonb,
  at timestamptz not null default now()
);

do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
grant usage, select on all sequences in schema public to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', true, 2097152, array['image/jpeg', 'image/png', 'image/webp']);
