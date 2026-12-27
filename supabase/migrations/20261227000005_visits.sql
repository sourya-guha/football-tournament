-- Visitor counts for the admin page. A visitor is a random number kept in their browser: no name, account or address.
create table public.site_visitors (
  id uuid primary key,
  is_phone boolean not null,
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now()
);
create index site_visitors_by_last_seen on public.site_visitors (last_seen);

create table public.page_counts (
  path text primary key,
  views integer not null default 0
);

-- When a captain last opened their team page.
alter table public.profiles add column last_seen_at timestamptz;

do $$
declare t text;
begin
  foreach t in array array['site_visitors', 'page_counts'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;

-- p_path is null when a page is simply still open. Anyone can call the address in front of this, so both tables have a limit.
create function public.record_visit(p_visitor uuid, p_is_phone boolean, p_path text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.site_visitors set last_seen = now() where id = p_visitor;
  if not found and (select count(*) from public.site_visitors) < 20000 then
    insert into public.site_visitors (id, is_phone) values (p_visitor, p_is_phone) on conflict (id) do nothing;
  end if;
  if p_path is null then return; end if;
  if p_path like '/players/%'
     and not exists (select 1 from public.players where id::text = substr(p_path, 10) and removed_at is null) then
    return;
  end if;
  insert into public.page_counts as c (path, views) values (p_path, 1) on conflict (path) do update set views = c.views + 1;
end $$;

revoke all on function public.record_visit(uuid, boolean, text) from public, anon, authenticated;
grant execute on function public.record_visit(uuid, boolean, text) to service_role;
