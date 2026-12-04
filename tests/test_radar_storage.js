const assert=require('node:assert/strict');
const fs=require('node:fs');
const {PGlite}=require('../.tools/postgres/node_modules/@electric-sql/pglite');
(async()=>{
const db=new PGlite();const a='11111111-1111-1111-1111-111111111111',b='22222222-2222-2222-2222-222222222222';
try {
 await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb);create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;grant usage on schema auth to authenticated;insert into auth.users(id) values('${a}'),('${b}');`);
 await db.exec(fs.readFileSync('database/20261127105943_account_registration_limits.sql','utf8'));
 const migration=fs.readdirSync('database').find(n=>n.endsWith('_radar_workspace.sql'));
 await db.exec(fs.readFileSync('database/'+migration,'utf8'));
 const correction=fs.readdirSync('database').find(n=>n.endsWith('_workspace_conflict_and_removal.sql'));
 await db.exec(fs.readFileSync('database/'+correction,'utf8'));
 const sharedAdmin=fs.readdirSync('database').find(n=>n.endsWith('_radar_shared_admin.sql'));
 await db.exec(fs.readFileSync('database/'+sharedAdmin,'utf8'));
 const twitch=fs.readdirSync('database').find(n=>n.endsWith('_twitch_shared_connection.sql'));
 await db.query(`select public.fsts_radar_credentials('${a}','oriane','save','encrypted-previous')`);
 await db.exec(fs.readFileSync('database/'+twitch,'utf8'));
 const editorial=fs.readdirSync('database').find(n=>n.endsWith('_deepseek_editorial.sql'));
 await db.exec(fs.readFileSync('database/'+editorial,'utf8'));
 const gipsy=fs.readdirSync('database').find(n=>n.endsWith('_gipsy_perplexity.sql'));
 await db.exec(fs.readFileSync('database/'+gipsy,'utf8'));
 const team=fs.readdirSync('database').find(n=>n.endsWith('_radar_team_permissions.sql'));
 await db.exec(fs.readFileSync('database/'+team,'utf8'));
 const enrollment=fs.readdirSync('database').find(n=>n.endsWith('_radar_existing_team_member.sql'));
 await db.exec(fs.readFileSync('database/'+enrollment,'utf8'));
 await db.exec(fs.readFileSync('database/20261204143000_editorial_policy_and_work_credits.sql','utf8'));
 await db.exec(fs.readFileSync('database/20261204115500_searchapi_trends_history.sql','utf8'));
 await db.exec(fs.readFileSync('database/20261204130000_apify_trends.sql','utf8'));
 await db.exec('create schema cron;create function cron.schedule(text,text,text) returns bigint language sql as $$select 1::bigint$$');
 await db.exec(fs.readFileSync('database/20261204150000_work_trends_and_youtube.sql','utf8'));
 await db.exec(fs.readFileSync('database/20261204153000_work_archive.sql','utf8'));
 const c='33333333-3333-4333-8333-333333333333';
 const d='44444444-4444-4444-8444-444444444444';
 await db.query('insert into auth.users(id) values($1)',[c]);
 await db.query('insert into auth.users(id,email,raw_user_meta_data) values($1,$2,$3)',[d,'d@example.test',{name:'Membre D'}]);
 await db.query('insert into fsts_private.radar_team (user_id,display_name,email) values($1,$2,$3),($4,$5,$6)',[b,'Membre B','b@example.test',c,'Membre C','c@example.test']);
 assert.equal((await db.query('select public.fsts_radar_admin_id() as id')).rows[0].id,null);
 await db.exec(`insert into fsts_private.radar_admin(user_id) values('${a}')`);
 await db.exec('set role service_role');
 assert.equal((await db.query('select public.fsts_radar_admin_id() as id')).rows[0].id,a);
 await assert.rejects(db.query('select public.fsts_radar_team_members($1)',[b]),/owner required/);
 await assert.rejects(db.query('select public.fsts_radar_team_members($1,$2,true)',[a,b]),/unavailable for promotion/);
 for(const member of [b,c]) {
   await db.query('select public.fsts_radar_team_password_done($1)',[member]);
   await db.query('select public.fsts_radar_team_members($1,$2,true)',[a,member]);
 }
 assert.equal((await db.query('select public.fsts_radar_team_members($1) as members',[a])).rows[0].members.filter(m=>m.is_admin).length,2);
 await assert.rejects(db.query('select public.fsts_radar_team_members($1,$2,false)',[b,c]),/owner required/);
 await db.query('select public.fsts_radar_team_members($1,$2,false)',[a,b]);
 assert.equal((await db.query('select public.fsts_radar_team_status($1) as rights',[b])).rows[0].rights.is_admin,false);
 await assert.rejects(db.query('select public.fsts_radar_team_add($1,$2)',[b,'d@example.test']),/owner required/);
 await assert.rejects(db.query('select public.fsts_radar_team_add($1,$2)',[a,'unknown@example.test']),/team account not found/);
 const roster=(await db.query('select public.fsts_radar_team_add($1,$2) as members',[a,'d@example.test'])).rows[0].members;
 assert.deepEqual(roster.find(m=>m.id===d),{id:d,name:'Membre D',email:'d@example.test',is_admin:false,password_pending:false});
 await assert.rejects(db.exec(`update fsts_private.radar_admin set user_id='${b}'`),/permission denied/);
 const savedPolicy=(await db.query('select public.fsts_radar_editorial_policy($1,$2,0) as data',[a,'Animation familiale'])).rows[0].data;
 assert.deepEqual(savedPolicy,{priorities:'Animation familiale',revision:1});
 await assert.rejects(db.query('select public.fsts_radar_editorial_policy($1,$2,0)',[a,'Conflit']),/editorial policy changed/);
 const sqlCredits=(action,key,lease=null,payload=null)=>db.query(
   'select public.fsts_radar_work_credits($1,$2,$3,$4,$5) as data',[a,action,key,lease,payload]
 ).then(result=>result.rows[0].data);
 const testWork='c'.repeat(64),job=await sqlCredits('claim',testWork);
 assert.equal(job.status,'collect');
 assert.equal((await sqlCredits('claim',testWork)).status,'running');
 const creditRow={credits:[{role:'auteur',name:'Crédit de contrôle'}],sources:[]};
 assert.equal((await sqlCredits('save',testWork,job.lease,creditRow)).status,'collected');
 assert.deepEqual((await sqlCredits('read',testWork)).data,creditRow);
 assert.equal((await sqlCredits('claim',testWork)).status,'cached');
 const testVideo='a'.repeat(11);
 const sqlViews=(count,elapsed)=>db.query(
   'select public.fsts_gipsy_video_views($1,$2,$3,date_trunc(\'day\',now())-$4::interval) as data',
   [a,testWork,JSON.stringify([{video_id:testVideo,views:count}]),elapsed]).then(result=>result.rows[0].data);
 await sqlViews(1,'31 days');
 await sqlViews(12,'2 days');
 await sqlViews(15,'0 days');
 const points=(await sqlViews(14,'0 days'))[testVideo];
 assert.deepEqual(points.map(([,value])=>Number(value)),[12,15]);
 const trendFixture={work_id:'recit-test',provider:'apify',geo:'',property:'',start:'2026-11-01',end:'2026-11-28',
   series:[{label:'Récit',points:[['2026-11-01',25]]}]};
 await db.query('insert into fsts_private.trends_history_cache(scope_id,search_key,payload,collected_at) values($1,$2,$3,now())',
   [a,'b'.repeat(64),trendFixture]);
 const trendsSaved=async ids=>(await db.query('select public.fsts_gipsy_trends($1,$2) as data',[a,ids])).rows[0].data;
 assert.deepEqual((await trendsSaved(['recit-test']))['recit-test'],trendFixture);
 assert.deepEqual(await trendsSaved(['autre-recit']),{});
 const synopsisRecord={status:'found',provider:'wikipedia',text:'Un synopsis de contrôle.'};
 const captureAt=new Date().toISOString();
 await db.query('select public.fsts_radar_work_archive($1,$2,$3,$4,$5)',[a,testWork,'synopsis',captureAt,synopsisRecord]);
 await db.query('select public.fsts_radar_work_archive($1,$2,$3,$4,$5)',[a,testWork,'synopsis',captureAt,synopsisRecord]);
 const savedArchive=(await db.query('select public.fsts_radar_work_archive($1,$2) as data',[a,testWork])).rows[0].data;
 assert.equal(savedArchive.latest.synopsis.text,synopsisRecord.text);
 assert.equal(savedArchive.journal.length,1);
 const archivedEntry=(await db.query('select public.fsts_radar_work_archive($1,$2,$3,$4) as data',[a,testWork,'synopsis',captureAt])).rows[0].data;
 assert.equal(archivedEntry.text,synopsisRecord.text);
 assert.deepEqual((await db.query('select public.fsts_radar_work_archive($1,$2) as data',[b,testWork])).rows[0].data.journal,[]);
 await db.exec('reset role');

 await db.exec(`set role authenticated;set request.jwt.claim.sub='${a}'`);
 await assert.rejects(db.query('select public.fsts_radar_admin_id()'),/permission denied/);
 await assert.rejects(db.query('select public.fsts_radar_team_members($1)',[a]),/permission denied/);
 await assert.rejects(db.query('select public.fsts_radar_team_add($1,$2)',[a,'d@example.test']),/permission denied/);
 const first=(await db.query(`select public.fsts_radar_patch('saved','s01','{"note":"private A","decision":"À explorer"}'::jsonb,0) as data`)).rows[0].data;
 const logged=(await db.query(`select public.fsts_radar_patch('journal','latest:wikipedia','{"status":"error"}'::jsonb,null) as data`)).rows[0].data;
 assert.equal(logged.revision,1);
 assert.equal(first.revision,1);assert.equal(first.state.saved.s01.note,'private A');
 await assert.rejects(db.query(`select public.fsts_radar_patch('saved','s01','{}'::jsonb,0)`),error=>error.code==='PT409');
 await db.exec(`select public.fsts_radar_patch('tracked','uFixture','{"id":"uFixture"}'::jsonb,null);select public.fsts_radar_patch('saved','uFixture','{"note":"temporary"}'::jsonb,null);select public.fsts_radar_patch('tags','uFixture','[]'::jsonb,null);select public.fsts_radar_patch('series','uFixture:wikipedia','{"subject":"uFixture"}'::jsonb,null);`);
 const removed=(await db.query(`select public.fsts_radar_patch('tracked','uFixture',null,null) as data`)).rows[0].data;
 assert.equal(removed.state.saved.uFixture,undefined);assert.equal(removed.state.series['uFixture:wikipedia'],undefined);assert.equal(removed.state.saved.s01.note,'private A');
 await assert.rejects(db.query('select public.fsts_radar_editorial_policy($1)',[a]),/permission denied/);
 await assert.rejects(db.query('select public.fsts_gipsy_trends($1,$2)',[a,[]]),/permission denied/);
 await assert.rejects(db.query('select public.fsts_radar_work_archive($1,$2)',[a,testWork]),/permission denied/);
 await assert.rejects(db.query('select public.fsts_gipsy_video_views($1,$2,$3,now())',[a,testWork,'[]']),/permission denied/);
 await assert.rejects(db.query('select public.fsts_radar_work_credits($1,$2,$3)',[a,'claim',testWork]),/permission denied/);
 assert.equal((await db.query('select state from public.fsts_radar_workspace')).rows.length,1);
 await db.exec(`set request.jwt.claim.sub='${b}'`);
 assert.equal((await db.query('select * from public.fsts_radar_workspace')).rows.length,0);
 await db.query(`select public.fsts_radar_patch('saved','s02','{"note":"private B"}'::jsonb,0)`);
 assert.equal((await db.query(`update public.fsts_radar_workspace set state='{}' where user_id='${a}' returning user_id`)).rows.length,0);
 await assert.rejects(db.query('select * from fsts_private.radar_credentials'));
 await assert.rejects(db.query(`select public.fsts_radar_credentials('${a}','youtube','read')`));
 await assert.rejects(db.query(`select public.fsts_radar_credentials('${a}','twitch','read')`));
 await db.exec('reset role;set role service_role');
 await db.query(`select public.fsts_radar_credentials('${a}','youtube','save','encrypted-fixture')`);
 assert.equal((await db.query(`select public.fsts_radar_credentials('${a}','youtube','read') as data`)).rows[0].data.encrypted,'encrypted-fixture');
 await db.query(`select public.fsts_radar_credentials('${a}','twitch','save','encrypted-twitch')`);
 assert.equal((await db.query(`select public.fsts_radar_credentials('${a}','twitch','read') as data`)).rows[0].data.encrypted,'encrypted-twitch');
 assert.equal((await db.query(`select public.fsts_radar_credentials('${a}','oriane','read') as data`)).rows[0].data.encrypted,'encrypted-previous');
 assert.equal((await db.query(`select public.fsts_radar_reserve('${a}','twitch',1) as allowed`)).rows[0].allowed,true);
 await db.query(`select public.fsts_radar_credentials('${a}','deepseek','save','encrypted-deepseek')`);
 assert.equal((await db.query(`select public.fsts_radar_credentials('${a}','deepseek','read') as data`)).rows[0].data.encrypted,'encrypted-deepseek');
 for(let i=0;i<13;i++)assert.equal((await db.query(`select public.fsts_radar_reserve('${a}','deepseek',1) as allowed`)).rows[0].allowed,i<12);
 for(let i=0;i<9;i++)assert.equal((await db.query(`select public.fsts_radar_reserve('${a}','perplexity',10) as allowed`)).rows[0].allowed,i<8);
 for(let i=0;i<9;i++)assert.equal((await db.query(`select public.fsts_radar_reserve('${a}','wikipedia',10) as allowed`)).rows[0].allowed,i<8);
 assert.equal((await db.query(`select public.fsts_radar_reserve('${b}','wikipedia',1) as allowed`)).rows[0].allowed,true);
 await db.exec(`reset role;delete from auth.users where id='${a}'`);
 assert.equal((await db.query('select count(*) as n from public.fsts_radar_workspace')).rows[0].n,1);
 assert.equal((await db.query('select count(*) as n from fsts_private.radar_credentials')).rows[0].n,0);
 console.log('Radar SQL : isolation, concurrence, secrets, quotas et suppression en cascade vérifiés.');
} finally {await db.close();}
let handler;const credentials=new Map(),calls=[];const token='a'.repeat(40),memberToken='b'.repeat(40),owner=a;
globalThis.Deno={env:{get:key=>({SUPABASE_URL:'https://test.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'server-sentinel',SUPABASE_ANON_KEY:'public-sentinel'})[key]},serve:f=>{handler=f}};
await import('../backend/edge/radar.js');
const nativeFetch=globalThis.fetch;
const {adaptationWorkId}=await import('../backend/edge/gipsy-model.js');
const {adaptationEvidence,evaluateAdaptation,findAdaptationWork}=await import('../backend/edge/adaptation.js');
const {precedentsFor}=await import('../backend/edge/adaptation-precedents.js');
const {creditsFromResults}=await import('../backend/edge/work-credits.js');
const storedCredits=new Map();
const archives=new Map();
let workWikiCalls=0,workSynopsisPerplexityCalls=0,archiveClock=0;
let policy={priorities:'',revision:0};
const memberDiscovery={};
let forceInvalidPrecedent=false;
let memberRevision=0,adaptationConflict=true;
let delegated=false;
globalThis.fetch=async(url,options)=>{
 const body=options.body?JSON.parse(options.body):null;calls.push({url,options,body});
 if(url.includes('/fsts_gipsy_daily?'))return Response.json([]);
 if(url.endsWith('/fsts_gipsy_trends')) {
   assert.equal(options.headers.apikey,'server-sentinel');
   assert.equal(body.p_scope,owner);
   return Response.json({});
 }
 if(url.endsWith('/fsts_gipsy_video_views')) {
   assert.equal(options.headers.apikey,'server-sentinel');
   assert.deepEqual(body.p_videos,[{video_id:'abcdefghijk',views:85}]);
   return Response.json({abcdefghijk:[['2026-12-03',50],['2026-12-04',85]]});
 }
 if(url.endsWith('/fsts_youtube_search')) {
   if(body.p_action==='claim') {
     assert.equal(body.p_query,"My Perfect Senior's Secret");
     assert.equal(body.p_refresh,true);
     return Response.json({status:'collect',lease:'77777777-7777-4777-8777-777777777777'});
   }
   if(body.p_action==='save')return Response.json({status:'collected',data:body.p_payload,collected_at:'2026-12-04T10:00:00Z'});
 }
 if(url.startsWith('https://www.googleapis.com/youtube/v3/search?')) {
   assert.equal(new URL(url).searchParams.get('q'),`"My Perfect Senior's Secret"`);
   assert.equal(new URL(url).searchParams.has('publishedAfter'),false);
   return Response.json({items:[{id:{videoId:'abcdefghijk'}}]});
 }
 if(url.startsWith('https://www.googleapis.com/youtube/v3/videos?')&&new URL(url).searchParams.has('id')) {
   return Response.json({items:[{id:'abcdefghijk',statistics:{viewCount:'85'},snippet:{
     title:"My Perfect Senior's Secret · Webtoon",channelTitle:'Contrôle',description:'DUZY',publishedAt:'2026-01-02T00:00:00Z'
   }}]});
 }
 if(url.endsWith('/auth/v1/user')) {
   const bearer=options.headers.Authorization;
   if(bearer==='Bearer '+token)return Response.json({id:owner});
   if(bearer==='Bearer '+memberToken)return Response.json({id:b});
   return Response.json({error:'denied'},{status:401});
 }
 if(url.endsWith('/fsts_radar_admin_id')) {
   assert.equal(options.headers.apikey,'server-sentinel');return Response.json(owner);
 }
 if(url.endsWith('/fsts_radar_team_status'))return Response.json({is_admin:delegated});
 if(url.endsWith('/fsts_radar_team_add'))return body.p_actor===owner&&body.p_email==='member@example.test'?Response.json([{id:b}]):Response.json({code:'PT403'},{status:403});
 if(url.endsWith('/fsts_radar_team_members')) {
   if(body.p_actor!==owner)return Response.json({code:'PT403'},{status:403});
   if(body.p_member===b)delegated=body.p_is_admin;
   return Response.json([{id:b,is_admin:delegated}]);
 }
 if(url.endsWith('/fsts_radar_editorial_policy')) {
   assert.equal(options.headers.apikey,'server-sentinel');
   assert.equal(body.p_scope,owner);
   if(body.p_priorities!==undefined) {
     if(body.p_revision!==policy.revision)return Response.json({code:'PT409'},{status:409});
     policy={priorities:body.p_priorities,revision:policy.revision+1};
   }
   return Response.json(policy);
 }
 if(url.endsWith('/fsts_radar_work_credits')) {
   assert.equal(options.headers.apikey,'server-sentinel');
   assert.equal(body.p_scope,owner);
   const item=storedCredits.get(body.p_key);
   if(body.p_action==='claim') {
     if(item)return Response.json({status:'cached',...item});
     return Response.json({status:'collect',lease:'77777777-7777-4777-8777-777777777777'});
   }
   if(body.p_action==='read')return Response.json(item||{data:null,collected_at:null});
   if(body.p_action==='save') {
     const next={data:body.p_payload,collected_at:'2026-12-04T10:00:00Z'};
     storedCredits.set(body.p_key,next);
     return Response.json({status:'collected',...next});
   }
   if(body.p_action==='release')return Response.json(null);
 }
 if(url.endsWith('/fsts_radar_work_archive')) {
   assert.equal(options.headers.apikey,'server-sentinel');
   const key=body.p_scope+':'+body.p_key,entries=archives.get(key)||[];
   if(body.p_capture) {
     const date=body.p_collected||new Date(Date.now()+archiveClock++).toISOString();
     if(!entries.some(entry=>entry.channel===body.p_channel&&entry.date===date))entries.push({channel:body.p_channel,date,...body.p_capture});
     archives.set(key,entries);
     return Response.json(true);
   }
   if(body.p_channel)return Response.json(entries.find(entry=>entry.channel===body.p_channel&&entry.date===body.p_collected)||null);
   const journal=[...entries].sort((a,b)=>b.date.localeCompare(a.date));
   const latest=Object.fromEntries([...journal].reverse().map(entry=>[entry.channel,entry]));
   return Response.json({latest,journal:journal.filter(row=>!body.p_before||row.date<body.p_before)});
 }
 if(url.startsWith('https://en.wikipedia.org/w/api.php?')) {
   workWikiCalls++;
   const query=new URL(url).searchParams;
   if(query.get('titles')!=='Space Boy (webcomic)')return Response.json({query:{pages:[]}});
   assert.equal(query.get('exsectionformat'),'wiki');
   return Response.json({query:{pages:[{title:'Space Boy (webcomic)',revisions:[{revid:12345}],
     extract:'Published by a platform.\n== Plot ==\nA teenager leaves her home in space for Earth and meets a boy who has troubling secrets. Their friendship changes how she sees her new planet.\n== References ==\nSources'}]}});
 }
 if(url==='https://api.perplexity.ai/search') {
   assert.equal(options.headers.Authorization,'Bearer perplexity-private-sentinel-value');
   if(body.max_results===7) {
     workSynopsisPerplexityCalls++;
     const fallback=body.query.includes('Fiction du phare');
     return Response.json({results:fallback?[{title:'Fiction du phare',url:'https://www.royalroad.com/fiction/99999/fiction-du-phare',
       snippet:'The story follows a sailor who discovers an abandoned lighthouse and must help her village prepare for a dangerous storm.'}]:[]});
   }
   assert.match(body.query,/My Perfect Senior/);
   assert.equal(body.max_results,10);
   return Response.json({results:[
     {title:"My Perfect Senior's Secret | WEBTOON",url:'https://www.webtoons.com/en/romance/my-perfect-seniors-secret/list?title_no=11068',
       snippet:'Written by DUZY. | Illustration: DUZY. | Edited in 2026.'},
     {title:"My Perfect Senior's Secret",url:'https://example.test/other-work',snippet:'Director: Inventé.'}
   ]});
 }
 if(url.endsWith('/fsts_radar_reserve')){
   assert.ok(body.p_owner===owner||body.p_kind==='wikipedia'&&body.p_owner===b);
   return Response.json(true);
 }
 if(url.endsWith('/fsts_radar_patch')){
   assert.equal(options.headers.Authorization,'Bearer '+memberToken);
   if(body.p_key==='gipsy-adaptations'||body.p_key==='gipsy-tags') {
     assert.equal(body.p_section,'discovery');
     if(adaptationConflict) {
       adaptationConflict=false;
       memberRevision++;
       return Response.json({code:'PT409'},{status:409});
     }
     assert.equal(body.p_revision,memberRevision);
     memberDiscovery[body.p_key]=body.p_value;
     memberRevision++;
   }
   return Response.json({});
 }
 if(url==='https://api.deepseek.com/chat/completions') {
   assert.equal(options.headers.Authorization,'Bearer deepseek-private-sentinel-value');
   const evidence=JSON.parse(body.messages[1].content);
   assert.ok([4,6].includes(evidence.semaines));
   if(evidence.titre==="My Perfect Senior's Secret") {
     assert.equal(evidence.age_source,16);
     assert.ok(evidence.synopsis.includes('campus'));
     assert.ok(evidence.compteurs_publics.date);
     assert.ok(evidence.precedents.some(row=>row.id==='true-beauty'&&row.pointsCommuns.includes('secret')));
     assert.ok(evidence.precedents.every(row=>row.genres.includes('Romance')));
     assert.match(body.messages[0].content,/droits, la classification/);
   }
   return Response.json({choices:[{finish_reason:'stop',message:{content:JSON.stringify({
     verdict:'favorable',orientation:'developpement',genre:'Romance',sous_genre:'Romance de campus',technique:'live_action',format:'serie',
     concordance_genre:'Les relations et le secret au campus portent le récit.',
     criteres:[{id:'droits',etat:'etaye',motif:'Le crédit auteur est documenté.'},{id:'public',etat:'etaye',motif:'La fiche éditeur indique un âge minimum.'}],
     comparaisons:[
       {id:forceInvalidPrecedent?'invente':'true-beauty',point_commun:'Le secret change la dynamique du groupe.',limite:'Le cadre est universitaire plutôt que lycéen.'},
       {id:'solo-leveling',point_commun:'Hors genre.',limite:'Fantasy.',url:'https://example.test/false'}
     ],
     alternative:'animation',public:'6-15',lecture_donnees:'Les compteurs sont des instantanés.',
     pertinence_mediawan:'Examiner la piste en fiction avant une lecture complète.',motif:'Le secret sur le campus donne un enjeu de fiction.',vigilance:'Vérifier le ton.'
   })}}]});
 }
 if(url.startsWith('https://www.googleapis.com/youtube/v3/videos?')) {
   assert.equal(new URL(url).searchParams.get('key'),'youtube-private-sentinel-value');return Response.json({items:[]});
 }
 if(url.startsWith('https://connect.oriane.xyz/rest/contents/search?')) {
   assert.equal(options.headers.Authorization,'Bearer oriane-private-sentinel-value');
   return Response.json({data:{results:[]},metadata:{pagination:{totalCount:0}}});
 }
 if(url.includes('fsts_radar_workspace?')){
   assert.equal(options.headers.apikey,'public-sentinel');
   const member=options.headers.Authorization==='Bearer '+memberToken;
   return Response.json([{state:{saved:{},tags:{},tracked:{},series:{},discovery:member?memberDiscovery:{},journal:{}},revision:member?memberRevision:0}]);
 }
 if(url.includes('/fsts_radar_credentials')){
   assert.equal(body.p_owner,owner);const key=body.p_owner+':'+body.p_provider;
   if(body.p_action==='save')credentials.set(key,{encrypted:body.p_encrypted,last_success_at:null});
   if(body.p_action==='remove')credentials.delete(key);
   return Response.json(credentials.get(key)||null);
 }
 throw Error('Unexpected mocked endpoint');
};
async function request(action,body,access=token,origin='https://wsers657.github.io') {
 return handler(new Request('https://test.supabase.co/functions/v1/radar/'+action,{method:body===undefined?'GET':'POST',headers:{Origin:origin,...(access?{Authorization:'Bearer '+access}:{}),...(body===undefined?{}:{'Content-Type':'application/json'})},body:body===undefined?undefined:JSON.stringify(body)}));
}
try {
 assert.equal((await request('workspace',undefined,null)).status,401);
 assert.equal((await request('workspace',undefined,token,'https://foreign.test')).status,403);
 assert.equal((await request('workspace')).status,200);
 const retiredRoute=await request('import-trends',{authentic:true,csv:'Jour,Test'});
 assert.equal(retiredRoute.status,404);
 const plaintext='youtube-private-sentinel-value';
 const configured=await request('configure',{provider:'youtube',key:plaintext,user_id:b});
 assert.equal(configured.status,200);const data=await configured.json();assert.equal(data.youtube.present,true);
 assert.ok(!JSON.stringify(data).includes(plaintext));
 const stored=[...credentials.values()][0].encrypted;assert.ok(!stored.includes(plaintext));assert.ok(stored.includes('.'));
 assert.equal((await request('patch',{section:'series',key:'s01',value:{},revision:0})).status,400);
 assert.equal(data.can_manage,true);
 const memberLinks=await (await request('connections',undefined,memberToken)).json();
 assert.equal(memberLinks.can_manage,false);
 assert.equal(memberLinks.youtube.present,true);
 assert.ok(!JSON.stringify(memberLinks).includes(plaintext));
 assert.equal((await request('configure',{provider:'youtube',key:plaintext,user_id:a,can_manage:true},memberToken)).status,403);
 assert.equal((await request('configure',{provider:'youtube',remove:true},memberToken)).status,403);
 assert.equal((await request('test',{provider:'youtube'},memberToken)).status,403);
 assert.equal((await request('team-members',undefined,memberToken)).status,403);
 assert.equal((await request('editorial-policy',undefined,memberToken)).status,403);
 assert.equal((await request('editorial-policy',{priorities:'Intrus',revision:0},memberToken)).status,403);
 assert.equal((await request('editorial-policy',{priorities:'Animation familiale',revision:0})).status,200);
 assert.equal((await request('editorial-policy',{priorities:'Conflit',revision:0})).status,409);
 assert.equal((await request('team-members',{email:' Member@Example.test '})).status,200);
 assert.equal((await request('team-members',{email:'member@example.test'},memberToken)).status,403);
 assert.equal((await request('team-members',{memberId:b,isAdmin:true})).status,200);
 const adminLinks=await (await request('connections',undefined,memberToken)).json();
 assert.equal(adminLinks.can_manage,true);
 assert.equal((await request('editorial-policy',undefined,memberToken)).status,200);
 assert.equal((await request('editorial-policy',{priorities:'Animation familiale',revision:1},memberToken)).status,200);
 assert.equal(adminLinks.can_delegate,false);
 assert.equal((await request('configure',{provider:'youtube',key:plaintext},memberToken)).status,200);
 assert.equal((await request('team-members',{memberId:b,isAdmin:false},memberToken)).status,403);
 assert.equal((await request('team-members',{memberId:b,isAdmin:false})).status,200);
 assert.equal((await request('configure',{provider:'youtube',key:plaintext},memberToken)).status,403);
 assert.equal((await request('refresh',{source:'youtube',discovery:true},memberToken)).status,200);
 assert.equal((await request('configure',{provider:'oriane',key:'oriane-private-sentinel-value'})).status,200);
 assert.equal((await request('oriane',{subject:'s15'},memberToken)).status,200);
 assert.equal((await request('configure',{provider:'oriane',remove:true})).status,200);
 assert.equal((await request('configure',{provider:'tmdb',key:plaintext})).status,400);
 assert.equal((await request('configure',{provider:'youtube',remove:true})).status,200);
 const workId=adaptationWorkId({title:"My Perfect Senior's Secret",source:'https://www.webtoons.com/en/romance/my-perfect-seniors-secret/list?title_no=11068'});
 assert.equal(findAdaptationWork(workId,{}).author,'DUZY');
 assert.equal((await request('gipsy-trends',undefined,null)).status,401);
 assert.equal((await request('gipsy-youtube',{workId:'invalid'},memberToken)).status,404);
 assert.equal((await request('configure',{provider:'youtube',key:plaintext})).status,200);
 const storyVideos=await (await request('gipsy-youtube',{workId},memberToken)).json();
 assert.equal(storyVideos.items[0].value,85);
 assert.deepEqual(storyVideos.items[0].history,[['2026-12-03',50],['2026-12-04',85]]);
 assert.equal((await request('configure',{provider:'youtube',remove:true})).status,200);
 assert.equal((await request('gipsy-credits',{workId},null)).status,401);
 assert.equal((await request('gipsy-credits',{workId:'invalid'},memberToken)).status,404);
 assert.equal((await (await request('gipsy-credits',{workId},memberToken)).json()).status,'not-configured');
 assert.equal((await request('configure',{provider:'perplexity',key:'perplexity-private-sentinel-value'})).status,200);
 const gathered=await (await request('gipsy-credits',{workId},memberToken)).json();
 assert.equal(gathered.status,'collected');
 assert.deepEqual(gathered.data.credits.map(row=>[row.role,row.name]),[['auteur','DUZY'],['illustration','DUZY']]);
 assert.equal((await (await request('gipsy-credits',{workId})).json()).status,'cached');
 assert.equal(calls.filter(call=>call.url.includes('api.perplexity.ai')).length,1);
 assert.equal((await request('gipsy-adaptation',{workId},null)).status,401);
 assert.equal((await request('gipsy-adaptation',{workId:'invalid'},memberToken)).status,404);
 assert.equal((await request('gipsy-adaptation',{workId,weeks:5},memberToken)).status,400);
 assert.equal((await request('gipsy-adaptation',{workId},memberToken)).status,409);
 assert.equal((await request('configure',{provider:'deepseek',key:'deepseek-private-sentinel-value'})).status,200);
 const deepseekCalls=()=>calls.filter(call=>call.url==='https://api.deepseek.com/chat/completions');
 const results=await Promise.all([request('gipsy-adaptation',{workId},memberToken),request('gipsy-adaptation',{workId},memberToken)]);
 assert.equal(results[0].status,200);
 const opinion=await results[0].json();
 assert.equal(opinion.technique,'live_action');
 assert.equal(opinion.format,'serie');
 assert.equal(opinion.publicAge,null);
 assert.equal(opinion.rating.minimum,16);
 assert.equal(opinion.saved,true);
 assert.equal(opinion.weeks,4);
 assert.match(opinion.dataReading,/instantanés/);
 assert.match(opinion.mediawanFit,/fiction/);
 assert.equal(opinion.orientation,'developpement');
 assert.equal(opinion.checklist.length,5);
 const payload=JSON.parse(deepseekCalls()[0].body.messages[1].content);
 assert.equal(payload.priorites_mediawan,'Animation familiale');
 assert.ok(payload.credits_sourcés.some(item=>item.nom==='DUZY'&&item.credit==='auteur'));
 assert.equal(opinion.checklist.find(item=>item.id==='droits').state,'a_verifier');
 assert.equal(opinion.checklist.find(item=>item.id==='public').state,'etaye');
 const input=JSON.parse(deepseekCalls()[0].body.messages[1].content);
 assert.equal(input.priorites_mediawan,'Animation familiale');
 assert.ok(input.credits_sourcés.some(row=>row.nom==='DUZY'));
 assert.match(opinion.genreReason,/campus/);
 assert.deepEqual(opinion.comparisons.map(row=>row.id),['true-beauty']);
 assert.equal(opinion.comparisons[0].adaptations.length,2);
 assert.ok(opinion.comparisons[0].adaptations.every(item=>item.url.startsWith('https://')));
 assert.equal(deepseekCalls().length,1);
 assert.equal((await (await request('gipsy-adaptation',{workId},memberToken)).json()).date,opinion.date);
 assert.equal(deepseekCalls().length,1);
 const workWithoutHistory={title:'Récit de contrôle sans historique',author:'Auteur de contrôle',
   genre:'Fantasy',subgenre:'Aventure',source:'https://example.test/fiction/no-history'};
 memberDiscovery['gipsy:fixture']={source:'gipsy',works:[workWithoutHistory]};
 const unknown=adaptationWorkId(workWithoutHistory);
 const nowCatalogue=require('../data/public/gipsy.json');
 const spaceBoy=nowCatalogue.find(work=>work.title==='Space Boy');
 const spaceId=adaptationWorkId(spaceBoy);
 assert.equal((await request('gipsy-record',{workId:spaceId},null)).status,401);
 const collectedRecord=await (await request('gipsy-record',{workId:spaceId},memberToken)).json();
 assert.match(collectedRecord.synopsis.text,/terr?ager|teenager/i);
 assert.equal(collectedRecord.synopsis.revision,12345);
 assert.equal(workWikiCalls,1);
 const reread=await (await request('gipsy-record',{workId:spaceId},memberToken)).json();
 assert.equal(reread.synopsis.text,collectedRecord.synopsis.text);
 assert.equal(workWikiCalls,1);
 const synopsisEvent=reread.journal.find(row=>row.channel==='synopsis');
 const reopened=await (await request('gipsy-record',{workId:spaceId,entry:{channel:'synopsis',date:synopsisEvent.date}},memberToken)).json();
 assert.equal(reopened.text,collectedRecord.synopsis.text);
 const enriched=adaptationEvidence(spaceBoy,'2026-12-03',4,{synopsis:reopened});
 assert.equal(enriched.source_synopsis,reopened.url);
 assert.match(enriched.synopsis,/friendship/);

 const alt={title:'Fiction du phare',author:'Auteur vérifié',genre:'Drame',subgenre:'Aventure',
   source:'https://www.royalroad.com/fiction/99999/fiction-du-phare'};
 memberDiscovery['gipsy:fixture'].works.push(alt);
 const fallback=await (await request('gipsy-record',{workId:adaptationWorkId(alt)},memberToken)).json();
 assert.equal(fallback.synopsis.provider,'perplexity');
 assert.ok(fallback.synopsis.text.split(' ').length<=25);
 assert.equal(workSynopsisPerplexityCalls,1);
 const party=await (await request('gipsy-record',{workId,collect:false},memberToken)).json();
 assert.equal(party.opinions.length,1);
 assert.ok(party.journal.some(row=>row.channel==='deepseek'));
 assert.ok(party.journal.some(row=>row.channel==='credits'));
 assert.ok(party.journal.some(row=>row.channel==='youtube'));
 const otherAccount=await (await request('gipsy-record',{workId,collect:false})).json();
 assert.ok(otherAccount.journal.every(row=>row.channel!=='deepseek'));
 assert.equal((await (await request('gipsy-adaptation',{workId:unknown},memberToken)).json()).evaluated,false);
 assert.equal(deepseekCalls().length,1);
 const sixWeekOpinion=await (await request('gipsy-adaptation',{workId,weeks:6},memberToken)).json();
 assert.equal(sixWeekOpinion.weeks,6);
 assert.equal(deepseekCalls().length,2);
 assert.equal((await (await request('gipsy-adaptation',{workId,weeks:4},memberToken)).json()).date,opinion.date);
 assert.equal(deepseekCalls().length,2);

 const catalog=require('../data/public/gipsy.json');
 const trueBeauty=catalog.find(work=>work.title==='True Beauty');
 assert.equal(trueBeauty.adaptation.status,'confirmed');
 const screenCredits=creditsFromResults(trueBeauty,[
   {title:'True Beauty',url:trueBeauty.adaptation.url,snippet:'Director: Réalisatrice Exemple. | Cast: Actrice Exemple.'},
   {title:'True Beauty',url:'https://www.netflix.com/title/homonyme',snippet:'Director: Autre personne.'}
 ]);
 assert.deepEqual(screenCredits.credits.map(row=>[row.role,row.stage]),[['realisation','adaptation'],['distribution-artistique','adaptation']]);
 assert.ok(precedentsFor(trueBeauty).every(row=>row.id!=='true-beauty'));
 const thriller=precedentsFor({title:'Nouvelle piste',genre:'Thriller',synopsis:'Une enquête dans un immeuble isolé.'});
 assert.ok(thriller.some(row=>row.id==='concrete-utopia'));
 assert.ok(thriller.every(row=>row.genres.includes('Thriller')));
 const documented=adaptationEvidence(trueBeauty,'2026-12-03',4);
 const limited=await evaluateAdaptation('deepseek-private-sentinel-value',documented);
 assert.equal(limited.orientation,'veille');
 assert.equal(limited.technique,undefined);
 assert.match(limited.mediawanFit,/droits/);
 const uncited=adaptationEvidence(findAdaptationWork(workId,{}),'2026-12-03',4);
 forceInvalidPrecedent=true;
 const noComparison=await evaluateAdaptation('deepseek-private-sentinel-value',uncited);
 assert.equal(noComparison.orientation,'veille');
 assert.deepEqual(noComparison.comparisons,[]);
 forceInvalidPrecedent=false;

 const comic=findAdaptationWork(adaptationWorkId(catalog.find(work=>work.title==='Cursed Princess Club')),{});
 const archived=adaptationEvidence(comic,'2026-12-03',4);
 const attention=archived.series.find(row=>row.mesure.includes('consultations'));
 assert.equal(attention.semaines_observees.length,4);
 assert.ok(Number.isFinite(attention.modele.score));
 assert.equal(adaptationEvidence(comic,'2026-12-03',6).series[0].semaines_observees.length,6);
 assert.equal(adaptationEvidence(comic,'2027-01-03',4).series[0].modele,null);

 const counts=Array.from({length:28},(_,index)=>[
   new Date(Date.UTC(2026,10,1+index)).toISOString().slice(0,10),[240,120,60,30][Math.floor(index/7)]
 ]);
 const decline=adaptationEvidence({...comic,article:null},'2026-11-28',4,{
   daily:{source:'wikipedia',points:counts},
   signals:{youtube:{date:'2026-11-28',items:[{title:comic.title,value:50},{title:'Sans compteur'}]}}
 });
 assert.equal(decline.series.at(-1).modele.direction,'baisse');
 assert.ok(decline.series.at(-1).modele.score<0);
 assert.equal(decline.series.at(-1).modele.volume,3150);
 assert.deepEqual(decline.releve_youtube.videos,[{titre:comic.title,vues:50}]);
 assert.equal((await request('configure',{provider:'deepseek',remove:true})).status,200);
 const firstTag=await request('gipsy-tags',{workId,type:'Genre',label:'Comédie de campus'},memberToken);
 assert.equal(firstTag.status,200);
 const alternate=await request('gipsy-tags',{workId,type:'Genre',label:'Comedie de campus'},memberToken);
 assert.equal((await alternate.json())[workId].length,1);
 const reused=await request('gipsy-tags',{workId:unknown,type:'Genre',label:'comedie de campus'},memberToken);
 assert.equal((await reused.json())[unknown][0].label,'Comédie de campus');
 assert.deepEqual(await (await request('gipsy-tags')).json(),{});
 assert.equal((await request('gipsy-tags',{workId:'forged',type:'Genre',label:'Genre'},memberToken)).status,404);
 assert.equal((await request('gipsy-tags',{workId,type:'Genre',label:'Comédie de campus',remove:true},memberToken)).status,200);
 assert.equal((await (await request('gipsy-tags',undefined,memberToken)).json())[workId],undefined);
 assert.equal((await request('configure',{provider:'perplexity',remove:true})).status,200);
 assert.equal(credentials.size,0);
 console.log('Radar API : identité, RLS utilisateur, CORS et chiffrement des clés vérifiés.');
}finally{globalThis.fetch=nativeFetch;}
})().catch(error=>{console.error(error);process.exitCode=1});
