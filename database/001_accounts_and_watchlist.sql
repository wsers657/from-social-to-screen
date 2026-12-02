-- From Social to Screen : appliquer une fois sur le projet Supabase cible vérifié.
-- Aucun compte, mot de passe ou résultat fictif n'est inséré.
-- Supabase fournit déjà auth.users, auth.uid(), anon, authenticated et service_role.
begin;

create schema fsts_private;
revoke all on schema fsts_private from public, anon, authenticated;

create table public.fsts_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 2 and 80),
  team text not null default '' check (char_length(team) <= 80),
  created_at timestamptz not null default now()
);
create table public.fsts_watchlist (
  user_id uuid not null references auth.users(id) on delete cascade,
  subject_id text not null check (char_length(subject_id) between 1 and 80),
  note text not null default '' check (char_length(note) <= 2000),
  saved_at timestamptz not null default now(),
  primary key (user_id, subject_id)
);
create table public.fsts_collections (
  user_id uuid not null references auth.users(id) on delete cascade,
  collection_id text not null check (collection_id ~ '^[a-f0-9]{32}$'),
  payload jsonb not null,
  primary key (user_id, collection_id),
  check (jsonb_typeof(payload) = 'object'),
  check ((payload -> 'simulated' = 'false'::jsonb) is true),
  check (case when jsonb_typeof(payload -> 'records') = 'array'
              then jsonb_array_length(payload -> 'records') <= 2000 else false end),
  check (((payload ->> 'source' = 'oriane' and payload ->> 'provenance' = 'provider_api')
       or (payload ->> 'source' = 'google_trends' and payload ->> 'provenance' = 'user_official_export')) is true),
  check (not (payload ? 'credential')),
  check (octet_length(payload::text) <= 3000000)
);
create table public.fsts_source_connections (
  user_id uuid not null references auth.users(id) on delete cascade,
  source_id text not null check (source_id in ('oriane','google_trends','youtube','reddit','wattpad')),
  approved boolean not null default false,
  documentation_url text not null check (documentation_url ~ '^https://[^[:space:]]+$' and char_length(documentation_url) <= 2000),
  last_success_at timestamptz,
  primary key (user_id, source_id)
);
create table fsts_private.workspace_versions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  revision bigint not null default 0 check (revision >= 0)
);
create table fsts_private.source_credentials (
  user_id uuid not null references auth.users(id) on delete cascade,
  source_id text not null check (source_id = 'oriane'),
  credential text not null check (char_length(credential) between 1 and 2048 and credential ~ '^[!-~]+$'),
  primary key (user_id, source_id)
);

alter table public.fsts_profiles enable row level security;
alter table public.fsts_watchlist enable row level security;
alter table public.fsts_collections enable row level security;
alter table public.fsts_source_connections enable row level security;
alter table fsts_private.workspace_versions enable row level security;
alter table fsts_private.source_credentials enable row level security;

revoke all on public.fsts_profiles, public.fsts_watchlist,
  public.fsts_collections, public.fsts_source_connections from public, anon, authenticated;
revoke all on fsts_private.workspace_versions, fsts_private.source_credentials from public, anon, authenticated;
grant select, insert, update on public.fsts_profiles to authenticated;
grant select, insert, update, delete on public.fsts_watchlist to authenticated;
grant select on public.fsts_collections, public.fsts_source_connections to authenticated;
grant all on public.fsts_profiles, public.fsts_watchlist,
  public.fsts_collections, public.fsts_source_connections to service_role;

create policy fsts_profile_read on public.fsts_profiles for select to authenticated
  using ((select auth.uid()) = user_id);
create policy fsts_profile_insert on public.fsts_profiles for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy fsts_profile_update on public.fsts_profiles for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy fsts_watchlist_owner on public.fsts_watchlist for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy fsts_collection_read on public.fsts_collections for select to authenticated
  using ((select auth.uid()) = user_id);
create policy fsts_connection_read on public.fsts_source_connections for select to authenticated
  using ((select auth.uid()) = user_id);

-- Lecture cohérente de l'espace de sources, sans aucun secret.
create function public.fsts_load_sources() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare owner_id uuid := auth.uid(); result jsonb;
begin
  if owner_id is null then raise exception 'authentication_required' using errcode = '42501'; end if;
  select jsonb_build_object(
    'revision', coalesce((select revision from fsts_private.workspace_versions where user_id = owner_id), 0),
    'settings', coalesce((select jsonb_object_agg(source_id,
      jsonb_build_object('approved', approved, 'documentation_url', documentation_url, 'last_success_at', last_success_at))
      from public.fsts_source_connections where user_id = owner_id), '{}'::jsonb),
    'collections', coalesce((select jsonb_object_agg(collection_id, payload)
      from public.fsts_collections where user_id = owner_id), '{}'::jsonb)
  ) into result;
  return result;
end;
$$;

-- Une seule transaction pour paramètres, secrets et collectes. La révision refuse
-- les écritures obsolètes plutôt que d'écraser la modification d'un autre appareil.
create function public.fsts_save_sources(p_state jsonb, p_revision bigint) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  owner_id uuid := auth.uid(); current_revision bigint;
  source_name text; settings jsonb; collection_name text; collection jsonb;
begin
  if owner_id is null then raise exception 'authentication_required' using errcode = '42501'; end if;
  if p_revision is null or p_revision < 0 or jsonb_typeof(p_state) is distinct from 'object'
     or jsonb_typeof(p_state -> 'settings') is distinct from 'object'
     or jsonb_typeof(p_state -> 'collections') is distinct from 'object' then
    raise exception 'invalid_workspace' using errcode = '22023';
  end if;
  if (select count(*) from jsonb_object_keys(p_state -> 'collections')) > 20
     or (select count(*) from jsonb_object_keys(p_state -> 'settings')) > 5 then
    raise exception 'workspace_limit' using errcode = '22023';
  end if;
  insert into fsts_private.workspace_versions(user_id) values(owner_id) on conflict do nothing;
  select revision into current_revision from fsts_private.workspace_versions
    where user_id = owner_id for update;
  if current_revision <> p_revision then raise exception 'workspace_conflict' using errcode = '40001'; end if;
  for source_name, settings in select key, value from jsonb_each(p_state -> 'settings') loop
    if source_name not in ('oriane','google_trends','youtube','reddit','wattpad')
       or jsonb_typeof(settings) is distinct from 'object'
       or jsonb_typeof(settings -> 'approved') is distinct from 'boolean' then
      raise exception 'invalid_source' using errcode = '22023';
    end if;
    insert into public.fsts_source_connections(user_id, source_id, approved, documentation_url, last_success_at)
      values(owner_id, source_name, (settings ->> 'approved')::boolean,
             settings ->> 'documentation_url', (settings ->> 'last_success_at')::timestamptz)
      on conflict(user_id, source_id) do update set approved = excluded.approved,
        documentation_url = excluded.documentation_url, last_success_at = excluded.last_success_at;
    if settings ? 'credential' and jsonb_typeof(settings -> 'credential') is distinct from 'string' then
      raise exception 'invalid_credential' using errcode = '22023';
    end if;
    if coalesce(settings ->> 'credential', '') <> '' then
      insert into fsts_private.source_credentials(user_id, source_id, credential)
        values(owner_id, source_name, settings ->> 'credential')
        on conflict(user_id, source_id) do update set credential = excluded.credential;
    else
      delete from fsts_private.source_credentials where user_id = owner_id and source_id = source_name;
    end if;
  end loop;
  for collection_name, collection in select key, value from jsonb_each(p_state -> 'collections') loop
    if collection ->> 'id' is distinct from collection_name then
      raise exception 'invalid_collection_id' using errcode = '22023';
    end if;
    insert into public.fsts_collections(user_id, collection_id, payload)
      values(owner_id, collection_name, collection)
      on conflict(user_id, collection_id) do update set payload = excluded.payload;
  end loop;
  -- Une clé absente de l'état complet est retirée uniquement de l'espace propriétaire.
  delete from public.fsts_collections where user_id = owner_id
    and not ((p_state -> 'collections') ? collection_id);
  delete from public.fsts_source_connections where user_id = owner_id
    and not ((p_state -> 'settings') ? source_id);
  delete from fsts_private.source_credentials where user_id = owner_id
    and not ((p_state -> 'settings') ? source_id);
  update fsts_private.workspace_versions set revision = revision + 1
    where user_id = owner_id returning revision into current_revision;
  return current_revision;
end;
$$;

-- Appel serveur uniquement : jamais accessible avec un jeton de navigateur.
create function public.fsts_read_source_credentials(p_user_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(source_id, credential), '{}'::jsonb)
    from fsts_private.source_credentials where user_id = p_user_id;
$$;
revoke all on function public.fsts_load_sources() from public, anon, authenticated;
revoke all on function public.fsts_save_sources(jsonb, bigint) from public, anon, authenticated;
revoke all on function public.fsts_read_source_credentials(uuid) from public, anon, authenticated;
grant execute on function public.fsts_load_sources(), public.fsts_save_sources(jsonb, bigint) to authenticated;
grant execute on function public.fsts_read_source_credentials(uuid) to service_role;

commit;
