// Connexions : seuls l'état des clés et les observations reviennent du serveur.
import {currentUser,radarRequest} from './account.js';
import {$,esc,fmt,dayLabel,table,action,notify,download} from './ui.js';
import {parseCSV} from './csv.js';
import {SOURCES} from './model.js';
export function initializeConnections(context) {
  let csvText='';
  function render() {
    $('connections-guest').hidden=Boolean(currentUser);
    for(const provider of ['youtube','oriane']) {
      const config=context.state.connections[provider];
      $(provider+'-state').textContent=!currentUser?'Connexion au compte requise':config?.last_success_at?'Dernier appel accepté le '+dayLabel(config.last_success_at):config?.present?'Clé enregistrée · accès à tester':'Clé à renseigner';
    }
    for(const id of ['trends-subject','oriane-subject']) {
      const previous=$(id).value;
      $(id).innerHTML=context.state.subjects.map(s=>`<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('');
      if(context.state.subjects.some(s=>s.id===previous))$(id).value=previous;
    }
    document.querySelectorAll('.connector input,.connector select,.connector button').forEach(element=>{if(element.getAttribute('aria-busy')!=='true')element.disabled=!currentUser;});
    $('trends-column').disabled=!currentUser||!csvText;
    const journal=Object.values(context.state.workspace.state.journal).sort((a,b)=>String(b.at).localeCompare(String(a.at)));
    $('collection-journal').innerHTML=currentUser?table(['Source','État','Détail','Date'],journal.map(row=>`<tr><td>${esc(SOURCES[row.source]||row.source)}</td><td>${esc(row.status)}</td><td>${esc(row.detail)}</td><td>${dayLabel(row.at)}</td></tr>`)):'<p class="empty">Connectez-vous pour consulter vos collectes.</p>';
    const collections=Object.entries(context.state.workspace.state.discovery);
    $('stored-collections').innerHTML=currentUser?table(['Source','Date','Observations','Actions'],collections.map(([key,value])=>`<tr><td>${esc(SOURCES[value.source]||value.source)}</td><td>${dayLabel(value.collected_at||value.date)}</td><td class="numeric">${fmt((value.records?.length||0)+(value.pages?.length||0)+(value.videos?.length||0))}</td><td><button class="text-button" type="button" data-export-collection="${esc(key)}">Exporter</button> <button class="text-button danger" type="button" data-delete-collection="${esc(key)}">Retirer</button></td></tr>`)):'<p class="empty">Aucune collecte personnelle chargée.</p>';
  }
  for(const provider of ['youtube','oriane']) {
    $(provider+'-config').addEventListener('submit',event=>{
      event.preventDefault();const key=$(provider+'-key').value.trim();
      if(!key){notify('Saisissez la nouvelle clé à enregistrer.');return;}
      action(event.submitter,async()=>{
        context.state.connections=await radarRequest('configure',{provider,key});
        $(provider+'-key').value='';render();
      },'Clé enregistrée côté serveur. Aucun appel fournisseur effectué.');
    });
  }
  document.querySelectorAll('[data-test-provider]').forEach(button=>button.addEventListener('click',()=>action(button,async()=>{
    context.state.connections=await radarRequest('test',{provider:button.dataset.testProvider});
    await context.loadWorkspace();render();
  },'Accès vérifié par une réponse réelle de la source.')));
  document.querySelectorAll('[data-remove-provider]').forEach(button=>button.addEventListener('click',()=>action(button,async()=>{
    context.state.connections=await radarRequest('configure',{provider:button.dataset.removeProvider,remove:true});render();
  },'Clé retirée du stockage serveur.')));
  $('collect-wiki-discovery').addEventListener('click',event=>action(event.currentTarget,()=>context.refreshDiscovery('wikipedia'),'Classement Wikipédia collecté et conservé.'));
  $('collect-youtube-discovery').addEventListener('click',event=>action(event.currentTarget,()=>context.refreshDiscovery('youtube'),'Vidéos YouTube collectées et conservées.'));
  $('trends-file').addEventListener('change',async()=>{
    const file=$('trends-file').files[0];csvText='';$('trends-column').disabled=true;
    if(!file)return;
    if(file.size>1000000){notify('Le fichier est limité à 1 Mo.');$('trends-file').value='';return;}
    try {
      const candidate=await file.text();const parsed=parseCSV(candidate);
      if(parsed.headers.length<2)throw new Error('Cet export ne contient pas de série.');
      csvText=candidate;
      $('trends-column').innerHTML=parsed.headers.slice(1).map((header,i)=>`<option value="${i+1}">${esc(header)}</option>`).join('');
      $('trends-column').disabled=!currentUser;
    } catch(error){notify(error.message);$('trends-file').value='';}
  });
  $('trends-import').addEventListener('submit',event=>{
    event.preventDefault();
    if(!csvText){notify('Choisissez un export CSV.');return;}
    action(event.submitter,async()=>{
      context.applyWorkspace(await radarRequest('import-trends',{subject:$('trends-subject').value,csv:csvText,column:Number($('trends-column').value),source_url:$('trends-url').value,authentic:$('trends-authentic').checked}));
      csvText='';$('trends-file').value='';$('trends-column').innerHTML='<option value="">Choisir d’abord un fichier</option>';$('trends-column').disabled=true;
    },'Série Google Trends enregistrée. Origine déclarée, valeurs manquantes conservées.');
  });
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
  return {render,reset:()=>{csvText='';$('youtube-key').value='';$('oriane-key').value='';$('trends-file').value='';$('trends-authentic').checked=false;}};
}
