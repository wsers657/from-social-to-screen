import {currentUser,radarRequest} from './account.js';
import {$,esc,fmt,dayLabel,pct,link} from './ui.js';

const adaptationLabels={confirmed:'Adaptée',announced:'Adaptation annoncée',not_found:'Aucune adaptation repérée dans les sources consultées'};
const adapted=work=>['confirmed','announced'].includes(work.adaptation?.status);
const sourceNames={youtube:'YouTube',oriane:'Oriane',twitch:'Twitch'};

function renderWork(work) {
  const adaptation=work.adaptation;
  const label=adaptationLabels[adaptation?.status]||'Adaptation à vérifier';
  const status=adaptation?.type?`${label} · ${adaptation.type}`:label;
  const signals=(work.signals||[]).map(signal=>`<li>${esc(signal.source)} · ${link(signal.url,signal.title)}${Number.isFinite(signal.value)?' · '+fmt(signal.value)+' '+esc(signal.unit):''}</li>`).join('');
  return `<details class="gipsy-work"><summary>${esc(work.title)} <span class="muted small">${esc(work.author)}</span></summary>
    <p class="muted small">${esc(work.format)} · ${esc(status)}</p>
    ${work.audience?`<p class="muted small">${esc(work.audience.label)} · relevé du ${dayLabel(work.audience.date)}</p>`:''}
    ${work.note?`<p>${esc(work.note)}</p>`:''}
    <p>${link(work.source,'Œuvre et crédits')}${adaptation?.url?' · '+link(adaptation.url,'Preuve de l’adaptation'):''}</p>
    ${signals?`<ul>${signals}</ul>`:''}</details>`;
}

export function initializeGipsy() {
  const panel=$('gipsy-panel'),form=$('gipsy-form'),output=$('gipsy-results'),status=$('gipsy-status');
  const query=$('gipsy-query'),window=$('gipsy-window'),mode=$('gipsy-mode'),refresh=$('gipsy-refresh'),submit=$('gipsy-submit');
  const history=$('gipsy-history'),historyLabel=$('gipsy-history-label');
  let latest=null,busy=false,generation=0;

  function render() {
    if(!latest)return;
    const show=work=>mode.value==='all'||(mode.value==='adapted'?adapted(work):!adapted(work));
    const ordered=latest.ranked.map(genre=>{
      const groups=genre.subgenres.map(group=>({name:group.name,works:group.works.filter(show)})).filter(group=>group.works.length);
      return {...genre,groups};
    }).filter(genre=>genre.groups.length);
    const sources=latest.signals.map(item=>`${sourceNames[item.source]||item.source} · ${['unavailable','expired'].includes(item.status)?(item.message||'Indisponible'):'Recherche effectuée'}`);
    output.innerHTML=`${latest.diagnostics.map(item=>`<p class="muted small">${esc(item)}</p>`).join('')}
      ${ordered.length?'':'<p class="empty">Aucune œuvre dans cette sélection. Essayez un autre mot-clé ou changez de sélection.</p>'}
      ${ordered.map(genre=>`<section class="gipsy-genre"><div class="panel-heading"><h3>${esc(genre.name)}</h3><span>${Number.isFinite(genre.score)?`${fmt(genre.score)} pts`:'Score indisponible'}</span></div>
        ${genre.link?`<p class="muted small">${link(genre.link,'Consultations Wikipédia du genre')}${Number.isFinite(genre.rate)?' · variation hebdomadaire '+pct(genre.rate):''}${Number.isFinite(genre.r2)?' · R² '+fmt(genre.r2):''}</p>`:''}
        ${genre.reason?`<p class="muted small">${esc(genre.reason)}</p>`:''}
        ${genre.points.length?`<details class="gipsy-measures"><summary>Valeurs hebdomadaires</summary><ul>${genre.points.map(([date,value])=>`<li>${dayLabel(date)} · ${fmt(value)} consultations</li>`).join('')}</ul></details>`:''}
        ${genre.groups.map(group=>`<div class="gipsy-subgenre"><h4>${esc(group.name)}</h4>${group.works.map(renderWork).join('')}</div>`).join('')}</section>`).join('')}
      ${sources.length?`<details><summary>Sources interrogées</summary><ul>${sources.map(item=>`<li>${esc(item)}</li>`).join('')}</ul></details>`:''}`;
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

  async function search(force=false) {
    if(!currentUser||busy)return;
    const version=generation;
    busy=submit.disabled=refresh.disabled=window.disabled=history.disabled=true;
    form.setAttribute('aria-busy','true');
    status.textContent='Recherche des œuvres, de leurs crédits et des signaux disponibles…';
    try {
      const result=await radarRequest('gipsy',{query:query.value.trim(),weeks:Number(window.value),refresh:force});
      if(version!==generation)return;
      latest=result;
      status.textContent=`${result.cached?'Relevé conservé':'Relevé'} du ${dayLabel(result.collected_at)}.`;
      render();
      loadHistory();
    } catch (error) {if(version===generation)status.textContent=error.message;}
    finally {
      if(version===generation) {
        busy=submit.disabled=window.disabled=history.disabled=false;
        refresh.disabled=!latest;
        form.setAttribute('aria-busy','false');
      }
    }
  }
  form.addEventListener('submit',event=>{event.preventDefault();search();});
  refresh.addEventListener('click',()=>search(true));
  mode.addEventListener('change',render);
  window.addEventListener('change',()=>{if(latest)search();});
  history.addEventListener('change',()=>{if(history.value){query.value=history.selectedOptions[0].dataset.query;search();}});
  document.addEventListener('accountchange',()=>{
    generation++;
    busy=submit.disabled=window.disabled=history.disabled=false;
    refresh.disabled=true;
    form.setAttribute('aria-busy','false');
    latest=null; output.replaceChildren(); status.textContent=''; query.value=''; historyLabel.hidden=true;
    $('gipsy-guest').hidden=Boolean(currentUser);
    $('gipsy-member').hidden=!currentUser;
    if(currentUser&&!panel.hidden)loadHistory();
  });
  return {open:()=>{if(currentUser){loadHistory();if(!latest&&!panel.hidden)query.focus();}}};
}
