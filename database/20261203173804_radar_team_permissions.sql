begin;

create table fsts_private.radar_team (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null,
  email text not null unique,
  is_admin boolean not null default false,
  password_pending boolean not null default true,
  constraint radar_team_admin_password check (not is_admin or not password_pending)
);
alter table fsts_private.radar_team enable row level security;
revoke all on fsts_private.radar_team from public, anon, authenticated;
grant select, update on fsts_private.radar_team to service_role;
create policy radar_team_server on fsts_private.radar_team for all to service_role using (true) with check (true);

create function public.fsts_radar_team_status(p_user uuid)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select coalesce((select jsonb_build_object('is_admin',is_admin,'password_pending',password_pending)
    from fsts_private.radar_team where user_id=p_user),'{}'::jsonb);
$$;

create function public.fsts_radar_team_members(p_actor uuid, p_member uuid default null, p_is_admin boolean default null)
returns jsonb language plpgsql security invoker set search_path = '' as $$
begin
  if p_actor is null or p_actor is distinct from public.fsts_radar_admin_id() then
    raise sqlstate 'PT403' using message='owner required';
  end if;
  if p_member is not null then
    if p_is_admin is null then raise sqlstate 'PT400' using message='role required'; end if;
    update fsts_private.radar_team set is_admin=p_is_admin
      where user_id=p_member and (not p_is_admin or not password_pending);
    if not found then raise sqlstate 'PT409' using message='member unavailable for promotion'; end if;
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id',user_id,'name',display_name,'email',email,
    'is_admin',is_admin,'password_pending',password_pending) order by display_name) from fsts_private.radar_team),'[]'::jsonb);
end;
$$;

create function public.fsts_radar_team_password_done(p_user uuid)
returns void language sql security invoker set search_path = '' as $$
  update fsts_private.radar_team set password_pending=false where user_id=p_user;
$$;
revoke all on function public.fsts_radar_team_status(uuid), public.fsts_radar_team_members(uuid,uuid,boolean),
  public.fsts_radar_team_password_done(uuid) from public, anon, authenticated;
grant execute on function public.fsts_radar_team_status(uuid), public.fsts_radar_team_members(uuid,uuid,boolean),
  public.fsts_radar_team_password_done(uuid) to service_role;

commit;
