begin;

create table fsts_private.radar_editorial_policy (
  scope_id uuid primary key references auth.users(id) on delete cascade,
  priorities text not null check (char_length(priorities) <= 600),
  revision integer not null check (revision >= 1)
);

create table fsts_private.radar_work_credits (
  scope_id uuid not null references auth.users(id) on delete cascade,
  work_key text not null check (work_key ~ '^[0-9a-f]{64}$'),
  payload jsonb check (payload is null or (jsonb_typeof(payload)='object' and octet_length(payload::text)<=24000)),
  collected_at timestamptz,
  expires_at timestamptz,
  lease uuid,
  lease_until timestamptz,
  primary key(scope_id, work_key)
);

alter table fsts_private.radar_editorial_policy enable row level security;
alter table fsts_private.radar_work_credits enable row level security;
revoke all on fsts_private.radar_editorial_policy, fsts_private.radar_work_credits from public, anon, authenticated;
grant select, insert, update on fsts_private.radar_editorial_policy to service_role;
grant select, insert, update, delete on fsts_private.radar_work_credits to service_role;

create function public.fsts_radar_editorial_policy(p_scope uuid,p_priorities text default null,p_revision integer default null)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare entry fsts_private.radar_editorial_policy;
begin
  if p_priorities is null then
    select * into entry from fsts_private.radar_editorial_policy where scope_id=p_scope;
  elsif p_revision=0 then
    insert into fsts_private.radar_editorial_policy(scope_id,priorities,revision)
      values(p_scope,p_priorities,1) on conflict do nothing returning * into entry;
    if not found then raise sqlstate 'PT409' using message='editorial policy changed'; end if;
  else
    update fsts_private.radar_editorial_policy set priorities=p_priorities,revision=revision+1
      where scope_id=p_scope and revision=p_revision returning * into entry;
    if not found then raise sqlstate 'PT409' using message='editorial policy changed'; end if;
  end if;
  return jsonb_build_object('priorities',coalesce(entry.priorities,''),'revision',coalesce(entry.revision,0));
end;
$$;

create function public.fsts_radar_work_credits(
  p_scope uuid,p_action text,p_key text,p_lease uuid default null,p_payload jsonb default null
) returns jsonb language plpgsql security invoker set search_path='' as $$
declare entry fsts_private.radar_work_credits;
begin
  if p_action='read' then
    select * into entry from fsts_private.radar_work_credits where scope_id=p_scope and work_key=p_key;
    return jsonb_build_object('data',entry.payload,'collected_at',entry.collected_at);
  elsif p_action='claim' then
    insert into fsts_private.radar_work_credits(scope_id,work_key)
      values(p_scope,p_key) on conflict do nothing;
    select * into entry from fsts_private.radar_work_credits where scope_id=p_scope and work_key=p_key for update;
    if entry.payload is not null and entry.expires_at>now() then
      return jsonb_build_object('status','cached','data',entry.payload,'collected_at',entry.collected_at);
    elsif entry.lease_until>now() then
      return jsonb_build_object('status','running','data',entry.payload,'collected_at',entry.collected_at);
    end if;
    update fsts_private.radar_work_credits set lease=gen_random_uuid(),lease_until=now()+interval '1 minute'
      where scope_id=p_scope and work_key=p_key returning * into entry;
    return jsonb_build_object('status','collect','lease',entry.lease,'data',entry.payload,'collected_at',entry.collected_at);
  elsif p_action='save' then
    update fsts_private.radar_work_credits
      set payload=p_payload,collected_at=now(),
        expires_at=now()+case when jsonb_array_length(p_payload->'credits')>0 then interval '30 days' else interval '7 days' end,
        lease=null,lease_until=null
      where scope_id=p_scope and work_key=p_key and lease=p_lease returning * into entry;
    if not found then return jsonb_build_object('status','running'); end if;
    return jsonb_build_object('status','collected','data',entry.payload,'collected_at',entry.collected_at);
  elsif p_action='release' then
    delete from fsts_private.radar_work_credits where scope_id=p_scope and work_key=p_key and lease=p_lease and collected_at is null;
    if not found then
      update fsts_private.radar_work_credits set lease=null,lease_until=null where scope_id=p_scope and work_key=p_key and lease=p_lease;
    end if;
    return null;
  end if;
  raise exception 'unknown work credit action';
end;
$$;

revoke all on function public.fsts_radar_editorial_policy(uuid,text,integer), public.fsts_radar_work_credits(uuid,text,text,uuid,jsonb)
  from public, anon, authenticated;
grant execute on function public.fsts_radar_editorial_policy(uuid,text,integer), public.fsts_radar_work_credits(uuid,text,text,uuid,jsonb)
  to service_role;

commit;
