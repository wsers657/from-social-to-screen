begin;

-- Les recherches d’une fiche portent déjà un identifiant dans les résultats mis en cache.
create index trends_history_works on fsts_private.trends_history_cache(scope_id,(payload->>'work_id'),collected_at desc)
  where payload->>'work_id' is not null;

create function public.fsts_gipsy_trends(p_scope uuid,p_works text[])
returns jsonb language sql stable security invoker set search_path='' as $$
  select coalesce(jsonb_object_agg(work_id,payload),'{}'::jsonb) from (
    select distinct on (payload->>'work_id') payload->>'work_id' as work_id,payload
      from fsts_private.trends_history_cache
      where scope_id=p_scope and payload->>'work_id'=any(p_works) and collected_at>now()-interval '30 days'
        and payload->>'geo'='' and payload->>'property'=''
        and jsonb_typeof(payload->'series'->0->'points')='array'
        and jsonb_array_length(payload->'series'->0->'points')>0
      order by payload->>'work_id', (payload->>'end') desc, (payload->>'start'), collected_at desc
  ) saved;
$$;

create table fsts_private.gipsy_video_views (
  scope_id uuid not null references auth.users(id) on delete cascade,
  work_key text not null check (work_key ~ '^[0-9a-f]{64}$'),
  video_id text not null check (video_id ~ '^[a-zA-Z0-9_-]{11}$'),
  day date not null,
  observed_at timestamptz not null,
  views bigint not null check (views >= 0),
  primary key(scope_id, work_key, video_id, day)
);
create index gipsy_video_expiration on fsts_private.gipsy_video_views(observed_at);
alter table fsts_private.gipsy_video_views enable row level security;
revoke all on fsts_private.gipsy_video_views from public, anon, authenticated;
grant select,insert,update on fsts_private.gipsy_video_views to service_role;

create function public.fsts_gipsy_video_views(p_scope uuid,p_work text,p_videos jsonb,p_observed timestamptz)
returns jsonb language plpgsql security invoker set search_path='' as $$
begin
  if jsonb_array_length(p_videos)>8 then raise exception 'too many videos'; end if;
  if p_observed>now()-interval '29 days' and p_observed<=now() then
    insert into fsts_private.gipsy_video_views as existing(scope_id,work_key,video_id,day,observed_at,views)
      select p_scope,p_work,video_id,(p_observed at time zone 'UTC')::date,p_observed,views
      from jsonb_to_recordset(p_videos) as video(video_id text,views bigint)
      where views is not null
      on conflict(scope_id,work_key,video_id,day) do update set observed_at=excluded.observed_at,views=excluded.views
      where existing.observed_at<excluded.observed_at;
  end if;
  return coalesce((select jsonb_object_agg(video_id,points) from (
    select video_id,jsonb_agg(jsonb_build_array(day,views) order by day) as points
    from fsts_private.gipsy_video_views
    where scope_id=p_scope and work_key=p_work and observed_at>now()-interval '29 days'
      and video_id in (select item->>'video_id' from jsonb_array_elements(p_videos) item)
    group by video_id
  ) as history),'{}'::jsonb);
end;
$$;

revoke all on function public.fsts_gipsy_trends(uuid,text[]),public.fsts_gipsy_video_views(uuid,text,jsonb,timestamptz)
  from public,anon,authenticated;
grant execute on function public.fsts_gipsy_trends(uuid,text[]),public.fsts_gipsy_video_views(uuid,text,jsonb,timestamptz)
  to service_role;

select cron.schedule('fsts-gipsy-video-expiration','0 * * * *',$job$
  delete from fsts_private.gipsy_video_views where observed_at<=now()-interval '29 days';
$job$);

commit;
