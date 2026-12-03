create extension if not exists pg_net with schema extensions;

create schema if not exists fsts_gipsy_internal;
revoke all on schema fsts_gipsy_internal from public, anon, authenticated;
grant usage on schema fsts_gipsy_internal to service_role;

create table fsts_gipsy_internal.scheduler_key (digest bytea primary key);
revoke all on fsts_gipsy_internal.scheduler_key from public, anon, authenticated;
grant select on fsts_gipsy_internal.scheduler_key to service_role;
alter table fsts_gipsy_internal.scheduler_key enable row level security;

do $$
declare
  token text := encode(extensions.gen_random_bytes(32), 'hex');
begin
  perform vault.create_secret(token, 'fsts_gipsy_daily_token');
  insert into fsts_gipsy_internal.scheduler_key values (extensions.digest(token, 'sha256'));
end
$$;

revoke all on net.http_request_queue from public, anon, authenticated;

create function public.fsts_gipsy_daily_authorized(p_token text) returns boolean
language sql stable security invoker set search_path = ''
as $$
  select exists (
    select 1 from fsts_gipsy_internal.scheduler_key
    where digest = extensions.digest(p_token, 'sha256')
  );
$$;

create table public.fsts_gipsy_daily (
  article text primary key,
  points jsonb not null check (jsonb_typeof(points) = 'array'),
  url text not null,
  updated_at timestamptz not null default now()
);
alter table public.fsts_gipsy_daily enable row level security;
revoke all on public.fsts_gipsy_daily from public, anon, authenticated;
grant select, insert, update on public.fsts_gipsy_daily to service_role;

create function public.fsts_gipsy_daily_save(p_rows jsonb) returns void
language sql security invoker set search_path = ''
as $$
  insert into public.fsts_gipsy_daily as current_rows (article, points, url)
  select article, points, url
  from jsonb_to_recordset(p_rows) as batch(article text, points jsonb, url text)
  where jsonb_array_length(points) > 0
  on conflict (article) do update set
    points = (
      select jsonb_agg(point order by point->>0)
      from (
        select distinct on (point->>0) point
        from jsonb_array_elements(current_rows.points || excluded.points)
          with ordinality as records(point, position)
        where point->>0 >= to_char(current_date - 210, 'YYYY-MM-DD')
        order by point->>0, position desc
      ) as daily
    ),
    url = excluded.url,
    updated_at = now();
$$;

revoke execute on function public.fsts_gipsy_daily_authorized(text), public.fsts_gipsy_daily_save(jsonb)
  from public, anon, authenticated;
grant execute on function public.fsts_gipsy_daily_authorized(text), public.fsts_gipsy_daily_save(jsonb)
  to service_role;

select cron.schedule(
  'fsts-gipsy-wikimedia-daily',
  '25,27,29,31,33,35,37,39,41,43 8 * * *',
  $job$
    select net.http_post(
      url := 'https://xlknwceaigsmhzsthldv.supabase.co/functions/v1/radar/gipsy-collect',
      params := jsonb_build_object('batch', (extract(minute from now() at time zone 'UTC')::int - 25) / 2),
      headers := jsonb_build_object('Content-Type', 'application/json', 'X-Collection-Token',
        (select decrypted_secret from vault.decrypted_secrets where name = 'fsts_gipsy_daily_token')),
      timeout_milliseconds := 20000
    );
  $job$
);
