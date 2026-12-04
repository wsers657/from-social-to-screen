// Graphique SVG : mesures et ajustement distincts, mêmes données disponibles en tableau.
import { date,DAY,pointsOf,timestamp,displaySourceName as sourceName} from './model.js';
import { esc,fmt,table } from './ui.js';
const colors={google_trends:'var(--c1)',wikipedia:'var(--c2)',youtube:'var(--c3)'};
export function chartMarkup(series,models,{days=365,normalized=false,showFit=false,asOf,displayBaseline=false}={}) {
  const end=timestamp(asOf),start=end-(days-1)*DAY;
  const lines=[];
  for(const item of series) {
    const all=pointsOf(item,asOf),points=all.filter(p=>timestamp(p[0])>=start);
    const baseline=displayBaseline?points:all,mean=baseline.length?baseline.reduce((sum,p)=>sum+p[1],0)/baseline.length:0;
    if(!points.length)continue;
    if(normalized&&mean<=0)continue;
    const scale=normalized?100/mean:1;
    const name=item.label||sourceName(item.source),color=item.color||colors[item.source]||'var(--accent)';
    lines.push({source:item.source,name,color,points:points.map(([d,v])=>[d,v*scale]),dashed:false,step:item.cadence==='weekly'?7:1});
    const model=models.find(m=>m.source===item.source);
    // Wikipédia est ajusté sur des sommes de sept jours : ramener cette courbe
    // en moyenne quotidienne pour la comparer aux observations quotidiennes.
    const modelScale=scale/(item.source==='wikipedia'?7:1);
    if(showFit&&model?.valid)lines.push({source:item.source,name:name+' · ajustement',color,points:model.fitted.filter(([d])=>timestamp(d)>=start).map(([d,v])=>[d,v*modelScale]),dashed:true,step:item.source==='wikipedia'||item.cadence==='weekly'?7:1});
  }
  const all=lines.flatMap(l=>l.points);
  if(!all.length)return '<div class="empty"><p>Aucune mesure disponible dans cette période.</p></div>';
  const W=900,H=275,left=62,right=18,top=18,bottom=35;
  const xs=all.map(p=>timestamp(p[0])),xMin=Math.min(...xs),xMax=Math.max(...xs);
  const min=Math.min(0,...all.map(p=>p[1])),max=Math.max(1,...all.map(p=>p[1]));
  const X=d=>left+(timestamp(d)-xMin)/(xMax-xMin||DAY)*(W-left-right),Y=v=>H-bottom-(v-min)/(max-min||1)*(H-top-bottom);
  let graphic='';
  for(let i=0;i<5;i++){const value=min+(max-min)*i/4;graphic+=`<line class="chart-grid" x1="${left}" x2="${W-right}" y1="${Y(value)}" y2="${Y(value)}"/><text x="${left-9}" y="${Y(value)+4}" text-anchor="end">${esc(fmt(value))}</text>`;}
  graphic+=`<text x="${left}" y="${H-7}">${esc(date(xMin))}</text><text x="${W-right}" y="${H-7}" text-anchor="end">${esc(date(xMax))}</text>`;
  for(const line of lines) {
    let previous=null;
    const path=line.points.map(([d,v])=>{const time=timestamp(d),move=previous===null||time-previous>line.step*DAY;previous=time;return (move?'M':'L')+X(d)+','+Y(v);}).join(' ');
    graphic+=`<path class="${line.dashed?'chart-fit':'chart-observed'}" stroke="${line.color}" d="${path}"/>`;
    if(!line.dashed)graphic+=line.points.map(([d,v])=>`<circle cx="${X(d)}" cy="${Y(v)}" r="${line.points.length>60?1.5:3}" fill="${line.color}"><title>${esc(line.name)} · ${esc(d)} : ${esc(fmt(v))}${normalized?' (base 100)':''}</title></circle>`).join('');
  }
  const hasFit=lines.some(line=>line.dashed&&line.points.length);
  const wikiFit=lines.some(line=>line.source==='wikipedia'&&line.dashed&&line.points.length);
  return `<div class="chart-legend">${lines.filter(l=>!l.dashed).map(l=>`<span><i class="legend-${esc(l.source)}" style="background:${esc(l.color)}"></i>${esc(l.name)}</span>`).join('')}${hasFit?'<span>Pointillé · ajustement calculé</span>':''}</div><svg class="chart-line" viewBox="0 0 ${W} ${H}" role="img" aria-label="Évolution des mesures du ${esc(date(xMin))} au ${esc(date(xMax))}. Les valeurs exactes sont dans le tableau.">${graphic}</svg><p class="muted small">${normalized?'Base 100 = moyenne disponible de chaque série ; ces indices ne sont pas additionnés.':'Valeurs brutes de la source sélectionnée.'} ${wikiFit?' L’ajustement des consultations affiche le total hebdomadaire divisé par sept pour obtenir une moyenne quotidienne.':''}</p>`;
}
export function observationTable(series,days,asOf) {
  const cutoff=timestamp(asOf)-(days-1)*DAY;
  const rows=series.flatMap(s=>pointsOf(s,asOf).filter(([d])=>timestamp(d)>=cutoff).map(([d,v])=>({day:d,source:s.source,label:s.label,value:v,unit:s.unit}))).sort((a,b)=>b.day.localeCompare(a.day)||a.source.localeCompare(b.source));
  return table(['Date','Source','Mesure','Unité'],rows.slice(0,200).map(r=>`<tr><td>${esc(r.day)}</td><td>${esc(r.label||sourceName(r.source))}</td><td class="numeric">${fmt(r.value)}</td><td>${esc(r.unit)}</td></tr>`),'Valeurs exactes des observations ; 200 dernières lignes, export intégral disponible');
}
