// API de veille : flux public Google Trends, routes privées authentifiées et données sous RLS.
import seed from '../../data/public/radar.json' with { type: 'json' };
import { DAY, date, clean, topicKey } from './model.js';
import { ProviderError,collectWikipedia,resolveWikipedia,wikiDiscovery,youtubeDiscovery,collectYouTube,searchYouTubeVideos,searchOriane,searchTwitch,searchTrendsHistory,startApifyTrends,readApifyTrends,testApify } from './collectors.js';
import {editorialEvidence,editorialFingerprint,editorialMatches,evaluateEditorial,testDeepSeek} from './editorial.js';
import {collectStoryHistories,collectWorkHistory,gipsySearch,testPerplexity} from './gipsy.js';
import {adaptationWorkId} from './gipsy-model.js';
import catalogue from '../../data/public/gipsy.json' with {type:'json'};
import {adaptationEvidence,adaptationFingerprint,adaptationWorks,canEvaluateAdaptation,evaluateAdaptation,findAdaptationWork} from './adaptation.js';
import {editorialCriteria} from './editorial-criteria.js';
import {lookupPerplexitySynopsis,lookupWikiSynopsis} from './work-synopsis.js';
import {collectWorkCredits,workCreditsKey} from './work-credits.js';
const origins=new Set(['https://wsers657.github.io','http://127.0.0.1:8765','http://127.0.0.1:8766']);
const credentialProviders=['youtube','oriane','twitch','deepseek','perplexity','searchapi','apify'];
const empty=()=>({saved:{},tags:{},tracked:{},series:{},discovery:{},journal:{}});
class RadarError extends Error {constructor(message,status=400){super(message);this.status=status;}}
const trendsURL='https://trends.google.com/trending/rss?geo=FR';
let trendsCache,trendsRequest;
async function fetchTrends() {
  if(trendsCache?.expires>Date.now())return trendsCache.xml;
  if(!trendsRequest)trendsRequest=(async()=>{
    const response=await fetch(trendsURL,{redirect:'error',signal:AbortSignal.timeout(8000)});
    if(!response.ok||!response.headers.get('Content-Type')?.includes('xml'))throw new RadarError('Le flux Google Trends est indisponible.',502);
    const xml=await response.text();
    if(xml.length>400000||!/<rss(?:\s|>)/.test(xml))throw new RadarError('Flux Google Trends inattendu.',502);
    trendsCache={xml,expires:Date.now()+600000};
    return xml;
  })().finally(()=>{trendsRequest=null;});
  return trendsRequest;
}
const env=name=>Deno.env.get(name);
const secret=()=>env('SUPABASE_SERVICE_ROLE_KEY')||JSON.parse(env('SUPABASE_SECRET_KEYS')||'{}').default;
const publicKey=()=>env('SUPABASE_ANON_KEY')||JSON.parse(env('SUPABASE_PUBLISHABLE_KEYS')||'{}').default;
async function db(path,{body,access,method}={}) {
  const key=access?publicKey():secret();
  if(!key)throw new RadarError('Configuration serveur indisponible.',503);
  let response;
  try {response=await fetch(env('SUPABASE_URL')+path,{method:method||(body===undefined?'GET':'POST'),redirect:'error',
    headers:{apikey:key,'Content-Type':'application/json',...(access?{Authorization:'Bearer '+access}:key.split('.').length===3?{Authorization:'Bearer '+key}:{})},
    body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(15000)});}
  catch {throw new RadarError('Le stockage est indisponible. Aucune sauvegarde de secours effectuée.',503);}
  const data=await response.json().catch(()=>({}));
  if(!response.ok) {
    if(data.message==='team account not found')throw new RadarError('Aucun compte membre du Radar ne correspond à cette adresse.',404);
    if(data.message==='member unavailable for promotion')throw new RadarError('Ce membre doit remplacer son mot de passe provisoire avant de devenir administrateur.',409);
    if(data.code==='PT409'||data.code==='40001'||response.status===409)throw new RadarError('La veille a changé dans un autre onglet. Rechargez avant d’enregistrer.',409);
    if([401,403].includes(response.status))throw new RadarError('Votre session ne permet pas cette opération. Reconnectez-vous.',response.status);
    if(data.message?.includes('workspace limit'))throw new RadarError('Limite de votre espace atteinte : retirez des éléments avant de continuer.',413);
    throw new RadarError('Enregistrement impossible. Les données précédentes sont conservées.',503);
  }
  return data;
}
async function identity(request) {
  const token=request.headers.get('Authorization')?.match(/^Bearer ([A-Za-z0-9_.-]{30,4096})$/)?.[1];
  if(!token)throw new RadarError('Connectez-vous pour utiliser votre espace.',401);
  const user=await db('/auth/v1/user',{access:token});
  if(!/^[a-f0-9-]{36}$/.test(user.id))throw new RadarError('Connexion non vérifiable.',401);
  return {id:user.id,access:token};
}
async function workspace(owner) {
  const rows=await db('/rest/v1/fsts_radar_workspace?'+new URLSearchParams({user_id:'eq.'+owner.id,select:'state,revision,updated_at'}),{access:owner.access});
  return rows[0]||{state:empty(),revision:0,updated_at:null};
}
async function patch(owner,section,key,value,revision=null) {
  return db('/rest/v1/rpc/fsts_radar_patch',{access:owner.access,body:{p_section:section,p_key:key,p_value:value,p_revision:revision}});
}
async function reserve(owner,kind,cost=1) {
  if(!owner)throw new RadarError('Aucune connexion partagée n’est configurée.',409);
  if(await db('/rest/v1/rpc/fsts_radar_reserve',{body:{p_owner:owner.id,p_kind:kind,p_cost:cost}})!==true)throw new RadarError('Plafond quotidien de collecte atteint pour cette source.',429);
}
async function credential(owner,provider,action='read',encrypted=null) {
  if(!credentialProviders.includes(provider))throw new RadarError('Connecteur inconnu.');
  return db('/rest/v1/rpc/fsts_radar_credentials',{body:{p_owner:owner.id,p_provider:provider,p_action:action,p_encrypted:encrypted}});
}
async function encryptionKey(owner) {
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('fsts-radar-credentials-v1|'+owner.id+'|'+secret()));
  return crypto.subtle.importKey('raw',bytes,'AES-GCM',false,['encrypt','decrypt']);
}
const encode=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes)));
const decode=value=>Uint8Array.from(atob(value),c=>c.charCodeAt(0));
async function encrypt(owner,value) {
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv},await encryptionKey(owner),new TextEncoder().encode(value));
  return encode(iv)+'.'+encode(encrypted);
}
async function readKey(scope,provider,row) {
  row??=scope&&await credential(scope,provider);
  if(!row?.encrypted)throw new RadarError('La source '+provider+' attend une configuration par l’administrateur.',409);
  try {
    const [iv,encrypted]=row.encrypted.split('.');
    return new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(iv)},await encryptionKey(scope),decode(encrypted)));
  } catch {throw new RadarError('L’administrateur doit renseigner à nouveau la clé de cette source.',409);}
}
async function providerScope() {
  const id=await db('/rest/v1/rpc/fsts_radar_admin_id',{body:{}});
  return id?{id}:null;
}
async function permissions(owner,scope) {
  if(owner.id===scope?.id)return {can_manage:true,can_delegate:true,password_pending:false};
  const team=await db('/rest/v1/rpc/fsts_radar_team_status',{body:{p_user:owner.id}});
  return {can_manage:team?.is_admin===true,can_delegate:false,password_pending:team?.password_pending===true};
}
async function requireAdmin(owner,scope) {
  if(!(await permissions(owner,scope)).can_manage)throw new RadarError('Accès réservé aux administrateurs.',403);
}
function teamMembers(owner,body={}) {
  return db('/rest/v1/rpc/fsts_radar_team_members',{body:{p_actor:owner.id,...body}});
}
async function editorialPolicy(scope,change={}) {
  if(!scope)return {priorities:'',revision:0};
  return db('/rest/v1/rpc/fsts_radar_editorial_policy',{body:{p_scope:scope.id,...change}});
}
async function manageEditorialPolicy(owner,body) {
  const scope=await providerScope();
  await requireAdmin(owner,scope);
  if(!scope)throw new RadarError('Le compte propriétaire du radar doit être configuré.',409);
  if(body&&(typeof body.priorities!=='string'||body.priorities.length>600||
    !Number.isInteger(body.revision)||body.revision<0||body.revision>=2147483647))throw new RadarError('Priorités ou révision invalides.');
  const policy=await editorialPolicy(scope,body?{p_priorities:body.priorities.trim(),p_revision:body.revision}:{});
  return {...policy,criteria:editorialCriteria};
}
async function connections(owner,scope) {
  const result=await permissions(owner,scope);
  for(const provider of credentialProviders) {
    const row=scope&&await credential(scope,provider);
    result[provider]={present:Boolean(row?.encrypted),last_success_at:row?.last_success_at||null};
  }
  return result;
}
function credentialValue(provider,input) {
  if(provider==='twitch') {
    const clientId=text(input.clientId,128),clientSecret=text(input.clientSecret,128);
    if(!/^[a-zA-Z0-9]{10,128}$/.test(clientId)||!/^[a-zA-Z0-9]{10,128}$/.test(clientSecret)||
      clientId!==input.clientId?.trim()||clientSecret!==input.clientSecret?.trim())throw new RadarError('Identifiants Twitch incomplets ou invalides.');
    return JSON.stringify({clientId,clientSecret});
  }
  if(typeof input.key!=='string'||input.key.trim().length<10||input.key.length>2000||/[\r\n]/.test(input.key))throw new RadarError('Clé invalide.');
  return input.key.trim();
}
async function probeCredential(scope,source,value) {
  if(source==='youtube'){await reserve(scope,'youtube');await youtubeDiscovery(value,date(Date.now()),1);}
  else if(source==='oriane'){await reserve(scope,'oriane');await searchOriane(value,'culture',0,1);}
  else if(source==='twitch'){await reserve(scope,'twitch');await searchTwitch(JSON.parse(value),'Fortnite');}
  else if(source==='deepseek')await testDeepSeek(value);
  else if(source==='perplexity'){await reserve(scope,'perplexity');await testPerplexity(value);}
  else if(source==='apify')await testApify(value);
  else if(source==='searchapi'){
    await reserve(scope,'searchapi');
    const result=await searchTrendsHistory(value,{terms:['webtoon'],...trendsRange(4)});
    if(!result.series.some(series=>series.points.length>1))throw new ProviderError('SearchAPI a répondu sans historique de test exploitable.');
  }
  else throw new RadarError('Connecteur inconnu.');
}
function subjectFor(state,id) {
  const subject=seed.subjects.find(s=>s.id===id)||state.tracked[id];
  if(!subject)throw new RadarError('Sujet introuvable.');return subject;
}
const text=(value,max=100)=>typeof value==='string'?value.trim().slice(0,max):'';
function validateUserPatch(data,state) {
  if(!['saved','tags','tracked','discovery'].includes(data.section)||typeof data.key!=='string'||!/^[a-zA-Z0-9_:.-]{1,100}$/.test(data.key))throw new RadarError('Modification invalide.');
  if(data.section==='discovery'&&data.value!==null)throw new RadarError('Une collecte doit provenir d’un appel de source.');
  if(data.value===null){if(data.section==='tracked'&&!state.tracked[data.key])throw new RadarError('Seul un sujet ajouté à votre compte peut être retiré du suivi.');return null;}
  if(['saved','tracked'].includes(data.section)&&(!data.value||typeof data.value!=='object'||Array.isArray(data.value)))throw new RadarError('Valeur de modification invalide.');
  if(data.section==='tracked') {
    const value=data.value;
    if(!value||value.id!==data.key||text(value.name).length<2||text(value.article,200).length<2||!value.id.startsWith('u'))throw new RadarError('Nom et page Wikipédia requis pour un sujet ajouté.');
    const prior=state.tracked[value.id];
    if(prior&&Object.values(state.series).some(s=>s.subject===value.id)&&(clean(prior.name)!==clean(value.name)||prior.article!==text(value.article,200)))throw new RadarError('Un historique existe : créez un sujet distinct pour changer de contenu ou de page.');
    return {id:value.id,name:text(value.name),article:text(value.article,200),category:text(value.category,50)||'À classer',aliases:[],added_at:prior?.added_at||new Date().toISOString(),updated_at:new Date().toISOString()};
  }
  const subject=subjectFor(state,data.key);
  if(data.section==='saved') {
    if(typeof data.value.note!=='string'||data.value.note.length>8000||!['À explorer','À surveiller','Développer un format','Étudier une acquisition','Étudier un talent','À écarter'].includes(data.value.decision))throw new RadarError('Analyse invalide.');
    const linked=Array.isArray(data.value.linked)?[...new Set(data.value.linked)].filter(id=>id!==subject.id).slice(0,10):[];
    linked.forEach(id=>subjectFor(state,id));
    return {name:subject.name,category:subject.category,note:data.value.note,decision:data.value.decision,linked,saved_at:new Date().toISOString()};
  }
  if(!Array.isArray(data.value)||data.value.length>36)throw new RadarError('Liste d’étiquettes invalide.');
  return data.value.map(tag=>{
    if(!seed.taxonomy[tag.category]?.includes(tag.value))throw new RadarError('Étiquette absente du référentiel de l’équipe.');
    const confidence=typeof tag.confidence==='number'?tag.confidence:1;
    if(confidence<0||confidence>1)throw new RadarError('Confiance d’étiquette invalide.');
    return {category:tag.category,value:tag.value,confidence,method:'human'};
  });
}
async function log(owner,source,status,detail) {
  const key='latest:'+source;
  return patch(owner,'journal',key,{source,status,detail:text(detail,300),at:new Date().toISOString()});
}
function searchTopic(input,state) {
  const query=text(input,100);
  const key=topicKey(query);
  if(key.length<2)throw new RadarError('Saisissez un sujet d’au moins deux caractères.');
  const subject=[...seed.subjects,...Object.values(state.tracked)].find(item=>[item.name,...(item.aliases||[])].some(alias=>topicKey(alias)===key));
  return subject?{query:subject.name,key:topicKey(subject.name),subject}:{query,key};
}
async function savedSearch(owner,action,args={}) {
  return db('/rest/v1/rpc/fsts_youtube_search',{body:{p_owner:owner.id,p_action:action,...args}});
}
async function runYouTubeSearch(owner,state,body,storyKey=null) {
  const {query,key}=searchTopic(body.query,state);
  const target={p_key:storyKey||key,p_query:query};
  const claim=await savedSearch(owner,'claim',{...target,p_refresh:body.refresh===true});
  if(claim.status!=='collect')return claim;
  const lease={...target,p_lease:claim.lease};
  try {
    const scope=await providerScope();
    const apiKey=await readKey(scope,'youtube');
    await reserve(scope,'youtube_search');
    const results=await searchYouTubeVideos(apiKey,query,date(Date.now()),storyKey?{days:null,worldwide:true}:undefined);
    const saved=await savedSearch(owner,'save',{...lease,p_payload:results});
    return saved;
  } catch(error) {
    await savedSearch(owner,'release',lease).catch(()=>{});
    throw error;
  }
}
function crossHistory(state) {
  return Object.values(state.discovery).filter(value=>value.source==='cross-search')
    .map(({query,collected_at})=>({query,collected_at}))
    .sort((a,b)=>b.collected_at.localeCompare(a.collected_at));
}
async function sourceResult(collect,cached={}) {
  try {return await collect();}
  catch(error) {
    const message=error instanceof RadarError||error instanceof ProviderError?error.message:'La source est momentanément indisponible.';
    return {...cached,status:'unavailable',message};
  }
}
function recentCapture(...captures) {
  return captures.filter(Boolean).sort((a,b)=>String(b.collected_at).localeCompare(String(a.collected_at)))[0]||null;
}
function orianePreview(result) {
  const records=Array.isArray(result.records)?result.records:[];
  return {...result,loaded:records.length,records:records.slice(0,12).map(record=>({...record,excerpt:text(record.excerpt,360)}))};
}
const twitchLookups=new Map();
async function lookupTwitch(query,subject,force) {
  const scope=await providerScope();
  const config=await readKey(scope,'twitch');
  const key=topicKey(query);
  const cached=twitchLookups.get(key);
  if(cached?.config===config) {
    if(cached.pending)return cached.pending;
    if(!force&&cached.expires>Date.now())return {...cached.data,status:'cached'};
  }
  const entry={config};
  if(!twitchLookups.has(key)&&twitchLookups.size>=64)twitchLookups.delete(twitchLookups.keys().next().value);
  twitchLookups.set(key,entry);
  entry.pending=(async()=>{
    await reserve(scope,'twitch');
    const aliases=[subject?.article,...(subject?.aliases||[])].filter(Boolean);
    entry.data=await searchTwitch(JSON.parse(config),query,aliases);
    entry.expires=Date.now()+600000;
    return {...entry.data,status:'collected'};
  })().catch(error=>{
    if(twitchLookups.get(key)===entry)twitchLookups.delete(key);
    throw error;
  }).finally(()=>{entry.pending=null;});
  return entry.pending;
}
async function saveCrossSearch(owner,key,snapshot) {
  // Relecture et fusion des relevés si une autre page a écrit pendant la collecte.
  for(let attempt=0;attempt<2;attempt++) {
    const latest=await workspace(owner);
    const previous=latest.state.discovery[key];
    const next={...previous,...snapshot,wikipedia:recentCapture(snapshot.wikipedia,previous?.wikipedia),oriane:recentCapture(snapshot.oriane,previous?.oriane)};
    try {return await patch(owner,'discovery',key,next,latest.revision);}
    catch(error) {if(error.status!==409||attempt===1)throw error;}
  }
}

async function updateEditorial(owner,storageKey,update) {
  for(let attempt=0;attempt<3;attempt++) {
    const current=await workspace(owner);
    const snapshot=current.state.discovery[storageKey];
    if(!snapshot)throw new RadarError('La recherche doit être enregistrée avant l’évaluation.',409);
    const decision=update(snapshot.editorial);
    if(!decision.write)return decision.result;
    try {
      await patch(owner,'discovery',storageKey,{...snapshot,editorial:decision.write},current.revision);
      return decision.result;
    } catch(error) {if(error.status!==409||attempt===2)throw error;}
  }
}

async function runEditorial(owner,scope,storageKey,query,youtube,oriane) {
  const evidence=editorialEvidence(youtube,oriane);
  if(!evidence.length)return {status:'empty',matches:[]};
  const {priorities}=await editorialPolicy(scope);
  const fingerprint=await editorialFingerprint(query,{evidence,priorities,criteria:editorialCriteria});
  const lease=crypto.randomUUID();
  const claimed=await updateEditorial(owner,storageKey,previous=>{
    if(previous?.fingerprint===fingerprint)return {result:{status:'cached',matches:editorialMatches(previous.retained,evidence)}};
    if(previous?.pending?.until>Date.now())return {result:{status:'running',matches:[]}};
    return {write:{...previous,pending:{lease,until:Date.now()+60000}},result:null};
  });
  if(claimed)return claimed;
  try {
    const key=await readKey(scope,'deepseek');
    await reserve(scope,'deepseek');
    const retained=await evaluateEditorial(key,query,evidence,priorities);
    const verdict={fingerprint,retained,evaluated_at:new Date().toISOString()};
    const saved=await updateEditorial(owner,storageKey,previous=>previous?.pending?.lease===lease?{write:verdict,result:true}:{});
    if(!saved)throw new RadarError('La recherche a changé dans un autre onglet. Relancez l’évaluation.',409);
    return {status:'evaluated',matches:editorialMatches(retained,evidence)};
  } catch(error) {
    await updateEditorial(owner,storageKey,previous=>previous?.pending?.lease===lease?{write:{...previous,pending:null}}:{}).catch(()=>{});
    throw error;
  }
}

async function runCrossSearch(owner,current,body,editorialScope,persist=true) {
  const {query,key,subject}=searchTopic(body.query,current.state);
  const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key));
  const storageKey='cross:'+Array.from(new Uint8Array(hash),byte=>byte.toString(16).padStart(2,'0')).join('');
  const stored=current.state.discovery[storageKey];
  const force=body.refresh===true;
  const wikiSeries=recentCapture(stored?.wikipedia?.series,subject&&current.state.series[subject.id+':wikipedia'],subject&&seed.series[subject.id+':wikipedia']);
  const priorWiki=wikiSeries?{series:wikiSeries,article:subject?.article||stored?.wikipedia?.article,collected_at:wikiSeries.collected_at}:stored?.wikipedia;
  const knownOriane=subject&&current.state.discovery['oriane:'+subject.id];
  const priorOriane=recentCapture(stored?.oriane,knownOriane&&orianePreview(knownOriane));
  const [wikipedia,youtube,oriane,twitch]=await Promise.all([
    sourceResult(async()=>{
      if(priorWiki&&!force)return {...priorWiki,status:priorWiki.series?'cached':'not-found'};
      const knownArticle=subject?.article||priorWiki?.article;
      await reserve(owner,'wikipedia',knownArticle?1:2);
      const article=knownArticle||await resolveWikipedia(query);
      if(!article)return {status:'not-found',collected_at:new Date().toISOString()};
      const series=await collectWikipedia({id:subject?.id||storageKey,article},wikiSeries,date(Date.now()));
      return {status:'collected',article,series,collected_at:series.collected_at};
    },priorWiki),
    sourceResult(()=>runYouTubeSearch(owner,current.state,{query,refresh:force})),
    sourceResult(async()=>{
      if(priorOriane&&!force)return {...priorOriane,status:'cached'};
      const scope=await providerScope();
      const apiKey=await readKey(scope,'oriane');
      await reserve(scope,'oriane');
      return {...orianePreview(await searchOriane(apiKey,query)),status:'collected'};
    },priorOriane),
    sourceResult(()=>lookupTwitch(query,subject,force))
  ]);
  let saved=false,saveError='';
  const wikiCapture=wikipedia.status==='unavailable'?priorWiki:wikipedia;
  const orianeCapture=oriane.status==='unavailable'?priorOriane:oriane;
  const shouldSave=stored?wikipedia.status==='collected'||(wikipedia.status==='not-found'&&force)||oriane.status==='collected':
    Boolean(wikiCapture||orianeCapture||youtube.collected_at);
  if(shouldSave&&persist)try {
    await saveCrossSearch(owner,storageKey,{source:'cross-search',query,collected_at:new Date().toISOString(),wikipedia:wikiCapture||null,oriane:orianeCapture||null});
    saved=true;
  } catch(error) {
    saveError=error instanceof RadarError?error.message:'Enregistrement indisponible.';
  }
  const editorial=editorialScope?await sourceResult(()=>runEditorial(owner,editorialScope,storageKey,query,youtube,oriane)):null;
  return {query,aliases:subject?.aliases||[],wikipedia,youtube,oriane,twitch,saved,saveError,editorial};
}

const gipsyPending=new Map();
function gipsyResult(snapshot,cached) {
  const {query,asOf,collected_at,diagnostics,signals,works}=snapshot;
  return {query,asOf,collected_at,diagnostics,signals,works,cached};
}
function exactTitle(value,title) {
  return clean(title).length>=4&&` ${clean(value)} `.includes(` ${clean(title)} `);
}
function storyMention(value,work) {
  if(!exactTitle(value,work.title))return false;
  if(String(work.author||'').split(/\s+et\s+/i).some(author=>author&&exactTitle(value,author)))return true;
  return clean(work.title).includes(' ')&&/\b(webtoon|webcomic|webroman|wattpad|royal road|tapas|roman|novel|fanfiction)\b/i.test(value);
}
async function runGipsy(owner,current,body) {
  const query=text(body.query,100);
  const keyBytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(clean(query)));
  const storageKey='gipsy:'+Array.from(new Uint8Array(keyBytes),byte=>byte.toString(16).padStart(2,'0')).join('');
  const scope=await providerScope();
  const rights=await permissions(owner,scope);
  const [perplexity,deepseek]=rights.can_manage?await Promise.all([
    readKey(scope,'perplexity').catch(()=>null),readKey(scope,'deepseek').catch(()=>null)
  ]):[null,null];
  const enriched=Boolean(perplexity&&deepseek);
  const prior=current.state.discovery[storageKey];
  if(!body.refresh&&prior?.schema===3&&prior.enriched===enriched&&Date.now()-Date.parse(prior.collected_at)<86400000)return gipsyResult(prior,true);
  const pendingKey=owner.id+':'+storageKey;
  if(!gipsyPending.has(pendingKey))gipsyPending.set(pendingKey,(async()=>{
    const asOf=date(Date.now());
    const result=await gipsySearch({query,asOf,perplexity,deepseek,prior,allowEnrichment:rights.can_manage,
      reserve:(kind,cost)=>reserve(scope,kind,cost),reserveHistory:async cost=>{
        for(let remaining=cost;remaining>0;remaining-=10)await reserve(owner,'wikipedia',Math.min(remaining,10));
      }});
    const snapshot={source:'gipsy',schema:3,query,asOf,collected_at:new Date().toISOString(),enriched,works:result.works,diagnostics:result.diagnostics,signals:[]};
    try {await patch(owner,'discovery',storageKey,snapshot);}
    catch {snapshot.diagnostics.push('Ce relevé n’a pas pu être enregistré dans votre compte.');}
    return snapshot;
  })().finally(()=>gipsyPending.delete(pendingKey)));
  return gipsyResult(await gipsyPending.get(pendingKey),false);
}
async function savedWorkTrends(scope,works) {
  return scope&&works.length?db('/rest/v1/rpc/fsts_gipsy_trends',{body:{p_scope:scope.id,p_works:works}}):{};
}

async function workArchiveKey(workId) {
  const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(workId));
  return Array.from(new Uint8Array(hash),byte=>byte.toString(16).padStart(2,'0')).join('');
}

async function workArchive(scope,workId) {
  const key=await workArchiveKey(workId);
  return (channel=null,date=null,capture=null,before=null)=>db('/rest/v1/rpc/fsts_radar_work_archive',{body:{
    p_scope:scope.id,p_key:key,p_channel:channel,p_collected:date,p_capture:capture,p_before:before
  }});
}

async function archiveCapture(archive,channel,result,provider=channel) {
  if(!['found','collected','not-found','unavailable'].includes(result.status))return result;
  const count=result.count??result.series?.points?.length??result.items?.length;
  const capture={...result,provider,count,url:result.url||result.series?.url||result.items?.[0]?.url};
  // L’historique des vues reste dans sa table soumise à la purge YouTube.
  if(channel==='youtube')capture.items=result.items?.map(({history,...video})=>video);
  try {
    await archive(channel,result.date||result.collected_at||null,capture);
    return result;
  } catch {return {...result,archiveUnavailable:true};}
}

const archiveLifetime=12*60*60*1000;
const recentCaptureAt=(entry,maxAge)=>entry?.date&&Date.now()-Date.parse(entry.date)<maxAge;
const sharedArchives=['wikipedia','youtube','oriane','twitch','trends-rss'];

async function searchWorkSynopsis(owner,scope,work,archive,prior,retry=false) {
  if(work.synopsis?.trim())return {status:'catalogue',text:work.synopsis,url:work.source};
  const previous=prior?.latest?.synopsis;
  if(previous?.text||!retry&&recentCaptureAt(previous,24*60*60*1000))return previous;
  const key=await workArchiveKey('synopsis:'+adaptationWorkId(work));
  const cache=workCache(scope||owner,key);
  const claim=await cache('claim');
  if(claim.status!=='collect')return {status:'running'};
  const lease={p_lease:claim.lease};
  const attempt=async (provider,lookup)=>{
    const capture=await sourceResult(async()=>{
      const record=await lookup();
      return record?{status:'found',...record}:{status:'not-found'};
    });
    return archiveCapture(archive,'synopsis',capture,provider);
  };
  try {
    const current=(await archive()).latest?.synopsis;
    if(current?.text||!retry&&recentCaptureAt(current,24*60*60*1000))return current;
    await reserve(owner,'wikipedia',work.article?1:2);
    const wiki=await attempt('wikipedia',()=>lookupWikiSynopsis(work));
    if(wiki.text)return wiki;
    const configured=scope&&await credential(scope,'perplexity');
    if(!configured?.encrypted)return wiki;
    const token=await readKey(scope,'perplexity',configured);
    await reserve(scope,'perplexity');
    return await attempt('perplexity',()=>lookupPerplexitySynopsis(token,work));
  } finally {await cache('release',lease).catch(()=>{});}
}

async function readWorkRecord(owner,current,body) {
  const work=findAdaptationWork(text(body.workId,500),current.state.discovery);
  if(!work)throw new RadarError('Œuvre introuvable.',404);
  const workId=adaptationWorkId(work),scope=await providerScope();
  const archive=await workArchive(scope||owner,workId);
  const privateArchive=await workArchive(owner,'private:'+workId);
  if(body.entry!==undefined) {
    const channel=body.entry?.channel,at=body.entry?.date;
    if(!['synopsis',...sharedArchives,'trends','credits','deepseek'].includes(channel)||
      typeof at!=='string'||!Number.isFinite(Date.parse(at)))throw new RadarError('Relevé de fiche invalide.');
    const saved=await (channel==='deepseek'?privateArchive:archive)(channel,at);
    if(!saved)throw new RadarError('Ce relevé n’est plus disponible.',404);
    return saved;
  }
  const before=body.before??null;
  if(before!==null&&(typeof before!=='string'||!Number.isFinite(Date.parse(before))))throw new RadarError('Date de pagination invalide.');
  const [shared,personal]=await Promise.all([archive(null,null,null,before),privateArchive(null,null,null,before)]);
  let synopsis=work.synopsis?.trim()?{status:'catalogue',text:work.synopsis,url:work.source}:shared.latest?.synopsis;
  if(body.collect!==false&&!synopsis?.text) {
    synopsis=await searchWorkSynopsis(owner,scope,work,archive,shared,body.retry===true);
    if(!synopsis?.archiveUnavailable) {
      const currentArchive=await archive();
      shared.latest=currentArchive.latest;
      shared.journal=currentArchive.journal;
    }
  }
  const opinions=Object.entries(current.state.discovery['gipsy-adaptations']?.entries||{}).flatMap(([key,value])=>{
    let parsed;
    try {parsed=JSON.parse(key);}catch {return [];}
    return Array.isArray(parsed)&&parsed[0]===workId?[{...value.opinion,weeks:parsed[1],saved:true}]:[];
  });
  const combined=[...shared.journal,...personal.journal].sort((a,b)=>b.date.localeCompare(a.date));
  const journal=combined.slice(0,30);
  return {synopsis:synopsis?.text?{...synopsis,date:shared.latest?.synopsis?.date||synopsis.date}:synopsis,
    opinions,journal,next:combined.length>journal.length?journal.at(-1).date:null};
}

async function workYouTube(owner,current,work,workId,refresh,scope) {
  const workKey=await workArchiveKey(workId);
  const result=await runYouTubeSearch(owner,current.state,{query:work.title,refresh},'story:'+workKey);
  if(result.status==='running')return {status:'running'};
  const videos=result.data?.evidence||[];
  const items=videos.filter(video=>storyMention([video.title,video.description].filter(Boolean).join(' '),work)).slice(0,8)
    .map(video=>({title:video.title,url:video.url,value:Number.isFinite(video.views)?video.views:null,
      publishedAt:video.published_at,videoId:video.url?.match(/^https:\/\/www\.youtube\.com\/watch\?v=([a-zA-Z0-9_-]{11})$/)?.[1]}))
    .filter(video=>video.videoId);
  return attachVideoHistory(scope,workKey,{status:items.length?'found':'not-found',
    date:result.collected_at,candidates:videos.length,from:result.data?.published_after,items});
}

async function attachVideoHistory(scope,workKey,result) {
  let histories={};
  if(scope&&result.items?.length&&result.date) {
    histories=await db('/rest/v1/rpc/fsts_gipsy_video_views',{body:{p_scope:scope.id,p_work:workKey,
      p_videos:result.items.map(item=>({video_id:item.videoId,views:item.value})),p_observed:result.date}}).catch(()=>null);
  }
  return {...result,historyAvailable:histories!==null,items:result.items.map(item=>({...item,history:histories?.[item.videoId]||[]}))};
}

const workLookups=new Map();
async function workSignals(owner,current,body) {
  const work=findAdaptationWork(text(body.workId,350),current.state.discovery);
  if(!work)throw new RadarError('Œuvre introuvable.',404);
  const scope=await providerScope();
  const key=owner.id+':'+body.workId, asOf=date(Date.now()), refresh=body.refresh===true;
  const previous=workLookups.get(key);
  if(previous?.pending)return previous.pending;
  if(!refresh&&previous?.expires>Date.now())return {...previous.value,cached:true};
  const medium=/webtoon/i.test(work.format)?'webtoon':/webcomic/i.test(work.format)?'webcomic':
    /webroman/i.test(work.format)?'web novel':/wattpad/i.test(work.format)?'Wattpad':work.author;
  const query=(work.title+' '+medium).slice(0,100);
  if(workLookups.size>=128&&!workLookups.has(key)) {
    const oldest=[...workLookups].find(([,entry])=>!entry.pending);
    if(oldest)workLookups.delete(oldest[0]);
  }
  const lookup={};
  workLookups.set(key,lookup);
  lookup.pending=(async()=>{
    const archive=await workArchive(scope||owner,adaptationWorkId(work));
    const {latest}=await archive();
    const get=(channel,collect)=>{
      const cached=latest[channel];
      if(!refresh&&recentCaptureAt(cached,archiveLifetime)&&['found','collected','not-found'].includes(cached.status)) {
        return channel==='youtube'?workArchiveKey(adaptationWorkId(work)).then(key=>attachVideoHistory(scope,key,cached)):cached;
      }
      return sourceResult(async()=>{
        try {return await archiveCapture(archive,channel,await collect());}
        catch(error) {
          if(error instanceof ProviderError)await archiveCapture(archive,channel,{status:'unavailable'});
          throw error;
        }
      },cached);
    };
    const [wikipedia,youtube,oriane,twitch,trends]=await Promise.all([
      get('wikipedia',async()=>{
        if(work.article&&!refresh&&body.hasArchive===true)return {status:'archive',article:work.article};
        await reserve(owner,'wikipedia',work.article?1:2);
        return collectWorkHistory(work,asOf);
      }),
      get('youtube',()=>workYouTube(owner,current,work,body.workId,refresh,scope)),
      get('oriane',async()=>{
        const apiKey=await readKey(scope,'oriane');
        await reserve(scope,'oriane');
        const result=await searchOriane(apiKey,query);
        const items=(result.records||[]).filter(record=>storyMention(record.excerpt,work)).slice(0,4)
          .map(record=>({title:text(record.excerpt,150),url:record.url}));
        return {status:items.length?'found':'not-found',items,date:result.collected_at};
      }),
      get('twitch',async()=>{
        const result=await lookupTwitch(query,null,refresh);
        const items=(result.streams||[]).filter(stream=>storyMention(stream.title,work)).slice(0,4)
          .map(stream=>({title:stream.title,url:stream.url,value:stream.viewers}));
        return {status:items.length?'found':'not-found',items,date:result.collected_at};
      }),
      get('trends-rss',async()=>{
        const rss=await fetchTrends();
        const match=[...rss.matchAll(/<item(?:\s[^>]*)?>[\s\S]*?<title>([^<]+)<\/title>/gi)].map(item=>item[1])
          .find(title=>exactTitle(title,work.title)&&clean(work.title).includes(' '));
        return {status:match?'found':'not-found',items:match?[{title:match,url:'https://trends.google.com/trending?geo=FR'}]:[]};
      })
    ]);
    lookup.value={asOf,wikipedia,youtube,oriane,twitch,trends};
    lookup.expires=Date.now()+(youtube.status==='running'?2000:wikipedia.status==='unavailable'?60000:43200000);
    return lookup.value;
  })().finally(()=>{lookup.pending=null;});
  return lookup.pending;
}

function trendsRange(weeks,completeWeeks) {
  const end=Date.now()-DAY;
  const last=completeWeeks?end-((new Date(end).getUTCDay()+1)%7)*DAY:end;
  return {start:date(last-(weeks*7-1)*DAY),end:date(last)};
}
async function trendsHistory(current,body) {
  let title,workId;
  if(body.workId!==undefined) {
    const work=findAdaptationWork(text(body.workId,350),current.state.discovery);
    if(!work)throw new RadarError('Œuvre introuvable.',404);
    workId=adaptationWorkId(work);
    const name=work.title.replaceAll(',',' ').trim();
    title=name.includes(' ')?name:'"'+name+'" '+work.author;
  } else {
    title=searchTopic(body.query,current.state).query;
  }
  title=text(title.replaceAll(',',' '),100);
  const {weeks,geo='',property=''}=body;
  if(![4,6,8,12,24].includes(weeks)||!['','FR','US'].includes(geo)||!['','youtube'].includes(property))throw new RadarError('Période, zone ou type de recherche invalide.');
  const scope=await providerScope();
  if(!scope)return {status:'not-configured'};
  const apify=await credential(scope,'apify');
  const provider=apify?.encrypted?'apify':'searchapi';
  const config=provider==='apify'?apify:await credential(scope,'searchapi');
  if(!config?.encrypted)return {status:'not-configured'};
  const key=await readKey(scope,provider,config);
  const compare=text(body.compare,80).replace(/[\r\n,]+/g,' ').replace(/\s+/g,' ').trim();
  const terms=[title];
  if(compare&&clean(compare)!==clean(title))terms.push(compare);
  const criteria=[terms,weeks,geo,property];
  if(provider==='apify')criteria.push(provider);
  if(workId)criteria.push('work-weeks',workId);
  const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(criteria)));
  const cacheKey=Array.from(new Uint8Array(hash),byte=>byte.toString(16).padStart(2,'0')).join('');
  const cache=(action,body={})=>db('/rest/v1/rpc/fsts_trends_history_cache',{body:{p_scope:scope.id,p_action:action,p_key:cacheKey,...body}});
  const claim=await cache('claim',{p_refresh:body.refresh===true});
  if(!['collect','poll'].includes(claim.status))return claim;
  const lease={p_lease:claim.lease};
  const options={terms,...trendsRange(weeks,Boolean(workId)),geo,property};
  const save=async data=>{
    const report=await cache('save',{...lease,p_payload:{...data,provider,...(workId&&terms.length===1?{work_id:workId}:{})}});
    if(workId&&report.status==='collected') {
      const archive=await workArchive(scope,workId);
      const event=await archiveCapture(archive,'trends',{status:'collected',date:report.collected_at,
        count:data.series?.reduce((total,series)=>total+series.points.length,0),url:'https://trends.google.com/trends/',
        series:data.series,start:data.start,end:data.end,geo:data.geo,property:data.property},provider);
      if(event.archiveUnavailable)return {...report,archiveUnavailable:true};
    }
    return report;
  };
  let recordedLaunch=false,terminalFailure=false;
  try {
    if(provider==='apify'&&claim.status==='collect') {
      await reserve(scope,provider);
      const run=await startApifyTrends(key,options);
      recordedLaunch=true;
      return await cache('record-run',{...lease,p_payload:run});
    }
    if(provider==='apify') {
      const result=await readApifyTrends(key,claim.run,options);
      if(result.status==='running') {
        await cache('release',lease);
        return {status:'running',data:claim.data,collected_at:claim.collected_at};
      }
      if(result.status==='failed') {
        terminalFailure=true;
        throw new ProviderError('L’Actor Apify n’a pas terminé cette collecte. Réessayez depuis la fiche.');
      }
      return await save(result.data);
    }
    await reserve(scope,provider);
    const data=await searchTrendsHistory(key,options);
    return await save(data);
  } catch(error) {
    if(!recordedLaunch)await cache(terminalFailure?'finish-failed':'release',lease).catch(()=>{});
    if(workId&&error instanceof ProviderError) {
      const archive=await workArchive(scope,workId);
      await archiveCapture(archive,'trends',{status:'unavailable'},provider);
    }
    if(claim.data)return {status:'stale',data:claim.data,collected_at:claim.collected_at,message:error instanceof RadarError||error instanceof ProviderError?error.message:'Actualisation indisponible.'};
    throw error;
  }
}
const dailyArticles=[...new Set(catalogue.map(work=>work.article).filter(Boolean))].sort();
async function collectDaily(request) {
  const token=request.headers.get('X-Collection-Token')||'';
  if(!/^[a-f0-9]{64}$/.test(token)||!await db('/rest/v1/rpc/fsts_gipsy_daily_authorized',{body:{p_token:token}}))throw new RadarError('Collecte non autorisée.',403);
  const rawBatch=new URL(request.url).searchParams.get('batch');
  const batch=rawBatch===null?NaN:Number(rawBatch);
  if(!Number.isInteger(batch)||batch<0||batch>=10)throw new RadarError('Lot de collecte invalide.');
  const asOf=date(Date.now());
  const works=dailyArticles.filter((_,index)=>index%10===batch).map(article=>({article}));
  const observed=await collectStoryHistories(works,asOf,null,true,21);
  const records=observed.filter(work=>work.series?.points.length)
    .map(({article,series:{points,url}})=>({article,points,url}));
  if(works.length&&!records.length)throw new RadarError('Aucun relevé Wikimedia reçu.',502);
  if(records.length)await db('/rest/v1/rpc/fsts_gipsy_daily_save',{body:{p_rows:records}});
  return {asOf,received:records.length,expected:works.length};
}
const adaptationCache='gipsy-adaptations';
const adaptationPending=new Map();

async function saveAdaptation(owner,workId,fingerprint,opinion) {
  for(let attempt=0;attempt<3;attempt++) {
    const current=await workspace(owner);
    const entries=current.state.discovery[adaptationCache]?.entries||{};
    const retained=Object.entries(entries).filter(([id])=>id!==workId)
      .sort(([,a],[,b])=>b.opinion.date.localeCompare(a.opinion.date)).slice(0,39);
    retained.push([workId,{fingerprint,opinion}]);
    try {
      await patch(owner,'discovery',adaptationCache,{source:adaptationCache,entries:Object.fromEntries(retained)},current.revision);
      return true;
    } catch(error) {
      if(error.status!==409)throw error;
    }
  }
  return false;
}

function workCache(scope,key) {
  return (action,body={})=>db('/rest/v1/rpc/fsts_radar_work_credits',{body:{p_scope:scope.id,p_action:action,p_key:key,...body}});
}
async function creditsCache(scope,work) {
  return workCache(scope,await workCreditsKey(work));
}

async function runWorkCredits(current,body) {
  if(typeof body.workId!=='string'||body.workId.length>500)throw new RadarError('Œuvre invalide.');
  const work=findAdaptationWork(body.workId,current.state.discovery);
  if(!work)throw new RadarError('Œuvre introuvable dans le radar.',404);
  const scope=await providerScope();
  if(!scope)return {status:'not-configured'};
  const cached=await creditsCache(scope,work);
  const claim=await cached('claim');
  if(claim.status!=='collect')return claim;
  const lease={p_lease:claim.lease};
  try {
    const credentialRow=await credential(scope,'perplexity');
    if(!credentialRow?.encrypted) {
      await cached('release',lease);
      return {...claim,lease:undefined,status:claim.data?'stale':'not-configured'};
    }
    const key=await readKey(scope,'perplexity',credentialRow);
    await reserve(scope,'perplexity');
    const data=await collectWorkCredits(key,work);
    const report=await cached('save',{...lease,p_payload:data});
    if(report.status==='collected') {
      const archive=await workArchive(scope,adaptationWorkId(work));
      const event=await archiveCapture(archive,'credits',{status:data.credits.length?'found':'not-found',date:report.collected_at,
        count:data.credits.length,url:data.credits[0]?.url,credits:data.credits,sources:data.sources},'perplexity');
      if(event.archiveUnavailable)return {...report,archiveUnavailable:true};
    }
    return report;
  } catch(error) {
    await cached('release',lease).catch(()=>{});
    if(error instanceof ProviderError) {
      const archive=await workArchive(scope,adaptationWorkId(work));
      await archiveCapture(archive,'credits',{status:'unavailable'},'perplexity');
    }
    if(claim.data)return {status:'stale',data:claim.data,collected_at:claim.collected_at};
    throw error;
  }
}

async function runAdaptation(owner,current,body) {
  if(typeof body.workId!=='string'||body.workId.length>500)throw new RadarError('Œuvre invalide.');
  const work=findAdaptationWork(body.workId,current.state.discovery);
  if(!work)throw new RadarError('Œuvre introuvable dans le radar.',404);
  const weeks=body.weeks===undefined?4:body.weeks;
  if(![4,6,8,12,24].includes(weeks))throw new RadarError('Période d’analyse invalide.');
  const scope=await providerScope();
  const archive=await workArchive(scope||owner,adaptationWorkId(work));
  const stored=await archive();
  const sourceResults=Object.fromEntries(sharedArchives.filter(channel=>stored.latest[channel]).map(channel=>[channel,stored.latest[channel]]));
  const signals={...sourceResults,...workLookups.get(owner.id+':'+body.workId)?.value};
  const article=work.article||signals.wikipedia?.article;
  const path=new URLSearchParams({select:'points,url',article:'eq.'+article});
  const [daily,policy,credits,trends,synopsis]=await Promise.all([
    article?db('/rest/v1/fsts_gipsy_daily?'+path).catch(()=>[]):[],
    editorialPolicy(scope),
    scope?(await creditsCache(scope,work))('read'):null,
    savedWorkTrends(scope,[body.workId]),
    searchWorkSynopsis(owner,scope,work,archive,stored)
  ]);
  if(!work.synopsis&&synopsis.status==='running')throw new RadarError('La recherche du synopsis est en cours. Réessayez dans quelques instants.',409);
  const evidence=adaptationEvidence(work,date(Date.now()),weeks,{
    signals,daily:daily[0]?{...daily[0],source:'wikipedia'}:null,policy,credits:credits?.data,trends:trends[body.workId],synopsis
  });
  const fingerprint=await adaptationFingerprint(evidence);
  const cacheId=JSON.stringify([body.workId,weeks]);
  const previous=current.state.discovery[adaptationCache]?.entries?.[cacheId];
  if(previous?.fingerprint===fingerprint)return {...previous.opinion,saved:true};
  const pendingKey=owner.id+':'+fingerprint;
  if(!adaptationPending.has(pendingKey))adaptationPending.set(pendingKey,(async()=>{
    let key=null;
    if(canEvaluateAdaptation(evidence)) {
      key=await readKey(scope,'deepseek');
      await reserve(scope,'deepseek');
    }
    const personal=await workArchive(owner,'private:'+adaptationWorkId(work));
    let opinion;
    try {opinion={...await evaluateAdaptation(key,evidence),date:new Date().toISOString()};}
    catch(error) {
      if(key)await archiveCapture(personal,'deepseek',{status:'unavailable'});
      throw error;
    }
    const saved=opinion.evaluated&&await saveAdaptation(owner,cacheId,fingerprint,opinion).catch(()=>false);
    const entry=opinion.evaluated&&await archiveCapture(personal,'deepseek',{status:'collected',date:opinion.date,
      orientation:opinion.orientation,verdict:opinion.verdict,genre:opinion.genre,format:opinion.format,caveat:opinion.caveat});
    return {...opinion,saved,...(entry?.archiveUnavailable?{archiveUnavailable:true}:{})};
  })().finally(()=>adaptationPending.delete(pendingKey)));
  return await adaptationPending.get(pendingKey);
}

const fictionTagsKey='gipsy-tags';
const fictionTagTypes=new Set(['Genre','Sous-genre','Thème']);

async function updateFictionTags(owner,body) {
  const title=text(body.label,55),normalized=clean(title),type=body.type;
  if(typeof body.workId!=='string'||body.workId.length>500||!fictionTagTypes.has(type)||!normalized||body.label.trim()!==title) {
    throw new RadarError('Étiquette ou œuvre invalide.');
  }
  for(let attempt=0;attempt<3;attempt++) {
    const current=await workspace(owner);
    if(!findAdaptationWork(body.workId,current.state.discovery))throw new RadarError('Œuvre introuvable dans le radar.',404);
    const entries=current.state.discovery[fictionTagsKey]?.entries||{};
    const tags=entries[body.workId]||[];
    const same=tag=>tag.type===type&&clean(tag.label)===normalized;
    const canonical=Object.values(entries).flat().find(same);
    const updated=body.remove===true?tags.filter(tag=>!same(tag)):tags.some(same)?tags:[...tags,{type,label:canonical?.label||title}];
    if(updated.length>15||(Object.keys(entries).length>=100&&!entries[body.workId]&&updated.length)) {
      throw new RadarError('Limite d’étiquettes atteinte.',413);
    }
    const next={...entries};
    if(updated.length)next[body.workId]=updated;
    else delete next[body.workId];
    try {
      await patch(owner,'discovery',fictionTagsKey,{source:fictionTagsKey,entries:next},current.revision);
      return next;
    } catch (error) {
      if(error.status!==409||attempt===2)throw error;
    }
  }
}

export async function handle(request) {
  const origin=request.headers.get('Origin');
  const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',Vary:'Origin'};
  const respond=(data,status=200)=>new Response(JSON.stringify(data),{status,headers});
  const endpoint=new URL(request.url).pathname.split('/').at(-1);
  if(request.method==='POST'&&endpoint==='gipsy-collect'&&!origin) {
    try {return respond(await collectDaily(request));}
    catch(error) {return respond({error:error instanceof RadarError?error.message:'Collecte indisponible.'},error.status||500);}
  }
  if(!origins.has(origin))return respond({error:'Origine non autorisée.'},403);
  Object.assign(headers,{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'GET,POST,OPTIONS','Access-Control-Allow-Headers':'authorization,content-type','Access-Control-Max-Age':'600'});
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
  let owner,source;
  try {
    const action=endpoint;
    if(request.method==='GET'&&action==='gipsy-daily') {
      const rows=await db('/rest/v1/fsts_gipsy_daily?select=article,points,url,updated_at&order=article');
      headers['Cache-Control']='public, max-age=900';
      return respond(rows);
    }
    if(request.method==='GET'&&action==='google-trends') {
      const xml=await fetchTrends();
      return new Response(xml,{headers:{...headers,'Content-Type':'application/rss+xml; charset=utf-8'}});
    }
    owner=await identity(request);
    if(request.method==='GET'&&action==='workspace')return respond(await workspace(owner));
    if(request.method==='GET'&&action==='editorial-policy')return respond(await manageEditorialPolicy(owner));
    if(request.method==='GET'&&action==='connections')return respond(await connections(owner,await providerScope()));
    if(request.method==='GET'&&action==='team-members')return respond(await teamMembers(owner));
    if(request.method==='GET'&&action==='youtube-searches')return respond(await savedSearch(owner,'history'));
    if(request.method==='GET'&&action==='cross-searches')return respond(crossHistory((await workspace(owner)).state));
    if(request.method==='GET'&&action==='gipsy-trends') {
      const current=await workspace(owner);
      return respond(await savedWorkTrends(await providerScope(),adaptationWorks(current.state.discovery).map(adaptationWorkId)));
    }
    if(request.method==='GET'&&action==='gipsy-tags')return respond((await workspace(owner)).state.discovery[fictionTagsKey]?.entries||{});
    if(request.method==='GET'&&action==='gipsy-history')return respond(Object.values((await workspace(owner)).state.discovery)
      .filter(record=>record.source==='gipsy').map(({query,collected_at})=>({query,collected_at}))
      .sort((a,b)=>b.collected_at.localeCompare(a.collected_at)));
    if(request.method!=='POST'||!['patch','configure','test','refresh','oriane','youtube-search','cross-search','team-members','gipsy','gipsy-signals','gipsy-youtube','trends-history','gipsy-adaptation','gipsy-record','gipsy-credits','gipsy-tags','editorial-policy'].includes(action))return respond({error:'Route introuvable.'},404);
    if(!request.headers.get('Content-Type')?.startsWith('application/json'))throw new RadarError('Corps JSON requis.');
    if(Number(request.headers.get('Content-Length'))>1200000)throw new RadarError('Requête trop volumineuse.',413);
    const raw=await request.text();
    if(new TextEncoder().encode(raw).length>1200000)throw new RadarError('Requête trop volumineuse.',413);
    let body;try {body=JSON.parse(raw);}catch {throw new RadarError('JSON invalide.');}
    if(!body||typeof body!=='object'||Array.isArray(body))throw new RadarError('Objet JSON requis.');
    if(action==='team-members') {
      if(typeof body.email==='string') {
        const email=body.email.trim().toLowerCase();
        if(email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw new RadarError('Renseignez une adresse e-mail valide.');
        return respond(await db('/rest/v1/rpc/fsts_radar_team_add',{body:{p_actor:owner.id,p_email:email}}));
      }
      if(typeof body.memberId!=='string'||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(body.memberId)||typeof body.isAdmin!=='boolean')throw new RadarError('Membre ou rôle invalide.');
      return respond(await teamMembers(owner,{p_member:body.memberId,p_is_admin:body.isAdmin}));
    }
    if(action==='configure') {
      const scope=await providerScope();
      await requireAdmin(owner,scope);
      if(!credentialProviders.includes(body.provider))throw new RadarError('Connecteur inconnu.');
      if(body.remove===true)await credential(scope,body.provider,'remove');
      else await credential(scope,body.provider,'save',await encrypt(scope,credentialValue(body.provider,body)));
      return respond(await connections(owner,scope));
    }
    if(action==='test') {
      const scope=await providerScope();
      await requireAdmin(owner,scope);
      source=body.provider;
      await probeCredential(scope,source,await readKey(scope,source));
      await credential(scope,source,'success');
      await log(owner,source,'ok','Accès vérifié par une réponse réelle.');
      return respond(await connections(owner,scope));
    }
    if(action==='editorial-policy')return respond(await manageEditorialPolicy(owner,body));
    if(action==='gipsy-tags')return respond(await updateFictionTags(owner,body));
    const current=await workspace(owner);
    if(action==='gipsy')return respond(await runGipsy(owner,current,body));
    if(action==='trends-history')return respond(await trendsHistory(current,body));
    if(action==='gipsy-signals')return respond(await workSignals(owner,current,body));
    if(action==='gipsy-record')return respond(await readWorkRecord(owner,current,body));
    if(action==='gipsy-youtube') {
      const work=findAdaptationWork(text(body.workId,350),current.state.discovery);
      if(!work)throw new RadarError('Œuvre introuvable dans le radar.',404);
      const scope=await providerScope(),workId=adaptationWorkId(work);
      const archive=await workArchive(scope||owner,workId);
      const youtube=await archiveCapture(archive,'youtube',await workYouTube(owner,current,work,workId,true,scope));
      const cached=workLookups.get(owner.id+':'+body.workId);
      if(cached?.value)cached.value.youtube=youtube;
      return respond(youtube);
    }
    if(action==='gipsy-credits')return respond(await runWorkCredits(current,body));
    if(action==='gipsy-adaptation')return respond(await runAdaptation(owner,current,body));
    if(action==='youtube-search')return respond(await runYouTubeSearch(owner,current.state,body));
    if(action==='cross-search') {
      const scope=body.evaluate===true?await providerScope():null;
      if(body.evaluate===true)await requireAdmin(owner,scope);
      return respond(await runCrossSearch(owner,current,body,scope));
    }
    if(action==='patch') {
      if(!Number.isInteger(body.revision)||body.revision<0)throw new RadarError('Révision de veille requise.');
      const value=validateUserPatch(body,current.state);
      return respond(await patch(owner,body.section,body.key,value,body.revision));
    }
    if(action==='refresh') {
      source=body.source;
      const today=date(Date.now());
      if(!['wikipedia','youtube'].includes(source))throw new RadarError('Source non collectable.');
      const scope=source==='youtube'?await providerScope():owner;
      const keyForSource=source==='youtube'?await readKey(scope,source):null;
      if(body.discovery===true) {
        await reserve(scope,source,4);
        const result=source==='wikipedia'?await wikiDiscovery(today):await youtubeDiscovery(keyForSource,today);
        await patch(owner,'discovery',source+':'+today,result);
        if(source==='youtube')await credential(scope,source,'success');
        await log(owner,source,result.partial?'partiel':'ok',`${result.pages.length} pages et ${result.videos.length} vidéos conservées.`);
      } else {
        const subject=subjectFor(current.state,body.subject),key=subject.id+':'+source;
        const prior=current.state.series[key]||seed.series[key];
        if(source==='youtube'&&current.state.series[key]?.points?.at(-1)?.[0]===today)return respond({...current,already_current:true});
        await reserve(scope,source==='youtube'?'youtube_search':'wikipedia');
        const result=source==='wikipedia'?await collectWikipedia(subject,prior,today):await collectYouTube(keyForSource,subject,prior,today);
        await patch(owner,'series',key,result);
        if(source==='youtube')await credential(scope,source,'success');
        await log(owner,source,result.partial?'partiel':'ok',`${subject.name} : ${result.points.length} dates conservées.`);
      }
      return respond(await workspace(owner));
    }
    if(action==='oriane') {
      source='oriane';const subject=subjectFor(current.state,body.subject);
      const offset=body.offset??0;
      if(!Number.isInteger(offset)||offset<0||offset>=300)throw new RadarError('Page invalide.');
      const scope=await providerScope();
      const apiKey=await readKey(scope,source);
      await reserve(scope,'oriane');
      const result=await searchOriane(apiKey,subject.name,offset);
      const key='oriane:'+subject.id,prior=current.state.discovery[key];
      const records=offset&&prior?.records?new Map(prior.records.map(r=>[r.url,r])):new Map();
      result.records.forEach(r=>records.set(r.url,r));
      const saved={...result,source:'oriane',subject:subject.id,records:[...records.values()].slice(0,300)};
      await patch(owner,'discovery',key,saved);await credential(scope,'oriane','success');
      await log(owner,'oriane','ok',`${saved.records.length} publications conservées ; ${saved.total_announced??'total inconnu'} annoncé.`);
      return respond(await workspace(owner));
    }
  } catch(error) {
    const status=error instanceof RadarError||error instanceof ProviderError?error.status:503;
    const message=error instanceof RadarError||error instanceof ProviderError?error.message:'Le service est indisponible. Aucune donnée fictive ajoutée.';
    let latest;
    if(owner&&source)try{latest=await log(owner,source,'erreur',message);}catch {/* Ne pas masquer l'erreur initiale. */}
    return respond({error:message,...(latest?{workspace:latest}:{})},status);
  }
}
Deno.serve(handle);
