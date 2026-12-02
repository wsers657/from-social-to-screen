-- Limitation persistante des tentatives. Aucun mot de passe, e-mail ou jeton ici.
begin;
create schema if not exists fsts_private;
revoke all on schema fsts_private from public, anon, authenticated;
grant usage on schema fsts_private to service_role;
create table fsts_private.auth_limits (
  bucket text primary key,
  started_at timestamptz not null,
  hits integer not null check (hits > 0)
);
alter table fsts_private.auth_limits enable row level security;
revoke all on fsts_private.auth_limits from public, anon, authenticated;
grant select, insert, update, delete on fsts_private.auth_limits to service_role;

create function public.fsts_auth_gate(p_action text, p_subject text)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare
  v_key text;
  v_limit integer;
  v_interval interval;
  v_hits integer;
  v_global boolean;
begin
  if p_action not in ('register','login','refresh') or p_subject !~ '^[a-f0-9]{64}$' then
    raise exception 'invalid authentication bucket';
  end if;
  delete from fsts_private.auth_limits where started_at < now() - interval '1 day';
  foreach v_global in array array[true, false] loop
    v_key := p_action || ':' || case when v_global then 'global' else p_subject end;
    v_interval := case when v_global then interval '1 hour' else interval '15 minutes' end;
    v_limit := case when v_global then
      case p_action when 'register' then 30 when 'login' then 600 else 3000 end
      else case p_action when 'register' then 3 when 'login' then 20 else 120 end end;
    insert into fsts_private.auth_limits as old (bucket, started_at, hits)
    values (v_key, now(), 1)
    on conflict (bucket) do update set
      started_at = case when old.started_at <= now() - v_interval then now() else old.started_at end,
      hits = case when old.started_at <= now() - v_interval then 1 else old.hits + 1 end
    returning hits into v_hits;
    if v_hits > v_limit then return false; end if;
  end loop;
  return true;
end;
$$;
revoke all on function public.fsts_auth_gate(text,text) from public, anon, authenticated;
grant execute on function public.fsts_auth_gate(text,text) to service_role;
commit;
