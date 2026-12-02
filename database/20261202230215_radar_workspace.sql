-- Veille privée et connexions du radar. Aucun utilisateur ou résultat inséré.
begin;
create table public.fsts_radar_workspace (
  user_id uuid primary key references auth.users(id) on delete cascade,
  state jsonb not null default '{"saved":{},"tags":{},"tracked":{},"series":{},"discovery":{},"journal":{}}'::jsonb check (jsonb_typeof(state)='object' and octet_length(state::text)<=1500000),
  revision bigint not null default 0,
  updated_at timestamptz not null default now()
);
alter table public.fsts_radar_workspace enable row level security;
revoke all on public.fsts_radar_workspace from public, anon, authenticated;
grant select, insert, update on public.fsts_radar_workspace to authenticated;
create policy radar_workspace_select on public.fsts_radar_workspace for select to authenticated using ((select auth.uid())=user_id);
create policy radar_workspace_insert on public.fsts_radar_workspace for insert to authenticated with check ((select auth.uid())=user_id);
create policy radar_workspace_update on public.fsts_radar_workspace for update to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);

create function public.fsts_radar_patch(p_section text, p_key text, p_value jsonb, p_revision bigint default null)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare current_row public.fsts_radar_workspace; next_state jsonb; owner uuid := auth.uid();
begin
  if owner is null or p_section not in ('saved','tags','tracked','series','discovery','journal') or p_key !~ '^[a-zA-Z0-9_:.-]{1,100}$' then raise exception 'invalid workspace patch'; end if;
  insert into public.fsts_radar_workspace(user_id) values(owner) on conflict do nothing;
  select * into current_row from public.fsts_radar_workspace where user_id=owner for update;
  if p_revision is not null and p_revision<>current_row.revision then raise exception 'workspace changed' using errcode='40001'; end if;
  next_state := case when p_value is null or p_value='null'::jsonb then current_row.state #- array[p_section,p_key]
    else jsonb_set(current_row.state,array[p_section,p_key],p_value,true) end;
  if (select count(*) from jsonb_object_keys(next_state->'saved'))>100
    or (select count(*) from jsonb_object_keys(next_state->'tracked'))>20
    or (select count(*) from jsonb_object_keys(next_state->'series'))>100
    or (select count(*) from jsonb_object_keys(next_state->'discovery'))>30
    or (select count(*) from jsonb_object_keys(next_state->'journal'))>100 then raise exception 'workspace limit reached'; end if;
  update public.fsts_radar_workspace set state=next_state, revision=revision+1, updated_at=now() where user_id=owner returning * into current_row;
  return jsonb_build_object('state',current_row.state,'revision',current_row.revision,'updated_at',current_row.updated_at);
end;
$$;
revoke all on function public.fsts_radar_patch(text,text,jsonb,bigint) from public,anon;
grant execute on function public.fsts_radar_patch(text,text,jsonb,bigint) to authenticated;

create table fsts_private.radar_credentials (
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null check (provider in ('youtube','oriane')),
  encrypted text not null,
  last_success_at timestamptz,
  primary key(user_id,provider)
);
alter table fsts_private.radar_credentials enable row level security;
revoke all on fsts_private.radar_credentials from public,anon,authenticated;
grant select,insert,update,delete on fsts_private.radar_credentials to service_role;
create policy radar_credentials_server on fsts_private.radar_credentials for all to service_role using(true) with check(true);
-- Le schéma privé n'est pas exposé par PostgREST : accès par une RPC réservée au serveur.
create function public.fsts_radar_credentials(p_owner uuid, p_provider text, p_action text, p_encrypted text default null)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare result jsonb;
begin
  if p_provider not in ('youtube','oriane') then raise exception 'unknown provider'; end if;
  if p_action='save' then
    insert into fsts_private.radar_credentials(user_id,provider,encrypted) values(p_owner,p_provider,p_encrypted)
    on conflict(user_id,provider) do update set encrypted=excluded.encrypted,last_success_at=null;
  elsif p_action='remove' then delete from fsts_private.radar_credentials where user_id=p_owner and provider=p_provider;
  elsif p_action='success' then update fsts_private.radar_credentials set last_success_at=now() where user_id=p_owner and provider=p_provider;
  elsif p_action<>'read' then raise exception 'unknown credential action'; end if;
  select jsonb_build_object('encrypted',encrypted,'last_success_at',last_success_at) into result from fsts_private.radar_credentials where user_id=p_owner and provider=p_provider;
  return result;
end;
$$;
revoke all on function public.fsts_radar_credentials(uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.fsts_radar_credentials(uuid,text,text,text) to service_role;

create table fsts_private.radar_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null default current_date,
  kind text not null,
  calls integer not null check(calls>0),
  primary key(user_id,day,kind)
);
alter table fsts_private.radar_usage enable row level security;
revoke all on fsts_private.radar_usage from public,anon,authenticated;
grant select,insert,update,delete on fsts_private.radar_usage to service_role;
create policy radar_usage_server on fsts_private.radar_usage for all to service_role using(true) with check(true);
create function public.fsts_radar_reserve(p_owner uuid,p_kind text,p_cost integer default 1)
returns boolean language plpgsql security invoker set search_path='' as $$
declare n integer; cap integer;
begin
  cap:=case p_kind when 'wikipedia' then 80 when 'youtube_search' then 40 when 'youtube' then 100 when 'oriane' then 30 else 0 end;
  if cap=0 or p_cost<1 or p_cost>10 then raise exception 'invalid quota'; end if;
  delete from fsts_private.radar_usage where day<current_date-7;
  insert into fsts_private.radar_usage(user_id,day,kind,calls) values(p_owner,current_date,p_kind,p_cost)
  on conflict(user_id,day,kind) do update set calls=fsts_private.radar_usage.calls+excluded.calls returning calls into n;
  return n<=cap;
end;
$$;
revoke all on function public.fsts_radar_reserve(uuid,text,integer) from public,anon,authenticated;
grant execute on function public.fsts_radar_reserve(uuid,text,integer) to service_role;
commit;
