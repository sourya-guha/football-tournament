-- Accounts are proved by mail: a link to an address makes an account or chooses a new password.

-- One row for each mail asked for. It holds the open links and is what the limits count. Rows go after a day.
create table public.mail_links (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('signup', 'reset')),
  asked_at timestamptz not null default now(),
  address_key text not null,                     -- scrambled with a key only the server has
  network_key text,                              -- the same, for the network it was asked from
  email text,                                    -- only while a link is open
  token_hash text unique                         -- never the link itself, so reading this table opens no account
);
create index mail_links_by_time on public.mail_links (asked_at);
alter table public.mail_links enable row level security;
revoke all on public.mail_links from anon, authenticated;
grant all on public.mail_links to service_role;

-- Counts one more mail, or refuses. The limits keep one person's inbox, and the mailbox's 500 mails a day, from being
-- flooded. Sign-ups have their own share, so they can't use up the password resets.
create function public.take_mail_slot(p_kind text, p_address text, p_network text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare slot uuid;
begin
  perform pg_advisory_xact_lock(hashtext('mail_links'));
  delete from public.mail_links where asked_at < now() - interval '1 day';
  if (select count(*) filter (where asked_at > now() - interval '1 hour') >= 4 or count(*) >= 8
      from public.mail_links where address_key = p_address) then
    perform private.fail('mail_too_often');
  end if;
  -- Many people can share one network, such as the ground's Wi-Fi.
  if (select count(*) >= 40 from public.mail_links where network_key = p_network and asked_at > now() - interval '1 hour')
     or (select count(*) >= case p_kind when 'signup' then 250 else 150 end from public.mail_links where kind = p_kind) then
    perform private.fail('mail_busy');
  end if;
  insert into public.mail_links (kind, address_key, network_key) values (p_kind, p_address, p_network) returning id into slot;
  return slot;
end $$;

-- Who is logged in. A login token stays valid for up to an hour after its session has ended, so the session is looked up
-- too: a new password then shuts out every other device at once.
create function public.session_account(p_user uuid, p_session uuid)
returns table (user_id uuid, email text, display_name text, role public.app_role, team_id smallint)
language sql stable security definer set search_path = '' as $$
  select p.user_id, p.email, p.display_name, p.role, p.team_id
  from public.profiles p join auth.sessions s on s.user_id = p.user_id
  where p.user_id = p_user and s.id = p_session;
$$;

do $$
declare f text;
begin
  foreach f in array array['public.take_mail_slot(text, text, text)', 'public.session_account(uuid, uuid)'] loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

-- An account that didn't come from Google counts as unchecked until a mailed link proves it. Before, one made by talking
-- to the login service directly, past the site's own form, looked checked to the admins.
create or replace function private.sync_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    insert into public.profiles (user_id, email, display_name, email_unchecked)
    values (new.id, coalesce(new.email, ''),
            left(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', ''), 80),
            new.raw_app_meta_data ->> 'provider' is distinct from 'google')
    on conflict (user_id) do nothing;
  else
    update public.profiles set email = coalesce(new.email, '') where user_id = new.id;
  end if;
  return new;
end $$;
