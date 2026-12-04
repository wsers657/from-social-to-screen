import {DAY,date,pointsOf,timestamp} from './model.js';
import {adaptationWorkId,fictionCurves,fictionSubgenreCurves,scoreFiction} from './gipsy-model.js';
import {scoreCohort} from './gipsy-scores.js';
import {chartMarkup,observationTable} from './charts.js';
import {dayLabel,esc,fmt,link,pct} from './ui.js';
import {currentUser,radarRequest} from './account.js';
import {awaitTrendsHistory,embedTrends,trendsHistoryView,trendsURLs} from './google-trends.js';

export const windows=[4,6,8,12,24];
const colors=['var(--c2)','var(--c3)','var(--c1)','var(--accent)'];

export function paintFictionChart(panel,work,asOf,defaultWeeks,onTrends=()=>{},onCaptured=()=>{}) {
  panel.dataset.storyTitle=work.title;
  work={...work};
  const storedTrends=work.trends;
  panel.innerHTML=`
    <h3>Courbe exponentielle et observations</h3>
    <div class="gipsy-chart-controls">
      <label>Période<select data-chart-weeks>${windows.map(weeks=>`<option value="${weeks}" ${weeks===defaultWeeks?'selected':''}>${weeks} semaines</option>`).join('')}</select></label>
      <label>Valeurs<select data-chart-series></select></label>
      <label data-daily-label hidden>Fréquence<select data-chart-cadence><option value="weekly">Par semaine · modèle</option><option value="daily">Par jour · consultations</option></select></label>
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
      <p class="muted small">Les indices Google Trends et les consultations peuvent contribuer au score. Les vues YouTube sont les compteurs relevés pour chaque vidéo.</p>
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
    const previous=source.value,defaultValue=curves.find(item=>item.series.basis==='merged')?.series.source||(curves.length>1?'compare':curves[0]?.series.source);
    source.innerHTML=(curves.length>1?'<option value="compare">Comparer · indice base 100</option>':'')+curves.map(({series})=>`<option value="${esc(series.source)}">${esc(series.label)}</option>`).join('');
    source.closest('label').hidden=curves.length<2;
    source.value=curves.some(({series})=>series.source===previous)||previous==='compare'&&curves.length>1?previous:defaultValue||'';
    control('[data-daily-label]').hidden=!work.series?.points.length;
    const daily=cadence.value==='daily'&&work.series?.points.length;
    source.disabled=Boolean(daily);
    const chosen=daily?[{series:{...work.series,source:'wiki-attention',label:'Attention · consultations de pages',unit:'Consultations par jour'}}]:
      curves.filter(({series})=>source.value==='compare'?series.basis!=='merged':source.value===series.source);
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
        <p class="muted small">${esc(pct(analysis.rate))} par semaine · R² ${fmt(analysis.r2)} · ${analysis.points.length} semaines${series.basis==='audience'||series.basis==='wikipedia'?' · '+fmt(analysis.volume)+' au total':''}</p>
        ${series.sources?`<p class="muted small">${esc(series.sources.join(' · '))}. Base 100 par source, moyenne à parts égales sur les mêmes semaines.</p>`:''}${reasons}</div>`;
    }).join('');
    graphic.innerHTML=(daily?'<p class="muted small">Relevés quotidiens des consultations. L’ajustement se lit dans la vue par semaine.</p>':`<div class="fiction-providers">${summaries}</div>`)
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
    embedTrends(frame,links.embed,work.title);
  }
  function changeTrendsOptions() {
    ++activeRequest;
    loadedOptions=null;
    const {geo,property,compare}=trendsOptions();
    const matches=data=>data&&data.geo===geo&&data.property===property;
    work.trends=compare?null:matches(work.trends)?work.trends:matches(storedTrends)?storedTrends:null;
    paintChart();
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
      const result=await awaitTrendsHistory({workId:adaptationWorkId(work),...options,refresh},
        ()=>panel.isConnected&&request===activeRequest&&user===currentUser?.id);
      if(!panel.isConnected||request!==activeRequest||user!==currentUser?.id)return;
      const view=trendsHistoryView(result);
      trendsChart.innerHTML=view.chart||'';
      trendsStatus.textContent=view.message+(result.archiveUnavailable?' L’écriture dans l’historique de la fiche est indisponible.':'');
      if(result.status==='collected')onCaptured();
      if(result.data) {
        if(!options.compare&&result.data.series?.length===1) {
          work.trends=result.data;
          const preferred=fictionCurves(work,asOf,options.weeks).find(item=>item.series.basis==='merged');
          if(preferred)source.value='';
          if(!options.geo&&!options.property&&result.data.series[0].points?.length)onTrends(result.data);
          paintChart();
        }
        loadedOptions=JSON.stringify(options);
        load.textContent='Actualiser l’historique';
      }
    } catch(error) {
      if(request===activeRequest&&panel.isConnected)trendsStatus.textContent=error.message;
    } finally {if(request===activeRequest)load.disabled=false;}
  }
  source.addEventListener('change',paintChart);
  cadence.addEventListener('change',paintChart);
  weeksControl.addEventListener('change',changeTrendsOptions);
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
  let sourcesPayload,activeVideo='',youtubeBusy=false;
  function paintYouTubeHistory() {
    const field=control('[data-youtube-video]'),plot=control('[data-youtube-history]');
    if(!field||!plot)return;
    const video=sourcesPayload?.youtube?.items?.find(item=>item.videoId===field.value);
    if(!video)return;
    activeVideo=field.value;
    const points=video.history||[];
    if(sourcesPayload.youtube.historyAvailable===false) {
      plot.textContent='Historique des compteurs momentanément indisponible.';
      return;
    }
    plot.innerHTML=points.length<2?`<p class="muted small">${points.length?
      'Premier relevé du '+dayLabel(points[0][0])+'. Actualisez un autre jour pour suivre le compteur.':
      'Aucun compteur public n’a été enregistré pour cette vidéo.'}</p>`:
      chartMarkup([{source:'youtube-public',label:'Vues cumulées · YouTube',points}],[],{asOf,days:29})
      +`<details class="gipsy-measures"><summary>Consulter les relevés YouTube</summary>
      <div class="table-scroll">${observationTable([{source:'youtube-public',label:'Vues cumulées',unit:'vues',points}],29,asOf)}</div></details>`;
  }
  function paintSources(payload) {
    sourcesPayload=payload;
    const wiki=payload?.wikipedia;
    const article=wiki?.article||work.article;
    const href=article?'https://en.wikipedia.org/wiki/'+encodeURIComponent(article):null;
    const wikiMessage=work.series?.points.length?` ${fmt(work.series.points.length)} relevés quotidiens, jusqu’au ${dayLabel(work.series.points.at(-1)[0])}.`:
      (wiki?.status==='unavailable'?'Historique momentanément indisponible.':wiki?.status==='not-found'?'Aucune page de l’œuvre n’a pu être identifiée avec ses crédits.':article?'Historique indisponible.':'Historique à rechercher.');
    results.innerHTML=`<div><h4>Consultations de pages</h4><p>${esc(wikiMessage)}</p>${href?link(href,'Ouvrir la page source'):''}</div>`
      +Object.entries(names).filter(([id])=>id!=='oriane'||payload?.oriane?.items?.length||payload?.oriane?.status==='not-found').map(([id,name])=>{
        const item=payload?.[id];
        const description=item?.status==='running'?'Collecte en cours.':
          item?.message||(item?.status==='not-found'?(id==='trends'?'Le titre ne figure pas dans le flux actuel.':'Aucun résultat correspondant à l’œuvre.'):
          item?.date?`Relevé du ${dayLabel(item.date)}.`:item?.items?.length?'Correspondance dans le flux actuel.':'Collecte à lancer.');
        const youtube=id==='youtube';
        const chosen=item?.items?.filter(video=>video.videoId)||[];
        if(youtube&&!chosen.some(video=>video.videoId===activeVideo))activeVideo=chosen[0]?.videoId||'';
        return `<div><h4>${esc(name)}</h4><p>${esc(description)}</p>
          ${youtube&&currentUser?`<button class="text-button" type="button" data-refresh-youtube ${youtubeBusy||button?.disabled?'disabled':''}>${youtubeBusy?'Recherche YouTube…':'Relancer la recherche YouTube'}</button>`:''}
          ${item?.items?.length?`<ul>${item.items.map(entry=>`<li>${link(entry.url,entry.title)}${Number.isFinite(entry.value)?' · '+fmt(entry.value)+' '+units[id]:''}
            ${youtube&&entry.publishedAt?' · publiée le '+dayLabel(entry.publishedAt):''}</li>`).join('')}</ul>`:''}
          ${youtube&&chosen.length?`<label>Historique des vues<select data-youtube-video>${chosen.map(video=>
            `<option value="${esc(video.videoId)}" ${video.videoId===activeVideo?'selected':''}>${esc(video.title)}</option>`).join('')}</select></label>
            <div data-youtube-history></div><p class="muted small">Compteurs observés au fil des relevés, conservés jusqu’à 29 jours.</p>`:''}
          ${item?.from?`<p class="muted small">Vidéos publiées depuis le ${dayLabel(item.from)}.</p>`:''}
          ${youtube&&item?.candidates&&!item.items?.length?`<p>${fmt(item.candidates)} résultats écartés faute de lien vérifiable avec l’œuvre.</p>`:''}</div>`;
      }).join('');
    paintYouTubeHistory();
  }
  results.addEventListener('change',event=>{
    if(event.target.matches('[data-youtube-video]'))paintYouTubeHistory();
  });
  results.addEventListener('click',async event=>{
    if(!event.target.closest('[data-refresh-youtube]')||youtubeBusy||!currentUser)return;
    const user=currentUser.id;
    if(button?.disabled)return;
    youtubeBusy=true;
    paintSources(sourcesPayload);
    try {
      const youtube=await radarRequest('gipsy-youtube',{workId:adaptationWorkId(work)});
      if(panel.isConnected&&currentUser?.id===user) {
        sourcesPayload={...sourcesPayload,youtube};
        if(youtube.archiveUnavailable)status.textContent='L’écriture dans l’historique de la fiche est indisponible.';
        onCaptured();
      }
    } catch(error) {
      if(panel.isConnected&&currentUser?.id===user)sourcesPayload={...sourcesPayload,youtube:{...sourcesPayload?.youtube,message:error.message}};
    } finally {
      youtubeBusy=false;
      if(panel.isConnected&&currentUser?.id===user)paintSources(sourcesPayload);
    }
  });
  async function collect(refresh=false) {
    if(!currentUser||button.disabled||youtubeBusy)return;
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
      status.textContent=Object.values(payload).some(item=>item?.archiveUnavailable)?
        'Des résultats sont affichés, mais leur historique n’a pas pu être enregistré.':
        payload.cached?'Relevé conservé affiché.':'Recherche terminée. Les résultats sont détaillés par source.';
      if(!payload.cached)onCaptured();
    } catch (error) {
      status.textContent=error.message;
    } finally {
      button.disabled=false;
      if(panel.isConnected&&currentUser?.id===owner)paintSources(sourcesPayload);
    }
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
    const source=series.basis==='wikipedia'?'Consultations hebdomadaires des pages des œuvres':series.label+' par semaine';
    const coverage=covered===1?'La courbe repose sur une seule œuvre.':'Les mêmes œuvres sont comptées chaque semaine.';
    const score=scoreCohort(current);
    plot.innerHTML=`<p><strong>Score ${fmt(score.value)} pt</strong> · ${esc(pct(model.rate))} par semaine · R² ${fmt(model.r2)} · ${covered}/${total} œuvres couvertes</p>
      ${score.reasons.length?`<ul class="muted small">${score.reasons.map(reason=>`<li>${esc(reason)}</li>`).join('')}</ul>`:''}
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
