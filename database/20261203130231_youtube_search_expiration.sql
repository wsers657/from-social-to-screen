begin;
create extension if not exists pg_cron;
select cron.schedule('fsts-youtube-search-expiration','*/15 * * * *',$job$
  update fsts_private.youtube_search_cache set payload=null,expires_at=null
    where payload is not null and expires_at<=now()+interval '15 minutes';
  delete from fsts_private.youtube_search_cache
    where collected_at is null and lease_until<now()-interval '1 day';
$job$);
commit;
