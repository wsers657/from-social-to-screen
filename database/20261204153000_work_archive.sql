begin;

create table fsts_private.radar_work_archive (
  scope_id uuid not null references auth.users(id) on delete cascade,
  work_key text not null check (work_key ~ '^[0-9a-f]{64}$'),
  channel text not null check (channel in ('synopsis','wikipedia','youtube','oriane','twitch','trends','trends-rss','credits','deepseek')),
  collected_at timestamptz not null,
  capture jsonb not null check (jsonb_typeof(capture)='object' and octet_length(capture::text)<=60000),
  primary key(scope_id,work_key,channel,collected_at)
);
create index radar_work_archive_recent on fsts_private.radar_work_archive(scope_id,work_key,collected_at desc);
create index radar_work_archive_youtube on fsts_private.radar_work_archive(collected_at) where channel='youtube';
alter table fsts_private.radar_work_archive enable row level security;
revoke all on fsts_private.radar_work_archive from public,anon,authenticated;
grant select,insert,delete on fsts_private.radar_work_archive to service_role;

create function public.fsts_radar_work_archive(
  p_scope uuid,p_key text,p_channel text default null,
  p_collected timestamptz default null,p_capture jsonb default null,p_before timestamptz default null
) returns jsonb language plpgsql security invoker set search_path='' as $$
begin
  if p_capture is not null then
    insert into fsts_private.radar_work_archive(scope_id,work_key,channel,collected_at,capture)
      values(p_scope,p_key,p_channel,coalesce(p_collected,clock_timestamp()),p_capture) on conflict do nothing;
    return 'true'::jsonb;
  end if;
  if p_channel is not null then
    return (select capture||jsonb_build_object('date',collected_at) from fsts_private.radar_work_archive
      where scope_id=p_scope and work_key=p_key and channel=p_channel and collected_at=p_collected
        and (channel<>'youtube' or collected_at>now()-interval '29 days'));
  end if;
  return jsonb_build_object(
    'latest',coalesce((
      select jsonb_object_agg(channel,capture||jsonb_build_object('date',collected_at)) from (
        select distinct on (channel) channel,capture,collected_at
          from fsts_private.radar_work_archive
          where scope_id=p_scope and work_key=p_key
            and (channel<>'youtube' or collected_at>now()-interval '29 days')
          order by channel,(case when capture->>'status' in ('found','collected','not-found') then 0 else 1 end),collected_at desc
      ) recent
    ),'{}'::jsonb),
    'journal',coalesce((
      select jsonb_agg(
        jsonb_build_object('channel',channel,'date',collected_at,'provider',capture->>'provider',
          'status',capture->>'status','count',capture->'count','url',capture->>'url')
        order by collected_at desc,channel
      ) from (
        select channel,collected_at,capture from fsts_private.radar_work_archive
          where scope_id=p_scope and work_key=p_key
            and (channel<>'youtube' or collected_at>now()-interval '29 days')
          and (p_before is null or collected_at<p_before)
          order by collected_at desc,channel limit 40
      ) recent
    ),'[]'::jsonb)
  );
end;
$$;

revoke all on function public.fsts_radar_work_archive(uuid,text,text,timestamptz,jsonb,timestamptz)
  from public,anon,authenticated;
grant execute on function public.fsts_radar_work_archive(uuid,text,text,timestamptz,jsonb,timestamptz) to service_role;

select cron.schedule('fsts-work-archive-video-expiration','10 * * * *',$job$
  delete from fsts_private.radar_work_archive where channel='youtube' and collected_at<=now()-interval '29 days';
$job$);

commit;
