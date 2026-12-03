import {DAY,date,timestamp} from './model.js';
import {fictionCurves,signalFor} from './gipsy-model.js';
import {chartMarkup,observationTable} from './charts.js';
import {dayLabel,esc,fmt,link,pct} from './ui.js';
import {currentUser,radarRequest} from './account.js';

export const windows=[4,6,8,12,24];
const colors=['var(--c2)','var(--c3)','var(--c1)','var(--accent)'];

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

export function paintFictionChart(panel,work,asOf,defaultWeeks) {
  panel.dataset.storyTitle=work.title;
  panel.innerHTML=`
    <h3>Courbe exponentielle et observations</h3>
    <div class="gipsy-chart-controls">
      <label>Période<select data-chart-weeks>${windows.map(weeks=>`<option value="${weeks}" ${weeks===defaultWeeks?'selected':''}>${weeks} semaines</option>`).join('')}</select></label>
      <label>Valeurs<select data-chart-series></select></label>
    </div>
    <div data-chart-graphic></div>
    <section class="gipsy-trends">
      <h3>Google Trends</h3>
      <div class="gipsy-chart-controls">
        <label>Recherches<select data-trends-property><option value="">Sur le Web</option><option value="youtube">Sur YouTube</option></select></label>
        <label>Zone<select data-trends-geo><option value="">Monde</option><option value="FR">France</option><option value="US">États-Unis</option></select></label>
        <label>Comparer à un autre terme<input data-trends-compare type="search" maxlength="80"></label>
      </div>
      <div class="button-row"><button type="button" class="text-button" data-embed-trends>Afficher la courbe Google Trends</button>
        <a data-trends-explore target="_blank" rel="noopener noreferrer">Ouvrir l’analyse Google Trends</a></div>
      <p class="muted small">Indice Google de 0 à 100 sur cette période. Ouvrez l’analyse si le graphique intégré est indisponible.</p>
      <div data-trends-widget></div>
    </section>
    <div class="gipsy-proof"><h3>Vidéos YouTube</h3>
      ${currentUser?'<button type="button" class="text-button" data-fiction-youtube>Chercher des vidéos</button>':''}
      ${link('https://www.youtube.com/results?'+new URLSearchParams({search_query:work.title+' '+work.author}),'Voir la recherche YouTube')}
      <div aria-live="polite" data-youtube-results></div>
    </div>`;
  const control=selector=>panel.querySelector(selector);
  const source=control('[data-chart-series]'),graphic=control('[data-chart-graphic]'),weeksControl=control('[data-chart-weeks]');
  const frame=control('[data-trends-widget]'),embedButton=control('[data-embed-trends]'),explore=control('[data-trends-explore]');
  let embedded=false;
  function paintChart() {
    const weeks=Number(weeksControl.value),curves=fictionCurves(work,asOf,weeks);
    const previous=source.value,defaultValue=curves.length>1?'compare':curves[0]?.series.source;
    source.innerHTML=(curves.length>1?'<option value="compare">Comparer · indice base 100</option>':'')+curves.map(({series})=>`<option value="${esc(series.source)}">${esc(series.label)}</option>`).join('');
    source.closest('label').hidden=curves.length<2;
    source.value=curves.some(({series})=>series.source===previous)||previous==='compare'&&curves.length>1?previous:defaultValue||'';
    const chosen=curves.filter(({series})=>source.value==='compare'||source.value===series.source);
    const observations=chosen.map(({series},index)=>({...series,color:colors[index%colors.length]}));
    const fits=chosen.map(item=>item.model).filter(Boolean);
    const earliest=date(timestamp(asOf)-(weeks*7-1)*DAY);
    if(!observations.some(series=>series.points.some(([day])=>day>=earliest&&day<=asOf))) {
      graphic.innerHTML=`<p class="fiction-no-chart">${work.counters||work.audience?
        'La source fournit des totaux cumulés. Il manque des relevés datés sur plusieurs semaines pour mesurer la progression.' :
        'Aucun historique de l’œuvre n’a été trouvé pour cette période.'}</p>`;
      return;
    }
    const summary=signalFor(work,asOf,weeks);
    graphic.innerHTML=(summary.model?`<p class="muted small">${esc(summary.basis==='audience'?'Audience de la plateforme':'Attention Wikipédia')} · ${esc(pct(summary.model.rate))} par semaine · R² ${fmt(summary.model.r2)}</p>`:'')
      +chartMarkup(observations,fits,{asOf,days:weeks*7,normalized:source.value==='compare',displayBaseline:true,showFit:true})
      +(observations.length?`<details class="gipsy-measures"><summary>Consulter les valeurs et la provenance</summary><div class="table-scroll">${observationTable(observations,weeks*7,asOf)}</div>
       <p>${observations.filter(series=>series.url).map(series=>link(series.url,series.label)).join(' · ')}</p></details>`:'');
  }

  function updateTrends() {
    const title=work.title.trim(),term=title.includes(' ')?title:'"'+title+'" '+work.author;
    const links=trendsURLs([term,control('[data-trends-compare]').value],asOf,Number(weeksControl.value),
      {geo:control('[data-trends-geo]').value,property:control('[data-trends-property]').value});
    explore.href=links.explore;
    if(!embedded)return;
    const iframe=document.createElement('iframe');
    iframe.title='Intérêt de recherche sur Google Trends pour '+work.title;
    iframe.referrerPolicy='strict-origin-when-cross-origin';
    iframe.src=links.embed;
    frame.replaceChildren(iframe);
  }
  source.addEventListener('change',paintChart);
  weeksControl.addEventListener('change',()=>{paintChart();updateTrends();});
  for(const selector of ['[data-trends-geo]','[data-trends-property]','[data-trends-compare]'])control(selector).addEventListener('change',updateTrends);
  embedButton.addEventListener('click',()=>{
    embedded=!embedded;
    embedButton.textContent=embedded?'Masquer la courbe Google Trends':'Afficher la courbe Google Trends';
    if(embedded)updateTrends();
    else frame.replaceChildren();
  });
  const button=control('[data-fiction-youtube]'),results=control('[data-youtube-results]');
  button?.addEventListener('click',async()=>{
    button.disabled=true;
    results.textContent='Recherche YouTube en cours…';
    try {
      const query=(work.title+' '+work.author).slice(0,100);
      const response=await radarRequest('youtube-search',{query});
      if(response.status==='running'){results.textContent='Recherche déjà en cours. Réessayez dans quelques instants.';return;}
      const videos=response.data?.evidence||[];
      results.innerHTML=videos.length?`<p class="muted small">Vues par vidéo au relevé du ${dayLabel(response.collected_at)}.</p>
        <ul>${videos.slice(0,10).map(video=>`<li>${link(video.url,video.title)} · ${fmt(video.views)} vues</li>`).join('')}</ul>`:'Aucune vidéo trouvée pour cette recherche.';
    } catch (error) {results.textContent=error.message;}
    finally {button.disabled=false;}
  });
  paintChart();
  updateTrends();
}
