import {DAY,clean,date,fit,modelSeries,pointsOf,timestamp,weekly} from './model.js';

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

// « ko:Titre » désigne un article de la Wikipédia coréenne ; sans préfixe, l’anglaise.
export function wikiArticle(article='') {
  const [,lang='en',title=article]=/^(ko):(.+)$/.exec(article)||[];
  return {lang,title,page:`https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title)}`};
}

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
  const minimum=minimumVolume[metric]??0;
  const recent=pairTotal(points,points.length-2),prior=pairTotal(points,points.length-4);
  const rising=fitted.rate>=.1&&fitted.r2>=.5&&volume>=minimum&&recent>prior;
  const falling=fitted.rate<=-.1&&fitted.r2>=.5&&volume>=minimum&&recent<prior;
  return {points,rate:fitted.rate,r2:fitted.r2,rising,falling,fitted:fitted.fitted,volume,minimum,recent,prior};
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
  // « || 0 » évite d’afficher -0 pour une baisse arrondie à zéro.
  return {value:Math.round(rate*r2*1000)/10||0,reasons};
}

export function signalFor(work,asOf,weeks,basis='any') {
  const curves=fictionCurves(work,asOf,weeks).filter(curve=>curve.analysis);
  const preferred=curves.filter(curve=>curve.series.basis==='audience')
    .sort((a,b)=>byMetric(a.analysis,b.analysis)||b.analysis.points.at(-1)[0].localeCompare(a.analysis.points.at(-1)[0]))[0];
  const curve=basis==='any'?(curves.find(item=>item.series.basis==='merged')||preferred||
    curves.find(item=>item.series.basis==='trends')||curves.find(item=>item.series.basis==='wikipedia')):
    basis==='audience'?preferred:curves.find(item=>item.series.basis===basis);
  const model=curve?.analysis;
  const direction=model?.rising?'up':model?.falling?'down':model?'stable':'missing';
  return {direction,basis:curve?.series.basis||null,model,score:scoreFiction(model),
    label:curve?.series.label,sources:curve?.series.sources||[]};
}

function completeWindow(points,asOf,weeks) {
  const selected=points.slice(-weeks);
  if(selected.length!==weeks||timestamp(asOf)-timestamp(selected.at(-1)[0])>14*DAY||
    selected.some(([day],index)=>index&&timestamp(day)-timestamp(selected[index-1][0])!==7*DAY))return null;
  return selected;
}

function trendsWeeks(trends,asOf) {
  const until=trends.end&&trends.end<asOf?trends.end:asOf;
  const records=pointsOf(trends.series?.[0]||{},until).filter(([,value])=>value<=100);
  if(records.length<2)return [];
  const gaps=records.slice(1).map(([day],i)=>(timestamp(day)-timestamp(records[i][0]))/DAY);
  if(gaps.some(gap=>gap===7)&&gaps.every(gap=>gap%7===0)) {
    // Les dates d’un relevé hebdomadaire Google désignent le premier jour du relevé.
    return records.flatMap(([day,value])=>{
      const time=timestamp(day);
      if(new Date(time).getUTCDay()!==0)return [];
      const end=date(time+6*DAY);
      return end<=until&&(!trends.start||day>=trends.start)?[[end,value]]:[];
    });
  }
  const known=new Map(records);
  return weekly(records,until).map(([end,sum])=>[end,sum/7]).filter(([end])=>{
    const time=timestamp(end);
    return Array.from({length:7},(_,offset)=>known.has(date(time-offset*DAY))).every(Boolean);
  });
}

function mergedCurve(curves,asOf,weeks) {
  const eligible=curves.filter(({series})=>series.points.length>=weeks);
  const native=eligible.filter(({series})=>series.basis==='audience');
  const attention=eligible.filter(({series})=>series.basis!=='audience');
  // Une mesure de lecture au plus, pour donner le même poids à chaque source.
  const pools=(native.length?native:[null]).flatMap(reading=>{
    const parts=reading?[reading,...attention]:attention;
    return [parts,...parts.map((_,index)=>parts.filter((__,i)=>i!==index))].filter(items=>items.length>=2);
  });
  const candidates=pools.flatMap(items=>{
    const sources=items.map(({series})=>new Map(series.points));
    const common=completeWindow([...sources[0]].filter(([day])=>sources.every(points=>points.has(day))),asOf,weeks);
    if(!common)return [];
    const means=sources.map(points=>common.reduce((sum,[day])=>sum+points.get(day),0)/weeks);
    if(means.some(mean=>mean<=0))return [];
    const points=common.map(([day])=>[day,sources.reduce((sum,values,i)=>sum+100*values.get(day)/means[i],0)/sources.length]);
    const analysis=measure(points,'index');
    return analysis?[{points,analysis,items}]:[];
  });
  const best=candidates.sort((a,b)=>b.items.length-a.items.length||b.points.at(-1)[0].localeCompare(a.points.at(-1)[0]))[0];
  if(!best)return null;
  const source='merged-attention';
  return {series:{source,basis:'merged',label:'Indice croisé',unit:'Indice base 100',cadence:'weekly',points:best.points,
    sources:best.items.map(({series})=>series.label)},
    model:{source,valid:true,fitted:best.analysis.fitted},analysis:best.analysis};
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
    // Une cohorte par édition de Wikipédia : les publics coréen et anglophone ne s’additionnent pas.
    const lang=work.series.project||'en';
    curves.push({series:{source,groupKey:`wikimedia|${lang}|pageviews`,basis:'wikipedia',label:lang==='ko'?'Attention · consultations de pages (Wikipédia coréenne)':'Attention · consultations de pages',unit:'Consultations par semaine',cadence:'weekly',
      url:work.series.url,points:weekly(pointsOf(work.series,asOf),asOf)},
      model:model.valid?{source,valid:true,fitted:model.fitted}:null,analysis:model.valid&&!model.stale?measure(model.window,'views'):null,
      missing:model.stale?'Dernière semaine complète trop ancienne pour noter la tendance.':model.reason});
  }
  if(work.trends?.series?.length) {
    const source='google-interest',points=trendsWeeks(work.trends,asOf);
    const window=completeWindow(points,asOf,weeks);
    const analysis=window?.some(([,value])=>value>0)?measure(window,'index'):null;
    const type=work.trends.property==='youtube'?'Sur YouTube':'Sur le Web';
    const region=work.trends.geo||'Monde';
    curves.push({series:{source,basis:'trends',label:`Google Trends · ${type} · ${region}`,
      unit:'Indice Google hebdomadaire',cadence:'weekly',points},
      model:analysis?{source,valid:true,fitted:analysis.fitted}:null,analysis,
      missing:points.length?'Pas assez de semaines comparables, ou indice nul sur la fenêtre.':'Aucune semaine complète retournée par Google Trends.'});
  }
  const combined=mergedCurve(curves,asOf,weeks);
  return combined?[combined,...curves]:curves;
}

export function fictionSubgenreCurves(works,asOf,weeks,basis='any') {
  const groups=new Map();
  for(const work of works) for(const {series} of fictionCurves(work,asOf,weeks)) {
    if(!['audience','wikipedia'].includes(series.basis)||basis!=='any'&&series.basis!==basis)continue;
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
