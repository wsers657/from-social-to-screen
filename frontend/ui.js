export const $=id=>document.getElementById(id);
export const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const number=new Intl.NumberFormat('fr-FR',{maximumFractionDigits:1});
export const fmt=value=>Number.isFinite(value)?number.format(value):'Non disponible';
export const plural=(n,singular,multiple)=>`${fmt(n)} ${n===1?singular:multiple}`;
export function trendLabel(model) {
  if(model.strength==='forte')return 'En forte hausse';
  if(model.strength==='moyenne')return 'En hausse';
  if(model.strength==='faible')return 'Légère hausse';
  if(model.strength==='trop_faible')return 'Volume faible';
  if(model.rate<0)return 'En baisse';
  return model.rate<.1?'Stable':'Hausse irrégulière';
}
export function sourceLabel(confidence) {
  const count=confidence.sources.length;
  return count===1?'Une seule source':count>1?plural(count,'source en hausse','sources en hausse'):'—';
}
export function measureLabel(model,fallback='À collecter') {
  if(Number.isFinite(model?.available)&&model.available<model.count)return `${plural(model.available,'relevé','relevés')} sur ${model.count}`;
  return model?.reason||fallback;
}
const qualityNumber=new Intl.NumberFormat('fr-FR',{minimumFractionDigits:2,maximumFractionDigits:2});
export const quality=value=>Number.isFinite(value)?qualityNumber.format(value):'Non calculable';
export const pct=value=>Number.isFinite(value)?(value>0?'+':'')+fmt(value*100)+' %':'Non calculable';
export function dayLabel(value) {
  if(!value)return 'Date inconnue';
  const parsed=new Date(value.length===10?value+'T12:00:00Z':value);
  return Number.isNaN(parsed.getTime())?'Date inconnue':parsed.toLocaleDateString('fr-FR',{day:'numeric',month:'short',year:'numeric'});
}
export function shortDayLabel(value,reference) {
  const label=dayLabel(value);
  return value?.slice(0,4)===reference.slice(0,4)?label.replace(/\s\d{4}$/,''):label;
}
export function safeURL(value) {
  try {const url=new URL(value);return url.protocol==='https:'&&!url.username&&!url.password?url.href:'#';}catch{return '#';}
}
export function link(url,title) {return `<a href="${esc(safeURL(url))}" target="_blank" rel="noopener noreferrer">${esc(title)}</a>`;}
export function table(headers,rows,caption='') {
  return rows.length?`<table role="table">${caption?`<caption class="sr-only">${esc(caption)}</caption>`:''}<thead role="rowgroup"><tr role="row">${headers.map(h=>`<th scope="col" role="columnheader">${esc(h)}</th>`).join('')}</tr></thead><tbody role="rowgroup">${rows.join('')}</tbody></table>`:'<div class="empty"><p>Aucun résultat à afficher.</p></div>';
}
export function download(name,data,type='application/json;charset=utf-8') {
  const blob=new Blob([typeof data==='string'?data:JSON.stringify(data,null,2)],{type});
  const url=URL.createObjectURL(blob),anchor=document.createElement('a');anchor.href=url;anchor.download=name;anchor.click();
  setTimeout(()=>URL.revokeObjectURL(url),2000);
}
export function csv(rows) {
  return '\uFEFF'+rows.map(row=>row.map(cell=>{
    let value=String(cell??'');if(/^[=+@\t\r]/.test(value)||/^-[^0-9]/.test(value))value="'"+value;
    return '"'+value.replaceAll('"','""')+'"';
  }).join(';')).join('\r\n');
}
let timer;
export function notify(message) {
  clearTimeout(timer);$('toast').textContent=message;$('toast').hidden=false;
  timer=setTimeout(()=>{$('toast').hidden=true;},6500);
}
export async function action(button,operation,success) {
  if(button?.disabled)return;
  if(button){button.disabled=true;button.setAttribute('aria-busy','true');}
  try {const result=await operation();if(success)notify(typeof success==='function'?success(result):success);return result;}
  catch(error){notify(error.message);return null;}
  finally {if(button){button.disabled=false;button.removeAttribute('aria-busy');}}
}
