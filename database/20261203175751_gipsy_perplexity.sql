begin;

alter table fsts_private.radar_credentials
  drop constraint radar_credentials_provider_check,
  add constraint radar_credentials_provider_check
    check (provider in ('youtube','oriane','twitch','deepseek','perplexity'));

create or replace function public.fsts_radar_credentials(
  p_owner uuid, p_provider text, p_action text, p_encrypted text default null
) returns jsonb language plpgsql security invoker set search_path='' as $$
declare result jsonb;
begin
  if p_provider not in ('youtube','oriane','twitch','deepseek','perplexity') then raise exception 'unknown provider'; end if;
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
  cap:=case p_kind when 'wikipedia' then 80 when 'youtube_search' then 40 when 'youtube' then 100 when 'oriane' then 30 when 'twitch' then 60 when 'deepseek' then 12 when 'perplexity' then 80 else 0 end;
  if cap=0 or p_cost<1 or p_cost>10 then raise exception 'invalid quota'; end if;
  delete from fsts_private.radar_usage where day<current_date-7;
  insert into fsts_private.radar_usage(user_id,day,kind,calls) values(p_owner,current_date,p_kind,p_cost)
  on conflict(user_id,day,kind) do update set calls=fsts_private.radar_usage.calls+excluded.calls returning calls into n;
  return n<=cap;
end;
$$;

commit;
