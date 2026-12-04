// Modèle partagé par le navigateur et le serveur. Méthode de l'équipe, garde-fous explicités.
export const DAY = 86400000;
export const SOURCES = { wikipedia: 'Wikipédia', youtube: 'YouTube', google_trends: 'Google Trends', twitch: 'Twitch' };
export const displaySourceName = source => source === 'wikipedia' ? 'Consultations de pages' : SOURCES[source] || source;
export const STRENGTH = ['aucune', 'faible', 'moyenne', 'forte'];
export const clean = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
export const topicKey = value => String(value ?? '').normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,'');
export const date = value => new Date(value).toISOString().slice(0, 10);
export function timestamp(day) {
  const value = typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day) ? Date.parse(day + 'T00:00:00Z') : NaN;
  return Number.isFinite(value) && date(value) === day ? value : NaN;
}
export function pointsOf(series, asOf = '9999-12-31') {
  const days = new Map();
  for (const [day, value] of series.points || []) {
    if (Number.isFinite(timestamp(day)) && day <= asOf && Number.isFinite(value) && value >= 0) days.set(day, value);
  }
  return [...days].sort((a,b) => a[0].localeCompare(b[0]));
}
export function weekly(points, asOf) {
  const weeks = new Map();
  for (const [day, value] of points) {
    const time = timestamp(day), end = date(time + ((6-new Date(time).getUTCDay()+7)%7)*DAY);
    if (end > asOf) continue;
    const bucket = weeks.get(end) || [];
    bucket.push(value); weeks.set(end, bucket);
  }
  return [...weeks].filter(([, values]) => values.length === 7).map(([day, values]) => [day, values.reduce((a,b)=>a+b,0)]);
}
export function fit(points) {
  if (points.length < 2) return null;
  const start = timestamp(points[0][0]);
  const x = points.map(p=>(timestamp(p[0])-start)/DAY), y = points.map(p=>Math.log1p(p[1]));
  const average = a => a.reduce((s,v)=>s+v,0)/a.length;
  const mx=average(x), my=average(y);
  const denominator=x.reduce((s,v)=>s+(v-mx)**2,0);
  if (!denominator) return null;
  const b=x.reduce((s,v,i)=>s+(v-mx)*(y[i]-my),0)/denominator, a=my-b*mx;
  const total=y.reduce((s,v)=>s+(v-my)**2,0), residual=y.reduce((s,v,i)=>s+(v-a-b*x[i])**2,0);
  const r2=total>1e-20?Math.max(0,Math.min(1,1-residual/total)):0;
  const rate=Math.expm1(7*b);
  if (!Number.isFinite(rate)) return null;
  return { a,b,r2,rate, fitted:points.map(([day],i)=>[day,Math.expm1(a+b*x[i])]) };
}
function consecutive(points, step) {
  return points.every((point,i)=>!i || timestamp(point[0])-timestamp(points[i-1][0])===step*DAY);
}
export function modelSeries(series, asOf, window=4) {
  const raw=pointsOf(series,asOf);
  const points=series.source==='wikipedia'?weekly(raw,asOf):raw;
  const daily=series.source==='youtube' || series.cadence==='daily' && series.source!=='wikipedia';
  const count=series.source==='youtube'?10:daily?28:window;
  const step=daily?1:7;
  const base={source:series.source, points, raw, count, available:points.length, unit:series.unit, date:points.at(-1)?.[0]||null};
  if (points.length<count) return {...base,valid:false,reason:`${points.length} relevé(s) sur ${count} nécessaires`};
  const current=points.slice(-count);
  if (!consecutive(current,step)) return {...base,valid:false,reason:'Fenêtre incomplète : des dates manquent'};
  const measured=fit(current);
  if (!measured) return {...base,valid:false,reason:'Ajustement non calculable'};
  let strength='aucune';
  if (series.source==='google_trends' && Math.max(...current.map(p=>p[1]))<5) strength='trop_faible';
  else {
    strength=measured.rate>=.5?'forte':measured.rate>=.25?'moyenne':measured.rate>=.1?'faible':'aucune';
    if (strength!=='aucune' && measured.r2<.5) strength=STRENGTH[STRENGTH.indexOf(strength)-1];
  }
  const prior=points.slice(-count*2,-count);
  const priorFit=prior.length===count && consecutive(prior,step) && timestamp(current[0][0])-timestamp(prior.at(-1)[0])===step*DAY?fit(prior):null;
  const acceleration=priorFit?(measured.b-priorFit.b)*7:null;
  const stale=timestamp(asOf)-timestamp(current.at(-1)[0])>14*DAY;
  return {...base, ...measured, valid:true, window:current, strength, stale,
    alert:!stale && measured.rate>=.25 && measured.r2>=.5 && STRENGTH.indexOf(strength)>=2,
    acceleration, doubling:measured.b>0?Math.log(2)/measured.b/7:null,
    phase:strength==='trop_faible'?'Volume trop faible':measured.rate<=-.1?'En baisse':strength==='aucune'?'Stable ou irrégulier':acceleration===null?'Évolution à suivre':acceleration>0?'Montée qui accélère':'Montée qui ralentit',
    last_change:points.length>1 && points.at(-2)[1]>0?points.at(-1)[1]/points.at(-2)[1]-1:null };
}
export function confidence(models,asOf) {
  // Deux sources ne se renforcent que si leurs mesures récentes sont dans les mêmes sept jours.
  const recent=models.filter(m=>m.valid && !m.stale && m.r2>=.5 && STRENGTH.indexOf(m.strength)>0 && timestamp(asOf)-timestamp(m.date)<7*DAY);
  const names=[...new Set(recent.map(m=>m.source))];
  const google=names.filter(s=>['youtube','google_trends'].includes(s)).length;
  const weight=names.filter(s=>!['youtube','google_trends'].includes(s)).length+(google===2?1.5:google);
  return { sources:names,weight,label:names.length>=2?'Signal renforcé':names.length?'Signal sur une source':'Pas de signal recoupé' };
}
export function momentumScore(model) {
  return model.valid&&!model.stale&&model.r2>=.5?Math.max(0,model.rate)*model.r2*100:null;
}
export function buildRadar(subjects,series,asOf,window=4) {
  return subjects.map(subject=>{
    const inputs=Object.values(series).filter(s=>s.subject===subject.id);
    const models=inputs.map(s=>modelSeries(s,asOf,window));
    const score=Math.max(0,...models.map(momentumScore).filter(Number.isFinite));
    return {...subject,models,confidence:confidence(models,asOf),score,alert:models.some(m=>m.alert)};
  }).sort((a,b)=>Number(b.alert)-Number(a.alert)||b.confidence.weight-a.confidence.weight||b.score-a.score||a.name.localeCompare(b.name));
}
export function related(subject,tags,subjects) {
  const content=new Set(['Genre','Thème','Esthétique','Format','Type d’opportunité','Type d\'opportunité','Lien catalogue Mediawan']);
  const of=id=>(tags[id]||[]).filter(t=>content.has(t.category)).map(t=>t.category+':'+t.value);
  const all=subjects.map(s=>new Set(of(s.id))), counts=new Map();
  all.forEach(set=>set.forEach(tag=>counts.set(tag,(counts.get(tag)||0)+1)));
  const weights=tag=>Math.log((subjects.length+1)/((counts.get(tag)||0)+1))+1;
  const a=new Set(of(subject));
  if (!a.size) return [];
  return subjects.filter(s=>s.id!==subject).map(s=>{
    const b=new Set(of(s.id)),union=new Set([...a,...b]);
    const common=[...a].filter(t=>b.has(t));
    const denominator=[...union].reduce((sum,t)=>sum+weights(t),0);
    return {subject:s,score:denominator?common.reduce((sum,t)=>sum+weights(t),0)/denominator:0,common};
  }).filter(r=>r.score>=.5).sort((a,b)=>b.score-a.score);
}
export function evaluateHistory(series,window=4) {
  const asOf=pointsOf(series).at(-1)?.[0];
  if (!asOf) return {peaks:[],alerts:[],weeks:0};
  const points=series.source==='wikipedia'?weekly(pointsOf(series),asOf):pointsOf(series);
  if (series.source==='youtube' || series.cadence==='daily' && series.source!=='wikipedia') return {peaks:[],alerts:[],weeks:0};
  const models=points.map((p,i)=>i>=window-1?modelSeries({...series,source:series.source==='wikipedia'?'weekly_wikipedia':series.source,cadence:'weekly',points:points.slice(0,i+1)},p[0],window):null);
  const peaks=[],alerts=[];let lastPeak=-99;
  const median=a=>{const s=[...a].sort((x,y)=>x-y);return (s[3]+s[4])/2;};
  for(let i=8;i<points.length;i++) {
    if(!consecutive(points.slice(i-8,i+1),7))continue;
    const value=points[i][1],local=points.slice(Math.max(0,i-2),Math.min(points.length,i+3));
    if(i-lastPeak<6 || value<20 || value<2*median(points.slice(i-8,i).map(p=>p[1])) || value!==Math.max(...local.map(p=>p[1])))continue;
    lastPeak=i;
    const before=points.slice(i-8,i).map(p=>p[1]);const start=i-8+before.indexOf(Math.min(...before));
    let first=null;
    for(let j=start;j<=i;j++)if(models[j]?.alert){first=j;break;}
    peaks.push({date:points[i][0],value,alert_date:first===null?null:points[first][0],lead_weeks:first===null?null:(timestamp(points[i][0])-timestamp(points[first][0]))/(7*DAY)});
  }
  for(let i=window-1;i<models.length;i++)if(models[i]?.alert&&!models[i-1]?.alert){
    const day=points[i][0],matched=peaks.some(p=>timestamp(p.date)>=timestamp(day)&&timestamp(p.date)-timestamp(day)<=28*DAY);
    alerts.push({date:day,status:matched?'Suivie d’un pic':timestamp(asOf)-timestamp(day)<28*DAY?'Recul insuffisant':'Sans pic dans les 4 semaines'});
  }
  return {peaks,alerts,weeks:points.length};
}
