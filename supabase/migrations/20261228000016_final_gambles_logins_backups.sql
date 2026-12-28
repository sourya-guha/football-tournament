-- 1. A saved gamble is final once its team has kicked off.
-- 2. Logins an admin makes with an email and password.
-- 3. A private place for the backups the server makes after every match.

-- Before, a gamble on a later match could still be changed after the team's first match had been seen.
create or replace function public.save_gamble(
  p_match smallint, p_team smallint, p_actor uuid, p_ciphertext text, p_salt text, p_iv text, p_commitment text
) returns public.gambles
language plpgsql security definer set search_path = '' as $$
declare m public.matches; g public.gambles;
begin
  if not exists (select 1 from public.profiles where user_id = p_actor and role = 'captain' and team_id = p_team) then
    perform private.fail('not_allowed');
  end if;
  -- All of the team's matches, always in the same order: waits for any of them that is starting right now.
  perform 1 from public.matches where stage = 'group' and p_team in (home_team_id, away_team_id) order by id for update;
  m := private.lock_match(p_match);
  if m.stage <> 'group' then perform private.fail('not_group_match'); end if;
  if (p_team in (m.home_team_id, m.away_team_id)) is not true then perform private.fail('team_not_in_match'); end if;
  if m.status <> 'scheduled' then perform private.fail('gamble_locked'); end if;
  -- Two saves for different matches would otherwise race past each other.
  perform 1 from public.teams where id = p_team for no key update;
  select * into g from public.gambles where team_id = p_team and voided_at is null for update;
  if found then
    if g.locked_at is not null then perform private.fail('gamble_used'); end if;
    if exists (select 1 from public.matches where stage = 'group' and p_team in (home_team_id, away_team_id) and h1_started_at is not null) then
      perform private.fail('gamble_final');
    end if;
    delete from public.gambles where id = g.id;
  end if;
  insert into public.gambles (match_id, team_id, ciphertext, salt, iv, commitment, placed_by)
    values (p_match, p_team, p_ciphertext, p_salt, p_iv, p_commitment, p_actor) returning * into g;
  return g;
end $$;

-- An admin who set a password could log in with it, so such an account is never shown its sealed pick again.
alter table public.profiles add column password_by_admin_at timestamptz;

-- Not public. Only the server, with its secret key, reads or writes it.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('backups', 'backups', false, 20971520, array['application/json']);
