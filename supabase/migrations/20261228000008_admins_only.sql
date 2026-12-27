-- The organizer role is gone: admins run the matches. Nobody is promoted silently, so an old organizer
-- becomes a viewer until an admin changes that. Postgres can't drop a value from a type, so a check refuses it.
insert into public.audit_log (action, target, before, after)
  select 'set_role', 'profile:' || user_id, jsonb_build_object('role', role, 'team_id', team_id), jsonb_build_object('role', 'viewer', 'team_id', null)
  from public.profiles where role = 'organizer';
update public.profiles set role = 'viewer' where role = 'organizer';
alter table public.profiles add constraint no_organizers check (role <> 'organizer');

-- Called by every function that changes a match. It keeps its first name; only admins pass now.
create or replace function private.need_organizer(p_actor uuid) returns void
language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from public.profiles where user_id = p_actor and role = 'admin') then
    perform private.fail('not_allowed');
  end if;
end $$;

create or replace function private.need_squad_editor(p_actor uuid, p_team smallint) returns void
language plpgsql set search_path = '' as $$
declare p public.profiles;
begin
  select * into p from public.profiles where user_id = p_actor;
  if p.role = 'admin' then return; end if;
  if (p.role = 'captain' and p.team_id = p_team) is not true then perform private.fail('not_allowed'); end if;
  if exists (select 1 from public.matches where h1_started_at is not null) then perform private.fail('squad_locked'); end if;
end $$;
