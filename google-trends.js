import {$,dayLabel,esc,fmt,link,plural} from './ui.js';
import {DAY,clean,date,timestamp} from './model.js';
import {chartMarkup,observationTable} from './charts.js';
import {currentUser,radarRequest} from './account.js';

const trendsNamespace='https://trends.google.com/trending/rss';
const formatDate=new Intl.DateTimeFormat('fr-FR',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Paris'});

export function exploreURL(query) {
  const url=new URL('https://trends.google.com/trends/explore');
  url.search=new URLSearchParams({q:query,geo:'FR',date:'today 3-m',hl:'fr'});
  return url.href;
}

export function trendsURLs(terms,asOf,weeks,{geo='',property=''}={}) {
  const end=timestamp(asOf),first=date(end-(weeks*7-1)*DAY),time=first+' '+asOf;
  const queries=terms.map(term=>term.trim()).filter(Boolean).slice(0,2);
  const search=new URLSearchParams({q:queries.join(','),date:time,hl:'fr'});
  if(geo)search.set('geo',geo);
  if(property)search.set('gprop',property);
  const embed=new URL('https://trends.google.com/trends/embed/explore/TIMESERIES');
  embed.search=new URLSearchParams({req:JSON.stringify({comparisonItem:queries.map(keyword=>({keyword,geo,time})),
    category:0,property}),tz:'0',hl:'fr',eq:search.toString()});
  return {embed:embed.href,explore:'https://trends.google.com/trends/explore?'+search};
}

export function embedTrends(container,url,term) {
  const iframe=document.createElement('iframe');
  iframe.title='Intérêt de recherche sur Google Trends pour '+term;
  iframe.loading='lazy';
  iframe.referrerPolicy='strict-origin-when-cross-origin';
  iframe.src=url;
  container.replaceChildren(iframe);
}

function parseFeed(xml) {
  const doc=new DOMParser().parseFromString(xml,'application/xml');
  const channel=doc.querySelector('rss > channel');
  if(!channel||doc.querySelector('parsererror'))throw Error('Flux Google Trends illisible.');
  return Array.from(channel.querySelectorAll('item'),item=>{
    const title=item.querySelector('title')?.textContent.trim();
    const volume=item.getElementsByTagNameNS(trendsNamespace,'approx_traffic')[0]?.textContent.trim();
    const published=Date.parse(item.querySelector('pubDate')?.textContent);
    return {title,volume,published};
  }).filter(item=>item.title);
}

export function formatVolume(volume) {
  const count=/^(\d+)(\+)?$/.exec(volume||'');
  return count?fmt(Number(count[1]))+(count[2]||'')+' recherches (estimation)':'';
}
let cachedFeed,feedRequest;
export async function loadPublicTrends(force=false) {
  if(!force&&cachedFeed&&Date.now()-cachedFeed.loadedAt<600000)return cachedFeed;
  if(!feedRequest)feedRequest=(async()=>{
    const endpoint=document.querySelector('meta[name="radar-api"]').content+'/google-trends';
    const response=await fetch(endpoint,{credentials:'omit',signal:AbortSignal.timeout(12000)});
    if(!response.ok)throw Error('Flux indisponible.');
    cachedFeed={items:parseFeed(await response.text()),loadedAt:Date.now()};
    return cachedFeed;
  })().finally(()=>{feedRequest=null;});
  return feedRequest;
}

export async function awaitTrendsHistory(request,isCurrent,initial=null) {
  let result=initial||await radarRequest('trends-history',request);
  for(let attempt=0;result.status==='running'&&attempt<22&&isCurrent();attempt++) {
    await new Promise(resolve=>setTimeout(resolve,6000));
    if(!isCurrent())break;
    result=await radarRequest('trends-history',{...request,refresh:false});
  }
  return result;
}

export function trendsHistoryView(result) {
  if(result.status==='not-configured')return {message:'L’historique Google Trends attend une connexion Apify ou SearchAPI.'};
  if(result.status==='running'&&!result.data)return {message:'La collecte est toujours en cours. Revenez sur cette recherche dans quelques instants.'};
  if(!result.data)return {message:result.message||'Historique Google Trends indisponible.'};
  const {start,end,belowOne,provider}=result.data;
  const colors=['var(--c1)','var(--c3)'];
  const series=result.data.series.filter(item=>item.points.length).map((item,index)=>({
    ...item,source:'trends-history-'+index,unit:'Indice Google Trends sur 100',
    cadence:item.points.length>1&&item.points.slice(1).every(([day],i)=>timestamp(day)-timestamp(item.points[i][0])>=7*DAY)?'weekly':'daily',
    color:colors[index%colors.length]
  }));
  const shown=['cached','stale','running'].includes(result.status)?' · relevé conservé':'';
  const warning=result.message?' '+result.message:'';
  if(!series.some(item=>item.points.length>=2))return {message:'Trop peu de points Google Trends pour tracer une courbe sur la période choisie.'+warning};
  const days=Math.round((timestamp(end)-timestamp(start))/DAY)+1;
  const chart=chartMarkup(series,[],{asOf:end,days})+`<details class="gipsy-measures"><summary>Consulter les valeurs Google Trends</summary>
      <div class="table-scroll">${observationTable(series,days,end)}</div></details>`;
  const quality=belowOne?' Les valeurs « < 1 » restent absentes de la courbe.':'';
  return {chart,message:`Google Trends via ${provider==='apify'?'Apify':'SearchAPI'} · ${dayLabel(start)} – ${dayLabel(end)}${shown}.${quality}${warning}`};
}

export function initializeGoogleTrends() {
  const query=$('trends-query'),explore=$('trends-explore'),refresh=$('refresh-trends');
  const status=$('trends-status'),results=$('trends-results');
  const historyForm=$('trends-history-form'),historyButton=$('trends-history-submit'),historyStatus=$('trends-history-status');
  const historyChart=$('trends-history-result');
  let items=[],loadedAt=0,error='',request=0,previous='';
  function resetHistory() {
    request++;
    previous='';
    historyButton.textContent='Afficher l’historique';
    historyButton.disabled=false;
    historyChart.replaceChildren();
    historyStatus.textContent='';
  }
  historyForm.addEventListener('submit',async event=>{
    event.preventDefault();
    const term=query.value.trim(),weeks=Number($('trends-history-weeks').value);
    const showPublic=()=>{
      const publicChart=trendsURLs([term],date(Date.now()),weeks,{geo:'FR'});
      embedTrends(historyChart,publicChart.embed,term);
    };
    if(!currentUser) {
      showPublic();
      historyStatus.textContent='Graphique fourni par Google. Connectez-vous pour charger les indices dans le radar.';
      return;
    }
    const signature=JSON.stringify([term,weeks]),version=++request;
    historyButton.disabled=true;
    historyStatus.textContent='Recherche de l’historique Google Trends…';
    try {
      const result=await awaitTrendsHistory({query:term,weeks,geo:'FR',refresh:signature===previous},()=>version===request);
      if(version!==request)return;
      const view=trendsHistoryView(result);
      historyStatus.textContent=view.message;
      historyChart.innerHTML=view.chart||'';
      if(result.status==='not-configured')showPublic();
      if(result.data){previous=signature;historyButton.textContent='Actualiser l’historique';}
    } catch (error) {
      if(version===request)historyStatus.textContent=error.message;
    } finally {if(version===request)historyButton.disabled=false;}
  });
  document.addEventListener('accountchange',resetHistory);
  $('trends-history-weeks').addEventListener('change',resetHistory);

  function render() {
    const term=query.value.trim(),filter=clean(term);
    explore.href=exploreURL(term);
    explore.hidden=!term;
    const matching=items.filter(item=>!filter||clean(item.title).includes(filter));
    results.innerHTML=matching.map(item=>{
      const meta=[formatVolume(item.volume),Number.isFinite(item.published)?formatDate.format(item.published):''].filter(Boolean).join(' · ');
      return `<li>${link(exploreURL(item.title),item.title)}<span class="muted small">${esc(meta)}</span></li>`;
    }).join('');
    if(refresh.disabled)status.textContent='Chargement du flux Google Trends…';
    else if(error)status.textContent=error;
    else if(!matching.length)status.textContent=filter?'Aucune recherche du moment ne correspond à ce mot-clé.':'Le flux ne contient aucune recherche pour le moment.';
    else status.textContent=plural(matching.length,'recherche remontée','recherches remontées')+' · flux consulté le '+formatDate.format(loadedAt)+'.';
  }

  async function load(force=false) {
    if(refresh.disabled||(!force&&Date.now()-loadedAt<600000))return;
    refresh.disabled=true;
    render();
    try {
      ({items,loadedAt}=await loadPublicTrends(force));
      error='';
    } catch {
      error=loadedAt?'Actualisation indisponible. Le flux précédent est conservé.':'Le flux est indisponible. Réessayez ou consultez Google Trends directement.';
    } finally {
      refresh.disabled=false;
      render();
    }
  }

  query.addEventListener('input',()=>{resetHistory();render();});
  refresh.addEventListener('click',()=>load(true));
  return {open:load};
}
