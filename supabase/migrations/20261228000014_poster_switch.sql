-- An admin can take a team's poster off the site, and put it back. Safe to run again.
-- Asking for what is already so changes nothing and logs nothing.
create or replace function public.set_poster_hidden(p_team smallint, p_hidden boolean, p_actor uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare was boolean;
begin
  perform private.need_organizer(p_actor);
  select poster_hidden into was from public.teams where id = p_team for update;
  if not found or p_hidden is null then perform private.fail('invalid_input'); end if;
  if was = p_hidden then return; end if;
  update public.teams set poster_hidden = p_hidden where id = p_team;
  perform private.log(p_actor, case when p_hidden then 'hide_poster' else 'show_poster' end, 'team:' || p_team,
    jsonb_build_object('poster_hidden', was), jsonb_build_object('poster_hidden', p_hidden));
end $$;

revoke all on function public.set_poster_hidden(smallint, boolean, uuid) from public, anon, authenticated;
grant execute on function public.set_poster_hidden(smallint, boolean, uuid) to service_role;
