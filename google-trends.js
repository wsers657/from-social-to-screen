import {$,dayLabel,fmt} from './ui.js';
import {DAY,timestamp} from './model.js';
import {chartMarkup,observationTable} from './charts.js';
import {currentUser,radarRequest} from './account.js';

export function trendsURL(terms,start,end,{geo='',property=''}={}) {
  const search=new URLSearchParams({q:terms.join(','),date:start+' '+end,hl:'fr'});
  if(geo)search.set('geo',geo);
  if(property)search.set('gprop',property);
  return 'https://trends.google.com/trends/explore?'+search;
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
  if(result.status==='not-configured')return {message:'Un administrateur doit configurer le jeton Apify dans Compte → Connexions.'};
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
  const queries=result.data.series.map(item=>item.label);
  const url=trendsURL(queries,start,end,result.data);
  const points=series.reduce((total,item)=>total+item.points.length,0);
  const term=queries.map(query=>'« '+query+' »').join(' et ');
  const context=`${term} · ${dayLabel(start)} – ${dayLabel(end)}${shown}.`;
  if(!points)return {url,message:`Apify n’a renvoyé aucun point pour ${context} Essaie une période plus longue ou une autre zone.`+warning};
  const days=Math.round((timestamp(end)-timestamp(start))/DAY)+1;
  const chart=(series.some(item=>item.points.length>=2)?chartMarkup(series,[],{asOf:end,days}):'')+`<details class="gipsy-measures"><summary>Consulter les valeurs Google Trends</summary>
      <div class="table-scroll">${observationTable(series,days,end)}</div></details>`;
  const quality=belowOne?' Les valeurs « < 1 » restent absentes de la courbe.':'';
  return {chart,url,message:`Google Trends via ${provider==='apify'?'Apify':'SearchAPI'} · ${fmt(points)} ${points===1?'point':'points'} pour ${context}${quality}${warning}`};
}

export function initializeGoogleTrends() {
  const query=$('trends-query'),explore=$('trends-explore'),refresh=$('refresh-trends');
  const historyForm=$('trends-history-form'),historyButton=$('trends-history-submit'),historyStatus=$('trends-history-status');
  const historyChart=$('trends-history-result');
  let request=0;
  function resetHistory() {
    request++;
    historyButton.disabled=!currentUser;
    refresh.hidden=explore.hidden=true;
    historyChart.replaceChildren();
    historyStatus.textContent=currentUser?'':'Connecte-toi pour lancer une recherche via Apify.';
  }
  async function search(force=false) {
    if(!currentUser||historyButton.disabled||!historyForm.reportValidity())return;
    const term=query.value.trim(),weeks=Number($('trends-history-weeks').value);
    const version=++request;
    const options={query:term,weeks,geo:$('trends-history-geo').value,property:$('trends-history-property').value,refresh:force};
    historyButton.disabled=refresh.disabled=true;
    historyStatus.textContent='Recherche via Apify pour « '+term+' »…';
    try {
      const result=await awaitTrendsHistory(options,()=>version===request);
      if(version!==request)return;
      const view=trendsHistoryView(result);
      historyStatus.textContent=view.message;
      historyChart.innerHTML=view.chart||'';
      explore.hidden=!view.url;
      if(view.url)explore.href=view.url;
      refresh.hidden=!result.data;
    } catch (error) {
      if(version===request)historyStatus.textContent=error.message;
    } finally {if(version===request)historyButton.disabled=refresh.disabled=false;}
  }
  historyForm.addEventListener('submit',event=>{event.preventDefault();search();});
  refresh.addEventListener('click',()=>search(true));
  document.addEventListener('accountchange',resetHistory);
  query.addEventListener('input',resetHistory);
  for(const field of historyForm.querySelectorAll('select'))field.addEventListener('change',resetHistory);
  resetHistory();
}
