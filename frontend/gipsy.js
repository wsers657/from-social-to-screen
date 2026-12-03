import {currentUser,radarRequest} from './account.js';
import {$,esc,fmt,dayLabel,pct,link} from './ui.js';
import {adaptationWorkId,gipsyRanking,mergeFictionEvidence,metricLabels} from './gipsy-model.js';

const adaptationLabels={confirmed:'Adaptée',announced:'Adaptation annoncée',optioned:'Droits d’adaptation acquis',not_found:'Aucune adaptation repérée dans les sources consultées'};

function renderMeasure(result,group=false) {
  if(!result?.rising) {
    return group?`<p class="muted small">${result?'La hausse du groupe n’est pas confirmée.':'Pas assez d’œuvres mesurées ensemble pour évaluer ce groupe.'}</p>`:'';
  }
  const label=metricLabels[result.metric];
  const coverage=group?` · ${result.covered}/${result.total} œuvres comparables`:'';
  return `<p class="muted small">${esc(label)} · ${esc(result.platformLabel)}${coverage} · R² ${fmt(result.r2)}</p>
    <details class="gipsy-measures"><summary>${esc(label)} par semaine</summary><ul>${result.points.map(([date,value])=>`<li>${dayLabel(date)} · ${fmt(value)}</li>`).join('')}</ul>
    ${result.url?`<p>${link(result.url,'Provenance des mesures')}</p>`:''}</details>`;
}

function renderWork(work) {
  const adaptation=work.adaptation,counters=work.counters;
  const label=adaptationLabels[adaptation?.status]||'Adaptation audiovisuelle à vérifier';
  const status=adaptation?.type?`${label} · ${adaptation.type}`:label;
  const places=work.chart?.gain;
  const rank=places>0&&!work.measures?` · n° ${fmt(work.chart.rank)} · +${fmt(places)} place${places>1?'s':''}`:'';
  const rate=work.measures?.rising?` · ${pct(work.measures.rate)} par semaine`:'';
  const totalViews=Number.isFinite(counters?.views)?fmt(counters.views):counters?.views;
  const views=work.chart&&!work.measures&&totalViews?` · ${totalViews} vues cumulées`:'';
  const counterLabels=counters?[
    totalViews&&`${totalViews} vues cumulées`,
    counters.subscribers&&`${fmt(counters.subscribers)} abonnements`,
    counters.episodeLikes&&`${fmt(counters.episodeLikes.value)} J’aime sur l’épisode ${counters.episodeLikes.episode} (publié le ${dayLabel(counters.episodeLikes.published)})`
  ].filter(Boolean):[];
  return `<details class="gipsy-work"><summary>${esc(work.title)} <span class="muted small">${esc(work.author+rate+rank+views)}</span></summary>
    <p class="muted small">${esc([work.format,work.genre,work.subgenre,status].join(' · '))}</p>
    ${counterLabels.length?`<p class="muted small">${esc(counterLabels.join(' · '))} · page consultée le ${dayLabel(counters.date)} · ${link(counters.url,'Voir les compteurs')}</p>`:''}
    ${work.note?`<p>${esc(work.note)}</p>`:''}
    <p>${link(work.source,'Œuvre et crédits')}${work.origin?.url?' · '+link(work.origin.url,'Origine : '+work.origin.title):''}${adaptation?.url?' · '+link(adaptation.url,'Preuve audiovisuelle'):''}</p>
    ${renderMeasure(work.measures)}<section class="gipsy-opinion" data-opinion="${esc(adaptationWorkId(work))}"></section></details>`;
}

function renderGroups(groups) {
  const rate=result=>result?.rising?`<span>${esc(pct(result.rate))} par semaine</span>`:'';
  return groups.map(genre=>`<section class="gipsy-genre"><div class="panel-heading"><h3>${esc(genre.name)}</h3>${rate(genre.measure)}</div>
    ${renderMeasure(genre.measure,true)}
    ${genre.subgenres.map(group=>`<div class="gipsy-subgenre"><div class="gipsy-subgenre-heading"><h4>${esc(group.name)}</h4>${rate(group.measure)}</div>
      ${renderMeasure(group.measure,true)}${group.works.map(renderWork).join('')}</div>`).join('')}</section>`).join('');
}

function renderWatchlist(works) {
  const sources=[
    {name:'WEBTOON',heading:'Webtoons en hausse dans le classement',label:'Classement WEBTOON anglophone',
      note:'La variation affichée est un nombre de places gagnées.'},
    {name:'Royal Road',heading:'Romans originaux repérés sur Royal Road',label:'Royal Road · Rising Stars',
      note:'La plateforme a retenu ces romans dans son classement Rising Stars.'}
  ];
  return sources.map(source=>{
    const selected=works.filter(work=>work.chart.platform===source.name);
    if(!selected.length)return '';
    const sample=selected[0].chart;
    return `<section class="gipsy-genre"><h3>${esc(source.heading)}</h3>
      <p class="muted small">${link(sample.url,source.label)}, consulté le ${dayLabel(sample.date)}. ${esc(source.note)} Pour mesurer la hausse du lectorat, il faut plusieurs semaines de données.</p>
      ${selected.map(renderWork).join('')}</section>`;
  }).join('');
}

const techniques={animation:'Animation',live_action:'Prises de vues réelles',hybride:'Acteurs et séquences animées'};
const screenFormats={serie:'Série',film:'Film'};
const verdicts={favorable:'Piste prometteuse',a_creuser:'À approfondir',faible:'Potentiel limité',insuffisant:'Données insuffisantes'};
const youthAges=['6+','6-9','9-12','6-15','10-15','13-15'];

function opinionText(result) {
  const age=result.publicAge==='6+'?'Famille, dès 6 ans':result.publicAge?.includes('-')?result.publicAge.replace('-','–')+' ans':result.publicAge?result.publicAge+' ans':'À déterminer';
  const medium=[screenFormats[result.format],techniques[result.technique]].filter(Boolean).join(' · ');
  const genre=[result.genre,result.subgenre].filter(Boolean).join(' · ');
  return `<p><strong>${esc(verdicts[result.verdict])}</strong>${result.evaluated?` · DeepSeek · ${dayLabel(result.date)}`:''}</p>
    <dl><dt>Format conseillé</dt><dd>${esc(medium||'À déterminer')}</dd>
      ${result.alternative?`<dt>Autre piste</dt><dd>${esc(techniques[result.alternative])}</dd>`:''}
      <dt>Genre envisagé</dt><dd>${esc(genre||'À déterminer')}</dd>
      <dt>Public conseillé</dt><dd>${esc(age)}${youthAges.includes(result.publicAge)?' · Piste jeunesse':''}</dd></dl>
    ${result.rating?`<p class="muted small">${link(result.rating.url,'Âge indiqué sur l’œuvre originale')} · ${fmt(result.rating.minimum)} ans et plus</p>`:''}
    <p>${esc(result.reason)}</p><p class="muted small"><strong>À vérifier</strong> · ${esc(result.caveat)}</p>
    <p class="muted small">${link(result.reference,'Activité Mediawan correspondante')} · Avis éditorial à valider.${result.evaluated&&!result.saved?' Avis disponible pour cette session.':''}</p>`;
}

export function initializeGipsy() {
  const form=$('gipsy-form'),output=$('gipsy-results'),status=$('gipsy-status');
  const query=$('gipsy-query'),window=$('gipsy-window'),mode=$('gipsy-mode'),refresh=$('gipsy-refresh');
  const history=$('gipsy-history'),historyLabel=$('gipsy-history-label');
  let latest=null,publicCatalog,generation=0,opinions=new Map();

  function render() {
    if(!latest)return;
    const result=gipsyRanking(latest,Number(window.value),mode.value);
    if(mode.value!=='trending') {
      output.innerHTML=`<section class="gipsy-genre"><h3>Références éditoriales</h3>${result.library.map(renderWork).join('')||'<p class="empty">Aucune référence pour cette recherche.</p>'}</section>`;
      paintOpinions();
      return;
    }
    const empty=query.value.trim()&&!result.eligible?'Aucune fiction originale correspondante.'
      :result.measured?'Aucune croissance d’audience confirmée dans cette sélection.':'Historique d’audience insuffisant pour calculer une tendance sur cette fenêtre.';
    output.innerHTML=`<h3>Tendances d’audience mesurées</h3>
      ${renderGroups(result.groups)||`<p class="empty">${empty}</p>`}${renderWatchlist(result.watchlist)}`;
    paintOpinions();
  }

  function paintOpinions(only) {
    for(const panel of output.querySelectorAll('[data-opinion]')) {
      const id=panel.dataset.opinion;
      if(only&&only!==id)continue;
      const state=opinions.get(id);
      panel.innerHTML=`<h5>Potentiel d’adaptation</h5><div aria-live="polite">${state?.result?opinionText(state.result):
        currentUser?`<button class="text-button" type="button" data-request-opinion ${state?.busy?'disabled':''}>${state?.busy?'DeepSeek analyse…':'Évaluer avec DeepSeek'}</button>
        ${state?.error?`<p class="muted small">${esc(state.error)}</p>`:''}`:'<p class="muted small"><a href="#account">Connectez-vous</a> pour évaluer le format et le public avec DeepSeek.</p>'}</div>`;
    }
  }

  output.addEventListener('click',async event=>{
    const button=event.target.closest('[data-request-opinion]');
    if(!button||!currentUser)return;
    const id=button.closest('[data-opinion]').dataset.opinion,active=opinions;
    if(active.get(id)?.busy)return;
    active.set(id,{busy:true});
    paintOpinions(id);
    try {
      const result=await radarRequest('gipsy-adaptation',{workId:id});
      active.set(id,{result});
    } catch (error) {
      active.set(id,{error:error.message});
    }
    if(active===opinions)paintOpinions(id);
  });

  async function loadPublic() {
    if(!publicCatalog)publicCatalog=Promise.all([
      fetch('./gipsy.json').then(response=>{if(!response.ok)throw Error('Catalogue indisponible.');return response.json();}),
      fetch('./gipsy-audience.json').then(response=>{if(!response.ok)throw Error('Relevé de plateforme indisponible.');return response.json();}).catch(()=>null)
    ]).then(([catalog,evidence])=>({asOf:new Date().toISOString().slice(0,10),catalog,evidence,
      works:mergeFictionEvidence(catalog,evidence)})).catch(error=>{publicCatalog=null;throw error;});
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
      status.textContent=base.evidence?.date?`Relevé public du ${dayLabel(base.evidence.date)}.`:'Relevé de plateforme indisponible.';
      render();
      if(!fetchOnline)return;
      refresh.disabled=true;
      form.setAttribute('aria-busy','true');
      status.textContent='Relevé public affiché · vérification des références en cours…';
      const result=await radarRequest('gipsy',{query:term,refresh:force});
      if(version!==generation)return;
      if(!Array.isArray(result.works))throw Error('Actualisation momentanément indisponible.');
      latest={...base,query:term,works:mergeFictionEvidence([...base.catalog,...result.works],base.evidence)};
      status.textContent=`Références ${result.cached?'conservées':'vérifiées'} le ${dayLabel(result.collected_at)}.`;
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
  form.addEventListener('submit',event=>{event.preventDefault();search(true);});
  refresh.addEventListener('click',()=>search(true,true));
  mode.addEventListener('change',render);
  window.addEventListener('change',render);
  history.addEventListener('change',()=>{if(history.value){query.value=history.selectedOptions[0].dataset.query;search(true);}});
  document.addEventListener('accountchange',()=>{
    refresh.hidden=!currentUser;
    latest=null;
    opinions=new Map();
    output.replaceChildren();
    historyLabel.hidden=true;
    search();
    if(currentUser)loadHistory();
  });
  search();
}
