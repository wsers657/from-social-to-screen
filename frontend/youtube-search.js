// Les résultats sont conservés dans le compte par le serveur.
import {currentUser,radarRequest} from './account.js';
import {$,esc,fmt,dayLabel,link,table} from './ui.js';

export function initializeYouTubeSearch() {
  const panel=$('search-panel');
  const form=$('youtube-search-form');
  const input=$('youtube-search-query');
  const history=$('youtube-search-history');
  const submit=$('youtube-search-submit');
  const refresh=$('youtube-search-refresh');
  const message=$('youtube-search-status');
  let current=null, pending=false, generation=0;

  function setBusy(busy) {
    pending=busy;
    submit.disabled=busy;
    refresh.disabled=busy;
    form.setAttribute('aria-busy',String(busy));
  }
  async function loadHistory() {
    if(!currentUser)return;
    const version=generation;
    try {
      const searches=await radarRequest('youtube-searches');
      if(version!==generation)return;
      history.innerHTML=table(['Sujet','Dernière collecte','Résultats'],searches.map(entry=>`<tr><td><button class="text-button" type="button" data-query="${esc(entry.query)}">${esc(entry.query)}</button></td><td>${dayLabel(entry.collected_at)}</td><td>${entry.available?'Conservés':'À actualiser'}</td></tr>`));
    } catch(error) {
      if(version===generation)history.textContent=error.message;
    }
  }
  function showResult(result) {
    current=result;
    $('youtube-search-result-heading').hidden=false;
    $('youtube-search-result-title').textContent=result.query;
    const evidence=result.data?.evidence;
    const timestamp=new Date(result.collected_at);
    $('youtube-search-result-date').textContent=`Dernière collecte le ${new Intl.DateTimeFormat('fr-FR',{dateStyle:'medium',timeStyle:'short'}).format(timestamp)}`;
    const container=$('youtube-search-results');
    if(!evidence) {
      container.innerHTML='<p class="muted">Les résultats ont expiré. Actualise cette recherche pour obtenir de nouvelles vidéos.</p>';
      return;
    }
    if(!evidence.length) {
      container.innerHTML='<p class="muted">Aucune vidéo trouvée pour ce sujet parmi les publications récentes.</p>';
      return;
    }
    container.innerHTML=table(['Vidéo','Chaîne','Date de publication','Vues au relevé'],evidence.map(video=>`<tr><td>${link(video.url,video.title)}</td><td>${esc(video.author)}</td><td>${dayLabel(video.published_at)}</td><td class="numeric">${fmt(video.views)}</td></tr>`));
  }
  async function search(query, force=false) {
    if(!currentUser||pending)return;
    const version=generation;
    setBusy(true);
    message.textContent=force?'Actualisation YouTube en cours…':'Vérification des recherches enregistrées…';
    try {
      const result=await radarRequest('youtube-search',{query,refresh:force});
      if(version!==generation)return;
      if(result.status==='running') {
        message.textContent='Ce sujet est déjà en cours de collecte. Rouvre la recherche dans un instant.';
        return;
      }
      showResult(result);
      if(result.status==='cached')message.textContent='Résultats enregistrés depuis ton compte. Aucun appel à YouTube.';
      else if(result.status==='expired')message.textContent='Sujet retrouvé dans ton historique.';
      else {
        message.textContent=result.data.partial?'La réponse partielle de YouTube a été enregistrée.':'Recherche YouTube enregistrée dans ton compte.';
        await loadHistory();
      }
    } catch(error) {
      if(version===generation)message.textContent=error.message;
    } finally {
      if(version===generation)setBusy(false);
    }
  }
  form.addEventListener('submit',event=>{event.preventDefault();search(input.value);});
  refresh.addEventListener('click',()=>{if(current)search(current.query,true);});
  history.addEventListener('click',event=>{
    const button=event.target.closest('button[data-query]');
    if(button&&!pending){input.value=button.dataset.query;search(input.value);}
  });
  document.addEventListener('accountchange',()=>{
    generation++;
    current=null;
    setBusy(false);
    input.value='';
    message.textContent='';
    history.textContent='';
    $('youtube-search-results').textContent='';
    $('youtube-search-result-heading').hidden=true;
    $('youtube-search-guest').hidden=Boolean(currentUser);
    $('youtube-search-member').hidden=!currentUser;
    if(!panel.hidden&&currentUser)loadHistory();
  });
  return {open:loadHistory};
}
