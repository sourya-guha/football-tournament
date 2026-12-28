-- Who is captain and vice-captain on the squad list. Shown to everyone. It gives no access: that is profiles.role.
alter table public.players add column squad_role text check (squad_role in ('captain', 'vice'));
create unique index one_squad_role_per_team on public.players (team_id, squad_role) where removed_at is null;
