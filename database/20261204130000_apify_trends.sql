begin;

alter table fsts_private.radar_credentials
  drop constraint radar_credentials_provider_check,
  add constraint radar_credentials_provider_check
    check (provider in ('youtube','oriane','twitch','deepseek','perplexity','searchapi','apify'));

create or replace function public.fsts_radar_credentials(
  p_owner uuid, p_provider text, p_action text, p_encrypted text default null
) returns jsonb language plpgsql security invoker set search_path='' as $$
declare result jsonb;
begin
  if p_provider not in ('youtube','oriane','twitch','deepseek','perplexity','searchapi','apify') then raise exception 'unknown provider'; end if;
  if p_action='save' then
    insert into fsts_private.radar_credentials(user_id,provider,encrypted)
    values(p_owner,p_provider,p_encrypted)
    on conflict(user_id,provider) do update set encrypted=excluded.encrypted,last_success_at=null;
  elsif p_action='remove' then
    delete from fsts_private.radar_credentials where user_id=p_owner and provider=p_provider;
  elsif p_action='success' then
    update fsts_private.radar_credentials set last_success_at=now() where user_id=p_owner and provider=p_provider;
  elsif p_action<>'read' then
    raise exception 'unknown credential action';
  end if;
  select jsonb_build_object('encrypted',encrypted,'last_success_at',last_success_at)
    into result from fsts_private.radar_credentials where user_id=p_owner and provider=p_provider;
  return result;
end;
$$;

create or replace function public.fsts_radar_reserve(p_owner uuid,p_kind text,p_cost integer default 1)
returns boolean language plpgsql security invoker set search_path='' as $$
declare n integer; cap integer;
begin
  cap:=case p_kind when 'wikipedia' then 80 when 'youtube_search' then 40 when 'youtube' then 100 when 'oriane' then 30 when 'twitch' then 60 when 'deepseek' then 12 when 'perplexity' then 80 when 'searchapi' then 10 when 'apify' then 10 else 0 end;
  if cap=0 or p_cost<1 or p_cost>10 then raise exception 'invalid quota'; end if;
  delete from fsts_private.radar_usage where day<current_date-7;
  insert into fsts_private.radar_usage(user_id,day,kind,calls) values(p_owner,current_date,p_kind,p_cost)
  on conflict(user_id,day,kind) do update set calls=fsts_private.radar_usage.calls+excluded.calls returning calls into n;
  return n<=cap;
end;
$$;


alter table fsts_private.trends_history_cache
  add column external_run jsonb check (external_run is null or octet_length(external_run::text) <= 500),
  add column run_started_at timestamptz;

create or replace function public.fsts_trends_history_cache(
  p_scope uuid, p_action text, p_key text, p_refresh boolean default false,
  p_lease uuid default null, p_payload jsonb default null
) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare entry fsts_private.trends_history_cache;
begin
  if p_action = 'claim' then
    delete from fsts_private.trends_history_cache
      where scope_id = p_scope and (lease_until is null or lease_until < now())
        and (run_started_at is null or run_started_at < now() - interval '1 day')
        and (collected_at is null or collected_at < now() - interval '30 days');
    insert into fsts_private.trends_history_cache (scope_id, search_key)
      values (p_scope, p_key) on conflict do nothing;
    select * into entry from fsts_private.trends_history_cache
      where scope_id = p_scope and search_key = p_key for update;
    if not p_refresh and entry.external_run is null and entry.collected_at > now() - interval '3 days' then
      return jsonb_build_object('status', 'cached', 'collected_at', entry.collected_at, 'data', entry.payload);
    end if;
    if entry.lease_until > now() then
      return jsonb_build_object('status', 'running', 'collected_at', entry.collected_at, 'data', entry.payload);
    end if;
    update fsts_private.trends_history_cache set lease = gen_random_uuid(), lease_until = now() + interval '1 minute'
      where scope_id = p_scope and search_key = p_key returning * into entry;
    return jsonb_build_object('status', case when entry.external_run is null then 'collect' else 'poll' end,
      'lease', entry.lease, 'collected_at', entry.collected_at, 'data', entry.payload, 'run', entry.external_run);
  end if;
  if p_action = 'record-run' then
    update fsts_private.trends_history_cache
      set external_run = p_payload, run_started_at = now(), lease = null, lease_until = null
      where scope_id = p_scope and search_key = p_key and lease = p_lease;
    return jsonb_build_object('status', 'running');
  end if;
  if p_action = 'save' then
    update fsts_private.trends_history_cache set payload = p_payload, collected_at = now(), lease = null, lease_until = null,
      external_run = null, run_started_at = null
      where scope_id = p_scope and search_key = p_key and lease = p_lease returning * into entry;
    if not found then return jsonb_build_object('status', 'running'); end if;
    return jsonb_build_object('status', 'collected', 'collected_at', entry.collected_at, 'data', entry.payload);
  end if;
  if p_action in ('release', 'finish-failed') then
    update fsts_private.trends_history_cache set lease = null, lease_until = null,
      external_run = case when p_action = 'finish-failed' then null else external_run end,
      run_started_at = case when p_action = 'finish-failed' then null else run_started_at end
      where scope_id = p_scope and search_key = p_key and lease = p_lease;
    return null;
  end if;
  raise exception 'unknown trends cache action';
end;
$$;
revoke all on function public.fsts_trends_history_cache(uuid,text,text,boolean,uuid,jsonb) from public, anon, authenticated;
grant execute on function public.fsts_trends_history_cache(uuid,text,text,boolean,uuid,jsonb) to service_role;

commit;
