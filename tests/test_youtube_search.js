// Contrat de recherche et de réutilisation, sans appel fournisseur ni compte distant.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { PGlite } = require('../.tools/postgres/node_modules/@electric-sql/pglite');
const owner = '11111111-1111-4111-8111-111111111111';
const other = '22222222-2222-4222-8222-222222222222';
const dataset = { evidence:[{title:'Vidéo témoin',views:12}] };

(async()=>{
  const db = new PGlite();
  const migrations = fs.readdirSync('database');
  const cacheMigration = migrations.find(name=>name.endsWith('_youtube_search_cache.sql'));
  try {
    await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
      create schema auth; create schema fsts_private; grant usage on schema fsts_private to service_role;
      create table auth.users(id uuid primary key); insert into auth.users values('${owner}'),('${other}');`);
    await db.exec(fs.readFileSync('database/'+cacheMigration,'utf8'));
    await db.exec('set role authenticated');
    await assert.rejects(db.query('select public.fsts_youtube_search($1,$2)',[owner,'history']),/permission denied/);
    await assert.rejects(db.query('select * from fsts_private.youtube_search_cache'),/permission denied/);
    await db.exec('reset role; set role service_role');
    async function run(id,action,refresh=false,lease=null,payload=null) {
      return (await db.query('select public.fsts_youtube_search($1,$2,$3,$4,$5,$6,$7) as result',
        [id,action,'gta6','GTA 6',refresh,lease,payload])).rows[0].result;
    }
    const first = await run(owner,'claim');
    assert.equal(first.status,'collect');
    assert.equal((await run(owner,'claim',true)).status,'running');
    assert.deepEqual((await run(owner,'save',false,first.lease,dataset)).data,dataset);
    assert.deepEqual((await run(owner,'claim')).data,dataset);
    assert.equal((await run(owner,'history')).length,1);
    assert.deepEqual(await run(other,'history'),[]);
    const refresh = await run(owner,'claim',true);
    assert.equal(refresh.status,'collect');
    assert.equal((await run(owner,'claim')).status,'cached');
    await run(owner,'release',false,refresh.lease);
    assert.deepEqual((await run(owner,'claim')).data,dataset);
    await db.query("update fsts_private.youtube_search_cache set expires_at=now()-interval '1 hour' where user_id=$1",[owner]);
    assert.equal((await run(owner,'claim')).status,'expired');
    assert.equal((await run(owner,'history'))[0].available,false);
    assert.equal((await run(owner,'claim',true)).status,'collect');
  } finally { await db.close(); }

  let handler;
  global.Deno={env:{get:key=>({SUPABASE_URL:'https://test.invalid',SUPABASE_SERVICE_ROLE_KEY:'server-test-key',SUPABASE_ANON_KEY:'test-public'})[key]},serve:f=>{handler=f}};
  await import('../backend/edge/radar.js');
  const originalFetch=global.fetch;
  const keys=[];
  const writes=[];
  const providerId='abcdefghijk';
  const secretText='test-only-youtube-credential';
  const iv=new Uint8Array(12);
  const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('fsts-radar-credentials-v1|'+owner+'|server-test-key'));
  const aes=await crypto.subtle.importKey('raw',hash,'AES-GCM',false,['encrypt']);
  const encrypted=Buffer.from(iv).toString('base64')+'.'+Buffer.from(await crypto.subtle.encrypt({name:'AES-GCM',iv},aes,new TextEncoder().encode(secretText))).toString('base64');
  let collect=false,providerError=false,providerCalls=0;
  global.fetch=async (url,options)=>{
    const body=options.body?JSON.parse(options.body):null;
    if(url.endsWith('/auth/v1/user'))return Response.json({id:owner});
    if(url.includes('fsts_radar_workspace?'))return Response.json([]);
    if(url.endsWith('/rpc/fsts_youtube_search')) {
      assert.equal(body.p_owner,owner);
      keys.push(body.p_key);
      if(body.p_action==='claim') {
        return Response.json(collect?{status:'collect',lease:'temporary-lock'}:{status:'cached',query:body.p_query,data:dataset});
      }
      assert.equal(body.p_lease,'temporary-lock');
      writes.push(body.p_action);
      if(body.p_action==='save')return Response.json({status:'collected',query:body.p_query,data:body.p_payload});
      return Response.json(null);
    }
    if(collect&&url.endsWith('fsts_radar_admin_id'))return Response.json(owner);
    if(collect&&url.endsWith('fsts_radar_credentials'))return Response.json({encrypted});
    if(collect&&url.endsWith('fsts_radar_reserve')){assert.equal(body.p_owner,owner);assert.equal(body.p_kind,'youtube_search');return Response.json(true);}
    if(collect&&url.startsWith('https://www.googleapis.com/youtube/v3/')) {
      providerCalls++;
      assert.equal(new URL(url).searchParams.get('key'),secretText);
      if(providerError)return Response.json({}, {status:403});
      if(new URL(url).pathname.endsWith('/search')) {
        assert.equal(new URL(url).searchParams.get('q'),'"GTA 6"');
        return Response.json({items:[{id:{videoId:providerId}}]});
      }
      return Response.json({items:[{id:providerId,snippet:{title:'Vidéo témoin',channelTitle:'Chaîne témoin'},statistics:{viewCount:null}}]});
    }
    throw new Error('Une recherche en cache ne doit joindre ni YouTube ni la réserve de quota.');
  };
  try {
    for(const query of ['gta6','GTA 6','Grand Theft Auto VI']) {
      const response=await handler(new Request('https://test.invalid/functions/v1/radar/youtube-search',{method:'POST',
        headers:{Origin:'https://wsers657.github.io',Authorization:'Bearer '+'a'.repeat(40),'Content-Type':'application/json'},
        body:JSON.stringify({query})}));
      assert.equal(response.status,200);
      assert.equal((await response.json()).query,'GTA 6');
    }
    assert.deepEqual(keys,['gta6','gta6','gta6']);
    assert.equal(providerCalls,0);
    collect=true;
    function refresh() {
      return handler(new Request('https://test.invalid/functions/v1/radar/youtube-search',{method:'POST',
        headers:{Origin:'https://wsers657.github.io',Authorization:'Bearer '+'a'.repeat(40),'Content-Type':'application/json'},
        body:JSON.stringify({query:'gta6',refresh:true})}));
    }
    const result=await refresh();
    assert.equal(result.status,200);
    const saved=await result.json();
    assert.equal(saved.data.evidence[0].views,null);
    assert.equal(saved.data.partial,true);
    assert.equal(providerCalls,2);
    assert.ok(!JSON.stringify(saved).includes(secretText));
    providerError=true;
    assert.equal((await refresh()).status,403);
    assert.deepEqual(writes,['save','release']);
  } finally {global.fetch=originalFetch;}
  console.log('Recherche YouTube : normalisation, cache, renouvellement, concurrence et confidentialité vérifiés.');
})().catch(error=>{console.error(error);process.exitCode=1;});
