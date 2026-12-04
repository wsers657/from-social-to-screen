import {findStoryArticle,perplexitySearch} from './gipsy.js';
import {hasWords,storyKey} from './gipsy-model.js';
import {ProviderError} from './collectors.js';

const agent='FromSocialToScreen-Radar/1.0 (https://github.com/wsers657/from-social-to-screen)';
const narrative=/\b(?:follows?|centers? (?:on|around)|centres? (?:on|around)|tells? the story|revolves? around|set in|when|raconte|se déroule|suit|lorsque)\b/i;
const synopsisHeading=/^(?:synopsis|plot(?: summary)?|premise|story|intrigue|résumé)\s*$/i;
const platforms=['webtoons.com','wattpad.com','royalroad.com','tapas.io','tappytoon.com','globalcomix.com','namicomi.com'];

function shorten(text,max) {
  const cleaned=text.replace(/\s+/g,' ').trim();
  if(cleaned.length<=max)return cleaned;
  return cleaned.slice(0,max+1).replace(/\s+\S*$/,'')+'…';
}

export function wikiSynopsis(text) {
  const sections=String(text||'').split(/^={2,}\s*(.+?)\s*={2,}\s*$/m);
  const titleIndex=sections.findIndex((chunk,index)=>index%2&&synopsisHeading.test(chunk));
  if(titleIndex>0&&sections[titleIndex+1]?.trim().length>=70)return shorten(sections[titleIndex+1],620);
  const sentences=sections[0].match(/[^.!?]+[.!?]?/g)||[];
  const premise=sentences.find(sentence=>sentence.trim().length>=70&&narrative.test(sentence));
  return premise?shorten(premise,420):'';
}

export async function lookupWikiSynopsis(work) {
  const article=work.article||await findStoryArticle(work);
  if(!article)return null;
  const query=new URLSearchParams({action:'query',prop:'extracts|revisions',titles:article.replace(/_/g,' '),
    explaintext:'1',exsectionformat:'wiki',rvprop:'ids',format:'json',formatversion:'2'});
  const response=await fetch('https://en.wikipedia.org/w/api.php?'+query,
    {headers:{'User-Agent':agent},redirect:'error',signal:AbortSignal.timeout(7500)});
  if(!response.ok)throw new ProviderError('Synopsis Wikipédia momentanément indisponible.',response.status===429?429:502);
  const page=(await response.json()).query?.pages?.[0];
  if(!page||page.missing||page.title?.replace(/ /g,'_')!==article)return null;
  const content=wikiSynopsis(page.extract);
  if(!content)return null;
  const revision=page.revisions?.[0]?.revid;
  return {text:content,provider:'wikipedia',url:'https://en.wikipedia.org/wiki/'+encodeURIComponent(article),
    ...(revision?{revision}:{}),license:'CC BY-SA'};
}

function sourceURL(value) {
  try {
    const url=new URL(value);
    return url.protocol==='https:'&&!url.username&&!url.password?url:null;
  } catch {return null;}
}

export function sourceExcerpt(work,results,domains) {
  for(const item of results) {
    const url=sourceURL(item?.url);
    if(!url||!domains.some(host=>url.hostname===host||url.hostname.endsWith('.'+host)))continue;
    const snippet=String(item?.snippet||'').replace(/\s+/g,' ').trim();
    if(!hasWords(item.title,work.title))continue;
    if(storyKey({source:url.href})!==storyKey(work)&&!hasWords(snippet,work.author))continue;
    const passage=(snippet.match(/[^.!?]+[.!?]?/g)||[]).find(part=>part.trim().length>=70&&narrative.test(part));
    if(!passage)continue;
    const words=passage.trim().split(/\s+/);
    const excerpt=words.slice(0,25).join(' ')+(words.length>25?'…':'');
    if(excerpt.length<60)continue;
    return {text:excerpt,provider:'perplexity',url:url.href,excerpt:true};
  }
  return null;
}

export async function lookupPerplexitySynopsis(key,work) {
  const origin=sourceURL(work.source);
  const host=origin?.hostname.replace(/^(www|m)\./,'');
  const domains=[...new Set([...platforms,...(host&&!/^(en\.|fr\.)?wikipedia\.org$/.test(host)?[host]:[])])];
  const query=['"'+work.title+'"',work.author&&'"'+work.author+'"','original web fiction plot synopsis publisher'].filter(Boolean).join(' ');
  return sourceExcerpt(work,await perplexitySearch(key,query,domains,7),domains);
}
