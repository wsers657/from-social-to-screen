import {pointsOf} from './model.js';
import {currentUser,radarRequest} from './account.js';
import {$,esc,fmt,dayLabel,pct,link} from './ui.js';
import {adaptationWorkId,canonicalFictionLabels,fictionPlatform,gipsyRanking,isReference,lexicalScore,mergeFictionEvidence,matchesQuery,signalFor} from './gipsy-model.js';
import {paintFictionChart,paintSubgenreChart} from './fiction-charts.js';
import {observationTable} from './charts.js';
import {fictionScoreBoard} from './gipsy-scores.js';

const adaptationLabels={confirmed:'Adaptée',announced:'Adaptation annoncée',optioned:'Droits d’adaptation acquis',not_found:'Aucune adaptation repérée dans les sources consultées'};

const pageSize=12;
const pluralWorks=total=>`${fmt(total)} œuvre${total===1?'':'s'}`;
const dailyArchive=()=>document.querySelector('meta[name=radar-api]').content.replace(/\/$/,'')+'/gipsy-daily';
const platformLabel=name=>name==='Wikimedia'?'Notice publique':name;
const dateLabel=value=>value?dayLabel(value):'Date inconnue';

function viewLabel(work) {
  const value=work.counters?.views;
  if(Number.isFinite(value))return fmt(value);
  return value||work.audience?.label?.match(/^(.+?)\s+(?:de )?vues/i)?.[1]||'';
}

function sortableViews(work) {
  const value=viewLabel(work).replace(/\s/g,'').replace(',','.');
  const parts=value.match(/^(\d+(?:\.\d+)?)([KMB])?$/i);
  return parts?Number(parts[1])*({K:1e3,M:1e6,B:1e9}[parts[2]?.toUpperCase()]||1):-1;
}

const signalLabels={merged:'indice croisé',trends:'Google Trends',wikipedia:'consultations',audience:'lecture'};

function renderCard(work) {
  const label=viewLabel(work),gain=work.chart?.gain,rank=work.chart?.rank;
  const signal=work.signal;
  const delta=Number.isFinite(gain)&&gain!==0?`${gain>0?'↑':'↓'} ${fmt(Math.abs(gain))} place${Math.abs(gain)===1?'':'s'}`:
    signal?.direction==='up'||signal?.direction==='down'?`${pct(signal.model.rate)} / sem. · ${signalLabels[signal.basis]}`:'';
  const down=Number.isFinite(gain)&&gain!==0?gain<0:signal?.direction==='down';
  const missing=signal?.direction==='missing';
  return `<button class="fiction-card" type="button" data-work="${esc(adaptationWorkId(work))}">
    <span class="fiction-card-heading"><strong>${esc(work.title)}</strong>${missing?'<span class="fiction-missing" title="Série temporelle insuffisante"><span class="sr-only">Série temporelle insuffisante</span></span>':''}<span aria-hidden="true">↗</span></span>
    <span class="muted small">${esc(work.author)} · ${esc(platformLabel(fictionPlatform(work)))}</span>
    ${label||delta||rank?`<span class="fiction-card-figures">${label?`<span><strong>${esc(label)}</strong> vues</span>`:''}
      ${delta?`<span class="${down?'fiction-down':'fiction-up'}">${esc(delta)}</span>`:rank?`<span class="muted small">n° ${fmt(rank)}</span>`:''}</span>`:''}
    <span class="fiction-chips"><span class="fiction-label">${esc(work.genre)}</span><span class="fiction-label">${esc(work.subgenre)}</span></span>
    ${signal?.score?`<span class="muted small">Score exponentiel ${fmt(signal.score.value)} pt · ${signalLabels[signal.basis]}</span>`:'<span class="muted small">Score indisponible sur cette période</span>'}
    ${adaptationLabels[work.adaptation?.status]?`<span class="muted small">${esc(adaptationLabels[work.adaptation.status])}</span>`:''}
  </button>`;
}

function detailMarkup(work) {
  const adaptation=work.adaptation,counters=work.counters,editorial=work.editorial;
  const views=viewLabel(work);
  const subscribers=counters?.subscribers;
  const counterLabels=[
    views&&`${views} vues cumulées`,
    subscribers&&`${Number.isFinite(subscribers)?fmt(subscribers):subscribers} abonnements`,
    counters?.episodeLikes&&`${fmt(counters.episodeLikes.value)} J’aime sur l’épisode ${counters.episodeLikes.episode}`
  ].filter(Boolean);
  return `<h2 id="fiction-detail-title">${esc(work.title)}</h2>
    <p class="fiction-detail-meta">${esc([work.author,work.format,work.genre,work.subgenre].filter(Boolean).join(' · '))}</p>
    <section class="fiction-proof"><h3>Éléments vérifiés</h3>
      <section data-work-synopsis>${work.synopsis?`<h4>Synopsis</h4><p>${esc(work.synopsis)}</p>`:''}</section>
      ${counterLabels.length?`<p><strong>${esc(counterLabels.join(' · '))}</strong> · relevé du ${dateLabel(counters?.date||work.audience?.date)}</p>`:''}
      ${work.publicationStatus?`<p>Publication sur la plateforme · ${esc(work.publicationStatus)}</p>`:''}
      ${work.chart?`<p>${work.chart.rank?`n° ${fmt(work.chart.rank)} · `:''}${link(work.chart.url,`Classement ${work.chart.platform}`)} · ${dateLabel(work.chart.date)}</p>`:''}
      <p>${esc(adaptationLabels[adaptation?.status]||'Statut audiovisuel à vérifier')}${adaptation?.type?' · '+esc(adaptation.type):''}</p>
      <div class="button-row">${link(counters?.url||work.source,'Œuvre et données source')}${work.origin?.url?link(work.origin.url,'Origine : '+work.origin.title):''}
        ${adaptation?.url?link(adaptation.url,'Preuve audiovisuelle'):''}${(work.references||[]).map(item=>link(item.url,item.title)).join('')}</div>
    </section>
    ${editorial?`<section class="fiction-proof"><h3>Piste d’adaptation</h3><p><strong>${esc(editorial.format)}</strong></p>
      <p>${esc(editorial.reason)}</p>${editorial.audienceOpinion?`<p class="muted small">${esc(editorial.audienceOpinion)}</p>`:''}<p><strong>À vérifier</strong> · ${esc(editorial.next)}</p>
      <div class="button-row">${editorial.sources.map(item=>link(item.url,item.title)).join('')}</div></section>`:''}
    ${work.note?`<p class="muted">${esc(work.note)}</p>`:''}
    <section class="fiction-proof" data-work-credits></section>
    <div class="gipsy-work-chart" data-work-chart></div>
    <section class="gipsy-opinion" data-opinion="${esc(adaptationWorkId(work))}"></section>
    <details class="gipsy-measures fiction-proof" data-work-journal>
      <summary>Historique des collectes de cette œuvre</summary>
      <div data-work-journal-body></div>
    </details>
    <section class="gipsy-tags" data-work-tags></section>`;
}

function renderCoverage(base) {
  const works=base.works.filter(work=>!work.origin);
  const series=[...new Map(works.filter(work=>work.article&&work.series?.points.length)
    .map(work=>[work.article,work.series])).values()];
  const counters=works.filter(work=>work.counters),from=platform=>counters.filter(work=>fictionPlatform(work)===platform).length;
  return `<dl class="fiction-metrics"><div><dt>Œuvres</dt><dd>${fmt(works.length)}</dd></div>
      <div><dt>Historiques d’attention</dt><dd>${fmt(series.length)}</dd></div>
      <div><dt>Relevés quotidiens</dt><dd>${fmt(series.reduce((sum,item)=>sum+item.points.length,0))}</dd></div>
      <div><dt>Fiches avec compteurs publics</dt><dd>${fmt(counters.length)}</dd></div></dl>
    <div class="fiction-flows"><strong>Sources</strong>
      ${link('https://doc.wikimedia.org/generated-data-platform/aqs/analytics-api/reference/page-views.html',`Relevés d’attention · ${fmt(series.length)} historiques`)}
      ${link('https://www.webtoons.com/en/ranking',`WEBTOON · ${fmt(from('WEBTOON'))} fiches`)}
      ${link('https://www.royalroad.com/fictions/rising-stars',`Royal Road · ${fmt(from('Royal Road'))} fiches`)}
    </div>`;
}

const techniques={animation:'Animation',live_action:'Prises de vues réelles',hybride:'Acteurs et séquences animées'};
const screenFormats={serie:'Série',film:'Film'};
const verdicts={favorable:'Piste prometteuse',a_creuser:'À approfondir',faible:'Potentiel limité',insuffisant:'Données insuffisantes'};
const youthAges=['6+','6-9','9-12','6-15','10-15','13-15'];

const creditRoles={
  auteur:'Auteur',creation:'Création',illustration:'Illustration',edition:'Édition',realisation:'Réalisation',
  scenario:'Scénario',production:'Production',distribution:'Distribution','distribution-artistique':'Distribution artistique'
};
const checklistStates={etaye:'Étayé',a_verifier:'À vérifier',ecart:'Écart relevé'};
const orientations={developpement:'Développement à examiner',distribution:'Distribution à examiner',veille:'À garder en veille',ecarter:'À écarter'};
function opinionText(result) {
  const age=result.publicAge==='6+'?'Famille, dès 6 ans':result.publicAge?.includes('-')?result.publicAge.replace('-','–')+' ans':result.publicAge?result.publicAge+' ans':'À déterminer';
  const medium=[screenFormats[result.format],techniques[result.technique]].filter(Boolean).join(' · ');
  const genre=[result.genre,result.subgenre].filter(Boolean).join(' · ');
  const comparisons=result.comparisons?.map(item=>`<li><strong>${esc(item.title)}</strong> · ${esc(item.genres.join(', '))}
    <p>${esc(item.common)}</p><p class="muted small">${esc(item.limit)}</p>
    <p class="muted small">${item.adaptations.map(ref=>link(ref.url,`${ref.title} · ${ref.format}`)).join(' · ')}</p></li>`).join('');
  return `<p><strong>${esc(orientations[result.orientation]||verdicts[result.verdict])}</strong>${result.evaluated?` · DeepSeek · ${dayLabel(result.date)}`:''}${result.weeks?` · ${fmt(result.weeks)} semaines`:''}</p>
    ${result.orientation&&result.evaluated?`<p class="muted small">${esc(verdicts[result.verdict])}</p>`:''}
    ${result.dataReading?`<p><strong>Lecture des données</strong><br>${esc(result.dataReading)}</p>`:''}
    ${result.mediawanFit?`<p><strong>Pertinence pour Mediawan</strong><br>${esc(result.mediawanFit)}</p>`:''}
    ${medium||genre||result.publicAge?`<dl>${medium?`<dt>Format conseillé</dt><dd>${esc(medium)}</dd>`:''}
      ${result.alternative?`<dt>Autre piste</dt><dd>${esc(techniques[result.alternative])}</dd>`:''}
      ${genre?`<dt>Genre envisagé</dt><dd>${esc(genre)}</dd>`:''}
      ${result.publicAge?`<dt>Public conseillé</dt><dd>${esc(age)}${youthAges.includes(result.publicAge)?' · Piste jeunesse':''}</dd>`:''}</dl>`:''}
    ${result.genreReason?`<p><strong>Concordance des genres</strong><br>${result.genreSource?`Genre source : ${esc(result.genreSource)}. `:''}${esc(result.genreReason)}</p>`:''}
    ${result.checklist?.length?`<h4>Critères éditoriaux et de diffusion</h4><ul>${result.checklist.map(item=>
      `<li><strong>${esc(item.label)}</strong> · ${esc(checklistStates[item.state])}${item.detail?`<p>${esc(item.detail)}</p>`:''}</li>`).join('')}</ul>`:''}
    ${comparisons?`<h4>Précédents vérifiés</h4><ul>${comparisons}</ul>`:result.evaluated&&result.comparisons?`<p class="muted small">Aucun précédent suffisamment proche dans le référentiel.</p>`:''}
    ${result.rating?`<p class="muted small">${link(result.rating.url,'Âge indiqué sur l’œuvre originale')} · ${fmt(result.rating.minimum)} ans et plus</p>`:''}
    ${result.reason?`<p>${esc(result.reason)}</p>`:''}<p class="muted small"><strong>À vérifier</strong> · ${esc(result.caveat)}</p>
    <p class="muted small">${link(result.reference,'Activité Mediawan correspondante')} · Avis éditorial à valider.${result.evaluated&&!result.saved?' Avis disponible pour cette session.':''}</p>`;
}

function options(control,values,label) {
  const prior=control.value;
  const choices=[...new Set(values.filter(Boolean))].sort((a,b)=>a.localeCompare(b,'fr'));
  control.innerHTML=`<option value="">${esc(label)}</option>`+choices.map(value=>`<option value="${esc(value)}">${esc(value)}</option>`).join('');
  control.value=choices.includes(prior)?prior:'';
}

function counts(works,field) {
  return [...Map.groupBy(works,field)].map(([key,items])=>[key,items.length])
    .sort(([a],[b])=>a.localeCompare(b,'fr'));
}

function chips(values,selected,field,all) {
  return [[all,''],...values.map(([label,count])=>[`${field==='platform'?platformLabel(label):label} · ${fmt(count)}`,label])].map(([label,value])=>
    `<button class="fiction-chip" type="button" aria-pressed="${selected===value}" data-filter="${field}" data-value="${esc(value)}">${esc(label)}</button>`).join('');
}

function sortWorks(works,order,query) {
  const growth=work=>work.signal?.score?.value??-Infinity;
  const relevance=(a,b)=>lexicalScore(b,query)-lexicalScore(a,query)
    ||Number(Boolean(b.signal?.score))-Number(Boolean(a.signal?.score))
    ||(b.signal?.sources.length||0)-(a.signal?.sources.length||0)||growth(b)-growth(a);
  return [...works].sort((a,b)=>{
    const difference=order==='relevance'?relevance(a,b):order==='rising'?growth(b)-growth(a)||((b.signal?.model?.rate??-Infinity)-(a.signal?.model?.rate??-Infinity)):
      order==='rank'?(a.chart?.rank??Infinity)-(b.chart?.rank??Infinity):sortableViews(b)-sortableViews(a);
    return difference||a.title.localeCompare(b.title,'fr');
  });
}

export function initializeGipsy({onCatalog=()=>{}}={}) {
  const form=$('gipsy-form'),output=$('gipsy-results'),status=$('gipsy-status');
  const query=$('gipsy-query'),modelWindow=$('gipsy-window'),mode=$('gipsy-mode'),refresh=$('gipsy-refresh'),sort=$('gipsy-sort');
  const history=$('gipsy-history'),historyLabel=$('gipsy-history-label');
  const subgenre=$('gipsy-subgenre'),movement=$('gipsy-movement'),basis=$('gipsy-basis');
  const tag=$('gipsy-tag'),tagFilter=$('gipsy-tag-filter'),catalogueFilters=$('gipsy-catalogue-filters'),toggle=$('gipsy-filter-toggle');
  const dialog=$('fiction-dialog'),detail=$('fiction-detail-content');
  const filters={genre:'',subgenre:'',platform:''};
  let latest=null,publicCatalog,generation=0,opinions=new Map(),credits=new Map(),records=new Map(),workTrends={},tags={},visibleWorks=new Map(),scored,showAll=false,page=1;

  function render(focus=false) {
    if(!latest)return;
    const weeks=Number(modelWindow.value),metric=basis.value;
    if(scored?.catalogue!==latest.works||scored.trends!==workTrends||scored.weeks!==weeks||scored.metric!==metric) {
      const works=canonicalFictionLabels(latest.works).map(work=>{
        const entry={...work,trends:workTrends[adaptationWorkId(work)]};
        return {...entry,signal:signalFor(entry,latest.asOf,weeks,metric)};
      });
      scored={catalogue:latest.works,trends:workTrends,weeks,metric,works};
    }
    const works=scored.works.filter(work=>mode.value==='fanfiction'||!work.origin);
    const genres=counts(works,work=>work.genre);
    const scoredCount=works.filter(work=>work.signal.score).length;
    options(subgenre,works.filter(work=>!filters.genre||filters.genre===work.genre).map(work=>work.subgenre),'Tous les sous-genres');
    subgenre.value=filters.subgenre;
    if(!subgenre.value)filters.subgenre='';
    $('gipsy-coverage').hidden=Boolean(filters.subgenre);
    $('gipsy-genre-chips').innerHTML=chips(genres,filters.genre,'genre','Tous');
    $('gipsy-platform-chips').innerHTML=chips(counts(works,fictionPlatform),filters.platform,'platform','Toutes');
    visibleWorks=new Map(works.map(work=>[adaptationWorkId(work),work]));
    updateTagOptions(works);
    const browsing=showAll||latest.query||filters.platform||filters.subgenre||movement.value||tag.value||basis.value!=='any'||mode.value!=='catalogue';
    if(!browsing) {
      const board=fictionScoreBoard(works,latest.asOf,weeks,basis.value).filter(({genre})=>!filters.genre||filters.genre===genre);
      output.innerHTML=`<section aria-labelledby="fiction-genres-title"><div class="fiction-heading">
        <h2 id="fiction-genres-title" tabindex="-1">Explorer par genre et sous-genre</h2>
        <button type="button" class="text-button" data-show-all>Voir tous les scores</button></div>
        <div class="fiction-chips" role="group" aria-label="Filtrer par genre">${chips(genres,filters.genre,'genre','Tous les genres')}</div>
        <p class="muted small">${fmt(scoredCount)} / ${fmt(works.length)} œuvres avec un score sur ${weeks} semaines. Les scores de genre et de sous-genre regroupent les mêmes œuvres sur la période.</p>
        <div id="gipsy-genres">${board.map(({genre,score,subgenres})=>
          `<section class="fiction-subgenre-genre"><h3>${esc(genre)}${score?` <span class="muted small">· ${fmt(score.value)} pt</span>`:''}</h3><div class="fiction-subgenre-grid">${subgenres.map(({subgenre:name,total,score})=>
            `<a class="fiction-card type-card fiction-subgenre-card" href="#fictions/${encodeURIComponent(genre)}/${encodeURIComponent(name)}" data-subgenre-card>
              <span class="fiction-card-heading"><strong>${esc(name)}</strong><span aria-hidden="true">↗</span></span>
              <span class="small">${score?`<strong>${fmt(score.value)} pt</strong> · ${esc(pct(score.rate))} par semaine · R² ${fmt(score.r2)}`:'Score indisponible'}</span>
              <span class="muted small">${pluralWorks(total)}${score?` · ${fmt(score.covered)} avec relevés`:''}</span>
            </a>`).join('')}</div></section>`).join('')}</div></section>`;
      if(focus)$('fiction-genres-title').focus();
      return;
    }
    const selected=works.filter(work=>matchesQuery(work,latest.query)&&(!filters.genre||work.genre===filters.genre)
      &&(!subgenre.value||work.subgenre===subgenre.value)&&(!filters.platform||fictionPlatform(work)===filters.platform)
      &&(!tag.value||(tags[adaptationWorkId(work)]||[]).some(item=>item.label===tag.value)));
    const scope=mode.value==='catalogue'?null:gipsyRanking({...latest,works:selected},weeks,mode.value);
    const entries=mode.value==='catalogue'?selected:mode.value==='trending'?
      [...new Map([...selected.filter(work=>!isReference(work)&&work.signal.direction==='up'),...scope.watchlist]
        .map(work=>[adaptationWorkId(work),work])).values()]:scope.library;
    const filtered=sortWorks(entries.filter(work=>!movement.value||work.signal.direction===movement.value),sort.value,latest.query);
    const measured=filtered.filter(work=>work.signal.score).length;
    const pages=Math.max(1,Math.ceil(filtered.length/pageSize));
    page=Math.max(1,Math.min(page,pages));
    const cards=filtered.slice((page-1)*pageSize,page*pageSize);
    const group=filters.subgenre?works.filter(work=>work.subgenre===filters.subgenre&&(!filters.genre||work.genre===filters.genre)):[];
    output.innerHTML=`<section aria-labelledby="fiction-results-title"><div class="fiction-heading">
      <div><h2 id="fiction-results-title" tabindex="-1">${esc(filters.subgenre||filters.genre||'Les œuvres')}</h2><p class="muted small">${filters.subgenre&&filters.genre?esc(filters.genre)+' · ':''}${pluralWorks(filtered.length)} · ${fmt(measured)} avec score sur ${weeks} semaines${sort.value==='relevance'?' · Tri par pertinence':''}</p></div>
      <button type="button" class="text-button" data-reset-genres>Retour aux sous-genres</button></div>
      ${group.length?'<section class="panel fiction-subgenre-analysis" id="fiction-subgenre-analysis"></section><div class="fiction-heading"><h3>Œuvres du sous-genre</h3></div>':''}
      ${cards.length?`<div class="fiction-grid">${cards.map(renderCard).join('')}</div>`:'<p class="empty">Aucune œuvre ne correspond à ces filtres.</p>'}
      ${pages>1?`<nav class="fiction-pagination" aria-label="Pagination">
        <button class="secondary-button" type="button" data-page="${page-1}" ${page===1?'disabled':''}>Précédent</button><span>Page ${page} sur ${pages}</span>
        <button class="secondary-button" type="button" data-page="${page+1}" ${page===pages?'disabled':''}>Suivant</button></nav>`:''}</section>`;
    if(group.length)paintSubgenreChart($('fiction-subgenre-analysis'),group,latest.asOf,weeks,basis.value,value=>{modelWindow.value=String(value);});
    if(focus)$('fiction-results-title').focus();
  }

  function applyFilter(button) {
    const field=button.dataset.filter;
    filters[field]=button.dataset.value;
    if(field==='genre') {
      filters.subgenre=subgenre.value='';
      if(location.hash.startsWith('#fictions/'))historyReplace();
    }
    page=1;
    render(output.contains(button));
  }

  function reset() {
    showAll=false;
    page=1;
    filters.genre=filters.subgenre=filters.platform=query.value=latest.query=subgenre.value=movement.value=tag.value='';
    historyReplace();
    basis.value='any';
    mode.value='catalogue';
    render(true);
  }

  output.addEventListener('click',event=>{
    const button=event.target.closest('button');
    if(!button||!latest)return;
    if(button.dataset.filter){applyFilter(button);return;}
    if(button.hasAttribute('data-show-all')){showAll=true;sort.value='rising';page=1;render(true);return;}
    if(button.hasAttribute('data-reset-genres')){reset();return;}
    if(button.dataset.page){page=Number(button.dataset.page);render(true);return;}
    const work=visibleWorks.get(button.dataset.work);
    if(!work)return;
    detail.dataset.work=button.dataset.work;
    $('fiction-detail-source').textContent=platformLabel(fictionPlatform(work));
    detail.innerHTML=detailMarkup(work);
    paintFictionChart(detail.querySelector('[data-work-chart]'),work,latest.asOf,Number(modelWindow.value),data=>{
      const id=adaptationWorkId(work),previous=workTrends[id];
      if(previous&&(previous.end>data.end||previous.end===data.end&&previous.start<data.start))return;
      workTrends={...workTrends,[id]:data};
    },()=>{if(detail.querySelector('[data-work-journal]')?.open)loadWorkRecord(work,false);});
    paintTags(detail.querySelector('[data-work-tags]'),button.dataset.work);
    paintOpinions();
    paintWorkCredits();
    paintWorkRecord(work);
    dialog.showModal();
    detail.querySelector('[data-work-journal]').addEventListener('toggle',event=>{
      if(event.target.open&&currentUser)loadWorkRecord(work,false);
    });
    if(currentUser) {
      loadWorkRecord(work,true);
      loadWorkCredits(button.dataset.work);
    }
  });

  dialog.addEventListener('close',()=>{
    detail.replaceChildren();
    if(location.hash.startsWith('#fictions')) {
      const id=detail.dataset.work;
      render();
      ([...output.querySelectorAll('button[data-work]')].find(button=>button.dataset.work===id)||$('fiction-results-title'))?.focus();
    }
  });
  function historyReplace() {
    globalThis.history.replaceState(null,'','#fictions');
  }

  function applyFictionRoute() {
    const [route,encodedGenre,encodedSubgenre]=location.hash.slice(1).split('/');
    if(route!=='fictions')return;
    if(encodedGenre&&encodedSubgenre) {
      try {
        filters.genre=decodeURIComponent(encodedGenre);
        filters.subgenre=decodeURIComponent(encodedSubgenre);
      } catch {
        filters.genre=filters.subgenre='';
      }
    } else {
      filters.genre=filters.subgenre='';
    }
    page=1;
    render();
  }
  window.addEventListener('hashchange',()=>{
    if(dialog.open)dialog.close();
    applyFictionRoute();
  });
  applyFictionRoute();


  toggle.addEventListener('click',()=>{
    catalogueFilters.hidden=!catalogueFilters.hidden;
    toggle.setAttribute('aria-expanded',String(!catalogueFilters.hidden));
  });
  catalogueFilters.addEventListener('click',event=>{
    const button=event.target.closest('[data-filter]');
    if(button&&latest)applyFilter(button);
  });

  function updateTagOptions(works=[...visibleWorks.values()]) {
    const labels=Object.values(tags).flat().map(item=>item.label);
    options(tag,labels,'Toutes mes étiquettes');
    tagFilter.hidden=!currentUser||!labels.length;
    $('gipsy-tag-suggestions').innerHTML=[...new Set([...labels,...works.flatMap(work=>[work.genre,work.subgenre])])]
      .filter(Boolean).map(label=>`<option value="${esc(label)}"></option>`).join('');
  }

  function paintTags(panel,id) {
    const saved=tags[id]||[];
    panel.innerHTML=`<h3>Étiquettes de veille</h3>${saved.length?`<div class="gipsy-tag-list">${saved.map((item,index)=>
      `<span class="tag-chip">${esc(item.type)} · ${esc(item.label)} <button type="button" data-remove-fiction-tag="${index}" aria-label="Retirer ${esc(item.label)}">×</button></span>`).join('')}</div>`:''}
      ${currentUser?`<div class="gipsy-chart-controls">
        <label>Type<select data-fiction-tag-type><option>Genre</option><option>Sous-genre</option><option>Thème</option></select></label>
        <label>Étiquette<input data-fiction-tag-name maxlength="55" placeholder="Saisir une étiquette" list="gipsy-tag-suggestions"></label>
        <button type="button" class="text-button" data-add-fiction-tag>Ajouter l’étiquette</button>
      </div>`:'<p class="muted small"><a href="#account">Connectez-vous</a> pour ajouter vos étiquettes.</p>'}<p class="muted small" data-fiction-tag-status role="status"></p>`;
  }

  detail.addEventListener('click',async event=>{
    const button=event.target.closest('[data-add-fiction-tag],[data-remove-fiction-tag]');
    if(!button||!currentUser)return;
    const panel=button.closest('[data-work-tags]'),workId=button.closest('[data-work]').dataset.work;
    const remove=button.hasAttribute('data-remove-fiction-tag'),status=panel.querySelector('[data-fiction-tag-status]');
    const value=remove?(tags[workId]||[])[Number(button.dataset.removeFictionTag)]:
      {type:panel.querySelector('[data-fiction-tag-type]').value,label:panel.querySelector('[data-fiction-tag-name]').value.trim()};
    if(!value?.label){status.textContent='Saisissez une étiquette.';return;}
    const user=currentUser.id;
    button.disabled=true;
    try {
      const result=await radarRequest('gipsy-tags',{workId,...value,remove});
      if(currentUser?.id!==user)return;
      const filtered=Boolean(tag.value);
      tags=result;
      if(filtered)render();
      else updateTagOptions();
      paintTags(panel,workId);
      panel.querySelector('[data-fiction-tag-status]').textContent=remove?'Étiquette retirée.':'Étiquette enregistrée.';
    } catch (error) {
      if(currentUser?.id===user)status.textContent=error.message;
    } finally {button.disabled=false;}
  });

  const archiveLabels={synopsis:'Synopsis',wikipedia:'Consultations de pages',youtube:'Vidéos YouTube',
    oriane:'Publications Oriane',twitch:'Chaînes Twitch',trends:'Historique Google Trends',
    'trends-rss':'Recherches du moment',credits:'Crédits',deepseek:'Avis DeepSeek'};
  const providerLabels={wikipedia:'Wikipédia',perplexity:'Perplexity',apify:'Apify',searchapi:'SearchAPI'};
  const archiveStatuses={found:'Résultat trouvé',collected:'Collecte réussie','not-found':'Aucun résultat',unavailable:'Source indisponible'};

  function paintWorkRecord(work) {
    const synopsisPanel=detail.querySelector('[data-work-synopsis]');
    const journalPanel=detail.querySelector('[data-work-journal-body]');
    if(!synopsisPanel||!journalPanel)return;
    const state=records.get(adaptationWorkId(work)),record=state?.data,synopsis=record?.synopsis;
    const text=work.synopsis||synopsis?.text;
    if(text) {
      const credit=work.synopsis?'':`<p class="muted small">${link(synopsis.url,synopsis.provider==='wikipedia'?'Wikipédia':'Page source repérée par Perplexity')}
        ${synopsis.date?' · '+dayLabel(synopsis.date):''}${synopsis.license?' · '+esc(synopsis.license)+' · extrait':''}
        ${synopsis.revision?' · '+link('https://en.wikipedia.org/w/index.php?oldid='+encodeURIComponent(synopsis.revision),'Version consultée'):''}</p>`;
      synopsisPanel.innerHTML=`<h4>Synopsis</h4><p>${esc(text)}</p>${credit}
        ${synopsis?.archiveUnavailable?'<p class="muted small">Le synopsis est disponible pour cette session. L’enregistrement est indisponible.</p>':''}`;
    } else {
      const message=state?.busy?'Recherche d’un synopsis sourcé…':state?.error||
        (synopsis?.status==='running'?'La recherche est en cours dans un autre onglet.':
          synopsis?.status==='unavailable'?'La source du synopsis est momentanément indisponible.':
          currentUser?'Aucun synopsis suffisamment fiable n’a été trouvé.':'Connectez-vous pour rechercher un synopsis.');
      synopsisPanel.innerHTML=`<h4>Synopsis</h4><p class="muted small" role="status">${esc(message)}</p>
        ${currentUser&&!state?.busy?`<button class="text-button" type="button" data-retry-synopsis>${synopsis?.status==='running'?'Reprendre la lecture':'Rechercher le synopsis'}</button>`:''}`;
    }
    const items=record?.journal||[];
    journalPanel.innerHTML=!currentUser?'<p class="muted small">Connectez-vous pour consulter les collectes conservées.</p>':
      items.length?`<ul>${items.map(row=>`<li><strong>${esc(archiveLabels[row.channel])}</strong>
        · ${esc(archiveStatuses[row.status]||row.status)} · ${dayLabel(row.date)}
        ${providerLabels[row.provider]&&row.channel!=='wikipedia'?' · '+esc(providerLabels[row.provider]):''}
        ${Number.isFinite(row.count)?' · '+fmt(row.count)+' éléments':''}
        ${row.url?' · '+link(row.url,'Source'):''}
        <details data-archive-entry data-channel="${esc(row.channel)}" data-date="${esc(row.date)}"><summary>Consulter le relevé</summary>
          <div class="muted small" role="status">Relevé à charger.</div>
        </details></li>`).join('')}</ul>
        ${record.next?`<button class="text-button" type="button" data-more-archive ${state?.busy?'disabled':''}>Charger les relevés précédents</button>`:''}`:
        `<p class="muted small">${esc(state?.busy?'Chargement de l’historique…':state?.error||'Aucune collecte enregistrée pour cette œuvre.')}</p>`;
  }

  async function loadWorkRecord(work,collect,retry=false,before=null) {
    const id=adaptationWorkId(work),active=records;
    if(!currentUser||active.get(id)?.busy)return;
    const previous=active.get(id)?.data;
    active.set(id,{data:previous,busy:true});
    paintWorkRecord(work);
    paintOpinions();
    try {
      const data=await radarRequest('gipsy-record',{workId:id,collect,retry,before});
      if(before&&previous?.journal)data.journal=[...previous.journal,...data.journal];
      active.set(id,{data});
      if(active===records)for(const opinion of data.opinions||[]) {
        const key=opinionKey(id,opinion.weeks);
        if(!opinions.has(key))opinions.set(key,{result:opinion});
      }
    } catch(error) {active.set(id,{data:previous,error:error.message});}
    if(active===records&&detail.dataset.work===id) {paintWorkRecord(work);paintOpinions();}
  }

  detail.addEventListener('click',event=>{
    const id=detail.dataset.work,work=visibleWorks.get(id);
    if(!work)return;
    if(event.target.closest('[data-retry-synopsis]'))loadWorkRecord(work,true,true);
    if(event.target.closest('[data-more-archive]'))loadWorkRecord(work,false,false,records.get(id)?.data?.next);
  });

  function captureMarkup(capture) {
    const series=Array.isArray(capture.series)?capture.series:capture.series?[capture.series]:[];
    const dated=series.filter(item=>item.points?.length).map(item=>({...item,source:item.source||item.label,
      unit:item.unit||'Indice de recherche'}));
    const last=dated.map(item=>item.points.at(-1)[0]).sort().at(-1);
    const items=capture.items||capture.credits||[];
    return `${capture.text?`<p>${esc(capture.text)}</p>`:''}
      ${capture.verdict?`<p>${esc(verdicts[capture.verdict]||capture.verdict)}${capture.genre?' · '+esc(capture.genre):''}</p>`:''}
      ${capture.caveat?`<p>${esc(capture.caveat)}</p>`:''}
      ${items.length?`<ul>${items.map(row=>`<li>${row.url?link(row.url,row.title||row.name):esc(row.name||row.title)}
        ${row.role?' · '+esc(creditRoles[row.role]||row.role):''}
        ${Number.isFinite(row.value)?' · '+fmt(row.value):''}</li>`).join('')}</ul>`:''}
      ${last?`<div class="table-scroll">${observationTable(dated,365,last)}</div>`:''}
      ${!capture.text&&!capture.verdict&&!items.length&&!last?`<p>${esc(archiveStatuses[capture.status]||'Aucune donnée supplémentaire.')}</p>`:''}`;
  }
  detail.addEventListener('toggle',async event=>{
    const entry=event.target;
    if(!entry.matches?.('[data-archive-entry]')||!entry.open||entry.dataset.loaded||!currentUser)return;
    const panel=entry.querySelector('div');
    entry.dataset.loaded='true';
    panel.textContent='Chargement du relevé…';
    try {
      const result=await radarRequest('gipsy-record',{workId:detail.dataset.work,
        entry:{channel:entry.dataset.channel,date:entry.dataset.date}});
      if(panel.isConnected)panel.innerHTML=captureMarkup(result);
    } catch(error) {
      if(panel.isConnected)panel.textContent=error.message;
      delete entry.dataset.loaded;
    }
  },true);

  function paintWorkCredits() {
    const panel=detail.querySelector('[data-work-credits]');
    if(!panel)return;
    const state=credits.get(detail.dataset.work),result=state?.result;
    const rows=result?.data?.credits||[],sources=result?.data?.sources||[];
    const status=state?.busy?'Recherche des crédits avec Perplexity…':state?.error||
      (result?.status==='running'?'Une recherche est déjà en cours.':
      result?.status==='not-configured'?'L’administrateur doit connecter Perplexity pour rechercher les crédits.':
      result?.status==='stale'?'Dernier relevé disponible. La nouvelle recherche est indisponible.':
      result&&!rows.length?'Aucun crédit explicite dans les résultats consultés.':'');
    const groups=[['original','Œuvre originale'],['adaptation','Adaptation audiovisuelle']];
    const creditsList=groups.map(([stage,label])=>{
      const items=rows.filter(row=>row.stage===stage);
      return items.length?`<h4>${label}</h4><ul>${items.map(row=>
        `<li><strong>${esc(creditRoles[row.role])}</strong> · ${esc(row.name)} · ${link(row.url,'Pièce source')}</li>`).join('')}</ul>`:'';
    }).join('');
    panel.innerHTML=`<h3>Crédits</h3>${creditsList}
      ${!rows.length&&sources.length?`<p>Sources à examiner · ${sources.map(source=>link(source.url,source.title)).join(' · ')}</p>`:''}
      ${result?.collected_at?`<p class="muted small">Recherche Perplexity du ${dayLabel(result.collected_at)}</p>`:''}
      <p class="muted small" role="status" ${status?'':'hidden'}>${esc(status)}</p>
      ${result?.archiveUnavailable?'<p class="muted small">L’écriture de ce relevé dans l’historique de la fiche est indisponible.</p>':''}
      ${!currentUser?'<p class="muted small"><a href="#account">Connectez-vous</a> pour consulter les crédits recherchés.</p>':
        !state?.busy&&(state?.error||['running','not-configured','stale'].includes(result?.status))?
          '<button class="text-button" type="button" data-load-work-credits>Réessayer</button>':''}`;
  }
  async function loadWorkCredits(id) {
    const active=credits;
    if(!currentUser||active.get(id)?.busy)return;
    active.set(id,{...active.get(id),busy:true});
    paintWorkCredits();
    paintOpinions();
    try {
      active.set(id,{result:await radarRequest('gipsy-credits',{workId:id})});
    } catch(error) {active.set(id,{result:active.get(id)?.result,error:error.message});}
    if(active===credits&&detail.dataset.work===id) {
      paintWorkCredits();paintOpinions();
      const work=visibleWorks.get(id);
      if(work&&detail.querySelector('[data-work-journal]')?.open)loadWorkRecord(work,false);
    }
  }
  detail.addEventListener('click',event=>{
    if(event.target.closest('[data-load-work-credits]'))loadWorkCredits(detail.dataset.work);
  });

  const opinionWeeks=()=>Number(detail.querySelector('[data-chart-weeks]')?.value||modelWindow.value);
  const opinionKey=(id,weeks)=>JSON.stringify([id,weeks]);

  function paintOpinions() {
    const panel=detail.querySelector('[data-opinion]');
    if(!panel)return;
    const id=panel.dataset.opinion,weeks=opinionWeeks();
    const state=opinions.get(opinionKey(id,weeks));
    panel.innerHTML=`<h3>Potentiel d’adaptation</h3>
      ${currentUser?`<div aria-live="polite">${state?.result?opinionText(state.result):''}
        ${state?.result?.verdict==='insuffisant'&&records.get(id)?.data?.synopsis?.text?
          '<p class="muted small">Un synopsis est disponible. Relancez l’analyse pour le prendre en compte.</p>':''}
        ${state?.error?`<p class="muted small">${esc(state.error)}</p>`:''}</div>
        <button class="text-button" type="button" data-request-opinion ${state?.busy||records.get(id)?.busy||credits.get(id)?.busy?'disabled':''}>
          ${state?.busy?'DeepSeek analyse…':`Analyser avec DeepSeek · ${weeks} semaines`}</button>
        ${state?.busy?'<p class="muted small" role="status">Analyse de l’œuvre en cours.</p>':''}`:
        '<p class="muted small"><a href="#account">Connectez-vous</a> pour lancer l’analyse de cette œuvre.</p>'}`;
  }

  detail.addEventListener('change',event=>{
    if(event.target.matches('[data-chart-weeks]'))paintOpinions();
  });

  detail.addEventListener('click',async event=>{
    const button=event.target.closest('[data-request-opinion]');
    if(!button||!currentUser)return;
    const id=button.closest('[data-opinion]').dataset.opinion,active=opinions,weeks=opinionWeeks();
    const cacheKey=opinionKey(id,weeks);
    const previous=active.get(cacheKey);
    if(previous?.busy)return;
    active.set(cacheKey,{result:previous?.result,busy:true});
    paintOpinions();
    try {
      const result=await radarRequest('gipsy-adaptation',{workId:id,weeks});
      active.set(cacheKey,{result});
    } catch (error) {
      active.set(cacheKey,{result:previous?.result,error:error.message});
    }
    if(active===opinions&&detail.dataset.work===id&&opinionWeeks()===weeks) {
      paintOpinions();
      const work=visibleWorks.get(id);
      if(work&&detail.querySelector('[data-work-journal]')?.open)loadWorkRecord(work,false);
    }
  });

  async function loadPublic() {
    if(!publicCatalog)publicCatalog=Promise.all([
      fetch('./gipsy.json').then(response=>{if(!response.ok)throw Error('Catalogue indisponible.');return response.json();}),
      fetch('./gipsy-audience.json').then(response=>{if(!response.ok)throw Error('Relevé de plateforme indisponible.');return response.json();}).catch(()=>null),
      fetch('./gipsy-history.json').then(response=>response.ok?response.json():null).catch(()=>null),
      fetch(dailyArchive(),{signal:AbortSignal.timeout(3000)}).then(response=>response.ok?response.json():[]).catch(()=>[])
    ]).then(([catalog,evidence,archive,daily])=>{
      const series={...archive?.series},asOf=new Date().toISOString().slice(0,10);
      for(const row of Array.isArray(daily)?daily:[])if(Array.isArray(row.points)) {
        const earlier=series[row.article];
        series[row.article]={...earlier,source:'wikipedia',url:row.url,
          points:pointsOf({points:[...(earlier?.points||[]),...row.points]},asOf)};
      }
      const history={...archive,series};
      // Seules les fiches complètes (synopsis sourcé et genre identifié) sont visibles.
      catalog=catalog.filter(work=>work.synopsis?.trim()&&work.genre!=='Autres récits');
      return {asOf,catalog,evidence,history,works:mergeFictionEvidence(catalog,evidence)
        .map(work=>({...work,series:series[work.article]||null}))};
    }).catch(error=>{publicCatalog=null;throw error;});

    return publicCatalog;
  }

  async function loadHistory() {
    if(!currentUser)return;
    const version=generation;
    try {
      const entries=await radarRequest('gipsy-history');
      if(version!==generation)return;
      history.innerHTML='<option value="">Choisir un relevé</option>'+entries.map((item,index)=>`<option value="${index+1}" data-query="${esc(item.query)}">${esc(item.query||'Tous les genres')} · ${dayLabel(item.collected_at)}</option>`).join('');
      historyLabel.hidden=!entries.length;
    } catch {if(version===generation)historyLabel.hidden=true;}
  }

  async function search(online=false,force=false) {
    const version=++generation;
    const term=query.value.trim(), fetchOnline=online&&Boolean(currentUser);
    try {
      const base=await loadPublic();
      if(version!==generation)return;
      latest={...base,query:term};
      $('gipsy-coverage').innerHTML=renderCoverage(base);
      onCatalog(base.works.filter(work=>!work.origin).length);
      const lastDay=Object.values(base.history.series).map(series=>series.points.at(-1)?.[0]).filter(Boolean).sort().at(-1);
      status.textContent=[lastDay?`Relevés d’attention jusqu’au ${dayLabel(lastDay)}`:'',base.evidence?.date?`compteurs des plateformes relevés le ${dayLabel(base.evidence.date)}`:''].filter(Boolean).join(' · ');
      render();
      if(!fetchOnline)return;
      refresh.disabled=true;
      form.setAttribute('aria-busy','true');
      status.textContent='Relevé public affiché · vérification des références en cours…';
      const result=await radarRequest('gipsy',{query:term,refresh:force});
      if(version!==generation)return;
      if(!Array.isArray(result.works))throw Error('Actualisation momentanément indisponible.');
      latest={...base,query:term,works:mergeFictionEvidence([...base.catalog,...result.works],base.evidence).map(work=>({...work,series:base.history?.series?.[work.article]||work.series||null}))};
      status.textContent=`Références ${result.cached?'conservées':'vérifiées'} le ${dayLabel(result.collected_at)}.`;
      $('gipsy-coverage').innerHTML=renderCoverage(latest);
      onCatalog(latest.works.filter(work=>!work.origin).length);
      render();
      loadHistory();
    } catch (error) {
      if(version===generation)status.textContent=latest?`Relevé public affiché · ${error.message}`:error.message;
    } finally {
      if(version===generation) {
        refresh.disabled=false;
        form.setAttribute('aria-busy','false');
      }
    }
  }
  form.addEventListener('submit',event=>event.preventDefault());
  query.addEventListener('input',()=>{if(latest){latest.query=query.value.trim();page=1;render();}});
  refresh.addEventListener('click',()=>search(true,true));
  for(const control of [mode,modelWindow,subgenre,movement,basis,tag,sort])control.addEventListener('change',()=>{if(control===sort)showAll=true;if(control===subgenre){filters.subgenre=subgenre.value;historyReplace();}page=1;render();});
  history.addEventListener('change',()=>{if(history.value){query.value=history.selectedOptions[0].dataset.query;search(true);}});
  document.addEventListener('accountchange',()=>{
    refresh.hidden=!currentUser;
    if(dialog.open)dialog.close();
    latest=null;
    opinions=new Map();
    credits=new Map();
    records=new Map();
    workTrends={};
    tags={};
    output.replaceChildren();
    historyLabel.hidden=true;
    search();
    if(currentUser) {
      loadHistory();
      const user=currentUser.id;
      radarRequest('gipsy-trends').then(result=>{
        if(currentUser?.id===user){workTrends={...result,...workTrends};if(!dialog.open)render();}
      }).catch(()=>{});
      radarRequest('gipsy-tags').then(result=>{if(currentUser?.id===user){tags=result;render();}}).catch(()=>{});
    }
  });
  search();
}
