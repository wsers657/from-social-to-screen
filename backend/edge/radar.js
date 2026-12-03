// API de veille : identité vérifiée à chaque appel, données utilisateur sous RLS, secrets chiffrés.
import seed from '../../data/public/radar.json' with { type: 'json' };
import { date, clean } from './model.js';
import { trendsCSV } from './csv.js';
import { ProviderError,collectWikipedia,wikiDiscovery,youtubeDiscovery,collectYouTube,searchOriane } from './collectors.js';
const origins=new Set(['https://wsers657.github.io','http://127.0.0.1:8765','http://127.0.0.1:8766']);
const empty=()=>({saved:{},tags:{},tracked:{},series:{},discovery:{},journal:{}});
class RadarError extends Error {constructor(message,status=400){super(message);this.status=status;}}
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
  if(await db('/rest/v1/rpc/fsts_radar_reserve',{body:{p_owner:owner.id,p_kind:kind,p_cost:cost}})!==true)throw new RadarError('Plafond quotidien de collecte atteint pour cette source.',429);
}
async function credential(owner,provider,action='read',encrypted=null) {
  if(!['youtube','oriane'].includes(provider))throw new RadarError('Connecteur inconnu.');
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
async function readKey(owner,provider) {
  const row=await credential(owner,provider);
  if(!row?.encrypted)throw new RadarError('Ajoutez la clé '+provider+' dans Connexions avant cet appel.',409);
  try {
    const [iv,encrypted]=row.encrypted.split('.');
    return new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(iv)},await encryptionKey(owner),decode(encrypted)));
  } catch {throw new RadarError('La clé doit être renseignée à nouveau dans Connexions.',409);}
}
async function connections(owner) {
  const result={};
  for(const provider of ['youtube','oriane']) {
    const row=await credential(owner,provider);
    result[provider]={present:Boolean(row?.encrypted),last_success_at:row?.last_success_at||null};
  }
  return result;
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
export async function handle(request) {
  const origin=request.headers.get('Origin');
  const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',Vary:'Origin'};
  const respond=(data,status=200)=>new Response(JSON.stringify(data),{status,headers});
  if(!origins.has(origin))return respond({error:'Origine non autorisée.'},403);
  Object.assign(headers,{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'GET,POST,OPTIONS','Access-Control-Allow-Headers':'authorization,content-type','Access-Control-Max-Age':'600'});
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
  let owner,source;
  try {
    owner=await identity(request);
    const action=new URL(request.url).pathname.split('/').at(-1);
    if(request.method==='GET'&&action==='workspace')return respond(await workspace(owner));
    if(request.method==='GET'&&action==='connections')return respond(await connections(owner));
    if(request.method!=='POST'||!['patch','configure','test','refresh','import-trends','oriane'].includes(action))return respond({error:'Route introuvable.'},404);
    if(!request.headers.get('Content-Type')?.startsWith('application/json'))throw new RadarError('Corps JSON requis.');
    if(Number(request.headers.get('Content-Length'))>1200000)throw new RadarError('Fichier trop volumineux.',413);
    const raw=await request.text();
    if(new TextEncoder().encode(raw).length>1200000)throw new RadarError('Fichier trop volumineux.',413);
    let body;try {body=JSON.parse(raw);}catch {throw new RadarError('JSON invalide.');}
    if(!body||typeof body!=='object'||Array.isArray(body))throw new RadarError('Objet JSON requis.');
    if(action==='configure') {
      if(!['youtube','oriane'].includes(body.provider))throw new RadarError('Connecteur inconnu.');
      if(body.remove===true)await credential(owner,body.provider,'remove');
      else {
        if(typeof body.key!=='string'||body.key.trim().length<10||body.key.length>2000||/[\r\n]/.test(body.key))throw new RadarError('Clé invalide.');
        await credential(owner,body.provider,'save',await encrypt(owner,body.key.trim()));
      }
      return respond(await connections(owner));
    }
    if(action==='test') {
      source=body.provider;
      if(source==='youtube'){await reserve(owner,'youtube');await youtubeDiscovery(await readKey(owner,source),date(Date.now()),1);}
      else if(source==='oriane'){await reserve(owner,'oriane');await searchOriane(await readKey(owner,source),'culture',0,1);}
      else throw new RadarError('Connecteur inconnu.');
      await credential(owner,source,'success');
      await log(owner,source,'ok','Accès vérifié par une réponse réelle.');
      return respond(await connections(owner));
    }
    const current=await workspace(owner);
    if(action==='patch') {
      if(!Number.isInteger(body.revision)||body.revision<0)throw new RadarError('Révision de veille requise.');
      const value=validateUserPatch(body,current.state);
      return respond(await patch(owner,body.section,body.key,value,body.revision));
    }
    if(action==='refresh') {
      source=body.source;
      const today=date(Date.now());
      if(!['wikipedia','youtube'].includes(source))throw new RadarError('Source non collectable.');
      if(body.discovery===true) {
        await reserve(owner,source,4);
        const result=source==='wikipedia'?await wikiDiscovery(today):await youtubeDiscovery(await readKey(owner,source),today);
        await patch(owner,'discovery',source+':'+today,result);
        if(source==='youtube')await credential(owner,source,'success');
        await log(owner,source,result.partial?'partiel':'ok',`${result.pages.length} pages et ${result.videos.length} vidéos conservées.`);
      } else {
        const subject=subjectFor(current.state,body.subject),key=subject.id+':'+source;
        const prior=current.state.series[key]||seed.series[key];
        if(source==='youtube'&&current.state.series[key]?.points?.at(-1)?.[0]===today)return respond({...current,already_current:true});
        await reserve(owner,source==='youtube'?'youtube_search':'wikipedia');
        const result=source==='wikipedia'?await collectWikipedia(subject,prior,today):await collectYouTube(await readKey(owner,source),subject,prior,today);
        await patch(owner,'series',key,result);
        if(source==='youtube')await credential(owner,source,'success');
        await log(owner,source,result.partial?'partiel':'ok',`${subject.name} : ${result.points.length} dates conservées.`);
      }
      return respond(await workspace(owner));
    }
    if(action==='import-trends') {
      if(body.authentic!==true)throw new RadarError('Confirmez l’origine réelle de cet export.');
      let url;try {url=new URL(body.source_url);}catch {throw new RadarError('Lien de l’exploration Google Trends requis.');}
      if(url.protocol!=='https:'||url.hostname!=='trends.google.com'||!url.pathname.startsWith('/trends/'))throw new RadarError('Lien officiel trends.google.com attendu.');
      const subject=subjectFor(current.state,body.subject);
      let parsed;try {parsed=trendsCSV(body.csv,body.column);}catch(error){throw new RadarError(error.message);}
      const result={subject:subject.id,source:'google_trends',unit:'indice relatif de l’export',cadence:parsed.cadence,points:parsed.points,
        source_url:url.href,normalization_id:crypto.randomUUID(),column_name:parsed.column_name,ignored_incomplete:parsed.ignored_incomplete,
        provenance:'declared_official_export',collected_at:new Date().toISOString(),simulated:false};
      await patch(owner,'series',subject.id+':google_trends',result);
      await log(owner,'google_trends','importé',`${subject.name} : ${parsed.points.length} points importés. Origine déclarée par l’utilisateur.`);
      return respond(await workspace(owner));
    }
    if(action==='oriane') {
      source='oriane';const subject=subjectFor(current.state,body.subject);
      const offset=body.offset??0;
      if(!Number.isInteger(offset)||offset<0||offset>=300)throw new RadarError('Page invalide.');
      await reserve(owner,'oriane');
      const result=await searchOriane(await readKey(owner,'oriane'),subject.name,offset);
      const key='oriane:'+subject.id,prior=current.state.discovery[key];
      const records=offset&&prior?.records?new Map(prior.records.map(r=>[r.url,r])):new Map();
      result.records.forEach(r=>records.set(r.url,r));
      const saved={...result,source:'oriane',subject:subject.id,records:[...records.values()].slice(0,300)};
      await patch(owner,'discovery',key,saved);await credential(owner,'oriane','success');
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
