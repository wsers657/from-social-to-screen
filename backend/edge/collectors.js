// Appels fournisseurs exclusivement côté serveur. Aucun retry aveugle ou scraping de page.
import { DAY, date, topicKey } from './model.js';
export class ProviderError extends Error { constructor(message,status=502){super(message);this.status=status;} }
const agent={'User-Agent':'FromSocialToScreen/1.0 (https://wsers657.github.io/from-social-to-screen/)'};
async function getJSON(url,options={}) {
  let response;
  try {response=await fetch(url,{...options,redirect:'error',signal:AbortSignal.timeout(14000)});}
  catch {throw new ProviderError('La source est injoignable. Les données précédentes sont conservées.');}
  if(!response.ok) {
    if(response.status===429)throw new ProviderError('La source limite les appels. Réessayez plus tard.',429);
    if([400,401,403].includes(response.status))throw new ProviderError('Accès refusé par la source : vérifiez la clé, les restrictions et le quota.',403);
    throw new ProviderError('La source a renvoyé une erreur HTTP '+response.status+'.');
  }
  const data=await response.json().catch(()=>null);
  if(!data)throw new ProviderError('La source a renvoyé une réponse inexploitable.');
  return {data,partial:response.status===206};
}
export async function searchTrendsHistory(key,{terms,start,end,geo='',property=''}) {
  const params=new URLSearchParams({engine:'google_trends',data_type:'TIMESERIES',
    q:terms.join(','),time:start+' '+end,tz:'0'});
  if(geo)params.set('geo',geo);
  if(property)params.set('gprop',property);
  const {data}=await getJSON('https://www.searchapi.io/api/v1/search?'+params,{headers:{Authorization:'Bearer '+key}});
  if(data.error)throw new ProviderError('SearchAPI n’a pas pu récupérer l’historique Google Trends.');
  const timeline=data.interest_over_time?.timeline_data;
  if(timeline!==undefined&&!Array.isArray(timeline))throw new ProviderError('Historique retourné par SearchAPI illisible.');
  const series=new Map(terms.map(term=>[term,new Map()]));
  let belowOne=false;
  for(const entry of (timeline||[]).slice(0,400)) {
    if(!/^\d{10}$/.test(String(entry.timestamp))||!Array.isArray(entry.values))continue;
    const day=date(Number(entry.timestamp)*1000);
    if(day<start||day>end)continue;
    for(const result of entry.values) {
      const points=series.get(result.query);
      if(!points)continue;
      if(/^\s*<\s*1/.test(result.value||'')){belowOne=true;continue;}
      const value=result.extracted_value;
      if(Number.isFinite(value)&&value>=0&&value<=100)points.set(day,value);
    }
  }
  return {start,end,geo,property,belowOne,series:[...series].map(([label,points])=>({label,points:[...points].sort()}))};
}

const apifyTrendsActor='DyNQEYDj9awfGQf9A';
const apifyId=value=>typeof value==='string'&&/^[a-zA-Z0-9]{12,40}$/.test(value);
async function apifyJSON(key,path,body) {
  const {data}=await getJSON('https://api.apify.com/v2/'+path,{method:body?'POST':'GET',
    headers:{Authorization:'Bearer '+key,...(body?{'Content-Type':'application/json'}:{})},
    ...(body?{body:JSON.stringify(body)}:{})});
  return data;
}
export async function testApify(key) {
  const {data}=await apifyJSON(key,'users/me');
  if(!apifyId(data?.id))throw new ProviderError('Jeton Apify non vérifiable.');
}
export async function startApifyTrends(key,{terms,start,end,geo,property}) {
  const period=start+' '+end;
  const input={isMultiple:terms.length>1,geo,customTimeRange:period,
    maxItems:terms.length,maxConcurrency:1,maxRequestRetries:1};
  if(property) {
    const query=new URLSearchParams({q:terms.join(','),date:period,geo,gprop:property});
    input.startUrls=[{url:'https://trends.google.com/trends/explore?'+query}];
  } else input.searchTerms=[terms.join(',')];
  const options=new URLSearchParams({timeout:'120',maxItems:String(terms.length),
    maxTotalChargeUsd:'0.05',forcePermissionLevel:'LIMITED_PERMISSIONS'});
  const {data}=await apifyJSON(key,'actors/'+apifyTrendsActor+'/runs?'+options,input);
  if(!apifyId(data?.id))throw new ProviderError('Apify n’a pas confirmé le lancement de la collecte.');
  return {id:data.id,start,end};
}
function requestedTerms(row) {
  if(Array.isArray(row.searchTerm))return row.searchTerm;
  try {
    const url=new URL(row.inputUrlOrTerm);
    if(url.origin==='https://trends.google.com')return (url.searchParams.get('q')||'').split(',');
  } catch { /* L’Actor accepte aussi un terme direct. */ }
  return String(row.searchTerm||row.inputUrlOrTerm||'').split(',');
}
export async function readApifyTrends(key,run,{terms,geo,property}) {
  if(!apifyId(run?.id))throw new ProviderError('Identifiant de collecte Apify invalide.');
  const {data}=await apifyJSON(key,'actor-runs/'+run.id+'?waitForFinish=2');
  if(['READY','RUNNING','TIMING-OUT','ABORTING'].includes(data?.status))return {status:'running'};
  if(data?.status!=='SUCCEEDED')return {status:'failed'};
  if(!apifyId(data.defaultDatasetId))throw new ProviderError('Jeu de résultats Apify introuvable.');
  const options=new URLSearchParams({format:'json',limit:String(terms.length),
    fields:'searchTerm,inputUrlOrTerm,interestOverTime_timelineData',clean:'1'});
  const rows=await apifyJSON(key,'datasets/'+data.defaultDatasetId+'/items?'+options);
  if(!Array.isArray(rows))throw new ProviderError('Historique Apify illisible.');
  const normal=value=>String(value??'').trim().normalize('NFC').toLowerCase();
  const timeline=rows.find(row=>{
    const names=requestedTerms(row);
    return names.length===terms.length&&terms.every((term,index)=>normal(term)===normal(names[index]))&&
      Array.isArray(row.interestOverTime_timelineData);
  })?.interestOverTime_timelineData||[];
  const series=terms.map(label=>({label,points:new Map()}));
  let belowOne=false;
  for(const item of timeline.slice(0,400)) {
    if(item.isPartial||!/^\d{10}$/.test(String(item.time))||item.value?.length!==terms.length)continue;
    const day=date(Number(item.time)*1000);
    if(day<run.start||day>run.end)continue;
    series.forEach((entry,index)=>{
      if(!item.hasData?.[index])return;
      if(/^\s*<\s*1/.test(item.formattedValue?.[index]||'')){belowOne=true;return;}
      const value=item.value[index];
      if(Number.isFinite(value)&&value>=0&&value<=100)entry.points.set(day,value);
    });
  }
  return {status:'collected',data:{provider:'apify',start:run.start,end:run.end,geo,property,belowOne,
    series:series.map(({label,points})=>({label,points:[...points].sort()}))}};
}

export async function collectWikipedia(subject,current,asOf) {
  const end=date(Date.parse(asOf+'T00:00:00Z')-DAY);
  const start=date(Date.parse(end+'T00:00:00Z')-(current?.points?.length?14:365)*DAY);
  const article=encodeURIComponent(subject.article.replaceAll(' ','_'));
  const url=`https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/fr.wikipedia/all-access/user/${article}/daily/${start.replaceAll('-','')}00/${end.replaceAll('-','')}00`;
  const {data}=await getJSON(url,{headers:agent});
  if(!Array.isArray(data.items)||!data.items.length)throw new ProviderError('Aucune mesure Wikimedia disponible pour cette page.');
  const points=new Map(current?.points||[]);
  for(const item of data.items)if(Number.isFinite(item.views)&&item.views>=0) {
    const t=item.timestamp;points.set(t.slice(0,4)+'-'+t.slice(4,6)+'-'+t.slice(6,8),item.views);
  }
  return {subject:subject.id,source:'wikipedia',cadence:'daily',unit:'consultations',
    points:[...points].sort((a,b)=>a[0].localeCompare(b[0])).slice(-730),
    source_url:url,source_urls:[...new Set([...(current?.source_urls||[]),current?.source_url,url].filter(Boolean))].slice(-30),
    collected_at:new Date().toISOString(),provenance:'public_api',simulated:false};
}
export async function resolveWikipedia(query) {
  const params=new URLSearchParams({action:'opensearch',search:query,limit:'1',namespace:'0',redirects:'resolve',format:'json'});
  const {data}=await getJSON('https://fr.wikipedia.org/w/api.php?'+params,{headers:agent});
  if(!Array.isArray(data[1]))throw new ProviderError('Résultats Wikipédia illisibles.');
  return typeof data[1][0]==='string'&&data[1][0].length<=255?data[1][0]:null;
}
export async function wikiDiscovery(asOf) {
  const day=date(Date.parse(asOf+'T00:00:00Z')-DAY);
  const url='https://wikimedia.org/api/rest_v1/metrics/pageviews/top/fr.wikipedia/all-access/'+day.replaceAll('-','/');
  const {data}=await getJSON(url,{headers:agent});
  const top=(data.items?.[0]?.articles||[]).filter(a=>!a.article.split('_')[0].includes(':')).slice(0,150);
  if(!top.length)throw new ProviderError('Classement Wikimedia vide.');
  const descriptions=new Map();let partial=false;
  await Promise.all([0,50,100].filter(i=>i<top.length).map(async i=>{
    const names=top.slice(i,i+50).map(a=>a.article.replaceAll('_',' '));
    try {
      const params=new URLSearchParams({action:'query',prop:'description',format:'json',titles:names.join('|'),redirects:'1'});
      const info=await getJSON('https://fr.wikipedia.org/w/api.php?'+params,{headers:agent});
      Object.values(info.data.query?.pages||{}).forEach(p=>descriptions.set(p.title,p.description||''));
    } catch {partial=true;}
  }));
  return {date:asOf,source:'wikipedia',provenance:'public_api',collected_at:new Date().toISOString(),partial,
    pages:top.map(p=>({title:p.article.replaceAll('_',' '),description:descriptions.get(p.article.replaceAll('_',' '))||'',views:p.views,rank:p.rank,date:day,source_url:url})),videos:[]};
}
async function youtubeCall(key,resource,params) {
  const query=new URLSearchParams({...params,key});
  const result=await getJSON('https://www.googleapis.com/youtube/v3/'+resource+'?'+query);
  if(!Array.isArray(result.data.items))throw new ProviderError('Réponse YouTube sans liste de résultats.');
  return result.data;
}
function views(item) {
  const value=item.statistics?.viewCount;
  if(value===null||value===undefined||value==='')return null;
  const count=Number(value);
  return Number.isSafeInteger(count)&&count>=0?count:null;
}
export async function youtubeDiscovery(key,asOf,limitPages=4) {
  const videos=[];let token;
  for(let n=0;n<limitPages;n++) {
    const data=await youtubeCall(key,'videos',{part:'snippet,statistics',chart:'mostPopular',regionCode:'FR',maxResults:'50',...(token?{pageToken:token}:{})});
    for(const item of data.items) {
      if(!/^[a-zA-Z0-9_-]{11}$/.test(item.id))continue;
      videos.push({id:item.id,title:item.snippet.title,channel:item.snippet.channelTitle,tags:item.snippet.tags||[],views:views(item),rank:videos.length+1,date:asOf,url:'https://www.youtube.com/watch?v='+item.id});
    }
    token=data.nextPageToken;if(!token)break;
  }
  return {date:asOf,source:'youtube',provenance:'provider_api',collected_at:new Date().toISOString(),videos,pages:[],partial:Boolean(token)};
}
export async function searchYouTubeVideos(key,query,asOf,{days=7,worldwide=false}={}) {
  const since=Number.isInteger(days)?new Date(Date.parse(asOf+'T00:00:00Z')-days*DAY).toISOString():null;
  const interval=since?{publishedAfter:since}:{};
  const region=worldwide?{}:{regionCode:'FR',relevanceLanguage:'fr'};
  const search=await youtubeCall(key,'search',{part:'snippet',q:'"'+query+'"',type:'video',order:'viewCount',...region,...interval,maxResults:'25'});
  const ids=[...new Set(search.items.map(i=>i.id?.videoId).filter(id=>/^[a-zA-Z0-9_-]{11}$/.test(id||'')))];
  const videos=ids.length?(await youtubeCall(key,'videos',{part:'snippet,statistics',id:ids.join(',')})).items:[];
  const evidence=videos.filter(i=>ids.includes(i.id)).map(i=>({url:'https://www.youtube.com/watch?v='+i.id,title:i.snippet.title,
    description:typeof i.snippet.description==='string'?i.snippet.description.slice(0,450):'',
    author:i.snippet.channelTitle,views:views(i),published_at:i.snippet.publishedAt}));
  return {evidence,selection_size:ids.length,partial:evidence.length!==ids.length||evidence.some(v=>!Number.isFinite(v.views)),
    published_after:since,source_url:'https://www.googleapis.com/youtube/v3/search?'+new URLSearchParams({q:query,...region,...interval})};
}
export async function collectYouTube(key,subject,current,asOf) {
  const result=await searchYouTubeVideos(key,subject.name,asOf);
  const value=result.partial?null:result.evidence.reduce((sum,v)=>sum+v.views,0);
  const points=new Map(current?.points||[]);points.set(asOf,value);
  return {subject:subject.id,source:'youtube',cadence:'daily',unit:'vues des vidéos de la sélection',
    points:[...points].sort((a,b)=>a[0].localeCompare(b[0])).slice(-365),...result,
    collected_at:new Date().toISOString(),provenance:'provider_api',simulated:false};
}
export async function searchOriane(key,query,offset=0,limit=30) {
  const params=new URLSearchParams({limit:String(limit),offset:String(offset),projection:'default',sort:'publishedAt:desc'});
  const {data,partial}=await getJSON('https://connect.oriane.xyz/rest/contents/search?'+params,{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},
    body:JSON.stringify({operator:'and',filters:{transcript:{includesExactly:{values:[query],operator:'or'}}}})});
  if(!Array.isArray(data.data?.results))throw new ProviderError('Réponse Oriane inexploitable.');
  const allowed={youtube:['youtube.com','youtu.be'],instagram:['instagram.com'],tiktok:['tiktok.com']};
  const records=[];const seen=new Set();
  for(const item of data.data.results) {
    let link=item.url;
    if(!link&&item.platform==='youtube'&&/^[a-zA-Z0-9_-]{11}$/.test(item.platformId))link='https://www.youtube.com/watch?v='+item.platformId;
    try {
      const url=new URL(link);
      if(url.protocol!=='https:'||url.username||url.password||!(allowed[item.platform]||[]).some(host=>url.hostname===host||url.hostname.endsWith('.'+host))||seen.has(url.href))continue;
      seen.add(url.href);
      records.push({url:url.href,platform:item.platform,author:item.profileDisplayName||item.profileHandle||'',published_at:item.publishedAt||null,
        excerpt:String(item.media?.find(m=>m.transcript)?.transcript||item.caption||'').slice(0,1500),views:Number.isFinite(item.viewsCount)?item.viewsCount:null});
    } catch {continue;}
  }
  const total=data.metadata?.pagination?.totalCount;
  return {query,records,total_announced:Number.isFinite(total)?total:null,rows_scanned:data.data.results.length,
    next_offset:data.data.results.length===limit&&offset+limit<300?offset+limit:null,partial,collected_at:new Date().toISOString(),provenance:'provider_api'};
}

let twitchAuth;
async function twitchToken(config) {
  const {clientId,clientSecret}=config;
  if(twitchAuth?.clientId===clientId&&twitchAuth.clientSecret===clientSecret&&
      (!twitchAuth.expires||twitchAuth.expires>Date.now()))return twitchAuth.request;
  const session={clientId,clientSecret,expires:0};
  twitchAuth=session;
  session.request=(async()=>{
    const body=new URLSearchParams({client_id:clientId,client_secret:clientSecret,grant_type:'client_credentials'});
    const {data}=await getJSON('https://id.twitch.tv/oauth2/token',{method:'POST',body});
    if(typeof data.access_token!=='string'||!Number.isFinite(data.expires_in)||data.expires_in<=0)throw new ProviderError('Jeton Twitch indisponible.');
    session.expires=Date.now()+Math.min(data.expires_in*900,3000000);
    return data.access_token;
  })().catch(error=>{
    if(twitchAuth===session)twitchAuth=null;
    throw error;
  });
  return session.request;
}

export async function searchTwitch(config,query,aliases=[]) {
  const token=await twitchToken(config);
  const headers={'Authorization':'Bearer '+token,'Client-Id':config.clientId};
  const helix=async (path,params)=>{
    try {
      const {data}=await getJSON('https://api.twitch.tv/helix/'+path+'?'+new URLSearchParams(params),{headers});
      if(!Array.isArray(data.data))throw new ProviderError('Réponse Twitch sans résultats exploitables.');
      return data.data;
    } catch(error) {
      if(error.status===403&&twitchAuth?.clientId===config.clientId)twitchAuth=null;
      throw error;
    }
  };
  const categories=await helix('search/categories',{query,first:'25'});
  const terms=new Set([query,...aliases].map(topicKey).filter(Boolean));
  const category=categories.find(item=>/^\d{1,20}$/.test(item.id)&&terms.has(topicKey(item.name)));
  const params=new URLSearchParams({language:'fr',first:'12'});
  if(category)params.set('game_id',category.id);
  else {
    const channels=await helix('search/channels',{query,live_only:'true',first:'25'});
    for(const channel of channels.filter(item=>item.is_live&&item.broadcaster_language==='fr'&&/^\d{1,20}$/.test(item.id)).slice(0,12)) {
      params.append('user_id',channel.id);
    }
  }
  const rows=category||params.has('user_id')?await helix('streams',params):[];
  const streams=rows.filter(row=>row.language==='fr'&&/^[a-zA-Z0-9_]{1,25}$/.test(row.user_login||'')).map(row=>({
    url:'https://www.twitch.tv/'+row.user_login,title:row.title,channel:row.user_name,
    category:row.game_name,viewers:Number.isSafeInteger(row.viewer_count)&&row.viewer_count>=0?row.viewer_count:null,
    started_at:row.started_at
  }));
  return {category:category?.name||null,streams,collected_at:new Date().toISOString()};
}
