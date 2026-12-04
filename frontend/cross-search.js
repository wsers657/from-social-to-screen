import {currentUser,radarRequest} from './account.js';
import {$,esc,fmt,quality,pct,dayLabel,link,table,measureLabel,plural} from './ui.js';
import {clean,date,modelSeries,momentumScore,topicKey} from './model.js';
import {awaitTrendsHistory,exploreURL,formatVolume,loadPublicTrends,trendsHistoryView} from './google-trends.js';

function consultationCard(source) {
  const {article,series,status}=source;
  const message=status==='unavailable'?'La collecte des consultations est momentanément indisponible.':'';
  const reason=message?`<p class="muted small">${esc(message)}</p>`:'';
  if(!series)return `<article><h3>Consultations de pages</h3>${reason||'<p class="muted">Aucune page trouvée pour ce sujet.</p>'}</article>`;
  const asOf=date(Date.now());
  const models=[4,6,8].map(weeks=>({weeks,model:modelSeries(series,asOf,weeks)}));
  const rows=models.map(({weeks,model})=>{
    const note=momentumScore(model);
    const period=model.valid?`${dayLabel(model.window[0][0])} au ${dayLabel(model.date)}`:'';
    const explanation=!model.valid?measureLabel(model):model.stale?'Relevés anciens':model.r2<.5?'Ajustement faible':'';
    return `<tr><td>${weeks} sem.${period?`<span class="cell-meta">${esc(period)}</span>`:''}</td><td>${model.valid?pct(model.rate):'—'}</td><td>${model.valid?quality(model.r2):'—'}</td><td>${note===null?'—':`<strong>${fmt(note)} pts</strong>`}${explanation?`<span class="cell-meta">${esc(explanation)}</span>`:''}</td></tr>`;
  });
  const page='https://fr.wikipedia.org/wiki/'+encodeURIComponent(article.replaceAll(' ','_'));
  return `<article><h3>Consultations de pages</h3><p class="muted small">Consultations de ${link(page,article)} · relevé du ${dayLabel(series.collected_at)}.</p>
    ${reason}<div class="cross-model">${table(['Période','Variation / sem.','R²','Note Radar'],rows,'Notes par période pour les consultations de pages')}</div>
    <p class="muted small">Note du Radar. La hausse hebdomadaire positive, en %, est multipliée par le R² lorsque celui-ci atteint 0,50. ${link(series.source_url,'Détail des relevés')}</p></article>`;
}

function evidenceList(entries,summary,render) {
  return entries.length?`<details><summary>${esc(summary)}</summary><ul>${entries.map(item=>`<li>${render(item)}</li>`).join('')}</ul></details>`:'';
}

function youtubeCard(source) {
  const videos=source.data?.evidence||[];
  const dateLabel=source.collected_at?' · relevé du '+dayLabel(source.collected_at):'';
  const status=source.message||(source.status==='running'?'Collecte en cours dans un autre onglet.':source.status==='expired'?'Résultats expirés. Actualisez les sources.':'');
  return `<article><h3>YouTube</h3><p class="muted small">Vues par vidéo, fournies par YouTube${dateLabel}.</p>
    ${status?`<p class="muted">${esc(status)}</p>`:''}
    ${source.data?.partial?'<p class="muted small">Réponse partielle de YouTube.</p>':''}
    ${source.data&&!videos.length?'<p class="muted">Aucune vidéo récente trouvée dans cette recherche.</p>':''}
    ${evidenceList(videos,plural(videos.length,'vidéo de la sélection','vidéos de la sélection'),video=>`${link(video.url,video.title||'Voir la vidéo')} <span class="muted small">· ${fmt(video.views)} vues · ${dayLabel(video.published_at)}</span>`)}</article>`;
}

function orianeCard(source) {
  const records=source.records||[];
  const count=Number.isFinite(source.loaded)?plural(source.loaded,'publication relevée','publications relevées'):'';
  const announced=Number.isFinite(source.total_announced)?' · '+fmt(source.total_announced)+' annoncées par Oriane':'';
  return `<article><h3>Oriane</h3><p class="muted small">Publications repérées par mention du sujet.</p>
    ${source.message?`<p class="muted">${esc(source.message)}</p>`:''}
    ${count?`<p>${esc(count+announced)} · relevé du ${dayLabel(source.collected_at)}.</p>`:''}
    ${evidenceList(records,plural(records.length,'publication consultable','publications consultables'),record=>`${link(record.url,record.author||record.platform)} <span class="muted small">· ${esc(record.platform)} · ${dayLabel(record.published_at)}</span><p class="small">${esc(record.excerpt)}</p>`)}</article>`;
}

function googleCard(result,feed,submitted,history) {
  const view=trendsHistoryView(history);
  const terms=[submitted,result.query,...result.aliases].map(clean).filter(Boolean);
  const matches=(feed?.items||[]).filter(item=>terms.some(term=>topicKey(item.title)===topicKey(term)||` ${clean(item.title)} `.includes(` ${term} `)));
  const status=!feed?'Flux du moment indisponible.':matches.length?'Recherches associées dans le flux public France.':'Aucune recherche correspondante dans le flux du moment en France.';
  return `<article data-cross-trends><h3>Google Trends</h3><p class="muted small">${esc(view.message)}</p>${view.chart||''}<p class="muted small">${status}</p>
    ${evidenceList(matches,plural(matches.length,'recherche remontée','recherches remontées'),item=>`${link(exploreURL(item.title),item.title)} <span class="muted small">${esc(formatVolume(item.volume))}</span>`)}
    <p>${link(exploreURL(result.query),'Voir la courbe du sujet sur Google Trends')}</p></article>`;
}
function twitchCard(source,query) {
  const {category,streams=[],message,collected_at}=source;
  const description=category?'Catégorie Twitch · '+category:'Recherche dans les chaînes francophones en direct';
  const searchURL='https://www.twitch.tv/search?'+new URLSearchParams({term:query});
  return `<article><h3>Twitch</h3><p class="muted small">${esc(description)}${collected_at?' · relevé du '+dayLabel(collected_at):''}.</p>
    ${message?`<p class="muted">${esc(message)}</p>`:!streams.length?'<p class="muted">Aucun direct francophone correspondant au moment du relevé.</p>':''}
    ${evidenceList(streams,plural(streams.length,'direct relevé','directs relevés'),stream=>`${link(stream.url,stream.title||stream.channel)} <span class="muted small">· ${esc(stream.channel)} · ${fmt(stream.viewers)} spectateurs</span>`)}
    <p>${link(searchURL,'Explorer ce sujet sur Twitch')}</p></article>`;
}

function editorialCard(editorial) {
  const labels={production:'Production',distribution:'Distribution et licences',diffusion:'Diffusion'};
  const status=editorial.message||(editorial.status==='running'?'Une évaluation est déjà en cours. Relancez la recherche pour retrouver son résultat.':editorial.status==='empty'?'Aucun contenu exploitable n’a été collecté sur ce sujet.':editorial.matches.length?'Contenus retenus par DeepSeek.':'Aucun contenu pertinent pour Mediawan dans les preuves collectées.');
  const cards=(editorial.matches||[]).map(item=>`<article><h4>${link(item.url,item.title)}</h4><p class="muted small">${esc(item.source)} · ${link(item.reference,labels[item.activity])}</p><p>${esc(item.reason)}</p></article>`).join('');
  return `<div><h3>Pertinence Mediawan</h3><p class="muted">${esc(status)}</p></div>${cards}`;
}

export function initializeCrossSearch({onStored,canEvaluate}) {
  const panel=$('cross-panel'),form=$('cross-form'),input=$('cross-query'),history=$('cross-history');
  const status=$('cross-status'),results=$('cross-results'),submit=$('cross-submit'),refresh=$('cross-refresh'),editorial=$('cross-editorial');
  let current='',generation=0,busy=false;

  function setBusy(value) {
    busy=value;
    form.setAttribute('aria-busy',String(value));
    input.disabled=submit.disabled=history.disabled=value;
    editorial.disabled=value||!canEvaluate();
    refresh.disabled=value||!current;
  }
  async function loadHistory() {
    if(!currentUser)return;
    const version=generation;
    try {
      const entries=await radarRequest('cross-searches');
      if(version!==generation)return;
      history.innerHTML='<option value="">Choisir un sujet</option>'+entries
        .map(row=>`<option value="${esc(row.query)}">${esc(row.query)} · ${dayLabel(row.collected_at)}</option>`).join('');
      $('cross-history-label').hidden=!entries.length;
    } catch {if(version===generation)$('cross-history-label').hidden=true;}
  }
  async function start(term,force=false) {
    if(busy)return;
    input.value=term;
    if(!currentUser)return;
    const version=++generation;
    const evaluate=canEvaluate()&&editorial.checked;
    setBusy(true);
    status.textContent=evaluate?'Recherche des contenus et évaluation pour Mediawan…':force?'Actualisation des sources…':'Recherche en cours et vérification des relevés enregistrés…';
    const trendOptions={query:term,weeks:4,geo:'FR',refresh:force};
    try {
      const [result,feed,history]=await Promise.all([
        radarRequest('cross-search',{query:term,refresh:force,evaluate}),
        evaluate?null:loadPublicTrends(force).catch(()=>null),
        evaluate?null:radarRequest('trends-history',trendOptions)
          .catch(error=>({status:'unavailable',message:error.message}))
      ]);
      if(version!==generation)return;
      current=result.query;
      input.value=current;
      const content=evaluate?editorialCard(result.editorial||{status:'unavailable',message:'L’évaluation est indisponible sur ce serveur.'}):
        consultationCard(result.wikipedia)+youtubeCard(result.youtube)+orianeCard(result.oriane)+twitchCard(result.twitch||{message:'Connecteur Twitch en cours de mise à jour.'},current)+googleCard(result,feed,term,history);
      results.innerHTML=`<h3>${esc(current)}</h3>${content}`;
      results.hidden=false;
      if(history?.status==='running') {
        awaitTrendsHistory(trendOptions,()=>version===generation,history)
          .catch(error=>({status:'unavailable',message:error.message}))
          .then(update=>{
            if(version!==generation)return;
            const card=results.querySelector('[data-cross-trends]');
            if(card)card.outerHTML=googleCard(result,feed,term,update);
          });
      }
      status.textContent=result.saveError?'Résultats disponibles. '+result.saveError:result.saved?'Recherche conservée dans votre compte.':'Signaux et relevés disponibles par source.';
      if(result.saved)loadHistory();
      if(result.saved||result.editorial?.status==='evaluated')onStored();
    } catch(error) {
      if(version===generation)status.textContent=error.message;
    } finally {if(version===generation)setBusy(false);}
  }

  form.addEventListener('submit',event=>{event.preventDefault();start(input.value);});
  refresh.addEventListener('click',()=>start(current,true));
  history.addEventListener('change',()=>{if(history.value)start(history.value);});
  document.addEventListener('accountchange',()=>{
    generation++;
    current='';
    editorial.checked=false;
    setBusy(false);
    input.value=history.textContent=status.textContent=results.textContent='';
    results.hidden=$('cross-history-label').hidden=true;
    $('cross-guest').hidden=Boolean(currentUser);
    $('cross-member').hidden=!currentUser;
    if(!panel.hidden&&currentUser)loadHistory();
  });
  return {open:loadHistory,start};
}
