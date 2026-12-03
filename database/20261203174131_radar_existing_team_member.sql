begin;

-- Cette fonction privée lit uniquement le compte que le propriétaire identifie par e-mail.
create function fsts_private.radar_add_existing_member(p_actor uuid, p_email text)
returns void language plpgsql security definer set search_path = '' as $$
declare target uuid; name text; email_address text;
begin
  if p_actor is null or p_actor is distinct from public.fsts_radar_admin_id() then
    raise sqlstate 'PT403' using message='owner required';
  end if;
  select id, left(coalesce(nullif(raw_user_meta_data->>'name',''),'Membre'),80), email
    into target,name,email_address from auth.users
    where lower(email)=p_email and id<>p_actor limit 1;
  if target is null then raise sqlstate 'PT404' using message='team account not found'; end if;
  insert into fsts_private.radar_team(user_id,display_name,email,password_pending)
    values(target,name,email_address,false) on conflict(user_id) do nothing;
end;
$$;
revoke all on function fsts_private.radar_add_existing_member(uuid,text) from public, anon, authenticated;
grant execute on function fsts_private.radar_add_existing_member(uuid,text) to service_role;

create function public.fsts_radar_team_add(p_actor uuid,p_email text)
returns jsonb language plpgsql security invoker set search_path = '' as $$
begin
  perform fsts_private.radar_add_existing_member(p_actor,p_email);
  return public.fsts_radar_team_members(p_actor);
end;
$$;
revoke all on function public.fsts_radar_team_add(uuid,text) from public, anon, authenticated;
grant execute on function public.fsts_radar_team_add(uuid,text) to service_role;

commit;
