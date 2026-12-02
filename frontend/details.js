// Fiches : preuves, annotation privée, étiquettes et rapprochements proposés par le modèle.
import { currentUser,radarRequest } from './account.js';
import { $,esc,fmt,pct,dayLabel,link,table,download,notify,action } from './ui.js';
import { related,SOURCES,pointsOf } from './model.js';
import { chartMarkup,observationTable } from './charts.js';
const decisions=['À explorer','À surveiller','Développer un format','Étudier une acquisition','Étudier un talent','À écarter'];
export function initializeDetails(context) {
  const dialog=$('detail-dialog');let selected=null,keyword=null,range=30,chartSource='',draft=[],linked=[];
  const item=()=>context.state.items.find(s=>s.id===selected);
  const inputs=()=>Object.values(context.state.series).filter(s=>s.subject===selected);
  function title(name){return `<h2 id="detail-title">${esc(name)}</h2>`;}
  function sourceProof(series,model) {
    const points=pointsOf(series),last=points.at(-1),first=points[0];
    const origin=series.provenance==='declared_official_export'?'Export officiel déclaré par l’importateur':series.provenance==='colleague_api_import'?'Import des collectes de l’équipe':'Collecte API et historique conservé';
    return `<article class="measure-card"><h3>${esc(SOURCES[series.source])}</h3>${model?.valid?`<div class="measure-values"><div><span>Croissance / semaine</span><strong class="${model.rate>=0?'positive':'negative'}">${pct(model.rate)}</strong></div><div><span>R²</span><strong>${fmt(model.r2)}</strong></div><div><span>Doublement calculé</span><strong>${model.doubling?fmt(model.doubling)+' sem.':'Non applicable'}</strong></div></div><span class="pill ${model.alert?'alert':'neutral'}">${model.alert?'Alerte à examiner':model.stale?'Mesure ancienne':esc(model.phase)}</span><p>${model.window[0][0]} au ${model.window.at(-1)[0]} · ${model.count} relevés. ${model.acceleration===null?'Historique antérieur insuffisant pour mesurer l’accélération.':'Variation de pente hebdomadaire : '+fmt(model.acceleration)+'.'}</p>`:`<p><strong>Historique insuffisant</strong> · ${esc(model?.reason||'Aucune mesure comparable.')}</p>`}<p>${first?first[0]+' au '+last[0]:'Aucune date'} · ${points.length} mesures · ${esc(series.unit)}.</p><p>${esc(origin)}. Collecte : ${dayLabel(series.collected_at)}.</p><p>${link(series.source_url,'Vérifier la requête d’origine')}</p>${series.source==='youtube'?'<p>La sélection de vidéos peut changer entre deux relevés. Ces vues ne sont pas des personnes uniques.</p>':''}${series.partial?'<p>Réponse partielle : les valeurs manquantes ne sont pas remplacées par zéro.</p>':''}</article>`;
  }
  function renderChart() {
    const subject=item();if(!subject)return;
    const series=inputs().filter(s=>!chartSource||s.source===chartSource);
    $('detail-chart').innerHTML=chartMarkup(series,subject.models,{days:range,normalized:!chartSource,asOf:context.state.asOf});
    $('detail-values').innerHTML=observationTable(series,range,context.state.asOf);
    dialog.querySelectorAll('[data-range]').forEach(button=>button.setAttribute('aria-pressed',String(Number(button.dataset.range)===range)));
  }
  function renderTags() {
    $('detail-tags').innerHTML=draft.length?draft.map((t,i)=>`<span class="tag-chip">${esc(t.value.replaceAll('_',' '))}<button type="button" data-delete-tag="${i}" aria-label="Retirer ${esc(t.value)}">×</button></span>`).join(''):'<p class="muted small">Aucune étiquette renseignée.</p>';
    const matches=related(selected,{...context.state.workspace.state.tags,[selected]:draft},context.state.subjects);
    $('detail-related').innerHTML=matches.length?matches.slice(0,8).map(match=>`<div class="related-item"><div><button class="text-button" type="button" data-related-open="${esc(match.subject.id)}">${esc(match.subject.name)}</button><p class="muted small">Similarité ${fmt(match.score*100)} % · étiquettes de contenu</p></div><button type="button" class="secondary-button" data-link-subject="${esc(match.subject.id)}">${linked.includes(match.subject.id)?'Dissocier':'Associer'}</button></div>`).join(''):'<p class="muted small">Aucun rapprochement au seuil de 0,5. Renseignez des étiquettes sur plusieurs sujets pour les comparer.</p>';
    $('detail-links').textContent=linked.length?'Fiche associée à : '+linked.map(id=>context.state.subjects.find(s=>s.id===id)?.name||id).join(', ')+'. Enregistrez l’analyse pour conserver ce groupe.':'';
  }
  function renderTagOptions() {
    const category=$('tag-category').value;
    $('tag-value').innerHTML=(context.state.seed.taxonomy[category]||[]).map(value=>`<option value="${esc(value)}">${esc(value.replaceAll('_',' '))}</option>`).join('');
  }
  function render() {
    const subject=item();if(!subject)return;
    keyword=null;const saved=context.state.workspace.state.saved[selected];
    draft=structuredClone(context.state.workspace.state.tags[selected]||[]);linked=[...(saved?.linked||[])];
    const series=inputs();
    const extra=context.state.workspace.state.discovery['oriane:'+selected];
    $('detail-kind').textContent='FICHE DU SIGNAL';
    $('detail-content').innerHTML=`<div class="detail-heading"><div>${title(subject.name)}<p>${esc(subject.category)} · ${esc(subject.confidence.label)}</p></div><div class="detail-actions"><button class="secondary-button" type="button" data-export-detail>Exporter les preuves</button>${currentUser?'<button class="secondary-button" type="button" data-refresh-subject="wikipedia">Actualiser Wikipédia</button><button class="secondary-button" type="button" data-refresh-subject="youtube">Relever YouTube</button>':''}</div></div><div class="chart-header"><div class="range-tabs" aria-label="Période affichée">${[[1,'Jour'],[7,'Semaine'],[30,'Mois'],[365,'Année']].map(([n,label])=>`<button type="button" data-range="${n}" aria-pressed="${range===n}">${label}</button>`).join('')}</div><label>Affichage<select id="detail-chart-source"><option value="">Sources en base 100</option>${series.map(s=>`<option value="${esc(s.source)}">${esc(SOURCES[s.source])} · valeurs brutes</option>`).join('')}</select></label></div><div id="detail-chart"></div><details><summary>Consulter les valeurs exactes de la période</summary><p class="muted small">200 dernières lignes affichées. L’export des preuves contient toutes les observations disponibles.</p><div class="table-scroll" id="detail-values"></div></details><div class="proof-grid"><section class="panel"><h3>Mesures et provenance</h3>${series.length?series.map(s=>sourceProof(s,subject.models.find(m=>m.source===s.source))).join(''):'<p class="empty">Collectez une première série pour ce sujet.</p>'}<p class="muted small">${link('https://fr.wikipedia.org/wiki/'+encodeURIComponent(subject.article.replaceAll(' ','_')),'Consulter la page décrivant le sujet')}</p>${extra?.records?.length?`<h3>Publications complémentaires</h3><p class="muted small">${extra.records.length} conservées ; ${extra.total_announced===null?'total fournisseur inconnu':fmt(extra.total_announced)+' annoncées'}. Aucun taux déduit de ces publications.</p><div class="evidence-list">${extra.records.slice(0,10).map(r=>`<article class="evidence-item">${link(r.url,r.author||r.platform)}<p>${esc(r.excerpt)}</p><p>${esc(r.platform)} · ${dayLabel(r.published_at)} · vues : ${fmt(r.views)}</p></article>`).join('')}</div>${extra.next_offset!==null?`<button type="button" class="secondary-button" data-more-oriane="${extra.next_offset}">Collecter la page suivante</button>`:''}`:''}</section><section class="panel annotation"><h3>Décision et analyse</h3>${currentUser?`<form id="analysis-form" method="post"><label>Suite à donner<select id="detail-decision">${decisions.map(d=>`<option ${saved?.decision===d?'selected':''}>${esc(d)}</option>`).join('')}</select></label><label>Votre analyse<textarea id="detail-note" maxlength="8000" placeholder="Ce que ce signal peut éclairer, ses limites et la prochaine vérification…">${esc(saved?.note||'')}</textarea></label><p class="muted small" id="detail-links"></p><button class="primary-button" type="submit">${saved?'Enregistrer mon analyse':'Ajouter à ma veille'}</button>${saved?'<button class="text-button danger" type="button" data-unsave-detail>Retirer de ma veille</button>':''}</form><hr><h3>Étiquettes du référentiel</h3><p class="muted small">Renseignées par vous, sans attribution automatique d’âge, de public ou de droits.</p><div id="detail-tags" class="tag-list"></div><div class="tag-editor"><label>Catégorie<select id="tag-category">${Object.keys(context.state.seed.taxonomy).map(c=>`<option>${esc(c)}</option>`).join('')}</select></label><label>Étiquette<select id="tag-value"></select></label><div class="button-row"><button class="secondary-button" type="button" data-add-tag>Ajouter l’étiquette</button><button class="text-button" type="button" data-save-tags>Enregistrer les étiquettes</button></div></div><hr><h3>Rapprochements proposés</h3><p class="muted small">Jaccard pondéré sur vos étiquettes de contenu. Une association est un choix de votre part, pas une fusion automatique.</p><div id="detail-related" class="related-list"></div>`:'<p class="muted">Connectez-vous pour conserver ce sujet, noter votre analyse et renseigner ses étiquettes.</p><a class="primary-button" href="#account" data-login-from-detail>Ouvrir Compte</a>'}</section></div>`;
    $('detail-chart-source').value=chartSource;
    $('detail-chart-source').addEventListener('change',()=>{chartSource=$('detail-chart-source').value;renderChart();});
    renderChart();
    if(currentUser) {
      renderTags();renderTagOptions();$('tag-category').addEventListener('change',renderTagOptions);
      $('analysis-form').addEventListener('submit',event=>{event.preventDefault();const button=event.submitter;action(button,async()=>{
        const result=await radarRequest('patch',{section:'saved',key:selected,revision:context.state.workspace.revision,value:{note:$('detail-note').value,decision:$('detail-decision').value,linked}});
        context.applyWorkspace(result);render();
      },'Analyse enregistrée en ligne.');});
    }
  }
  function open(id) {selected=id;range=30;chartSource='';render();if(!dialog.open)dialog.showModal();}
  function openKeyword(key) {
    keyword=context.state.discovery.find(k=>k.key===key);if(!keyword)return;
    selected=null;const g=keyword;
    const evidence=g.observations.flatMap(o=>o.evidence.map(e=>({...e,source:o.source,measured_date:o.measured_date,unit:o.unit,occurrences:o.occurrences}))).filter((r,i,rows)=>rows.findIndex(x=>x.url===r.url)===i);
    const wiki=evidence.find(e=>e.source==='wikipedia');
    $('detail-kind').textContent='PISTE DÉCOUVERTE';
    $('detail-content').innerHTML=`<div class="detail-heading"><div>${title(g.name)}<p>${g.sources.map(s=>esc(SOURCES[s])).join(' · ')} · ${g.days} jour(s) de présence · première observation ${dayLabel(g.first)}</p></div><span class="pill ${g.status==='candidat'?'candidate':'neutral'}">${esc(g.status)}</span></div><p class="notice">Cette piste est issue de classements publics. Elle ne dispose pas encore d’un historique ajusté et ne constitue pas une tendance confirmée.</p><div class="proof-grid"><section><h3>Contenus qui étayent la piste</h3><div class="evidence-list">${evidence.slice(0,30).map(e=>`<article class="evidence-item">${link(e.url,e.title||e.author||'Ouvrir la source')}<p>${esc(SOURCES[e.source])} · ${esc(e.author||e.description||'')} · ${dayLabel(e.date)}</p><p>${fmt(e.views)} ${e.source==='wikipedia'?'consultations':'vues cumulées de la vidéo'}.</p>${e.source_url?`<p>${link(e.source_url,'Requête du classement')}</p>`:''}</article>`).join('')}</div>${evidence.length>30?'<p class="muted small">30 premiers contenus affichés ; toutes les preuves sont présentes dans l’export.</p>':''}<button class="text-button" type="button" data-export-keyword>Exporter les observations de la piste</button></section><section class="panel annotation"><h3>Passer au suivi</h3><p class="muted small">Choisissez le sujet et sa page pour collecter son historique, puis documenter une décision.</p>${currentUser?`<form id="promote-form" method="post"><label>Nom du sujet<input id="promote-name" minlength="2" maxlength="100" value="${esc(g.name)}" required></label><label>Titre exact de la page Wikipédia<input id="promote-article" maxlength="200" value="${esc(wiki?.title||'')}" required></label><label>Catégorie<select id="promote-category"><option>À classer</option>${[...new Set(context.state.subjects.map(s=>s.category))].map(c=>`<option>${esc(c)}</option>`).join('')}</select></label><button class="primary-button" type="submit">Ajouter au suivi et ouvrir la fiche</button></form>`:'<p>Connectez-vous pour ajouter cette piste à votre suivi personnel.</p><a href="#account" data-login-from-detail class="primary-button">Ouvrir Compte</a>'}</section></div>`;
    if(currentUser)$('promote-form').addEventListener('submit',event=>{event.preventDefault();action(event.submitter,async()=>{
      const existing=context.state.subjects.find(s=>s.name.toLocaleLowerCase()=== $('promote-name').value.trim().toLocaleLowerCase());
      if(existing){open(existing.id);return;}
      const id='u'+crypto.randomUUID().replaceAll('-','');
      const result=await radarRequest('patch',{section:'tracked',key:id,revision:context.state.workspace.revision,value:{id,name:$('promote-name').value,article:$('promote-article').value,category:$('promote-category').value}});
      context.applyWorkspace(result);open(id);
    },'Sujet ajouté à votre suivi en ligne.');});
    if(!dialog.open)dialog.showModal();
  }
  dialog.addEventListener('click',event=>{
    const button=event.target.closest('button,a');if(!button)return;
    if(button.hasAttribute('data-range')){range=Number(button.dataset.range);renderChart();}
    if(button.hasAttribute('data-export-detail'))download('preuves-'+selected+'.json',{subject:item(),observations:inputs(),analysis:context.state.workspace.state.saved[selected]||null,tags:context.state.workspace.state.tags[selected]||[],as_of:context.state.asOf});
    if(button.hasAttribute('data-export-keyword'))download('piste-'+keyword.key.replaceAll(' ','-')+'.json',keyword);
    if(button.hasAttribute('data-login-from-detail'))dialog.close();
    if(button.hasAttribute('data-refresh-subject'))action(button,async()=>{const note=$('detail-note')?.value,decision=$('detail-decision')?.value;await context.refreshSubject(selected,button.dataset.refreshSubject);render();if(note!==undefined){$('detail-note').value=note;$('detail-decision').value=decision;}},'Observations enregistrées en ligne.');
    if(button.hasAttribute('data-more-oriane'))action(button,async()=>{context.applyWorkspace(await radarRequest('oriane',{subject:selected,offset:Number(button.dataset.moreOriane)}));render();},'Publications supplémentaires conservées.');
    if(button.hasAttribute('data-unsave-detail'))action(button,async()=>{context.applyWorkspace(await radarRequest('patch',{section:'saved',key:selected,value:null,revision:context.state.workspace.revision}));render();},'Sujet retiré de votre veille.');
    if(button.hasAttribute('data-delete-tag')){draft.splice(Number(button.dataset.deleteTag),1);renderTags();}
    if(button.hasAttribute('data-add-tag')){const category=$('tag-category').value,value=$('tag-value').value;if(draft.filter(t=>t.category===category).length>=3){notify('Gardez au plus trois étiquettes par catégorie.');return;}if(!draft.some(t=>t.category===category&&t.value===value))draft.push({category,value,confidence:1,method:'human'});renderTags();}
    if(button.hasAttribute('data-save-tags'))action(button,async()=>{context.applyWorkspace(await radarRequest('patch',{section:'tags',key:selected,value:draft,revision:context.state.workspace.revision}));renderTags();},'Étiquettes enregistrées en ligne.');
    if(button.hasAttribute('data-link-subject')){const id=button.dataset.linkSubject;linked=linked.includes(id)?linked.filter(x=>x!==id):[...linked,id];renderTags();}
    if(button.hasAttribute('data-related-open'))open(button.dataset.relatedOpen);
  });
  dialog.addEventListener('close',()=>{$('detail-content').innerHTML='';selected=null;keyword=null;draft=[];linked=[];});
  return {open,openKeyword,close:()=>{if(dialog.open)dialog.close();}};
}
