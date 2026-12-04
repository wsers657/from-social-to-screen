const fs=require('node:fs/promises');
const path=require('node:path');
const {setTimeout:pause}=require('node:timers/promises');

(async()=>{
  const {collectWorkHistory}=await import('../backend/edge/gipsy.js');
  const dir=path.join(__dirname,'..','data','public');
  const target=path.join(dir,'gipsy-history.json');
  const catalogue=path.join(dir,'gipsy.json');
  const works=JSON.parse(await fs.readFile(catalogue,'utf8'));
  const earlier=await fs.readFile(target,'utf8').then(JSON.parse,error=>{if(error.code!=='ENOENT')throw error;return null;});
  const now=new Date(),asOf=now.toISOString().slice(0,10);
  const series={...earlier?.series},resolved=new Map();
  const candidates=process.argv.includes('--missing-only')?
    works.filter(work=>!series[work.article]?.points.length):works;
  let collected=0,unresolved=0,failed=0;
  for(let offset=0;offset<candidates.length;offset+=2) {
    await Promise.all(candidates.slice(offset,offset+2).map(async work=>{
      try {
        const result=await collectWorkHistory(work,asOf);
        if(result.status!=='collected'){unresolved++;return;}
        series[result.article]=result.series;
        if(!work.article)resolved.set(work.source,result.article);
        collected++;
      } catch {failed++;}
    }));
    if(offset+2<candidates.length)await pause(350);
  }
  if(!collected)throw Error('Aucun nouvel historique obtenu ; fichiers précédents conservés.');
  if(resolved.size) {
    const current=JSON.parse(await fs.readFile(catalogue,'utf8'));
    const updated=current.map(work=>!work.article&&resolved.has(work.source)?{...work,article:resolved.get(work.source)}:work);
    const lines=updated.map(work=>'  '+JSON.stringify(work));
    await fs.writeFile(catalogue+'.tmp','[\n'+lines.join(',\n')+'\n]\n');
    await fs.rename(catalogue+'.tmp',catalogue);
  }
  await fs.writeFile(target+'.tmp',JSON.stringify({asOf,collected_at:now.toISOString(),series})+'\n');
  await fs.rename(target+'.tmp',target);
  console.log(`${collected} historiques chargés, ${resolved.size} articles identifiés, ${unresolved} sans correspondance ni relevé et ${failed} indisponibles.`);
  console.log(`${Object.keys(series).length} séries Wikipédia par œuvre, ${Object.values(series).reduce((sum,item)=>sum+item.points.length,0)} points.`);
})().catch(error=>{console.error(error.message);process.exitCode=1;});
