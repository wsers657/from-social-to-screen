// Extraction de l'équipe : expressions de 1 à 3 mots, au moins trois chaînes distinctes.
import { clean } from './model.js';
const STOP = new Set("a au aux avec ce ces c cette comme comment d dans de des du elle elles en encore est et etre fait faire\nfois il ils j jai je jour jours l la le les leur lui m ma mais me mes mon n ne nos notre nous on ont ou par pas plus\npour pourquoi qu que quel quelle qui quoi s sa sans se ses si son sont sous sur t ta te tes toi ton tous tout toute\ntoutes tres trop tu un une va vers vos votre vous y the of and to in is for my i you with this that it at be we are\nhow what when vs ft feat x ep episode partie part saison officiel officielle official video videos clip music musique\naudio lyrics teaser trailer bande annonce bandeannonce vf vostfr film films movie cinema youtube youtubeur shorts short\nlive replay direct vlog reaction gameplay fr france francais francaise french new nouveau nouvelle best top\nchallenge funny humour drole rire comedie jeu jeux game games gaming video2026 2024 2025 2026 2027 aout decembre\nnovembre janvier fevrier mars avril mai juin juillet septembre octobre contre j'ai rap album single topic serie\nseries abonne rediff stream twitch tiktok podcast interview exclu complet match resume".split(/\s+/));
const CULTURE = /film|serie|televis|act(eur|rice)|chant|rapp|music|compos|realisat|humorist|comedien|youtub|videast|streamer|influenc|roman|ecrivain|jeu video|jeu de|manga|anime|animation|bande dessinee|emission|album|chanson|groupe|danse|mannequin|animat(eur|rice)|franchise|personnage|webtoon|artiste/;
export function extractKeywords(collection) {
  const observations=[];
  const byDay=new Map();
  for(const video of collection.videos||[]) {
    const group=byDay.get(video.date)||[]; group.push(video);byDay.set(video.date,group);
  }
  for(const [day,videos] of byDay) {
    const words=new Map();
    for(const video of videos) {
      const blocks=[...video.title.split(/[|\-–:()\[\]#!?,.]/),...(video.tags||[])].map(clean);
      const own=new Set(clean(video.channel).split(' '));
      for(const block of blocks) {
        const pieces=block.split(' ').filter(Boolean);
        for(const n of [1,2,3])for(let i=0;i<=pieces.length-n;i++) {
          const phrase=pieces.slice(i,i+n);
          if(STOP.has(phrase[0])||STOP.has(phrase.at(-1))||phrase.every(w=>own.has(w)))continue;
          if(n>1&&/^\d+$/.test(phrase[0]))continue;
          if(n===1&&(phrase[0].length<4||/^\d+$/.test(phrase[0])))continue;
          const key=phrase.join(' '),item=words.get(key)||{channels:new Set(),evidence:new Map()};
          item.channels.add(video.channel);item.evidence.set(video.id,video);words.set(key,item);
        }
      }
    }
    const kept=[...words].filter(([,item])=>item.channels.size>=3);
    for(const [key,item] of kept) {
      if(kept.some(([long,other])=>key!==long&&(' '+long+' ').includes(' '+key+' ')&&item.channels.size===other.channels.size&&[...item.channels].every(c=>other.channels.has(c))))continue;
      observations.push({key,name:key,date:day,source:'youtube',occurrences:item.channels.size,unit:'chaînes distinctes',domain:'non classé',
        evidence:[...item.evidence.values()].map(v=>({url:v.url,title:v.title,author:v.channel,date:v.date,views:v.views}))});
    }
  }
  for(const page of collection.pages||[]) {
    const description=clean(page.description);
    if(description.includes('page de liste')||description.includes('homonymie'))continue;
    const name=page.title.replace(/\s*\(.*\)$/,''),key=clean(name);
    observations.push({key,name,date:collection.date||page.date,measured_date:page.date,source:'wikipedia',occurrences:page.views,unit:'consultations de la page',
      domain:CULTURE.test(description)?'culture':'autre',
      evidence:[{url:'https://fr.wikipedia.org/wiki/'+encodeURIComponent(page.title.replaceAll(' ','_')),title:page.title,description:page.description,date:page.date,views:page.views,source_url:page.source_url}]});
  }
  const unique=new Map();
  for(const item of observations.filter(o=>o.key.length>2)) { const key=[item.key,item.date,item.source].join('|');if(!unique.has(key))unique.set(key,item); }
  return [...unique.values()];
}
export function discover(collections,subjects) {
  const knownAliases=subjects.flatMap(s=>[s.name,...(s.aliases||[])].map(alias=>[clean(alias),s.id])).sort((a,b)=>b[0].length-a[0].length);
  const observations=new Map();
  collections.forEach(c=>extractKeywords(c).forEach(o=>observations.set([o.key,o.date,o.source].join('|'),o)));
  const groups=new Map();
  for(const item of observations.values()) {
    const match=knownAliases.find(([alias])=>(' '+item.key+' ').includes(' '+alias+' '));
    const current=groups.get(item.key)||{key:item.key,name:item.name,domain:item.domain,known:match?.[1]||null,days:new Set(),sources:new Set(),observations:[]};
    if(item.source==='wikipedia')current.name=item.name;
    current.days.add(item.date);current.sources.add(item.source);current.observations.push(item);groups.set(item.key,current);
    if(item.domain==='culture')current.domain='culture';
  }
  return [...groups.values()].map(g=>{
    const days=[...g.days].sort(),sources=[...g.sources];
    const generic=sources.length===1&&sources[0]==='youtube'&&!g.key.includes(' ');
    return {...g,days:days.length,sources,first:days[0],last:days.at(-1),
      status:g.domain!=='autre'&&(sources.length>=2||days.length>=3&&!generic)?'candidat':'à observer'};
  }).sort((a,b)=>Number(b.status==='candidat')-Number(a.status==='candidat')||b.sources.length-a.sources.length||b.days-a.days||a.name.localeCompare(b.name));
}
