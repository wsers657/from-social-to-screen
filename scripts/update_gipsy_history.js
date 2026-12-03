const fs=require('node:fs/promises');
const path=require('node:path');

(async()=>{
  const {collectStoryHistories}=await import('../backend/edge/gipsy.js');
  const dir=path.join(__dirname,'..','data','public');
  const target=path.join(dir,'gipsy-history.json');
  const works=JSON.parse(await fs.readFile(path.join(dir,'gipsy.json'),'utf8'));
  const earlier=await fs.readFile(target,'utf8').then(JSON.parse,error=>{if(error.code!=='ENOENT')throw error;return null;});
  const now=new Date(),asOf=now.toISOString().slice(0,10);
  const previous={works:works.map(work=>({...work,series:earlier?.series?.[work.article]}))};
  const observed=[];
  for(let offset=0;offset<works.length;offset+=3) {
    observed.push(...await collectStoryHistories(works.slice(offset,offset+3),asOf,previous,true,182));
  }
  const series={...earlier?.series,...Object.fromEntries(observed.filter(work=>work.article&&work.series?.points.length).map(work=>[work.article,work.series]))};
  if(!Object.keys(series).length)throw Error('Aucun historique obtenu ; fichier précédent conservé.');
  await fs.writeFile(target,JSON.stringify({asOf,collected_at:now.toISOString(),series})+'\n');
  console.log(`${Object.keys(series).length} séries Wikipédia par œuvre, ${Object.values(series).reduce((sum,item)=>sum+item.points.length,0)} points.`);
})().catch(error=>{console.error(error.message);process.exitCode=1;});
