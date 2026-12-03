begin;
create table fsts_private.youtube_search_cache (
  user_id uuid not null references auth.users(id) on delete cascade,
  search_key text not null check (char_length(search_key) between 2 and 100),
  query text not null check (char_length(query) between 2 and 100),
  payload jsonb check (payload is null or (jsonb_typeof(payload)='object' and octet_length(payload::text)<=200000)),
  collected_at timestamptz,
  expires_at timestamptz,
  lease uuid,
  lease_until timestamptz,
  primary key(user_id, search_key)
);
create index youtube_search_recent on fsts_private.youtube_search_cache(user_id, collected_at desc) where collected_at is not null;
create index youtube_search_expiration on fsts_private.youtube_search_cache(expires_at) where payload is not null;
alter table fsts_private.youtube_search_cache enable row level security;
revoke all on fsts_private.youtube_search_cache from public, anon, authenticated;
grant select, insert, update, delete on fsts_private.youtube_search_cache to service_role;
create policy youtube_search_server on fsts_private.youtube_search_cache for all to service_role using (true) with check (true);

create function public.fsts_youtube_search(
  p_owner uuid, p_action text, p_key text default null, p_query text default null,
  p_refresh boolean default false, p_lease uuid default null, p_payload jsonb default null
) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare entry fsts_private.youtube_search_cache;
begin
  if p_action='history' then
    return coalesce((select jsonb_agg(to_jsonb(recent)) from (
      select query, collected_at, coalesce(expires_at>now() and payload is not null,false) as available
      from fsts_private.youtube_search_cache where user_id=p_owner and collected_at is not null
      order by collected_at desc, search_key limit 100
    ) recent),'[]'::jsonb);
  end if;
  if p_action='claim' then
    insert into fsts_private.youtube_search_cache(user_id,search_key,query)
      values(p_owner,p_key,p_query) on conflict do nothing;
    select * into entry from fsts_private.youtube_search_cache where user_id=p_owner and search_key=p_key for update;
    if not p_refresh and entry.payload is not null and entry.expires_at>now() then
      return jsonb_build_object('status','cached','query',entry.query,'collected_at',entry.collected_at,'data',entry.payload);
    end if;
    if entry.lease_until>now() then
      return jsonb_build_object('status','running','query',entry.query);
    end if;
    if not p_refresh and entry.collected_at is not null then
      return jsonb_build_object('status','expired','query',entry.query,'collected_at',entry.collected_at);
    end if;
    update fsts_private.youtube_search_cache set lease=gen_random_uuid(),lease_until=now()+interval '2 minutes'
      where user_id=p_owner and search_key=p_key returning * into entry;
    return jsonb_build_object('status','collect','lease',entry.lease);
  end if;
  if p_action='save' then
    update fsts_private.youtube_search_cache set payload=p_payload,collected_at=now(),expires_at=now()+interval '30 days',lease=null,lease_until=null
      where user_id=p_owner and search_key=p_key and lease=p_lease returning * into entry;
    if not found then return jsonb_build_object('status','running','query',p_query); end if;
    return jsonb_build_object('status','collected','query',entry.query,'collected_at',entry.collected_at,'data',entry.payload);
  end if;
  if p_action='release' then
    delete from fsts_private.youtube_search_cache where user_id=p_owner and search_key=p_key and lease=p_lease and collected_at is null;
    if not found then
      update fsts_private.youtube_search_cache set lease=null,lease_until=null where user_id=p_owner and search_key=p_key and lease=p_lease;
    end if;
    return null;
  end if;
  raise exception 'unknown search action';
end;
$$;
revoke all on function public.fsts_youtube_search(uuid,text,text,text,boolean,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.fsts_youtube_search(uuid,text,text,text,boolean,uuid,jsonb) to service_role;
commit;
