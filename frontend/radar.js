import {currentUser,radarRequest} from './account.js';
import {$,esc,fmt,quality,pct,plural,trendLabel,sourceLabel,measureLabel,dayLabel,shortDayLabel,table,csv,download,notify,action} from './ui.js';
import {buildRadar,date,clean,SOURCES,evaluateHistory,displaySourceName as sourceName} from './model.js';
import {discover} from './discovery.js';
import {initializeDetails} from './details.js';
import {initializeConnections} from './connections.js';
import {initializeYouTubeSearch} from './youtube-search.js';
import {initializeGoogleTrends} from './google-trends.js';
import {initializeCrossSearch} from './cross-search.js';
import {initializeGipsy} from './gipsy.js';
const blank=()=>({state:{saved:{},tags:{},tracked:{},series:{},discovery:{},journal:{}},revision:0,updated_at:null});
export function initializeRadar() {
  const state={seed:null,workspace:blank(),connections:{},subjects:[],series:{},items:[],discovery:[],asOf:date(Date.now()),tab:'tracked',filtered:[],loading:true,privateLoaded:false,bulk:false,stop:false};
  let connectionUI,privateSequence=0;
  const context={state,applyWorkspace,loadWorkspace,loadConnections,refreshSubject,refreshDiscovery};
  const detailUI=initializeDetails(context);connectionUI=initializeConnections(context);
  const searchUI=initializeYouTubeSearch();
  const trendsUI=initializeGoogleTrends();
  const crossUI=initializeCrossSearch({onStored:loadWorkspace,canEvaluate:()=>state.connections.can_manage===true&&state.connections.deepseek?.present===true});
  let fictionTotal=null;
  initializeGipsy({onCatalog:total=>{fictionTotal=total;renderTypes();}});
  const toolbar=$('radar-query').closest('.radar-toolbar');
  const filterControls=[...toolbar.querySelectorAll('[data-filter-for]')];
  const filterMenus=filterControls.filter(control=>control.matches('details'));
  function syncFilterControls() {
    for(const control of filterControls) {
      const select=$(control.dataset.filterFor);
      control.hidden=select.closest('label').hidden;
      const summary=control.querySelector('summary');
      if(summary) {
        summary.setAttribute('aria-disabled',String(select.disabled));
        if(select.disabled||control.hidden)control.open=false;
        const selected=select.selectedOptions[0];
        control.querySelector('.filter-value').textContent=selected?.value?selected.textContent:'';
        const choices=control.querySelector('.filter-options');
        const options=Array.from(select.options,option=>
          `<button class="filter-chip" type="button" data-filter-value="${esc(option.value)}">${esc(option.textContent)}</button>`
        ).join('');
        if(choices.dataset.options!==options) {
          choices.innerHTML=options;
          choices.dataset.options=options;
        }
      }
      for(const button of control.querySelectorAll('button')) {
        button.disabled=select.disabled;
        button.setAttribute('aria-pressed',String(button.dataset.filterValue===select.value));
      }
    }
  }
  document.addEventListener('click',event=>{
    for(const menu of filterMenus)if(!menu.contains(event.target))menu.open=false;
  });
  toolbar.addEventListener('keydown',event=>{
    const menu=event.target.closest('details[open]');
    if(event.key!=='Escape'||!menu)return;
    menu.open=false;
    menu.querySelector('summary').focus();
    event.preventDefault();
  });
  toolbar.addEventListener('click',event=>{
    if(event.target.closest('summary[aria-disabled="true"]')) {
      event.preventDefault();
      return;
    }
    const button=event.target.closest('[data-filter-value]');
    if(!button)return;
    const control=button.closest('[data-filter-for]');
    const select=$(control.dataset.filterFor);
    if(control.matches('details')) {
      control.open=false;
      control.querySelector('summary').focus();
    }
    select.value=button.dataset.filterValue;
    select.dispatchEvent(new Event(select.id==='model-window'?'change':'input',{bubbles:true}));
  });
  function mergeData() {
    if(!state.seed)return;
    state.asOf=date(Date.now());
    state.subjects=[...state.seed.subjects,...Object.values(state.workspace.state.tracked)];
    state.series={...state.seed.series};
    for(const [key,value] of Object.entries(state.workspace.state.series)) {
      if(value.source==='google_trends')continue;
      const previous=state.series[key];
      if(previous)state.series[key]={...previous,...value,points:[...new Map([...previous.points,...value.points])].sort((a,b)=>a[0].localeCompare(b[0]))};
      else state.series[key]=value;
    }
    state.items=buildRadar(state.subjects,state.series,state.asOf,Number($('model-window').value));
    const collections=new Map();
    const imported=state.seed.discovery;
    collections.set('youtube:'+imported.date,{...imported,pages:[]});collections.set('wikipedia:'+imported.date,{...imported,videos:[]});
    for(const [key,value] of Object.entries(state.workspace.state.discovery))if(['youtube','wikipedia'].includes(value.source))collections.set(key,value);
    state.discovery=discover([...collections.values()],state.subjects);
  }
  function applyWorkspace(result) {
    if(!result?.state||!Number.isInteger(result.revision))throw Error('État de veille non vérifiable.');
    if(result.revision<state.workspace.revision)return;
    state.workspace={...result,state:{...blank().state,...result.state}};state.privateLoaded=true;mergeData();render();
  }
  async function loadConnections() {state.connections=await radarRequest('connections');connectionUI.render();}
  async function loadWorkspace() {
    if(!currentUser)return;
    const owner=currentUser.id,sequence=++privateSequence;
    $('cloud-state').textContent='Synchronisation de votre espace…';
    const [workspace,connections]=await Promise.allSettled([radarRequest('workspace'),radarRequest('connections')]);
    if(currentUser?.id!==owner||sequence!==privateSequence)return;
    if(workspace.status==='fulfilled')applyWorkspace(workspace.value);
    else {$('cloud-state').textContent='Chargement de la veille impossible. '+workspace.reason.message;notify(workspace.reason.message);}
    if(connections.status==='fulfilled'){state.connections=connections.value;connectionUI.render();}
    else notify(connections.reason.message);
  }
  async function refreshSubject(id,source) {
    const result=await radarRequest('refresh',{source,subject:id});applyWorkspace(result);
    if(source==='youtube')await loadConnections();
    return result;
  }
  async function refreshDiscovery(source) {
    const result=await radarRequest('refresh',{source,discovery:true});applyWorkspace(result);
    if(source==='youtube')await loadConnections();
    return result;
  }
  function renderTypes() {
    const categories=[...Map.groupBy(state.seed?.subjects||[],subject=>subject.category)]
      .sort(([a],[b])=>a==='Jeu vidéo'?-1:b==='Jeu vidéo'?1:a.localeCompare(b,'fr'));
    if(!categories.length)return;
    const items=categories.map(([category,subjects])=>({
      name:category==='Jeu vidéo'?'Jeux vidéo':category,
      description:plural(subjects.length,'sujet suivi','sujets suivis'),
      href:'#radar/'+encodeURIComponent(category)
    }));
    items.splice(items[0]?.name==='Jeux vidéo'?1:0,0,{
      name:'Original Fiction',
      description:fictionTotal===null?'Sous-genres, courbes et œuvres étudiées':
        plural(fictionTotal,'œuvre recensée','œuvres recensées'),
      href:'#fictions'
    });
    $('trend-types').innerHTML=items.map(({name,description,href})=>`<a class="fiction-card type-card${href==='#fictions'?' type-card--fiction':''}" href="${esc(href)}">
      <span class="fiction-card-heading"><strong>${esc(name)}</strong><span aria-hidden="true">↗</span></span>
      <span class="muted small">${esc(description)}</span>${href==='#fictions'?'<span class="fiction-genre-count">Étude des sous-genres</span>':''}</a>`).join('');
  }

  function applyCategoryRoute() {
    const [route,encoded]=location.hash.slice(1).split('/');
    if(route!=='radar'||!state.seed)return;
    let category='';
    try {category=encoded?decodeURIComponent(encoded):'';} catch {}
    const select=$('radar-category');
    if(encoded) {
      $('radar-query').value='';$('radar-source').value='';$('radar-level').value='';
    }
    select.value=[...select.options].some(option=>option.value===category)?category:'';
    if(encoded&&state.tab!=='tracked')$('tab-tracked').click();
    else render();
  }

  function resetFilters() {
    $('radar-query').value='';$('radar-category').value='';$('radar-source').value='';$('radar-level').value='';
    $('discovery-status').value='';$('discovery-domain').value='';render();
  }
  function filteredSubjects() {
    const query=clean($('radar-query').value),category=$('radar-category').value,source=$('radar-source').value,level=$('radar-level').value;
    return state.items.filter(s=>(!query||clean([s.name,s.category,...(s.aliases||[])].join(' ')).includes(query))&&(!category||s.category===category)&&(!source||s.models.some(m=>m.source===source))&&(!level||level==='alert'&&s.alert||level==='reinforced'&&s.confidence.sources.length>=2||level==='missing'&&!s.models.some(m=>m.valid)));
  }
  const chips=sources=>`<div class="source-chips">${sources.map(source=>`<span class="source-chip ${esc(source)}">${esc(sourceName(source))}</span>`).join('')}</div>`;
  const shortDate=day=>`<time class="short-date" datetime="${esc(day)}">${esc(shortDayLabel(day,state.asOf))}</time>`;
  function renderSubjects() {
    const subjects=filteredSubjects(),selectedSource=$('radar-source').value;
    if(state.tab==='tracked')state.filtered=subjects;
    $('radar-results-caption').textContent=`${plural(subjects.length,'sujet','sujets')} sur ${fmt(state.items.length)}.`;
    $('radar-results').setAttribute('aria-busy','false');
    $('radar-results').innerHTML=subjects.length?table(['Sujet','Source','Hausse estimée / sem.','R²','Sources en hausse','Veille'],subjects.map(subject=>{
      const eligible=subject.models.filter(m=>m.valid&&(!selectedSource||m.source===selectedSource));
      const model=eligible.sort((a,b)=>Number(b.alert)-Number(a.alert)||b.rate*b.r2-a.rate*a.r2)[0];
      const pending=subject.models.find(m=>!m.valid&&(!selectedSource||m.source===selectedSource));
      const saved=Boolean(state.workspace.state.saved[subject.id]);
      return `<tr role="row"><td role="cell" class="subject-name"><button type="button" data-open-subject="${esc(subject.id)}">${esc(subject.name)}</button><span class="cell-meta">${esc(subject.category)}</span></td><td role="cell">${model?`<span class="source-chip ${esc(model.source)}">${esc(sourceName(model.source))}</span><span class="cell-meta">au ${shortDate(model.date)}${model.stale?' · ancien':''}</span>`:`<span class="muted">${esc(measureLabel(pending))}</span>`}</td><td role="cell" class="numeric">${model?`<strong class="${model.rate>=0?'positive':'negative'}">${pct(model.rate)}</strong><span class="cell-meta">${esc(trendLabel(model))}</span>`:'Non calculable'}</td><td role="cell" class="numeric">${model?quality(model.r2):'—'}</td><td role="cell"><span class="source-summary">${esc(sourceLabel(subject.confidence))}</span>${subject.confidence.sources.length?`<span class="cell-meta">${subject.confidence.sources.map(s=>esc(sourceName(s))).join(' + ')}</span>`:''}</td><td role="cell"><button class="save-button" type="button" data-save-subject="${esc(subject.id)}" aria-label="${saved?'Retirer de':'Ajouter à'} ma veille : ${esc(subject.name)}" aria-pressed="${saved}"><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4h12v17l-6-4-6 4z"/></svg></button></td></tr>`;
    }),'Sujets suivis et sources qui montent'):empty('Aucun sujet pour ces filtres.','Essayez un autre mot-clé ou une catégorie plus large.','<button class="secondary-button" type="button" data-reset-filters>Effacer les filtres</button>');
  }
  function renderDiscovery() {
    const query=clean($('radar-query').value),source=$('radar-source').value,known=$('discovery-known').value==='known';
    let rows=state.discovery.filter(k=>Boolean(k.known)===known&&(!query||clean(k.name).includes(query))&&(!source||k.sources.includes(source))&&(!$('discovery-status').value||k.status===$('discovery-status').value)&&(!$('discovery-domain').value||k.domain===$('discovery-domain').value));
    if(known) {
      const grouped=new Map();
      for(const row of rows){const g=grouped.get(row.known)||{...row,key:row.known,name:state.subjects.find(s=>s.id===row.known)?.name||row.name,sources:[],days:0};g.sources=[...new Set([...g.sources,...row.sources])];g.observedDays=g.observedDays||new Set();row.observations.forEach(o=>g.observedDays.add(o.date));g.days=g.observedDays.size;g.first=g.first<row.first?g.first:row.first;g.last=g.last>row.last?g.last:row.last;grouped.set(row.known,g);}rows=[...grouped.values()];
    }
    if(state.tab==='discovery')state.filtered=rows;
    $('discovery-caption').textContent=(known?plural(rows.length,'contenu déjà suivi','contenus déjà suivis'):plural(rows.length,'mot-clé inconnu','mots-clés inconnus'))+'.';
    $('discovery-results').innerHTML=rows.length?table(['Mot-clé','Statut','Sources','Premier repérage','Jours','Détails'],rows.map(row=>`<tr role="row"><td role="cell" class="subject-name"><button type="button" ${known?'data-open-subject':'data-open-keyword'}="${esc(known?row.known:row.key)}">${esc(row.name)}</button><span class="cell-meta">${esc(row.domain)}</span></td><td role="cell"><span class="pill ${row.status==='candidat'?'candidate':'neutral'}">${known?'Déjà suivi':esc(row.status)}</span></td><td role="cell">${chips(row.sources)}</td><td role="cell">${shortDate(row.first)}</td><td role="cell" class="numeric">${row.days}</td><td role="cell"><button class="text-button" type="button" ${known?'data-open-subject':'data-open-keyword'}="${esc(known?row.known:row.key)}">Ouvrir</button></td></tr>`),'Mots-clés observés dans les classements'):empty('Aucune piste pour ces filtres.','Élargissez la recherche ou collectez de nouveaux classements.','<button class="secondary-button" type="button" data-reset-filters>Effacer les filtres</button>');
  }
  function empty(title,message,buttons='') {return `<div class="empty"><h3>${esc(title)}</h3><p>${esc(message)}</p>${buttons}</div>`;}
  function renderSaved() {
    const entries=Object.entries(state.workspace.state.saved);
    $('watch-count').hidden=!currentUser;$('watch-count').textContent=entries.length;
    $('export-watch').disabled=!currentUser||!entries.length;
    $('sync-workspace').disabled=!currentUser;
    if(!currentUser){$('saved-results').innerHTML=empty('Votre sélection','Connectez-vous pour retrouver les sujets que vous suivez.','<a class="secondary-button" href="#account">Ouvrir Compte</a>');$('cloud-state').textContent='Le Radar public est ouvert aux visiteurs.';return;}
    if(!state.privateLoaded){$('saved-results').innerHTML=empty('Chargement de votre veille…','Vos sujets arrivent…');return;}
    $('cloud-state').textContent='Votre veille est à jour'+(state.workspace.updated_at?' · dernière modification '+dayLabel(state.workspace.updated_at):'')+'.';
    $('saved-results').innerHTML=entries.length?entries.map(([id,saved])=>{
      const subject=state.items.find(s=>s.id===id);
      return `<article class="watch-card"><span class="pill ${subject?.alert?'alert':'neutral'}">${esc(saved.decision)}</span><h2>${esc(saved.name)}</h2><p class="muted small">${esc(saved.category)} · ${dayLabel(saved.saved_at)}</p>${saved.linked?.length?`<p class="muted small">Associé à ${saved.linked.map(other=>esc(state.subjects.find(s=>s.id===other)?.name||other)).join(', ')}</p>`:''}<p class="watch-note">${esc(saved.note? saved.note.slice(0,420)+(saved.note.length>420?'…':''):'Aucune analyse renseignée.')}</p><div class="button-row"><button class="secondary-button" type="button" data-open-subject="${esc(id)}">Ouvrir la fiche</button><button class="text-button danger" type="button" data-save-subject="${esc(id)}">Retirer de ma veille</button></div></article>`;
    }).join(''):empty('Aucun sujet enregistré.','Ajoutez à votre veille les sujets que vous voulez retrouver.','<a class="secondary-button" href="#radar">Explorer le radar</a>');
  }
  function renderLead() {
    const category=$('radar-category').value;
    const subject=state.items.find(item=>item.alert&&(!category||item.category===category));
    const panel=$('lead-story');
    panel.hidden=!subject;
    if(!subject)return;
    const model=subject.models.filter(measure=>measure.alert).sort((a,b)=>b.rate*b.r2-a.rate*a.r2)[0];
    $('lead-title').textContent=subject.name;
    $('lead-growth').textContent=pct(model.rate);
    $('lead-meta').textContent=`${subject.category} · ${sourceName(model.source)} · au ${dayLabel(model.date)}`;
    $('open-lead').dataset.openSubject=subject.id;
    const values=model.window.map(([,value])=>value);
    const fitted=model.fitted.map(([,value])=>value);
    const min=Math.min(...values,...fitted),span=Math.max(...values,...fitted)-min||1;
    const plot=(value,i)=>[12+i*296/(values.length-1),105-(value-min)/span*85];
    const dots=values.map(plot);
    const path=points=>points.map(point=>point.join(',')).join(' ');
    const unit=model.source==='wikipedia'?'Consultations hebdomadaires':'Vues quotidiennes';
    $('lead-figure').innerHTML=`<svg viewBox="0 0 320 118" role="img" aria-label="${esc(unit)} : ${esc(values.map(fmt).join(', '))}">
      <path class="lead-guide" d="M12 20H308 M12 63H308 M12 105H308"/>
      <polyline class="lead-line" points="${path(dots)}"/>
      <polyline class="lead-fit" points="${path(fitted.map(plot))}"/>
      ${dots.map(([x,y])=>`<circle class="lead-point" cx="${x}" cy="${y}" r="3.5"/>`).join('')}
    </svg><div class="lead-dates">${shortDate(model.window[0][0])}${shortDate(model.date)}</div><figcaption>${unit} · <span class="lead-key">Ajustement</span></figcaption>`;
  }
  function render() {
    if(!state.seed)return;
    const category=$('radar-category').value;
    $('radar-category').innerHTML='<option value="">Toutes</option>'+[...new Set(state.subjects.map(s=>s.category))].sort().map(c=>`<option>${esc(c)}</option>`).join('');
    $('radar-category').value=category;
    const counts=[
      ['metric-subjects',state.subjects.length,'sujet suivi','sujets suivis'],
      ['metric-alerts',state.items.filter(s=>s.alert).length,'sujet en alerte','sujets en alerte'],
      ['metric-candidates',state.discovery.filter(k=>!k.known&&k.status==='candidat').length,'piste à creuser','pistes à creuser'],
      ['metric-measures',Object.values(state.series).reduce((sum,s)=>sum+s.points.filter(p=>Number.isFinite(p[1])).length,0),'relevé disponible','relevés disponibles'],
    ];
    for(const [id,count,singular,multiple] of counts) {
      const metric=$(id);
      metric.textContent=fmt(count);
      metric.previousElementSibling.textContent=count===1?singular:multiple;
    }
    const dates=[state.seed.collected_at,...Object.values(state.series).map(s=>s.collected_at)].filter(Boolean).sort();
    if(!state.bulk)$('data-caption').textContent='Dernière collecte disponible le '+dayLabel(dates.at(-1))+'.';
    renderLead();renderSubjects();renderDiscovery();renderSaved();connectionUI.render();
    $('export-radar').hidden=!['tracked','discovery'].includes(state.tab);
    $('export-radar').disabled=!state.filtered.length;
    $('radar-category').disabled=state.tab==='discovery';$('model-window').disabled=state.tab==='discovery';
    $('radar-level').closest('label').hidden=state.tab!=='tracked';
    syncFilterControls();
  }
  async function loadData() {
    $('data-error').hidden=true;$('reload-data').disabled=true;
    try {
      const response=await fetch('./radar.json',{cache:'no-store'});if(!response.ok)throw Error('Le jeu d’observations est indisponible.');
      const data=await response.json();if(data.schema!==1||data.simulated!==false||!Array.isArray(data.subjects))throw Error('Le format des relevés est incompatible.');
      state.seed=data;state.loading=false;mergeData();render();renderTypes();applyCategoryRoute();
    } catch(error){$('data-error').textContent=error.message+' Utilisez « Recharger les données » pour réessayer.';$('data-error').hidden=false;$('data-caption').textContent='Observations non chargées.';}
    finally {$('reload-data').disabled=false;}
  }
  async function toggleSave(id) {
    const saved=state.workspace.state.saved[id],subject=state.subjects.find(s=>s.id===id);
    applyWorkspace(await radarRequest('patch',{section:'saved',key:id,revision:state.workspace.revision,value:saved?null:{name:subject.name,note:'',decision:'À explorer',linked:[]}}));
    notify(saved?'Sujet retiré de votre veille.':'Sujet enregistré dans votre veille en ligne.');
  }
  for(const id of ['radar-query','radar-category','radar-source','radar-level','discovery-known','discovery-status','discovery-domain'])$(id).addEventListener('input',render);
  $('model-window').addEventListener('change',()=>{mergeData();render();});
  window.addEventListener('hashchange',applyCategoryRoute);
  const tabs=['tracked','cross','discovery','search','trends'];
  for(const tab of tabs)$('tab-'+tab).addEventListener('click',()=>{
    state.tab=tab;
    for(const name of tabs) {
      $(name+'-panel').hidden=name!==tab;
      $('tab-'+name).setAttribute('aria-pressed',String(name===tab));
    }
    toolbar.hidden=!['tracked','discovery'].includes(tab);
    $('export-radar').hidden=toolbar.hidden;
    if(tab==='cross')crossUI.open();
    if(tab==='search')searchUI.open();
    if(tab==='trends')trendsUI.open();
    render();
  });
  $('radar-query').addEventListener('keydown',event=>{
    const term=event.currentTarget.value.trim();
    if(event.key!=='Enter'||event.isComposing||term.length<2)return;
    event.preventDefault();
    $('tab-cross').click();
    $('tab-cross').focus();
    crossUI.start(term);
  });
  $('reload-data').addEventListener('click',async()=>{await loadData();if(currentUser)await loadWorkspace();});
  $('sync-workspace').addEventListener('click',event=>action(event.currentTarget,loadWorkspace));
  function wikiButtonLabel(label) {
    const button=$('refresh-wiki');
    button.querySelector('.sr-only').textContent=label;
    button.setAttribute('aria-label',label);
  }
  $('refresh-wiki').addEventListener('click',async()=>{
    if(state.bulk){state.stop=true;wikiButtonLabel('Arrêt après ce sujet…');return;}
    if(!currentUser){location.hash='account';notify('Connectez-vous pour actualiser et conserver les mesures.');return;}
    const subjects=filteredSubjects();if(!subjects.length){notify('Aucun sujet à actualiser dans cette sélection.');return;}
    state.bulk=true;state.stop=false;wikiButtonLabel('Arrêter après ce sujet');let success=0,failed=0,lastError='';
    try {for(const [i,subject]of subjects.entries()){
      if(state.stop||!currentUser)break;$('data-caption').textContent=`Actualisation des consultations ${i+1}/${subjects.length} : ${subject.name}…`;
      try{await refreshSubject(subject.id,'wikipedia');success++;}catch(error){failed++;lastError=error.message;if(error.status===429||error.status===401)break;}
    }}finally{state.bulk=false;wikiButtonLabel('Actualiser les consultations');render();notify(`${plural(success,'sujet actualisé','sujets actualisés')}. ${failed?plural(failed,'échec','échecs')+'. '+lastError:state.stop?'Actualisation arrêtée.':''}`);}
  });
  $('refresh-discovery').addEventListener('click',event=>action(event.currentTarget,async()=>{
    await refreshDiscovery('wikipedia');if(state.connections.youtube?.present)await refreshDiscovery('youtube');
  },'Classements actualisés et conservés dans votre compte.'));
  $('export-radar').addEventListener('click',()=>{
    const rows=state.tab==='tracked'?[['Sujet','Catégorie','Source','Date du modèle','Croissance hebdomadaire estimée (%)','R²','Force','Alerte','Recoupement'],...state.filtered.flatMap(s=>s.models.map(m=>[s.name,s.category,SOURCES[m.source],m.date,m.valid?m.rate*100:null,m.valid?m.r2:null,m.strength||m.reason,m.alert?'oui':'non',s.confidence.label]))]:[['Mot-clé','Statut','Sources','Première vue','Dernière vue','Jours'],...state.filtered.map(k=>[k.name,k.status,k.sources.join('+'),k.first,k.last,k.days])];
    download('radar-'+state.asOf+'.csv',csv(rows),'text/csv;charset=utf-8');
  });
  $('export-watch').addEventListener('click',()=>download('ma-veille-'+state.asOf+'.json',{as_of:state.asOf,saved:state.workspace.state.saved,tags:state.workspace.state.tags,subjects:state.subjects.filter(s=>state.workspace.state.saved[s.id])}));
  $('add-subject').addEventListener('click',detailUI.addSubject);
  $('open-method').addEventListener('click',()=>{$('account-menu').open=false;$('method-dialog').showModal();});
  $('evaluate-model').addEventListener('click',event=>action(event.currentTarget,async()=>{
    await new Promise(resolve=>requestAnimationFrame(resolve));
    const available=Object.values(state.series).filter(s=>s.source==='wikipedia');
    const summaries=[4,6,8].map(window=>{const results=available.map(s=>evaluateHistory(s,window));const peaks=results.flatMap(r=>r.peaks),alerts=results.flatMap(r=>r.alerts),seen=peaks.filter(p=>p.alert_date!==null);return {window,series:results.filter(r=>r.weeks>=window).length,peaks:peaks.length,seen:seen.length,lead:seen.length?seen.reduce((sum,p)=>sum+p.lead_weeks,0)/seen.length:null,unmatched:alerts.filter(a=>a.status==='Sans pic dans les 4 semaines').length,pending:alerts.filter(a=>a.status==='Recul insuffisant').length};});
    $('evaluation-results').innerHTML=table(['Fenêtre','Séries','Pics repérés','Pics signalés','Avance moyenne','Alertes sans pic','Recul insuffisant'],summaries.map(s=>`<tr><td>${s.window} semaines</td><td class="numeric">${s.series}</td><td class="numeric">${s.peaks}</td><td class="numeric">${s.seen}</td><td class="numeric">${s.lead===null?'Non calculable':fmt(s.lead)+' sem.'}</td><td class="numeric">${s.unmatched}</td><td class="numeric">${s.pending}</td></tr>`));
  }));
  document.addEventListener('click',event=>{
    const button=event.target.closest('button');if(!button)return;
    if(button.dataset.openSubject)detailUI.open(button.dataset.openSubject);
    if(button.dataset.openKeyword)detailUI.openKeyword(button.dataset.openKeyword);
    if(button.dataset.saveSubject)action(button,()=>toggleSave(button.dataset.saveSubject));
    if(button.hasAttribute('data-reset-filters'))resetFilters();
    if(button.dataset.closeDialog)$(button.dataset.closeDialog).close();
  });
  document.addEventListener('workspaceupdate',event=>{if(currentUser?.id===event.detail.owner)applyWorkspace(event.detail.workspace);});
  document.addEventListener('permissionsupdate',()=>loadConnections().catch(error=>notify(error.message)));
  document.addEventListener('accountchange',()=>{
    privateSequence++;detailUI.close();connectionUI.reset();state.workspace=blank();state.connections={};state.privateLoaded=false;mergeData();render();if(currentUser)loadWorkspace();
  });
  $('theme-button').addEventListener('click',()=>{
    const dark=document.documentElement.dataset.theme?document.documentElement.dataset.theme==='dark':matchMedia('(prefers-color-scheme:dark)').matches;
    const next=dark?'light':'dark';document.documentElement.dataset.theme=next;
    try{localStorage.setItem('fsts-theme',next);}catch{/* Préférence visuelle facultative. */}
    $('theme-button').setAttribute('aria-label',next==='dark'?'Activer le thème clair':'Activer le thème sombre');
  });
  try{const theme=localStorage.getItem('fsts-theme');if(['light','dark'].includes(theme))document.documentElement.dataset.theme=theme;}catch{/* Sans stockage persistant. */}
  loadData();if(currentUser)loadWorkspace();
}
