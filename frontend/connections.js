import {currentUser,radarRequest} from './account.js';
import {$,esc,fmt,dayLabel,table,action,notify,download} from './ui.js';
import {SOURCES} from './model.js';
export function initializeConnections(context) {
  let canManage=false;
  let canDelegate=false,teamBusy=false;
  const teamPanel=$('team-panel'),teamStatus=$('team-status'),teamList=$('team-members');
  const teamForm=$('team-add');
  function renderTeam(members) {
    teamList.innerHTML=members.length?`<ul class="team-members">${members.map(member=>`<li>
      <div><strong>${esc(member.name)}</strong><span class="muted small">${esc(member.email)}</span>
      <span class="small">${member.is_admin?'Administrateur':member.password_pending?'Membre · mot de passe provisoire':'Membre'}</span></div>
      <button type="button" class="secondary-button" data-member="${esc(member.id)}" data-admin="${!member.is_admin}" ${member.password_pending?'disabled':''}>${member.is_admin?'Retirer les droits':'Rendre administrateur'}</button>
    </li>`).join('')}</ul>`:'<p class="muted">Aucun membre n’a été ajouté.</p>';
  }
  async function updateTeam(change) {
    if(!canDelegate||teamBusy)return;
    const owner=currentUser.id;
    teamBusy=true;
    teamStatus.hidden=false;
    teamStatus.textContent=change?'Mise à jour des droits…':'Chargement des membres…';
    teamList.inert=true;
    teamForm.inert=true;
    try {
      const members=await radarRequest('team-members',change);
      if(currentUser?.id!==owner||!canDelegate)return;
      renderTeam(members);
      if(change?.email)teamForm.reset();
      teamStatus.textContent=change?.email?'Compte ajouté à l’équipe.':change?'Droits mis à jour.':'';
      teamStatus.hidden=!change;
    } catch(error) {if(currentUser?.id===owner&&canDelegate)teamStatus.textContent=error.message;}
    finally {teamBusy=false;teamList.inert=false;teamForm.inert=false;}
  }
  teamPanel.addEventListener('toggle',()=>{if(teamPanel.open)updateTeam();});
  teamForm.addEventListener('submit',event=>{event.preventDefault();updateTeam({email:$('team-email').value});});
  teamList.addEventListener('click',event=>{
    const button=event.target.closest('button[data-member]');
    if(button)updateTeam({memberId:button.dataset.member,isAdmin:button.dataset.admin==='true'});
  });
  const policyPanel=$('editorial-policy'),policyForm=$('editorial-policy-form');
  const policyCriteria=$('editorial-policy-criteria'),policyStatus=$('editorial-policy-status');
  const priorities=$('editorial-priorities'),savePolicy=policyForm.querySelector('button');
  let policy=null,policyBusy=false,policySequence=0;
  function resetPolicy() {
    policySequence++;
    policy=null;
    policyBusy=false;
    policyPanel.open=false;
    policyCriteria.replaceChildren();
    priorities.value='';
    policyStatus.textContent='';
    savePolicy.disabled=true;
  }
  async function loadPolicy(save=false) {
    if(!canManage||policyBusy||save&&!policy)return;
    const sequence=++policySequence,owner=currentUser.id;
    policyBusy=true;
    savePolicy.disabled=true;
    priorities.readOnly=true;
    policyStatus.textContent=save?'Enregistrement des priorités…':'Chargement de la grille…';
    try {
      const result=await radarRequest('editorial-policy',save?{priorities:priorities.value,revision:policy.revision}:undefined);
      if(sequence!==policySequence||currentUser?.id!==owner||!canManage)return;
      policy=result;
      policyCriteria.innerHTML=policy.criteria.map(({label,description})=>`<dt><strong>${esc(label)}</strong></dt><dd>${esc(description)}</dd>`).join('');
      priorities.value=policy.priorities;
      policyStatus.textContent=save?'Priorités enregistrées pour l’équipe.':'';
    } catch(error) {
      if(sequence===policySequence&&currentUser?.id===owner)policyStatus.textContent=error.status===409
        ?'La grille a été modifiée. Fermez puis rouvrez le panneau pour charger les nouvelles priorités.':error.message;
    } finally {
      if(sequence===policySequence) {
        policyBusy=false;
        priorities.readOnly=false;
        savePolicy.disabled=!policy;
      }
    }
  }
  policyPanel.addEventListener('toggle',()=>{if(policyPanel.open)loadPolicy();});
  policyForm.addEventListener('submit',event=>{event.preventDefault();loadPolicy(true);});
  function render() {
    const allowed=Boolean(currentUser&&context.state.connections.can_manage===true);
    canDelegate=Boolean(currentUser&&context.state.connections.can_delegate===true);
    teamPanel.hidden=!canDelegate;
    policyPanel.hidden=!allowed;
    if(!allowed&&canManage)resetPolicy();
    $('temporary-password').hidden=!currentUser||context.state.connections.password_pending!==true;
    if(!canDelegate) {teamPanel.open=false;teamList.replaceChildren();teamStatus.hidden=true;}
    $('cross-editorial-label').hidden=!allowed;
    const editorial=$('cross-editorial');
    editorial.disabled=!allowed||!context.state.connections.deepseek?.present||$('cross-form').getAttribute('aria-busy')==='true';
    if(!allowed||!context.state.connections.deepseek?.present)editorial.checked=false;
    if(allowed!==canManage) {
      canManage=allowed;
      document.dispatchEvent(new CustomEvent('connectionsaccess',{detail:canManage}));
    }
    if(!canManage)return;
    for(const provider of ['youtube','oriane','twitch','deepseek','perplexity','searchapi','apify']) {
      const config=context.state.connections[provider];
      $(provider+'-state').textContent=config?.last_success_at?'Dernier appel accepté le '+dayLabel(config.last_success_at):config?.present?'Identifiants enregistrés · accès à tester':'Identifiants à renseigner';
    }
    const subject=$('oriane-subject');
    const previous=subject.value;
    subject.innerHTML=context.state.subjects.map(s=>`<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('');
    if(context.state.subjects.some(s=>s.id===previous))subject.value=previous;
    document.querySelectorAll('.connector input,.connector select,.connector button').forEach(element=>{if(element.getAttribute('aria-busy')!=='true')element.disabled=!canManage;});
    const journal=Object.values(context.state.workspace.state.journal).filter(row=>row.source!=='google_trends').sort((a,b)=>String(b.at).localeCompare(String(a.at)));
    $('collection-journal').innerHTML=currentUser?table(['Source','État','Détail','Date'],journal.map(row=>`<tr><td>${esc(SOURCES[row.source]||row.source)}</td><td>${esc(row.status)}</td><td>${esc(row.detail)}</td><td>${dayLabel(row.at)}</td></tr>`)):'<p class="empty">Connectez-vous pour consulter vos collectes.</p>';
    const collections=Object.entries(context.state.workspace.state.discovery);
    $('stored-collections').innerHTML=currentUser?table(['Source','Date','Observations','Actions'],collections.map(([key,value])=>{
      const cross=value.source==='cross-search';
      const label=cross?'Recherche croisée · '+value.query:value.source==='gipsy'?'Gipsy · '+(value.query||'Tous les genres'):SOURCES[value.source]||value.source;
      const count=cross?(value.wikipedia?.series?.points?.length||0)+(value.oriane?.records?.length||0):(value.works?.length||0)+(value.records?.length||0)+(value.pages?.length||0)+(value.videos?.length||0);
      return `<tr><td>${esc(label)}</td><td>${dayLabel(value.collected_at||value.date)}</td><td class="numeric">${fmt(count)}</td><td><button class="text-button" type="button" data-export-collection="${esc(key)}">Exporter</button> <button class="text-button danger" type="button" data-delete-collection="${esc(key)}">Retirer</button></td></tr>`;
    })):'<p class="empty">Aucune collecte personnelle chargée.</p>';
  }
  for(const provider of ['youtube','oriane','deepseek','perplexity','searchapi','apify']) {
    $(provider+'-config').addEventListener('submit',event=>{
      event.preventDefault();if(!canManage)return;const key=$(provider+'-key').value.trim();
      if(!key){notify('Saisissez la nouvelle clé à enregistrer.');return;}
      action(event.submitter,async()=>{
        context.state.connections=await radarRequest('configure',{provider,key});
        $(provider+'-key').value='';render();
      },'Clé enregistrée. Vous pouvez tester l’accès.');
    });
  }
  function resetTwitch() {
    $('twitch-client-id').value=$('twitch-client-secret').value='';
  }
  $('twitch-config').addEventListener('submit',event=>{
    event.preventDefault();
    if(!canManage)return;
    const clientId=$('twitch-client-id').value.trim(),clientSecret=$('twitch-client-secret').value.trim();
    action(event.submitter,async()=>{
      context.state.connections=await radarRequest('configure',{provider:'twitch',clientId,clientSecret});
      resetTwitch();
      render();
    },'Identifiants Twitch enregistrés.');
  });
  document.querySelectorAll('[data-test-provider]').forEach(button=>button.addEventListener('click',()=>action(button,async()=>{
    context.state.connections=await radarRequest('test',{provider:button.dataset.testProvider});
    await context.loadWorkspace();render();
  },'Accès vérifié par une réponse réelle de la source.')));
  document.querySelectorAll('[data-remove-provider]').forEach(button=>button.addEventListener('click',()=>action(button,async()=>{
    context.state.connections=await radarRequest('configure',{provider:button.dataset.removeProvider,remove:true});render();
  },'Identifiants retirés.')));
  $('collect-wiki-discovery').addEventListener('click',event=>action(event.currentTarget,()=>context.refreshDiscovery('wikipedia'),'Classement Wikipédia enregistré.'));
  $('collect-youtube-discovery').addEventListener('click',event=>action(event.currentTarget,()=>context.refreshDiscovery('youtube'),'Classement YouTube enregistré.'));
  $('oriane-collect').addEventListener('submit',event=>{event.preventDefault();action(event.submitter,async()=>{
    context.applyWorkspace(await radarRequest('oriane',{subject:$('oriane-subject').value,offset:0}));await context.loadConnections();
  },'Publications Oriane collectées et conservées dans votre compte.');});
  $('stored-collections').addEventListener('click',event=>{
    const button=event.target.closest('button');if(!button)return;
    if(button.dataset.exportCollection)download('collecte-'+button.dataset.exportCollection.replaceAll(':','-')+'.json',context.state.workspace.state.discovery[button.dataset.exportCollection]);
    if(button.dataset.deleteCollection&&confirm('Retirer cette copie de collecte de votre compte ? Les notes et les autres copies restent conservées.'))action(button,async()=>{
      context.applyWorkspace(await radarRequest('patch',{section:'discovery',key:button.dataset.deleteCollection,value:null,revision:context.state.workspace.revision}));
    },'Copie retirée de votre espace personnel.');
  });
  return {render,reset:()=>{for(const provider of ['youtube','oriane','deepseek','perplexity','searchapi','apify'])$(provider+'-key').value='';$('temporary-password').reset();teamForm.reset();resetTwitch();resetPolicy();}};
}
