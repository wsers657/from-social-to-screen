// CSV Google Trends officiel : dates complètes, inconnus préservés, aucune normalisation inventée.
import {timestamp,date,DAY} from "./model.js";
export function parseCSV(text) {
  if(typeof text!=='string'||new TextEncoder().encode(text).length>1000000)throw Error('Fichier CSV limité à 1 Mo.');
  const rows=[];let row=[],cell='',quoted=false;
  const first=text.replace(/^\uFEFF/,'').split(/\r?\n/).find(line=>/^(Semaine|Week|Jour|Day|Mois|Month|Date)[,;]/i.test(line));
  const separator=first?.includes(';')?';':',';
  for(let i=0;i<text.length;i++) {
    const c=text[i];
    if(c==='"') { if(quoted&&text[i+1]==='"'){cell+='"';i++;}else quoted=!quoted; }
    else if(c===separator&&!quoted){row.push(cell);cell='';}
    else if(c==='\n'&&!quoted){row.push(cell.replace(/\r$/,''));rows.push(row);row=[];cell='';}
    else cell+=c;
  }
  if(quoted)throw Error('Le CSV contient un champ entre guillemets non terminé.');
  if(cell||row.length){row.push(cell.replace(/\r$/,''));rows.push(row);}
  const headerIndex=rows.findIndex(r=>/^(Semaine|Week|Jour|Day|Mois|Month|Date)$/i.test(r[0]?.replace(/^\uFEFF/,'').trim()));
  if(headerIndex<0)throw Error('Export « Intérêt dans le temps » attendu, avec colonne Jour ou Semaine.');
  return {headers:rows[headerIndex],rows:rows.slice(headerIndex+1).filter(r=>r.some(x=>x.trim()))};
}
export function trendsCSV(text,column=1) {
  const parsed=parseCSV(text);
  if(!Number.isInteger(column)||column<1||column>=parsed.headers.length)throw Error('Choisissez une colonne de série valide.');
  const today=date(Date.now());let ignored=0;
  const points=[];let cadence=/^(Semaine|Week)$/i.test(parsed.headers[0])?'weekly':'daily';
  for(const row of parsed.rows) {
    const match=/^(\d{4}-\d{2}-\d{2})(?: - (\d{4}-\d{2}-\d{2}))?$/.exec(row[0]?.trim());
    if(!match) {if(row[0]?.trim())throw Error('Seules les séries quotidiennes ou hebdomadaires sont acceptées.');continue;}
    if(!Number.isFinite(timestamp(match[1]))||match[2]&&!Number.isFinite(timestamp(match[2])))throw Error('Date invalide dans le CSV.');
    if(match[2]&&timestamp(match[2])-timestamp(match[1])!==6*DAY)throw Error('Une période hebdomadaire doit couvrir sept jours.');
    let day=match[2]||match[1];
    if(match[2])cadence='weekly';
    else if(cadence==='weekly')day=new Date(Date.parse(day+'T00:00:00Z')+6*86400000).toISOString().slice(0,10);
    if(day>=today){ignored++;continue;}
    const value=row[column]?.trim();
    const numeric=value==='<1'||!value?null:Number(value.replace(',','.'));
    if(numeric!==null&&(!Number.isFinite(numeric)||numeric<0||numeric>100))throw Error('Indice officiel entre 0 et 100 attendu. Les lots recalés ne sont pas un export brut.');
    points.push([day,numeric]);
  }
  if(points.length<4||points.length>2000)throw Error('La série doit contenir entre 4 et 2 000 points.');
  if(new Set(points.map(p=>p[0])).size!==points.length)throw Error('Le fichier contient des dates dupliquées.');
  return {points:points.sort((a,b)=>a[0].localeCompare(b[0])),cadence,column_name:parsed.headers[column],ignored_incomplete:ignored};
}
