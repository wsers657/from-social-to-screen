import {clean,modelSeries,momentumScore} from './model.js';

const broad=new Set(['fiction','fictions','fanfiction','fanfictions','original','originale','originaux','originales','recit','recits']);
const words=value=>[...new Set(clean(value).split(' ').filter(token=>token.length>2))];
export const searchWords=query=>words(query).filter(token=>!broad.has(token));
export const hasWords=(value,term)=>Boolean(clean(term))&&` ${clean(value)} `.includes(` ${clean(term)} `);
export function lexicalScore(work,query) {
  const text=words([work.title,work.author,work.genre,work.subgenre,work.format,work.keywords,work.origin?.title].join(' '));
  return searchWords(query).reduce((score,term)=>score+(text.includes(term)?1:0)+(hasWords(work.title,term)?2:0)+(hasWords(work.subgenre,term)?1:0),0);
}
export function matchesQuery(work,query) {
  const terms=words(query);
  if(terms.some(term=>['fanfiction','fanfictions'].includes(term))&&!work.origin)return false;
  const narrow=searchWords(query).filter(term=>!['web','ligne'].includes(term));
  return !narrow.length||lexicalScore(work,narrow.join(' '))>0;
}

export const isReference=work=>['confirmed','announced','optioned'].includes(work.adaptation?.status)||work.referenceOnly===true;

function measures(series,asOf,weeks) {
  const model=series?modelSeries(series,asOf,weeks):null;
  const reason=!model?'Historique de l’œuvre indisponible':!model.valid?model.reason:model.stale?'Relevés trop anciens':model.r2<.5?'Ajustement trop faible pour attribuer un score':'';
  return {score:model?momentumScore(model):null,rate:model?.valid?model.rate:null,r2:model?.valid?model.r2:null,reason,
    points:model?.window||[],link:series?.url||null};
}

function cohort(works,asOf,weeks) {
  const observed=works.filter(work=>work.measures.points.length===weeks&&work.series);
  if(!observed.length)return {score:null,rate:null,r2:null,reason:'Aucune série complète pour les œuvres de ce groupe.',points:[],covered:0,total:works.length};
  const [first,...rest]=observed.map(work=>new Map(work.series.points));
  const points=[...first].filter(([day])=>rest.every(series=>series.has(day)))
    .map(([day,value])=>[day,rest.reduce((sum,series)=>sum+series.get(day),value)]);
  return {...measures({source:'wikipedia',points},asOf,weeks),covered:observed.length,total:works.length};
}

const byScore=(a,b)=>(b.score??-1)-(a.score??-1);
export function gipsyRanking(snapshot,weeks,mode='all') {
  const selected=snapshot.works.filter(work=>matchesQuery(work,snapshot.query||'')&&(
    mode==='all'||mode==='references'&&isReference(work)||mode==='candidates'&&!isReference(work)||mode==='fanfiction'&&Boolean(work.origin)
  ));
  const works=selected.map(work=>({...work,measures:measures(work.series,snapshot.asOf,weeks)}));
  return [...new Set(works.map(work=>work.genre))].map(name=>{
    const members=works.filter(work=>work.genre===name);
    const subgenres=[...new Set(members.map(work=>work.subgenre))].map(name=>{
      const titles=members.filter(work=>work.subgenre===name).sort((a,b)=>byScore(a.measures,b.measures)||lexicalScore(b,snapshot.query)-lexicalScore(a,snapshot.query)||a.title.localeCompare(b.title,'fr'));
      return {name,works:titles,...cohort(titles,snapshot.asOf,weeks),lexical:Math.max(...titles.map(work=>lexicalScore(work,snapshot.query)))};
    }).sort((a,b)=>byScore(a,b)||b.lexical-a.lexical||a.name.localeCompare(b.name,'fr'));
    return {name,subgenres,...cohort(members,snapshot.asOf,weeks)};
  }).sort((a,b)=>byScore(a,b)||a.name.localeCompare(b.name,'fr'));
}
