import {currentUser,radarRequest} from './account.js';
import {$,esc,fmt,dayLabel,pct,link} from './ui.js';
import {gipsyRanking} from './gipsy-model.js';

const adaptationLabels={confirmed:'Adaptée',announced:'Adaptation annoncée',optioned:'Droits d’adaptation acquis',not_found:'Aucune adaptation repérée dans les sources consultées'};
const sourceNames={youtube:'YouTube',oriane:'Oriane',twitch:'Twitch'};

const scoreLabel=result=>Number.isFinite(result.score)?`${fmt(result.score)} pts`:'Score indisponible';
function renderMeasures(result,group=false) {
  const metrics=[group?`${result.covered}/${result.total} œuvres avec une série complète`:'',
    Number.isFinite(result.rate)?'variation hebdomadaire '+pct(result.rate):'',
    Number.isFinite(result.r2)?'R² '+fmt(result.r2):''].filter(Boolean).join(' · ');
  return `${metrics?`<p class="muted small">${esc(metrics)}</p>`:''}${result.reason?`<p class="muted small">${esc(result.reason)}</p>`:''}
    ${result.points.length?`<details class="gipsy-measures"><summary>Consultations Wikipédia par semaine</summary><ul>${result.points.map(([date,value])=>`<li>${dayLabel(date)} · ${fmt(value)} consultations</li>`).join('')}</ul>${result.link?`<p>${link(result.link,'Relevés Wikimedia')}</p>`:''}</details>`:''}`;
}

function renderWork(work) {
  const adaptation=work.adaptation;
  const label=adaptationLabels[adaptation?.status]||'Adaptation à vérifier';
  const status=adaptation?.type?`${label} · ${adaptation.type}`:label;
  const signals=(work.signals||[]).map(signal=>`<li>${esc(signal.source)} · ${link(signal.url,signal.title)}${Number.isFinite(signal.value)?' · '+fmt(signal.value)+' '+esc(signal.unit):''}</li>`).join('');
  return `<details class="gipsy-work"><summary>${esc(work.title)} <span class="muted small">${esc(work.author)} · ${esc(scoreLabel(work.measures))}</span></summary>
    <p class="muted small">${esc(work.format)} · ${esc(status)}</p>
    ${work.audience?`<p class="muted small">${esc(work.audience.label)} · relevé du ${dayLabel(work.audience.date)}</p>`:''}
    ${work.note?`<p>${esc(work.note)}</p>`:''}
    <p>${link(work.source,'Œuvre et crédits')}${work.origin?.url?' · '+link(work.origin.url,'Origine : '+work.origin.title):''}${adaptation?.url?' · '+link(adaptation.url,'Preuve audiovisuelle'):''}</p>
    ${renderMeasures(work.measures)}
    ${signals?`<ul>${signals}</ul>`:''}</details>`;
}

export function initializeGipsy() {
  const form=$('gipsy-form'),output=$('gipsy-results'),status=$('gipsy-status');
  const query=$('gipsy-query'),window=$('gipsy-window'),mode=$('gipsy-mode'),refresh=$('gipsy-refresh');
  const history=$('gipsy-history'),historyLabel=$('gipsy-history-label');
  let latest=null,publicCatalog, generation=0;

  function render() {
    if(!latest)return;
    const ordered=gipsyRanking(latest,Number(window.value),mode.value);
    const sources=(latest.signals||[]).map(item=>`${sourceNames[item.source]||item.source} · ${['unavailable','expired'].includes(item.status)?(item.message||'Indisponible'):'Recherche effectuée'}`);
    output.innerHTML=`${(latest.diagnostics||[]).map(item=>`<p class="muted small">${esc(item)}</p>`).join('')}
      ${ordered.length?'':'<p class="empty">Aucune œuvre dans cette sélection. Essayez un autre mot-clé ou changez de sélection.</p>'}
      ${ordered.map(genre=>`<section class="gipsy-genre"><div class="panel-heading"><h3>${esc(genre.name)}</h3><span>${esc(scoreLabel(genre))}</span></div>
        ${renderMeasures(genre,true)}
        ${genre.subgenres.map(group=>`<div class="gipsy-subgenre"><div class="gipsy-subgenre-heading"><h4>${esc(group.name)}</h4><span class="small">${esc(scoreLabel(group))}</span></div>${renderMeasures(group,true)}${group.works.map(renderWork).join('')}</div>`).join('')}</section>`).join('')}
      ${sources.length?`<details><summary>Sources interrogées</summary><ul>${sources.map(item=>`<li>${esc(item)}</li>`).join('')}</ul></details>`:''}`;
  }

  async function loadPublic() {
    if(!publicCatalog)publicCatalog=Promise.all([
      fetch('./gipsy.json').then(response=>{if(!response.ok)throw Error('Catalogue indisponible.');return response.json();}),
      fetch('./gipsy-history.json').then(response=>response.ok?response.json():null).catch(()=>null)
    ]).then(([works,relevés])=>({asOf:relevés?.asOf,collected_at:relevés?.collected_at,
      works:works.map(work=>({...work,series:relevés?.series?.[work.article]||null}))})).catch(error=>{publicCatalog=null;throw error;});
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
      status.textContent=base.collected_at?`Catalogue public · relevés du ${dayLabel(base.collected_at)}.`:'Catalogue public.';
      render();
      if(!fetchOnline)return;
      refresh.disabled=true;
      form.setAttribute('aria-busy','true');
      status.textContent='Catalogue affiché · vérification des sources en cours…';
      const result=await radarRequest('gipsy',{query:term,refresh:force});
      if(version!==generation)return;
      if(!Array.isArray(result.works))throw Error('Actualisation momentanément indisponible.');
      latest=result;
      status.textContent=`${result.cached?'Relevé conservé':'Relevé'} du ${dayLabel(result.collected_at)}.`;
      render();
      loadHistory();
    } catch (error) {
      if(version===generation)status.textContent=latest?`Catalogue public affiché · ${error.message}`:error.message;
    }
    finally {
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
    output.replaceChildren();
    historyLabel.hidden=true;
    search();
    if(currentUser)loadHistory();
  });
  search();
}
