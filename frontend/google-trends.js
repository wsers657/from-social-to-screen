import {$,esc,fmt,link,plural} from './ui.js';
import {clean} from './model.js';

const trendsNamespace='https://trends.google.com/trending/rss';
const formatDate=new Intl.DateTimeFormat('fr-FR',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Paris'});

export function exploreURL(query) {
  const url=new URL('https://trends.google.com/trends/explore');
  url.search=new URLSearchParams({q:query,geo:'FR',date:'today 3-m',hl:'fr'});
  return url.href;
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

export function initializeGoogleTrends() {
  const query=$('trends-query'),explore=$('trends-explore'),refresh=$('refresh-trends');
  const status=$('trends-status'),results=$('trends-results');
  let items=[],loadedAt=0,error='';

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

  query.addEventListener('input',render);
  refresh.addEventListener('click',()=>load(true));
  return {open:load};
}
