const assert=require('node:assert/strict');

(async()=>{
  const owner='11111111-1111-4111-8111-111111111111';
  const other='22222222-2222-4222-8222-222222222222';
  const secret='server-key-for-local-test';
  const service='https://db.example.invalid';
  global.Deno={env:{get:name=>({SUPABASE_URL:service,SUPABASE_SERVICE_ROLE_KEY:secret,SUPABASE_ANON_KEY:'test-public'})[name]},serve(){}};
  const {handle}=await import('../backend/edge/radar.js');
  const {modelSeries,momentumScore}=await import('../backend/edge/model.js');
  const bytes=new TextEncoder();
  const key=await crypto.subtle.importKey('raw',await crypto.subtle.digest('SHA-256',bytes.encode('fsts-radar-credentials-v1|'+owner+'|'+secret)),'AES-GCM',false,['encrypt']);
  const iv=new Uint8Array(12);
  const encrypted=Buffer.from(iv).toString('base64')+'.'+Buffer.from(await crypto.subtle.encrypt({name:'AES-GCM',iv},key,bytes.encode('provider-key-for-local-test'))).toString('base64');
  const spaces=new Map();
  const searches=new Map();
  const calls={wiki:0,resolve:0,yt:0,oriane:0};
  let orianeDown=false,patchConflict=false;
  const readSpace=id=>spaces.get(id)||{state:{saved:{},tags:{},tracked:{},series:{},discovery:{},journal:{}},revision:0,updated_at:null};
  const json=Response.json;
  global.fetch=async (target,options={})=>{
    const url=new URL(target),path=url.pathname,body=options.body?JSON.parse(options.body):{};
    const token=options.headers?.Authorization||'';
    const id=token.endsWith('b'.repeat(48))?other:owner;
    if(url.origin===service) {
      if(path==='/auth/v1/user')return json({id});
      if(path==='/rest/v1/fsts_radar_workspace')return json([readSpace(id)]);
      if(path.endsWith('/fsts_radar_admin_id'))return json(owner);
      if(path.endsWith('/fsts_radar_reserve'))return json(true);
      if(path.endsWith('/fsts_radar_credentials'))return json({encrypted});
      if(path.endsWith('/fsts_radar_patch')) {
        const row=structuredClone(readSpace(id));
        if(patchConflict) {
          patchConflict=false;
          row.revision++;
          spaces.set(id,row);
          return json({code:'PT409'},{status:409});
        }
        if(row.revision!==body.p_revision)return json({code:'PT409'},{status:409});
        assert.equal(body.p_section,'discovery');
        row.state.discovery[body.p_key]=body.p_value;
        row.revision++;
        spaces.set(id,row);
        return json(row);
      }
      if(path.endsWith('/fsts_youtube_search')) {
        const cacheKey=body.p_owner+':'+body.p_key;
        if(body.p_action==='claim') {
          const previous=searches.get(cacheKey);
          return json(previous&&!body.p_refresh?{...previous,status:'cached'}:{status:'collect',lease:'lease-test'});
        }
        if(body.p_action==='save') {
          const record={status:'collected',query:body.p_query,collected_at:'2026-12-03T00:00:00Z',data:body.p_payload};
          searches.set(cacheKey,record);
          return json(record);
        }
        if(body.p_action==='release')return json(null);
      }
    }
    if(url.hostname==='fr.wikipedia.org') {
      calls.resolve++;
      return json(['Patte Blanche',['Patte blanche'],[],[]]);
    }
    if(url.hostname==='wikimedia.org') {
      calls.wiki++;
      return json({items:[{timestamp:'2026120200',views:5000}]});
    }
    if(url.hostname==='www.googleapis.com'&&path.endsWith('/search')) {
      calls.yt++;
      return json({items:[{id:{videoId:'abcdefghijk'}}]});
    }
    if(url.hostname==='www.googleapis.com'&&path.endsWith('/videos')) {
      return json({items:[{id:'abcdefghijk',snippet:{title:'GTA 6',channelTitle:'Canal test',publishedAt:'2026-12-02T00:00:00Z'},statistics:{viewCount:'100'}}]});
    }
    if(url.hostname==='connect.oriane.xyz') {
      calls.oriane++;
      if(orianeDown)return json({},{status:503});
      return json({data:{results:[{url:'https://www.tiktok.com/@exemple/video/123',platform:'tiktok',publishedAt:'2026-12-02T00:00:00Z',caption:'GTA 6'}]},metadata:{pagination:{totalCount:30}}});
    }
    throw Error('Route de test inattendue : '+url.hostname+path);
  };
  const request=(query,refresh=false,authorization='a'.repeat(48))=>handle(new Request(service+'/functions/v1/radar/'+(query?'cross-search':'cross-searches'),{
    method:query?'POST':'GET',headers:{Origin:'https://wsers657.github.io','Content-Type':'application/json',...(authorization?{Authorization:'Bearer '+authorization}:{})},
    body:query?JSON.stringify({query,refresh}):undefined
  }));
  assert.equal((await request('gta6',false,'')).status,401);
  const first=await (await request('gta6')).json();
  assert.equal(first.query,'GTA 6');
  assert.equal(first.wikipedia.article,'Grand Theft Auto VI');
  assert.equal(first.wikipedia.status,'cached');
  assert.deepEqual([4,6,8].map(w=>Math.round(momentumScore(modelSeries(first.wikipedia.series,'2026-12-03',w))*10)/10),[66.4,66.6,42.6]);
  assert.equal(first.youtube.data.evidence[0].views,100);
  assert.equal(first.oriane.loaded,1);
  assert.equal(first.oriane.total_announced,30);
  assert.equal(first.saved,true);
  assert.deepEqual(calls,{wiki:0,resolve:0,yt:1,oriane:1});
  const reopened=await (await request('GTA VI')).json();
  assert.equal(reopened.youtube.status,'cached');
  assert.equal(reopened.oriane.status,'cached');
  assert.equal(reopened.saved,false);
  assert.deepEqual(calls,{wiki:0,resolve:0,yt:1,oriane:1});
  assert.deepEqual(await (await request(null,false,'b'.repeat(48))).json(),[]);
  assert.deepEqual((await (await request(null)).json()).map(row=>row.query),['GTA 6']);
  orianeDown=true;
  patchConflict=true;
  const refreshed=await (await request('gta 6',true)).json();
  assert.equal(refreshed.wikipedia.status,'collected');
  assert.equal(refreshed.oriane.status,'unavailable');
  assert.equal(refreshed.oriane.records.length,1);
  assert.equal(refreshed.saved,true);
  assert.equal((await (await request('gta6')).json()).oriane.status,'cached');
  const arbitrary=await (await request('Patte Blanche')).json();
  assert.equal(arbitrary.wikipedia.article,'Patte blanche');
  assert.deepEqual(calls,{wiki:2,resolve:1,yt:3,oriane:3});
  assert.equal(Object.keys(readSpace(owner).state.tracked).length,0);
  console.log('Recherche croisée : notes, preuves, alias, cache, échecs partiels et historique privé vérifiés.');
})().catch(error=>{console.error(error);process.exitCode=1;});
