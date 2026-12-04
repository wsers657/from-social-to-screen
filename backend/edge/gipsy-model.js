import {DAY,clean,fit,modelSeries,pointsOf,timestamp,weekly} from './model.js';

const broad=new Set(['fiction','fictions','fanfiction','fanfictions','original','originale','originaux','originales','recit','recits']);
const words=value=>[...new Set(clean(value).split(' ').filter(token=>token.length>2))];
export const searchWords=query=>words(query).filter(token=>!broad.has(token));
export const hasWords=(value,term)=>Boolean(clean(term))&&` ${clean(value)} `.includes(` ${clean(term)} `);
export function lexicalScore(work,query) {
  const searchable=words([work.title,work.author,work.genre,work.subgenre,work.format,work.keywords,work.origin?.title].join(' '));
  return searchWords(query).reduce((score,term)=>score+(searchable.includes(term)?1:0)+(hasWords(work.title,term)?2:0)+(hasWords(work.subgenre,term)?1:0),0);
}
export function matchesQuery(work,query) {
  const terms=words(query);
  if(terms.some(term=>['fanfiction','fanfictions'].includes(term))&&!work.origin)return false;
  const narrow=searchWords(query).filter(term=>!['web','ligne','les','des','une','pour','the'].includes(term));
  return narrow.every(term=>lexicalScore(work,term)>0);
}

export const isReference=work=>['confirmed','announced','optioned'].includes(work.adaptation?.status)||work.referenceOnly===true;
export const metricLabels={views:'Vues',reads:'Lectures',readers:'Lecteurs uniques',subscribers:'Abonnements',likes:'J’aime'};
const platformLabels={webtoon:'WEBTOON',wattpad:'Wattpad',royalroad:'Royal Road',globalcomix:'GlobalComix',namicomi:'NamiComi',narou:'Shōsetsuka ni Narō'};
const metricOrder=Object.keys(metricLabels);
const minimumVolume={views:100,reads:100,readers:100,subscribers:20,likes:20};

export function storyKey(work) {
  try {
    const url=new URL(work.source);
    if((url.hostname==='webtoons.com'||url.hostname.endsWith('.webtoons.com'))&&/^\d+$/.test(url.searchParams.get('title_no')||'')) {
      return 'webtoon:'+url.searchParams.get('title_no');
    }
    const royalId=url.pathname.match(/^\/fiction\/(\d+)(?:\/|$)/)?.[1];
    if(royalId&&['royalroad.com','www.royalroad.com'].includes(url.hostname))return 'royalroad:'+royalId;
    return url.hostname.replace(/^www\./,'')+url.pathname.replace(/\/$/,'');
  } catch {return work.title;}
}

export function adaptationWorkId(work) {
  return JSON.stringify([storyKey(work),clean(work.title)]);
}

export function mergeFictionEvidence(catalog,evidence) {
  const works=new Map(catalog.map(work=>[storyKey(work),work]));
  for(const entry of [...(evidence?.catalog||[]),...(evidence?.watchlist||[])]) {
    const key=storyKey(entry),known=works.get(key);
    works.set(key,{...known,...entry,adaptation:known?.adaptation||entry.adaptation});
  }
  return [...works].map(([key,work])=>({...work,nativeSeries:evidence?.series?.[key]||[]}));
}

function weeklyCounts(series,asOf) {
  const points=pointsOf(series,asOf);
  if(series.kind==='weekly')return points;
  if(series.kind!=='cumulative')return [];
  // Différence entre relevés exacts à sept jours d’intervalle. Une correction laisse un trou.
  return points.slice(1).flatMap(([day,count],index)=>{
    const [priorDay,priorCount]=points[index];
    return timestamp(day)-timestamp(priorDay)===7*DAY&&count>=priorCount?[[day,count-priorCount]]:[];
  });
}
const pairTotal=(points,index)=>points[index][1]+points[index+1][1];

function measure(points,metric) {
  const fitted=fit(points);
  if(!fitted)return null;
  const volume=points.reduce((sum,[,count])=>sum+count,0);
  const recent=pairTotal(points,points.length-2),prior=pairTotal(points,points.length-4);
  const rising=fitted.rate>=.1&&fitted.r2>=.5&&volume>=minimumVolume[metric]&&recent>prior;
  const falling=fitted.rate<=-.1&&fitted.r2>=.5&&volume>=minimumVolume[metric]&&recent<prior;
  return {points,rate:fitted.rate,r2:fitted.r2,rising,falling,fitted:fitted.fitted,volume,minimum:minimumVolume[metric],recent,prior};
}

function admissible(series) {
  return Object.hasOwn(platformLabels,series.platform)&&Object.hasOwn(metricLabels,series.metric)&&series.exact===true&&Boolean(series.scope&&series.url);
}

function nativeMeasure(series,asOf,weeks) {
  if(!admissible(series))return null;
  const points=weeklyCounts(series,asOf).slice(-weeks);
  if(points.length!==weeks||points.some(([day],index)=>index&&timestamp(day)-timestamp(points[index-1][0])!==7*DAY))return null;
  if(timestamp(asOf)-timestamp(points.at(-1)[0])>14*DAY)return null;
  const measured=measure(points,series.metric);
  return measured&&{...measured,platform:series.platform,platformLabel:platformLabels[series.platform],metric:series.metric,scope:series.scope,url:series.url};
}
const byMetric=(a,b)=>metricOrder.indexOf(a.metric)-metricOrder.indexOf(b.metric);
const byRate=(a,b)=>(b?.rising?b.rate:-Infinity)-(a?.rising?a.rate:-Infinity);

function cohort(works,weeks) {
  // Les œuvres en recul restent dans le calcul des cohortes stables et homogènes.
  const comparable=new Map();
  for(const work of works) for(const result of work.models) {
    const key=[result.platform,result.metric,result.scope,...result.points.map(([day])=>day)].join('/');
    const members=comparable.get(key)||new Map();
    if(!members.has(storyKey(work)))members.set(storyKey(work),result);
    comparable.set(key,members);
  }
  const cohorts=[...comparable.values()].filter(members=>members.size>=2).map(members=>{
    const results=[...members.values()], first=results[0];
    const points=Array.from({length:weeks},(_,index)=>[first.points[index][0],results.reduce((sum,result)=>sum+result.points[index][1],0)]);
    return {...measure(points,first.metric),platform:first.platform,platformLabel:first.platformLabel,metric:first.metric,covered:members.size,total:works.length};
  });
  return cohorts.sort((a,b)=>b.covered-a.covered||byMetric(a,b)||a.platform.localeCompare(b.platform)
    ||b.points.at(-1)[0].localeCompare(a.points.at(-1)[0]))[0]||null;
}

const platformsByDomain={webtoons:'WEBTOON',royalroad:'Royal Road',wattpad:'Wattpad',tapas:'Tapas',globalcomix:'GlobalComix',wikipedia:'Wikimedia'};
export function fictionPlatform(work) {
  if(work.chart?.platform)return work.chart.platform;
  try {
    const domain=new URL(work.source).hostname.split('.').at(-2);
    return platformsByDomain[domain]||work.format;
  } catch {return work.format;}
}

export function scoreFiction(model) {
  if(!model)return null;
  const {rate,r2,volume,minimum,recent,prior}=model;
  const reasons=[];
  if(Math.abs(rate)<.1)reasons.push('La variation hebdomadaire est inférieure à 10 % en valeur absolue.');
  if(r2<.5)reasons.push('La courbe suit mal les observations (R² inférieur à 0,50).');
  if(volume<minimum)reasons.push('Le volume est sous le seuil retenu pour cette mesure.');
  if(rate>=.1&&recent<=prior||rate<=-.1&&recent>=prior)reasons.push('Les deux dernières semaines ne confirment pas la direction du modèle.');
  return {value:Math.round(rate*r2*1000)/10,reasons};
}

export function signalFor(work,asOf,weeks,basis='any') {
  const preferred=(work.nativeSeries||[]).map(series=>nativeMeasure(series,asOf,weeks)).filter(Boolean)
    .sort((a,b)=>byMetric(a,b)||b.points.at(-1)[0].localeCompare(a.points.at(-1)[0]))[0];
  const wiki=work.series?.source==='wikipedia'?modelSeries(work.series,asOf,weeks):null;
  const attention=wiki?.valid&&!wiki.stale?measure(wiki.window,'views'):null;
  const native=basis!=='wikipedia'&&Boolean(preferred);
  const model=native?preferred:basis==='audience'?null:attention;
  const direction=model?.rising?'up':model?.falling?'down':model?'stable':'missing';
  return {direction,basis:native?'audience':model?'wikipedia':null,model,score:scoreFiction(model)};
}

export function fictionCurves(work,asOf,weeks) {
  const curves=(work.nativeSeries||[]).filter(admissible).map((series,index)=>{
    const source='reading-'+index;
    const model=nativeMeasure(series,asOf,weeks);
    return {
      series:{source,groupKey:[series.platform,series.metric,series.scope].join('|'),basis:'audience',label:platformLabels[series.platform]+' · '+metricLabels[series.metric],
        unit:metricLabels[series.metric]+' par semaine',cadence:'weekly',url:series.url,points:weeklyCounts(series,asOf)},
      model:model?{source,valid:true,fitted:model.fitted}:null,analysis:model
    };
  });
  if(work.series?.source==='wikipedia') {
    const source='wiki-attention', model=modelSeries(work.series,asOf,weeks);
    curves.push({series:{source,groupKey:'wikimedia|en|pageviews',basis:'wikipedia',label:'Attention · consultations de pages',unit:'Consultations par semaine',cadence:'weekly',
      url:work.series.url,points:weekly(pointsOf(work.series,asOf),asOf)},
      model:model.valid?{source,valid:true,fitted:model.fitted}:null,analysis:model.valid&&!model.stale?measure(model.window,'views'):null,
      missing:model.stale?'Dernière semaine complète trop ancienne pour noter la tendance.':model.reason});
  }
  return curves;
}

export function fictionSubgenreCurves(works,asOf,weeks,basis='any') {
  const groups=new Map();
  for(const work of works) for(const {series} of fictionCurves(work,asOf,weeks)) {
    if(basis!=='any'&&series.basis!==basis)continue;
    const records=pointsOf(series,asOf);
    // Compare the same set of works over identical complete weeks.
    for(let end=records.length-1;end>=weeks-1;end--) {
      const last=records[end][0];
      if(timestamp(asOf)-timestamp(last)>14*DAY)break;
      const points=records.slice(end-weeks+1,end+1);
      if(points.some(([day],index)=>index&&timestamp(day)-timestamp(points[index-1][0])!==7*DAY))continue;
      const key=series.groupKey, candidates=groups.get(key)||new Map();
      const members=candidates.get(last)||new Map();
      members.set(adaptationWorkId(work),{work,points,series});
      candidates.set(last,members);
      groups.set(key,candidates);
    }
  }
  return [...groups].flatMap(([key,candidates])=>{
    const [end,members]=[...candidates].sort(([dateA,a],[dateB,b])=>b.size-a.size||dateB.localeCompare(dateA))[0];
    const records=[...members.values()], first=records[0].series;
    const points=records[0].points.map(([day],index)=>[day,records.reduce((total,row)=>total+row.points[index][1],0)]);
    const model=fit(points);
    if(!model)return [];
    return [{key,asOf:end,covered:records.length,total:works.length,works:records.map(row=>({title:row.work.title,url:row.series.url||row.work.source})),
      series:{...first,points},model:{...model,source:first.source,valid:true}}];
  }).sort((a,b)=>Number(b.series.basis==='audience')-Number(a.series.basis==='audience')||b.covered-a.covered||a.key.localeCompare(b.key));
}

export function canonicalFictionLabels(items) {
  const genres=new Map(),subgenres=new Map();
  return items.map(work=>{
    const genreKey=clean(work.genre),genre=genres.get(genreKey)||work.genre||'À classer';
    const subKey=genreKey+'|'+clean(work.subgenre),subgenre=subgenres.get(subKey)||work.subgenre||'À préciser';
    genres.set(genreKey,genre);
    subgenres.set(subKey,subgenre);
    return {...work,genre,subgenre};
  });
}

export function gipsyRanking(snapshot,weeks,mode='trending') {
  if(![4,6,8,12,24].includes(weeks))throw RangeError('Fenêtre de tendance invalide.');
  const query=snapshot.query||'';
  const selected=snapshot.works.filter(work=>matchesQuery(work,query));
  const editorial=selected.filter(work=>!isReference(work)).map(work=>{
    const models=(work.nativeSeries||[]).map(series=>nativeMeasure(series,snapshot.asOf,weeks)).filter(Boolean);
    const primary=[...models].sort((a,b)=>byMetric(a,b)||b.points.at(-1)[0].localeCompare(a.points.at(-1)[0])
      ||a.platform.localeCompare(b.platform))[0]||null;
    return {...work,models,measures:primary};
  });
  const trends=editorial.filter(work=>work.measures?.rising===true);
  const watchlist=editorial.filter(work=>!work.measures&&(work.chart?.gain>0||work.chart?.signal==='featured')&&timestamp(work.chart.date)<=timestamp(snapshot.asOf)
    &&timestamp(snapshot.asOf)-timestamp(work.chart.date)<=14*DAY).sort((a,b)=>(a.chart.rank??Infinity)-(b.chart.rank??Infinity));
  const library=mode==='references'?selected.filter(isReference):mode==='fanfiction'?selected.filter(work=>work.origin):[];
  const groups=[...new Set(trends.map(work=>work.genre))].map(name=>{
    const members=editorial.filter(work=>work.genre===name);
    const up=trends.filter(work=>work.genre===name);
    const subgenres=[...new Set(up.map(work=>work.subgenre))].map(subgenre=>{
      const titles=up.filter(work=>work.subgenre===subgenre).sort((a,b)=>byRate(a.measures,b.measures)||a.title.localeCompare(b.title,'fr'));
      return {name:subgenre,works:titles,measure:cohort(members.filter(work=>work.subgenre===subgenre),weeks),
        lexical:Math.max(...titles.map(work=>lexicalScore(work,query)))};
    }).sort((a,b)=>b.lexical-a.lexical||byRate(a.measure,b.measure)||a.name.localeCompare(b.name,'fr'));
    return {name,subgenres,measure:cohort(members,weeks)};
  }).sort((a,b)=>byRate(a.measure,b.measure)||a.name.localeCompare(b.name,'fr'));
  return {groups,watchlist,library,measured:editorial.filter(work=>work.measures).length,eligible:editorial.length};
}
