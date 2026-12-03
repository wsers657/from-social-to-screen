begin;
create table fsts_private.radar_admin (
  singleton boolean primary key default true check (singleton),
  user_id uuid not null references auth.users(id) on delete cascade
);
alter table fsts_private.radar_admin enable row level security;
revoke all on fsts_private.radar_admin from public, anon, authenticated;
grant select on fsts_private.radar_admin to service_role;
create policy radar_admin_server on fsts_private.radar_admin for select to service_role using (true);

create function public.fsts_radar_admin_id()
returns uuid language sql stable security invoker set search_path = '' as $$
  select user_id from fsts_private.radar_admin where singleton;
$$;
revoke all on function public.fsts_radar_admin_id() from public, anon, authenticated;
grant execute on function public.fsts_radar_admin_id() to service_role;
commit;
