import {clean} from './model.js';
import {hasWords,storyKey} from './gipsy-model.js';
import {perplexitySearch} from './gipsy.js';
import {editorialFingerprint} from './editorial.js';

const platforms=['webtoons.com','wattpad.com','royalroad.com','tapas.io','tappytoon.com','globalcomix.com','namicomi.com'];
const screenDomains=['netflix.com','primevideo.com','disneyplus.com','crunchyroll.com','viki.com','studioncorp.com','koreanfilm.or.kr'];
const roles={
  'auteur':'author(?:s)?|auteurs?|written by|écrit par|writer(?:s)?|story(?: by)?|scénario original',
  'creation':'creators?|created by|création|créé par|byline',
  'illustration':'illustrators?|illustrateurs?|illustration(?:s)?|art(?: by)?|dessin(?:s)?',
  'edition':'publishers?|published by|éditeurs?|édité par|édition',
  'realisation':'directors?|directed by|réalisateurs?|réalisé par|réalisation',
  'scenario':'screenplay(?: by)?|written by|screenwriters?|scénaristes?|scénario',
  'production':'production compan(?:y|ies)|produced by|produit par|production|producer(?:s)?|producteurs?',
  'distribution':'distributed by|distributors?|distribué par|distributeurs?',
  'distribution-artistique':'starring|cast|avec|casting'
};
const originalRoles=new Set(['auteur','creation','illustration','edition']);
const clip=(value,length)=>typeof value==='string'?value.trim().slice(0,length):'';
const matchDomain=(host,domains)=>domains.some(domain=>host===domain||host.endsWith('.'+domain));
function sourceURL(value) {
  try {
    const url=new URL(value);
    if(url.protocol==='https:'&&!url.username&&!url.password&&url.href.length<=600)return url;
  } catch { /* Résultat sans lien exploitable. */ }
  return null;
}
const isWiki=host=>matchDomain(host,['wikipedia.org','wikimedia.org','fandom.com']);
function identityURL(url) {
  return url.hostname.replace(/^(?:www|m)\./,'')+url.pathname.replace(/\/$/,'');
}

export function workCreditsKey(work) {
  return editorialFingerprint('work-credits-v1',[storyKey(work),work.title,work.author,work.adaptation?.status,work.adaptation?.url]);
}

export function creditsFromResults(work,results) {
  const origin=sourceURL(work.source);
  const adaptation=['confirmed','announced'].includes(work.adaptation?.status)?sourceURL(work.adaptation.url):null;
  const found=new Map(),sources=new Map();
  for(const item of results.slice(0,10)) {
    const url=sourceURL(item?.url),title=clip(item?.title,150),snippet=clip(item?.snippet,900);
    if(!url||!title||!snippet||!hasWords(title+' '+snippet,work.title))continue;
    const sameOrigin=origin&&!isWiki(origin.hostname)&&storyKey({source:url.href})===storyKey(work);
    const sameAdaptation=adaptation&&identityURL(adaptation)===identityURL(url);
    const original=sameOrigin||matchDomain(url.hostname,platforms)&&hasWords(title,work.title)&&hasWords(snippet,work.author);
    const screen=sameAdaptation||adaptation&&matchDomain(url.hostname,screenDomains)
      &&hasWords(title,work.title)&&hasWords(snippet,work.author)&&/\b(?:based on|adapt(?:ed|ation)|d’après|tiré de)\b/i.test(snippet);
    if(!original&&!screen)continue;
    sources.set(url.href,{url:url.href,title,stage:screen?'adaptation':'original'});
    for(const [role,labels] of Object.entries(roles)) {
      if(originalRoles.has(role)?!original:!screen)continue;
      const pattern=new RegExp(String.raw`(?:^|[\n|;·•]|[.!?]\s+)\s*(?:${labels})\s*(?::|：|\s)\s*([^\n|;·•<>]{1,140})`,'giu');
      for(const match of snippet.matchAll(pattern)) {
        const name=clip(match[1].split(/[.!?](?=\s|$)|\s(?:\||[—–]|(?:now|is|was|who|pour|qui|the series|the webtoon|written by|art by|created by|illustrated by|published by|directed by|produced by|starring)\s)/i)[0],100);
        if(!/^[\p{L}\p{N}][\p{L}\p{M}\p{N}’'&(),. /-]{0,98}[\p{L}\p{M}\p{N})]$/u.test(name)
          ||name.split(/\s+/).length>12||/\b(?:webtoon|available|episodes?|original story|streaming|more info)\b/i.test(name))continue;
        const key=role+':'+clean(name);
        if(!found.has(key))found.set(key,{role,name,url:url.href,stage:originalRoles.has(role)?'original':'adaptation',proof:clip(match[0],185)});
      }
    }
  }
  return {credits:[...found.values()].slice(0,12),sources:[...sources.values()].slice(0,6)};
}

export async function collectWorkCredits(key,work) {
  const original=sourceURL(work.source);
  const adaptation=['confirmed','announced'].includes(work.adaptation?.status)?sourceURL(work.adaptation.url):null;
  const hosts=[original,adaptation].filter(url=>url&&!isWiki(url.hostname)).map(url=>url.hostname.replace(/^(?:www|m)\./,''));
  const domains=[...new Set([...hosts,...platforms,...(adaptation?screenDomains:[])])];
  const query=[`"${work.title}"`,work.author&&`"${work.author}"`,
    'creator author writer illustrator publisher official credits',
    adaptation&&'adaptation directed by screenwriter production company cast'].filter(Boolean).join(' ');
  return creditsFromResults(work,await perplexitySearch(key,query,domains,10));
}
