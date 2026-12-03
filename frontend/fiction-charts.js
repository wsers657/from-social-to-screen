import {DAY,date,pointsOf,timestamp} from './model.js';
import {adaptationWorkId,fictionCurves,fictionSubgenreCurves,scoreFiction} from './gipsy-model.js';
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
  work={...work};
  panel.innerHTML=`
    <h3>Courbe exponentielle et observations</h3>
    <div class="gipsy-chart-controls">
      <label>Période<select data-chart-weeks>${windows.map(weeks=>`<option value="${weeks}" ${weeks===defaultWeeks?'selected':''}>${weeks} semaines</option>`).join('')}</select></label>
      <label>Valeurs<select data-chart-series></select></label>
      <label data-daily-label hidden>Fréquence<select data-chart-cadence><option value="weekly">Par semaine · modèle</option><option value="daily">Par jour · Wikipédia</option></select></label>
    </div>
    <div data-chart-graphic></div>
    <section class="gipsy-trends">
      <h3>Google Trends</h3>
      <div class="gipsy-chart-controls">
        <label>Recherches<select data-trends-property><option value="">Sur le Web</option><option value="youtube">Sur YouTube</option></select></label>
        <label>Zone<select data-trends-geo><option value="">Monde</option><option value="FR">France</option><option value="US">États-Unis</option></select></label>
        <label>Comparer à un autre terme<input data-trends-compare type="search" maxlength="80"></label>
      </div>
      <div class="button-row">
        ${currentUser?'<button type="button" class="secondary-button" data-load-trends>Afficher l’historique</button>':''}
        <button type="button" class="text-button" data-embed-trends>Afficher le graphique public</button>
        <a data-trends-explore target="_blank" rel="noopener noreferrer">Ouvrir sur Google Trends</a>
      </div>
      <p class="muted small">Indice d’intérêt de 0 à 100 calculé pour la période et les termes sélectionnés.</p>
      <p class="muted small" role="status" data-trends-status></p>
      <div data-trends-history></div>
      <div data-trends-widget></div>
    </section>
    <section class="gipsy-proof"><div class="fiction-heading"><h3>Sources croisées</h3>
      ${currentUser?'<button type="button" class="text-button" data-refresh-signals>Actualiser les sources</button>':'<a class="text-button" href="#account">Se connecter pour croiser les sources</a>'}</div>
      <p class="muted small">Les consultations Wikipédia, les vues par vidéo et les autres observations ont leurs propres unités. Le score indique sur quelle série il repose.</p>
      <p class="muted small" role="status" data-signal-status></p>
      <div class="fiction-providers" data-source-results></div>
    </section>`;
  const control=selector=>panel.querySelector(selector);
  const source=control('[data-chart-series]'),graphic=control('[data-chart-graphic]'),weeksControl=control('[data-chart-weeks]');
  const frame=control('[data-trends-widget]'),embedButton=control('[data-embed-trends]'),explore=control('[data-trends-explore]');
  const cadence=control('[data-chart-cadence]');
  const load=control('[data-load-trends]'),trendsStatus=control('[data-trends-status]'),trendsChart=control('[data-trends-history]');
  const compareControl=control('[data-trends-compare]');
  let embedded=false,loadedOptions=null,activeRequest=0;
  const trendsOptions=()=>({weeks:Number(weeksControl.value),geo:control('[data-trends-geo]').value,
    property:control('[data-trends-property]').value,compare:compareControl.value.trim()});
  function paintChart() {
    const weeks=Number(weeksControl.value),curves=fictionCurves(work,asOf,weeks);
    const previous=source.value,defaultValue=curves.length>1?'compare':curves[0]?.series.source;
    source.innerHTML=(curves.length>1?'<option value="compare">Comparer · indice base 100</option>':'')+curves.map(({series})=>`<option value="${esc(series.source)}">${esc(series.label)}</option>`).join('');
    source.closest('label').hidden=curves.length<2;
    source.value=curves.some(({series})=>series.source===previous)||previous==='compare'&&curves.length>1?previous:defaultValue||'';
    control('[data-daily-label]').hidden=!work.series?.points.length;
    const daily=cadence.value==='daily'&&work.series?.points.length;
    source.disabled=Boolean(daily);
    const chosen=daily?[{series:{...work.series,source:'wiki-attention',label:'Wikipédia · attention',unit:'Consultations par jour'}}]:
      curves.filter(({series})=>source.value==='compare'||source.value===series.source);
    const observations=chosen.map(({series},index)=>({...series,color:colors[index%colors.length]}));
    const fits=chosen.map(item=>item.model).filter(Boolean);
    const earliest=date(timestamp(asOf)-(weeks*7-1)*DAY);
    if(!observations.some(series=>series.points.some(([day])=>day>=earliest&&day<=asOf))) {
      graphic.innerHTML=`<p class="fiction-no-chart">${work.counters||work.audience?
        'La source fournit des totaux cumulés. Il manque des relevés datés sur plusieurs semaines pour mesurer la progression.' :
        'Aucun historique de l’œuvre n’a été trouvé pour cette période.'}</p>`;
      return;
    }
    const summaries=chosen.map(({series,analysis,missing})=>{
      const score=scoreFiction(analysis);
      if(!score)return daily?'':`<p class="muted small">${esc(series.label)} · Score indisponible. ${esc(missing||'Relevés hebdomadaires incomplets.')}</p>`;
      const reasons=score.reasons.length?`<ul>${score.reasons.map(reason=>`<li>${esc(reason)}</li>`).join('')}</ul>`:'';
      return `<div class="fiction-model-score"><p><strong>${esc(series.label)} · ${fmt(score.value)} pt</strong></p>
        <p class="muted small">${esc(pct(analysis.rate))} par semaine · R² ${fmt(analysis.r2)} · ${fmt(analysis.volume)} sur ${analysis.points.length} semaines</p>${reasons}</div>`;
    }).join('');
    graphic.innerHTML=(daily?'<p class="muted small">Relevés quotidiens Wikimedia. L’ajustement se lit dans la vue par semaine.</p>':`<div class="fiction-providers">${summaries}</div>`)
      +chartMarkup(observations,fits,{asOf,days:weeks*7,normalized:!daily&&source.value==='compare',displayBaseline:true,showFit:true})
      +`<details class="gipsy-measures"><summary>Consulter les valeurs et la provenance</summary><div class="table-scroll">${observationTable(observations,weeks*7,asOf)}</div>
       <p>${observations.filter(series=>series.url).map(series=>link(series.url,series.label)).join(' · ')}</p></details>`;
  }

  function updateTrends() {
    const title=work.title.trim(),term=title.includes(' ')?title:'"'+title+'" '+work.author;
    const {weeks,geo,property,compare}=trendsOptions();
    const links=trendsURLs([term,compare],asOf,weeks,{geo,property});
    explore.href=links.explore;
    if(!embedded)return;
    const iframe=document.createElement('iframe');
    iframe.title='Intérêt de recherche sur Google Trends pour '+work.title;
    iframe.loading='lazy';
    iframe.referrerPolicy='strict-origin-when-cross-origin';
    iframe.src=links.embed;
    frame.replaceChildren(iframe);
  }
  function changeTrendsOptions() {
    ++activeRequest;
    loadedOptions=null;
    trendsChart.replaceChildren();
    if(load) {
      load.disabled=false;
      load.textContent='Afficher l’historique';
      trendsStatus.textContent='Les filtres ont changé. Affichez l’historique pour les appliquer.';
    }
    updateTrends();
  }
  async function loadTrends(refresh=false) {
    if(!load||!currentUser)return;
    const user=currentUser.id,options=trendsOptions(),request=++activeRequest;
    load.disabled=true;
    trendsStatus.textContent='Chargement de l’historique Google Trends…';
    try {
      const result=await radarRequest('trends-history',{workId:adaptationWorkId(work),...options,refresh});
      if(!panel.isConnected||request!==activeRequest||user!==currentUser?.id)return;
      if(result.status==='not-configured') {
        trendsStatus.textContent='L’historique intégré attend l’activation de SearchAPI par un administrateur.';
        return;
      }
      if(result.status==='running'&&!result.data) {
        trendsStatus.textContent='Un autre membre a lancé cette collecte. Réessayez dans quelques instants.';
        return;
      }
      const series=(result.data?.series||[]).filter(item=>item.points.length).map((item,index)=>({
        ...item,source:'trends-history-'+index,unit:'Indice Google Trends sur 100',
        cadence:item.points.length>1&&item.points.slice(1).every(([day],i)=>timestamp(day)-timestamp(item.points[i][0])>=7*DAY)?'weekly':'daily',
        color:colors[index%colors.length]
      }));
      loadedOptions=JSON.stringify(options);
      load.textContent='Actualiser l’historique';
      if(!series.some(item=>item.points.length>=2)) {
        trendsChart.replaceChildren();
        trendsStatus.textContent='Google Trends a renvoyé trop peu de valeurs pour tracer cette courbe sur la période choisie.';
        return;
      }
      const {start,end,belowOne}=result.data;
      const days=Math.round((timestamp(end)-timestamp(start))/DAY)+1;
      const plot=chartMarkup(series,[],{asOf:end,days});
      trendsChart.innerHTML=plot+`<details class="gipsy-measures"><summary>Consulter les valeurs Google Trends</summary>
        <div class="table-scroll">${observationTable(series,days,end)}</div></details>`;
      const quality=belowOne?' Les valeurs indiquées « < 1 » restent absentes de la courbe.':'';
      const cached=result.status==='cached'||result.status==='stale'||result.status==='running';
      const freshness=result.message?' '+result.message:'';
      trendsStatus.textContent=`Google Trends via SearchAPI · ${dayLabel(start)} – ${dayLabel(end)}${cached?' · relevé conservé':''}.${quality}${freshness}`;
    } catch(error) {
      if(request===activeRequest&&panel.isConnected)trendsStatus.textContent=error.message;
    } finally {if(request===activeRequest)load.disabled=false;}
  }
  source.addEventListener('change',paintChart);
  cadence.addEventListener('change',paintChart);
  weeksControl.addEventListener('change',()=>{paintChart();changeTrendsOptions();});
  for(const selector of ['[data-trends-geo]','[data-trends-property]','[data-trends-compare]'])control(selector).addEventListener('change',changeTrendsOptions);
  load?.addEventListener('click',()=>loadTrends(loadedOptions===JSON.stringify(trendsOptions())));
  embedButton.addEventListener('click',()=>{
    embedded=!embedded;
    embedButton.textContent=embedded?'Masquer le graphique public':'Afficher le graphique public';
    if(embedded)updateTrends();
    else frame.replaceChildren();
  });
  const button=control('[data-refresh-signals]'),results=control('[data-source-results]'),status=control('[data-signal-status]');
  const names={youtube:'YouTube',twitch:'Twitch',oriane:'Oriane',trends:'Google Trends · tendances du moment en France'};
  const units={youtube:'vues de la vidéo',twitch:'spectateurs au relevé'};
  function paintSources(payload) {
    const wiki=payload?.wikipedia;
    const article=wiki?.article||work.article;
    const href=article?'https://en.wikipedia.org/wiki/'+encodeURIComponent(article):null;
    const wikiMessage=work.series?.points.length?` ${fmt(work.series.points.length)} relevés quotidiens, jusqu’au ${dayLabel(work.series.points.at(-1)[0])}.`:
      wiki?.message|| (wiki?.status==='not-found'?'Aucune page de l’œuvre n’a pu être identifiée avec ses crédits.':article?'Historique indisponible.':'Historique à rechercher.');
    results.innerHTML=`<div><h4>Wikipédia</h4><p>${esc(wikiMessage)}</p>${href?link(href,'Ouvrir la page source'):''}</div>`
      +Object.entries(names).filter(([id])=>id!=='oriane'||payload?.oriane?.items?.length||payload?.oriane?.status==='not-found').map(([id,name])=>{
        const item=payload?.[id];
        const description=item?.status==='running'?'Collecte en cours.':
          item?.message||(item?.status==='not-found'?(id==='trends'?'Le titre ne figure pas dans le flux actuel.':'Aucun résultat correspondant à l’œuvre.'):
          item?.date?`Relevé du ${dayLabel(item.date)}.`:item?.items?.length?'Correspondance dans le flux actuel.':'Collecte à lancer.');
        return `<div><h4>${esc(name)}</h4><p>${esc(description)}</p>
          ${item?.items?.length?`<ul>${item.items.map(entry=>`<li>${link(entry.url,entry.title)}${Number.isFinite(entry.value)?' · '+fmt(entry.value)+' '+units[id]:''}</li>`).join('')}</ul>`:''}
          ${item?.from?`<p class="muted small">Vidéos publiées depuis le ${dayLabel(item.from)}.</p>`:''}
          ${id==='youtube'&&item?.candidates&&!item.items?.length?`<p>${fmt(item.candidates)} résultats écartés faute de lien vérifiable avec l’œuvre.</p>`:''}</div>`;
      }).join('');
  }
  async function collect(refresh=false) {
    if(!currentUser||button.disabled)return;
    const owner=currentUser.id;
    button.disabled=true;
    status.textContent='Recherche simultanée dans les sources…';
    try {
      const payload=await radarRequest('gipsy-signals',{workId:adaptationWorkId(work),hasArchive:Boolean(work.series?.points.length),refresh});
      if(!panel.isConnected||currentUser?.id!==owner)return;
      if(payload.wikipedia?.series?.points.length) {
        const series=payload.wikipedia.series;
        work.series={...series,points:pointsOf({points:[...(work.series?.points||[]),...series.points]})};
        paintChart();
      }
      paintSources(payload);
      status.textContent=payload.cached?'Relevé conservé affiché.':'Recherche terminée. Les résultats sont détaillés par source.';
    } catch (error) {
      status.textContent=error.message;
    } finally {button.disabled=false;}
  }
  button?.addEventListener('click',()=>collect(true));
  paintChart();
  updateTrends();
  paintSources();
  if(button)collect();
  if(load)loadTrends();
  else trendsStatus.textContent='Connectez-vous pour charger les indices dans la fiche.';

}


export function paintSubgenreChart(panel,works,asOf,defaultWeeks,basis,onPeriod) {
  panel.innerHTML=`<h3>Courbe exponentielle du sous-genre</h3>
    <div class="gipsy-chart-controls">
      <label>Période<select data-subgenre-weeks>${windows.map(weeks=>`<option value="${weeks}" ${weeks===defaultWeeks?'selected':''}>${weeks} semaines</option>`).join('')}</select></label>
      <label data-subgenre-source-label hidden>Mesure<select data-subgenre-source></select></label>
    </div><div data-subgenre-chart></div>`;
  const period=panel.querySelector('[data-subgenre-weeks]'), select=panel.querySelector('[data-subgenre-source]');
  const plot=panel.querySelector('[data-subgenre-chart]');
  let cohorts;
  function paint() {
    const current=cohorts.find(item=>item.key===select.value)||cohorts[0];
    if(!current) {
      plot.innerHTML='<p class="fiction-no-chart">Les œuvres de ce sous-genre ne disposent pas de relevés hebdomadaires complets sur la période choisie. Le taux de croissance reste indisponible.</p>';
      return;
    }
    const {series,model,covered,total}=current;
    const source=series.basis==='wikipedia'?'Consultations hebdomadaires des pages Wikipédia des œuvres':series.label+' par semaine';
    const coverage=covered===1?'La courbe repose sur une seule œuvre.':'Les mêmes œuvres sont comptées chaque semaine.';
    plot.innerHTML=`<p><strong>${esc(pct(model.rate))} par semaine</strong> · R² ${fmt(model.r2)} · ${covered}/${total} œuvres couvertes</p>
      <p class="muted small">${esc(source)}. ${coverage}${model.r2<.5?' Ajustement fragile sur cette période.':''}</p>
      ${chartMarkup([{...series,color:'var(--accent)'}],[model],{asOf:current.asOf,days:Number(period.value)*7,showFit:true})}
      <details class="gipsy-measures"><summary>Valeurs et œuvres prises en compte</summary>
        <div class="table-scroll">${observationTable([series],Number(period.value)*7,current.asOf)}</div>
        <p>${current.works.map(work=>link(work.url,work.title)).join(' · ')}</p>
      </details>`;
  }
  function recalculate() {
    const previous=select.value;
    cohorts=fictionSubgenreCurves(works,asOf,Number(period.value),basis);
    select.innerHTML=cohorts.map(item=>`<option value="${esc(item.key)}">${esc(item.series.label)}</option>`).join('');
    if(cohorts.some(item=>item.key===previous))select.value=previous;
    select.closest('label').hidden=cohorts.length<2;
    paint();
  }
  select.addEventListener('change',paint);
  period.addEventListener('change',()=>{onPeriod(Number(period.value));recalculate();});
  recalculate();
}
