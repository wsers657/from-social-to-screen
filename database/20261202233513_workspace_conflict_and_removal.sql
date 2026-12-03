-- Conflit HTTP explicite, sans retry de sérialisation ; retrait personnel atomique.
begin;
create or replace function public.fsts_radar_patch(p_section text, p_key text, p_value jsonb, p_revision bigint default null)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare current_row public.fsts_radar_workspace; next_state jsonb; owner uuid := auth.uid();
begin
  if owner is null or p_section not in ('saved','tags','tracked','series','discovery','journal') or p_key !~ '^[a-zA-Z0-9_:.-]{1,100}$' then raise exception 'invalid workspace patch'; end if;
  insert into public.fsts_radar_workspace(user_id) values(owner) on conflict do nothing;
  select * into current_row from public.fsts_radar_workspace where user_id=owner for update;
  if p_revision is not null and p_revision<>current_row.revision then raise exception 'workspace changed' using errcode='PT409'; end if;
  next_state := case when p_value is null or p_value='null'::jsonb then current_row.state #- array[p_section,p_key]
    else jsonb_set(current_row.state,array[p_section,p_key],p_value,true) end;
  -- Le retrait d'un sujet personnel doit rester atomique dans son seul espace.
  if p_section='tracked' and (p_value is null or p_value='null'::jsonb) then
    next_state:=jsonb_set(next_state,'{saved}',(next_state->'saved')-p_key);
    next_state:=jsonb_set(next_state,'{tags}',(next_state->'tags')-p_key);
    next_state:=jsonb_set(next_state,'{series}',coalesce((select jsonb_object_agg(key,value) from jsonb_each(next_state->'series') where key not like p_key||':%'),'{}'::jsonb));
    next_state:=jsonb_set(next_state,'{discovery}',coalesce((select jsonb_object_agg(key,value) from jsonb_each(next_state->'discovery') where value->>'subject' is distinct from p_key),'{}'::jsonb));
    next_state:=jsonb_set(next_state,'{saved}',coalesce((select jsonb_object_agg(key,
      case when jsonb_typeof(value->'linked')='array' then jsonb_set(value,'{linked}',coalesce((select jsonb_agg(x) from jsonb_array_elements(value->'linked') x where x<>to_jsonb(p_key)),'[]'::jsonb)) else value end)
      from jsonb_each(next_state->'saved')),'{}'::jsonb));
  end if;
  if (select count(*) from jsonb_object_keys(next_state->'saved'))>100
    or (select count(*) from jsonb_object_keys(next_state->'tracked'))>20
    or (select count(*) from jsonb_object_keys(next_state->'series'))>100
    or (select count(*) from jsonb_object_keys(next_state->'discovery'))>30
    or (select count(*) from jsonb_object_keys(next_state->'journal'))>100 then raise exception 'workspace limit reached'; end if;
  update public.fsts_radar_workspace set state=next_state, revision=revision+case when p_section='journal' then 0 else 1 end, updated_at=now() where user_id=owner returning * into current_row;
  return jsonb_build_object('state',current_row.state,'revision',current_row.revision,'updated_at',current_row.updated_at);
end;
$$;
revoke all on function public.fsts_radar_patch(text,text,jsonb,bigint) from public,anon;
grant execute on function public.fsts_radar_patch(text,text,jsonb,bigint) to authenticated;

commit;
