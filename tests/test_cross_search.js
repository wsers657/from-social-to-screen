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
  async function seal(value) {
    const iv=crypto.getRandomValues(new Uint8Array(12));
    const ciphertext=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,bytes.encode(value));
    return Buffer.from(iv).toString('base64')+'.'+Buffer.from(ciphertext).toString('base64');
  }
  const encrypted=await seal('provider-key-for-local-test');
  const twitchId='clientidfortests',twitchSecret='clientsecretfortests';
  const twitchEncrypted=await seal(JSON.stringify({clientId:twitchId,clientSecret:twitchSecret}));
  const spaces=new Map();
  const searches=new Map();
  const calls={wiki:0,resolve:0,yt:0,oriane:0};
  const twitchCalls={token:0,categories:0,streams:0,channels:0};
  let deepSeekCalls=0,invalidVerdict=false;
  let orianeDown=false,patchConflict=false;
  let apifyConfigured=false,apifyStarts=0,apifyPolls=0,apifyStart,apifyEnd,apifyTerms=[];
  const trendsRecords=new Map();
  const apifyRunId='ActorRunTestId1234',datasetId='DatasetTestId5678';
  const readSpace=id=>spaces.get(id)||{state:{saved:{},tags:{},tracked:{},series:{},discovery:{},journal:{}},revision:0,updated_at:null};
  const json=Response.json;
  global.fetch=async (target,options={})=>{
    const url=new URL(target),path=url.pathname,body=typeof options.body==='string'?JSON.parse(options.body):{};
    const token=options.headers?.Authorization||'';
    const id=token.endsWith('b'.repeat(48))?other:owner;
    if(url.hostname==='api.deepseek.com') {
      assert.equal(token,'Bearer provider-key-for-local-test');
      if(path==='/user/balance')return json({is_available:true});
      assert.equal(path,'/chat/completions');
      deepSeekCalls++;
      assert.equal(body.model,'deepseek-flash');
      assert.equal(body.thinking.type,'disabled');
      const {contenus,priorites_mediawan}=JSON.parse(body.messages[1].content);
      assert.equal(priorites_mediawan,'Fiction adulte');
      assert.ok(contenus.length>0&&contenus.every(piece=>!piece.url&&!piece.views));
      const retenus=JSON.parse(body.messages[1].content).sujet==='Patte Blanche'?[]:[{
        id:invalidVerdict?999:1,activite:'production',motif:'Le documentaire suit un groupe de joueurs.'
      }];
      return json({choices:[{finish_reason:'stop',message:{content:JSON.stringify({retenus})}}]});
    }
    if(url.hostname==='api.apify.com') {
      assert.equal(token,'Bearer provider-key-for-local-test');
      if(path==='/v2/actors/DyNQEYDj9awfGQf9A/runs') {
        apifyStarts++;
        assert.equal(url.searchParams.get('maxTotalChargeUsd'),'0.05');
        assert.equal(body.spreadsheetId,undefined);
        assert.equal(body.geo,'FR');
        if(body.isMultiple) {
          const trendsURL=new URL(body.startUrls[0].url);
          assert.equal(trendsURL.searchParams.get('q'),'GTA 6,Arcane');
          assert.equal(trendsURL.searchParams.get('gprop'),'youtube');
          apifyTerms=['GTA 6','Arcane'];
        } else {
          assert.deepEqual(body.searchTerms,apifyStarts===3?['Les lanternes de papier']:['GTA 6']);
          assert.equal(body.startUrls,undefined);
          apifyTerms=body.searchTerms;
        }
        [apifyStart,apifyEnd]=body.customTimeRange.split(' ');
        return json({data:{id:apifyRunId}});
      }
      if(path==='/v2/actor-runs/'+apifyRunId) {
        apifyPolls++;
        return json({data:{status:apifyPolls===1?'RUNNING':'SUCCEEDED',defaultDatasetId:datasetId}});
      }
      if(path==='/v2/datasets/'+datasetId+'/items') {
        const observation=(day,value,hasData,formattedValue)=>({
          time:String(Date.parse(day+'T00:00:00Z')/1000),value,hasData,formattedValue
        });
        if(apifyTerms.length===2)return json([{searchTerm:'GTA 6,Arcane',interestOverTime_timelineData:[
          observation(apifyStart,[0,20],[true,true],['0','20']),
          observation(apifyEnd,[100,0],[true,true],['100','< 1'])
        ]}]);
        return json([{searchTerm:apifyTerms[0],interestOverTime_timelineData:apifyTerms[0]==='GTA 6'?[
          observation(apifyStart,[10],[true],['10']),observation(apifyEnd,[70],[true],['70'])
        ]:[]}]);
      }
    }
    if(url.origin===service) {
      if(path==='/auth/v1/user')return json({id});
      if(path==='/rest/v1/fsts_radar_workspace')return json([readSpace(id)]);
      if(path.endsWith('/fsts_radar_admin_id'))return json(owner);
      if(path.endsWith('/fsts_radar_team_status'))return json({});
      if(path.endsWith('/fsts_radar_reserve'))return json(true);
      if(path.endsWith('/fsts_radar_editorial_policy'))return json({priorities:'Fiction adulte',revision:1});
      if(path.endsWith('/fsts_radar_credentials')) {
        assert.notEqual(body.p_provider,'searchapi');
        if(body.p_provider==='apify'&&!apifyConfigured)return json(null);
        return json({encrypted:body.p_provider==='twitch'?twitchEncrypted:encrypted});
      }
      if(path.endsWith('/fsts_trends_history_cache')) {
        assert.equal(body.p_scope,owner);
        const record=trendsRecords.get(body.p_key)||{};
        if(body.p_action==='claim')return json(record.data?{status:'cached',data:record.data}:
          {status:record.run?'poll':'collect',lease:'test-lease',run:record.run});
        if(body.p_action==='record-run') {trendsRecords.set(body.p_key,{run:body.p_payload});return json({status:'running'});}
        if(body.p_action==='save') {trendsRecords.set(body.p_key,{data:body.p_payload});return json({status:'collected',data:body.p_payload});}
        if(body.p_action==='release')return json(null);
      }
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
      return json({items:[{id:'abcdefghijk',snippet:{title:'Un documentaire sur les joueurs',description:'Enquête sur les communautés de GTA 6.',channelTitle:'Canal test',publishedAt:'2026-12-02T00:00:00Z'},statistics:{viewCount:'100'}}]});
    }
    if(url.hostname==='connect.oriane.xyz') {
      calls.oriane++;
      if(orianeDown)return json({},{status:503});
      return json({data:{results:[{url:'https://www.tiktok.com/@exemple/video/123',platform:'tiktok',publishedAt:'2026-12-02T00:00:00Z',caption:'GTA 6'}]},metadata:{pagination:{totalCount:30}}});
    }
    if(url.hostname==='id.twitch.tv'&&path==='/oauth2/token') {
      twitchCalls.token++;
      assert.equal(options.body.get('client_secret'),twitchSecret);
      return json({access_token:'token-fixture',expires_in:3600});
    }
    if(url.hostname==='api.twitch.tv') {
      assert.equal(options.headers['Client-Id'],twitchId);
      assert.equal(options.headers.Authorization,'Bearer token-fixture');
      if(path.endsWith('/search/categories')) {
        twitchCalls.categories++;
        const data=url.searchParams.get('query')==='GTA 6'?
          [{id:'32982',name:'Grand Theft Auto V'},{id:'1867279146',name:'Grand Theft Auto VI'}]:[];
        return json({data});
      }
      if(path.endsWith('/search/channels')) {
        twitchCalls.channels++;
        assert.equal(url.searchParams.get('live_only'),'true');
        return json({data:[{id:'123',is_live:true,broadcaster_language:'fr'},{id:'456',is_live:true,broadcaster_language:'en'}]});
      }
      if(path.endsWith('/streams')) {
        twitchCalls.streams++;
        assert.equal(url.searchParams.get('language'),'fr');
        if(url.searchParams.has('game_id'))assert.equal(url.searchParams.get('game_id'),'1867279146');
        else assert.deepEqual(url.searchParams.getAll('user_id'),['123']);
        return json({data:[{user_login:'canal_test',user_name:'Canal test',language:'fr',viewer_count:124,title:'Direct',started_at:'2026-12-03T10:00:00Z'}]});
      }
    }
    throw Error('Route de test inattendue : '+url.hostname+path);
  };
  const request=(query,refresh=false,authorization='a'.repeat(48),evaluate=false)=>handle(new Request(service+'/functions/v1/radar/'+(query?'cross-search':'cross-searches'),{
    method:query?'POST':'GET',headers:{Origin:'https://wsers657.github.io','Content-Type':'application/json',...(authorization?{Authorization:'Bearer '+authorization}:{})},
    body:query?JSON.stringify({query,refresh,evaluate}):undefined
  }));
  const historyRequest=(payload,authorization='a'.repeat(48))=>handle(new Request(service+'/functions/v1/radar/trends-history',{
    method:'POST',headers:{Origin:'https://wsers657.github.io','Content-Type':'application/json',...(authorization?{Authorization:'Bearer '+authorization}:{})},
    body:JSON.stringify(payload)
  }));
  const historyOptions={query:'gta6',weeks:4,geo:'FR'};
  assert.equal((await historyRequest(historyOptions,'')).status,401);
  assert.equal(await (await historyRequest(historyOptions)).json().then(result=>result.status),'not-configured');
  assert.equal((await historyRequest({...historyOptions,weeks:5})).status,400);
  apifyConfigured=true;
  assert.equal((await (await historyRequest(historyOptions)).json()).status,'running');
  assert.equal((await (await historyRequest({...historyOptions,query:'GTA VI'},'b'.repeat(48))).json()).status,'running');
  const measured=await (await historyRequest(historyOptions)).json();
  assert.equal(measured.status,'collected');
  assert.deepEqual(measured.data.series[0].points.map(([,n])=>n),[10,70]);
  const shared=await (await historyRequest({...historyOptions,query:'GTA VI'},'b'.repeat(48))).json();
  assert.deepEqual(shared.data,measured.data);
  assert.equal(shared.status,'cached');
  assert.equal(apifyStarts,1);
  const compareOptions={...historyOptions,compare:'Arcane',property:'youtube'};
  assert.deepEqual(await (await historyRequest(compareOptions)).json(),{status:'running'});
  const apify=await (await historyRequest(compareOptions,'b'.repeat(48))).json();
  assert.equal(apify.data.provider,'apify');
  assert.equal(apify.data.belowOne,true);
  assert.deepEqual(apify.data.series.map(series=>series.points.map(([,value])=>value)),[[0,100],[20]]);
  assert.equal((await (await historyRequest(compareOptions)).json()).status,'cached');
  const unfamiliar={...historyOptions,query:'Les lanternes de papier'};
  assert.equal((await (await historyRequest(unfamiliar)).json()).status,'running');
  const empty=await (await historyRequest(unfamiliar)).json();
  assert.deepEqual(empty.data.series,[{label:unfamiliar.query,points:[]}]);
  assert.equal((await (await historyRequest(unfamiliar)).json()).status,'cached');
  assert.equal(apifyStarts,3);
  assert.equal(apifyPolls,4);
  assert.equal((await request('gta6',false,'')).status,401);
  const first=await (await request('gta6')).json();
  assert.equal(first.query,'GTA 6');
  assert.equal(first.wikipedia.article,'Grand Theft Auto VI');
  assert.equal(first.wikipedia.status,'cached');
  assert.deepEqual([4,6,8].map(w=>Math.round(momentumScore(modelSeries(first.wikipedia.series,'2026-12-03',w))*10)/10),[66.4,66.6,42.6]);
  assert.equal(first.youtube.data.evidence[0].views,100);
  assert.equal(first.oriane.loaded,1);
  assert.equal(first.oriane.total_announced,30);
  assert.equal(first.twitch.category,'Grand Theft Auto VI');
  assert.equal(first.twitch.streams[0].viewers,124);
  assert.ok(!JSON.stringify(first).includes(twitchSecret));
  assert.equal(first.saved,true);
  assert.deepEqual(calls,{wiki:0,resolve:0,yt:1,oriane:1});
  const reopened=await (await request('GTA VI')).json();
  assert.equal(reopened.youtube.status,'cached');
  assert.equal(reopened.oriane.status,'cached');
  assert.equal(reopened.twitch.status,'cached');
  assert.deepEqual(twitchCalls,{token:1,categories:1,streams:1,channels:0});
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
  assert.equal(arbitrary.twitch.streams[0].url,'https://www.twitch.tv/canal_test');
  assert.deepEqual(twitchCalls,{token:1,categories:3,streams:3,channels:1});
  assert.deepEqual(calls,{wiki:2,resolve:1,yt:3,oriane:3});
  assert.equal(Object.keys(readSpace(owner).state.tracked).length,0);
  assert.equal((await request('GTA 6',false,'b'.repeat(48),true)).status,403);
  assert.equal(deepSeekCalls,0);
  const evaluate=query=>request(query,false,'a'.repeat(48),true).then(response=>response.json());
  invalidVerdict=true;
  assert.equal((await evaluate('GTA 6')).editorial.status,'unavailable');
  invalidVerdict=false;
  const selected=(await evaluate('GTA 6')).editorial;
  assert.equal(selected.status,'evaluated');
  assert.equal(selected.matches.length,1);
  assert.equal(selected.matches[0].url,'https://www.youtube.com/watch?v=abcdefghijk');
  assert.equal(selected.matches[0].reference,'https://www.mediawan.com/fr/activites');
  assert.deepEqual((await evaluate('GTA VI')).editorial,{...selected,status:'cached'});
  assert.deepEqual((await evaluate('Patte Blanche')).editorial,{status:'evaluated',matches:[]});
  assert.deepEqual((await evaluate('Patte Blanche')).editorial,{status:'cached',matches:[]});
  assert.equal(deepSeekCalls,3);
  console.log('Recherche croisée : notes, Twitch, cache, verdicts DeepSeek et accès administrateur vérifiés.');
})().catch(error=>{console.error(error);process.exitCode=1;});
