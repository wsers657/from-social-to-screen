const assert=require('node:assert/strict');

(async()=>{
  const {gipsySearch,gipsyRanking}=await import('../backend/edge/gipsy.js');
  const savedFetch=global.fetch;
  const calls=[];
  const start=Date.parse('2026-09-24T00:00:00Z');
  global.fetch=async (target,options={})=>{
    const url=new URL(target),body=options.body?JSON.parse(options.body):null;
    calls.push(url.hostname);
    if(url.hostname==='wikimedia.org') {
      const article=decodeURIComponent(url.pathname.split('/').at(-4));
      return Response.json({items:Array.from({length:70},(_,i)=>({article,
        timestamp:new Date(start+i*86400000).toISOString().slice(0,10).replaceAll('-','')+'00',views:Math.round(100*Math.exp(i/42))}))});
    }
    if(url.hostname==='en.wikipedia.org') {
      assert.equal(url.searchParams.get('prop'),'extracts');
      return Response.json({query:{pages:[{title:'Testing Tale',extract:'Testing Tale is a 2026 web novel by Author A.'}]}});
    }
    if(url.hostname==='api.perplexity.ai') {
      assert.equal(options.headers.Authorization,'Bearer perplexity-test');
      return Response.json({results:body.search_domain_filter.includes('netflix.com')?[]:[
        {url:'https://www.royalroad.com/fiction/123/testing-tale',title:'Testing Tale by Author A',snippet:'Fantasy mystery by Author A.'},
        {url:'https://www.wattpad.com/story/234-test',title:'Dragon Ball fanfiction by Author B',snippet:'Uses the Dragon Ball story and Goku.'},
        {url:'https://evil.example/fiction/123',title:'Untrusted Novel by Author C',snippet:'An unofficial mirror.'}
      ]});
    }
    if(url.hostname==='api.deepseek.com') {
      assert.equal(options.headers.Authorization,'Bearer deepseek-test');
      const {pieces}=JSON.parse(body.messages[1].content);
      assert.equal(pieces.length,2);
      return Response.json({choices:[{finish_reason:'stop',message:{content:JSON.stringify({works:[
        {id:1,title:'Testing Tale',author:'Author A',format:'Webroman',genre:'Fantasy',subgenre:'Mystère',keywords:'fantasy',note:'Le mystère peut être étudié.'},
        {id:2,title:'Dragon Ball',author:'Author B',format:'Wattpad',genre:'Fantasy',subgenre:'Action'},
        {id:3,title:'Titre inventé',author:'Author C',format:'Webroman',genre:'Fantasy',subgenre:'Action'}
      ]})}}]});
    }
    throw Error('Route inattendue '+url.hostname);
  };
  try {
    const asOf='2026-12-03';
    const base=await gipsySearch({query:'',asOf});
    assert.ok(base.works.length>=40);
    // La recherche serveur s’arrête à 80 œuvres ; le catalogue complet est chargé par le site.
    const titled=async title=>(await gipsySearch({query:title,asOf})).works.find(work=>work.title===title);
    assert.equal((await titled('Reborn Rich')).adaptation.status,'confirmed');
    assert.equal((await titled('Nevermore')).adaptation,undefined);
    assert.equal((await titled('The Mafia Nanny')).adaptation.status,'announced');
    assert.equal(calls.includes('api.perplexity.ai'),false);
    const {mergeFictionEvidence,storyKey}=await import('../backend/edge/gipsy-model.js');
    const evidence=require('../data/public/gipsy-audience.json');
    const catalogue=require('../data/public/gipsy.json');
    const snapshot={asOf,works:mergeFictionEvidence(catalogue,evidence)};
    const only=query=>gipsyRanking({...snapshot,query},4);
    assert.equal(only('').watchlist.length,19);
    assert.equal(only('Multiclass').watchlist[0].counters.views,522819);
    assert.deepEqual(only('Star Wars').watchlist,[]);
    assert.equal(only('').groups.length,0);
    assert.equal(only('').measured,0);
    assert.deepEqual(only('GTA 6').watchlist,[]);
    assert.deepEqual(only('Dragon Ball').watchlist,[]);
    assert.equal(only('My Perfect Senior').watchlist[0].counters.episodeLikes.value,3585);
    assert.deepEqual(only('Reborn Rich').watchlist,[]);
    assert.equal(gipsyRanking({...snapshot,query:'Reborn Rich'},4,'references').library[0].adaptation.status,'confirmed');
    const fanfics=gipsyRanking({...snapshot,query:'fanfiction'},4,'fanfiction').library;
    assert.equal(fanfics.length,4);
    assert.ok(fanfics.every(work=>work.origin?.url));
    assert.equal(gipsyRanking({...snapshot,query:'Manacled'},4,'fanfiction').library[0].title,'Alchemised');
    assert.equal(gipsyRanking({...snapshot,asOf:'2026-12-18'},4).watchlist.length,0);

    const dates=['2026-11-03','2026-11-10','2026-11-17','2026-11-24','2026-12-01'];
    const series=(counts,extra={})=>({platform:'webtoon',metric:'views',kind:'weekly',scope:'english',
      url:'https://example.test/method',exact:true,points:counts.map((value,index)=>[dates[index],value]),...extra});
    const make=(title,id,nativeSeries)=>({title,author:'Auteur',source:'https://www.webtoons.com/en/stories/list?title_no='+id,
      genre:'Fantasy',subgenre:'Isekai',series:{source:'wikipedia'},nativeSeries});
    const up=make('Rising',101,[series([50,100,200,400,800])]);
    const down=make('Declining',102,[series([2100,1800,1500,1200,900])]);
    const flat=make('Flat',103,[series([100,100,100,100,100])]);
    const rebound=make('Slowing',104,[series([50,60,700,400,300])]);
    const noisy=make('Rounded',105,[series([10,100,200,400,900],{exact:false})]);
    const unrelated=make('Wiki',106,[series([10,100,200,400,900],{platform:'wikipedia'})]);
    const cumulative=make('Cumulative',107,[series([1000,1100,1300,1700,2500],{kind:'cumulative',scope:'french'})]);
    const low=make('Too small',108,[series([1,2,4,8,16])]);
    const other=make('App',109,[series([20,40,80,160,320],{platform:'wattpad',metric:'likes'})]);
    const corrected=make('Counter reset',110,[series([800,900,50,100,400],{kind:'cumulative'})]);
    const tagged={...down,chart:{date:asOf,gain:10,rank:1}};
    assert.equal(storyKey(up),'webtoon:101');
    for(const result of [gipsyRanking({asOf,works:[up,tagged,flat,rebound,noisy,unrelated,cumulative,low,other,corrected]},4)]) {
      const group=result.groups[0], detail=group.subgenres[0];
      assert.deepEqual(detail.works.map(work=>work.title).sort(),['App','Cumulative','Rising']);
      assert.deepEqual(result.watchlist,[]);
      assert.equal(group.measure.covered,5);
      assert.equal(group.measure.total,10);
      assert.equal(group.measure.rising,false);
      assert.deepEqual(detail.works.find(work=>work.title==='Cumulative').measures.points.map(point=>point[1]),[100,200,400,800]);
    }
    assert.equal(gipsyRanking({asOf,works:[up]},6).groups.length,0);
    assert.equal(gipsyRanking({asOf,works:[up]},8).groups.length,0);
    assert.equal(gipsyRanking({asOf:'2026-12-20',works:[up]},4).groups.length,0);
    const {canonicalFictionLabels,fictionCurves,fictionSubgenreCurves,signalFor}=await import('../backend/edge/gipsy-model.js');
    assert.ok(signalFor(down,asOf,4).score.value<0);
    assert.ok(signalFor(flat,asOf,4).score.reasons.some(reason=>reason.includes('10 %')));
    assert.ok(signalFor(low,asOf,4).score.reasons.some(reason=>reason.includes('volume')));
    assert.equal(signalFor(noisy,asOf,4).score,null);
    const blendDay='2026-11-28';
    const days=Array.from({length:28},(_,index)=>new Date(Date.UTC(2026,10,1+index)).toISOString().slice(0,10));
    const reverse=[80,60,30,10],upward=[20,40,60,80];
    const google={provider:'apify',geo:'',property:'',start:days[0],end:days.at(-1),series:[
      {label:'Titre',points:days.map((day,index)=>[day,reverse[Math.floor(index/7)]])}
    ]};
    const wiki={source:'wikipedia',points:days.map((day,index)=>[day,upward[Math.floor(index/7)]*20])};
    const blend=fictionCurves({series:wiki,trends:google},blendDay,4)[0];
    assert.equal(blend.series.basis,'merged');
    assert.equal(blend.series.sources.length,2);
    assert.deepEqual(blend.series.points.map(([day])=>day),['2026-11-07','2026-11-14','2026-11-21','2026-11-28']);
    assert.ok(Math.abs(blend.series.points.reduce((sum,[,value])=>sum+value,0)/4-100)<1e-8);
    assert.ok(blend.analysis.rate<0);
    assert.equal(signalFor({trends:google},blendDay,4).basis,'trends');
    assert.equal(signalFor({trends:google},blendDay,6).score,null);
    const weeklyGoogle={...google,series:[{label:'Titre',points:days.filter((_,index)=>index%7===0).map((day,index)=>[day,reverse[index]])}]};
    assert.deepEqual(fictionCurves({series:wiki,trends:weeklyGoogle},blendDay,4)[0].series.points,blend.series.points);
    const incomplete={...google,series:[{label:'Titre',points:google.series[0].points.slice(1)}]};
    assert.equal(signalFor({series:wiki,trends:incomplete},blendDay,4).basis,'wikipedia');
    assert.equal(signalFor({trends:{...google,series:[{label:'Titre',points:days.map(day=>[day,0])}]}},blendDay,4).score,null);
    const history=require('../data/public/gipsy-history.json');
    const catalog=catalogue.map(work=>({...work,series:history.series[work.article]}));
    const signals=catalog.map(work=>signalFor(work,history.asOf,4));
    assert.ok(signals.some(item=>item.direction==='up'&&item.basis==='wikipedia'));
    assert.ok(signals.some(item=>item.direction==='down'&&item.basis==='wikipedia'));
    assert.ok(signals.some(item=>item.direction==='stable'&&item.basis==='wikipedia'));
    assert.ok(signals.some(item=>item.direction==='missing'));
    const known=catalog.find(work=>work.article==='Cursed_Princess_Club');
    assert.equal(fictionCurves(known,history.asOf,12)[0].model.fitted.length,12);
    assert.equal(signalFor(known,history.asOf,4,'audience').direction,'missing');
    const taxonomy=canonicalFictionLabels([{genre:'Comédie',subgenre:'Amitié'},{genre:'comedie',subgenre:'Amitie'}]);
    assert.deepEqual(taxonomy[0],taxonomy[1]);
    const spatial=catalog.filter(work=>work.genre==='Science-fiction'&&work.subgenre==='Aventure spatiale');
    const [look]=fictionSubgenreCurves(spatial,history.asOf,4,'wikipedia');
    assert.equal(look.series.basis,'wikipedia');
    assert.equal(look.series.points.length,4);
    assert.ok(look.covered>=2);
    const rows=spatial.filter(work=>look.works.some(row=>row.title===work.title))
      .map(work=>new Map(fictionCurves(work,history.asOf,4)[0].series.points));
    assert.deepEqual(look.series.points.map(([day])=>day), look.model.fitted.map(([day])=>day));
    for(const [day,value] of look.series.points)assert.equal(value,rows.reduce((sum,row)=>sum+row.get(day),0));
    const native=fictionSubgenreCurves([up,down,other,noisy],asOf,4);
    assert.equal(native.length,2);
    assert.deepEqual(native.map(item=>item.covered).sort(),[1,2]);
    assert.deepEqual(fictionSubgenreCurves([{title:'Sans série'}],asOf,4),[]);
    const reservations=[];
    const extra=await gipsySearch({query:'fantasy',asOf,perplexity:'perplexity-test',deepseek:'deepseek-test',reserve:async(...args)=>reservations.push(args)});
    const work=extra.works.find(item=>item.title==='Testing Tale');
    assert.equal(work.author,'Author A');
    assert.equal(work.article,'Testing_Tale');
    assert.equal(work.series.points.length,70);
    assert.equal(work.adaptation.status,'not_found');
    assert.equal(extra.works.some(item=>item.title==='Dragon Ball'),false);
    assert.equal(extra.works.some(item=>item.title==='Titre inventé'),false);
    assert.deepEqual(reservations[0],['perplexity',3]);
    const {searchTrendsHistory}=await import('../backend/edge/collectors.js');
    const opts={terms:['Premier récit','Second récit'],start:'2026-11-02',end:'2026-11-30',geo:'FR',property:'youtube'};
    global.fetch=async (input,request)=>{
      const url=new URL(input);
      assert.equal(url.origin,'https://www.searchapi.io');
      assert.equal(url.searchParams.get('data_type'),'TIMESERIES');
      assert.equal(url.searchParams.get('time'),'2026-11-02 2026-11-30');
      assert.equal(url.searchParams.get('geo'),'FR');
      assert.equal(url.searchParams.get('gprop'),'youtube');
      assert.equal(url.searchParams.has('api_key'),false);
      assert.equal(request.headers.Authorization,'Bearer cle-de-test');
      const row=(day,values)=>({timestamp:String(Date.parse(day+'T00:00:00Z')/1000),values});
      return Response.json({interest_over_time:{timeline_data:[
        row('2026-11-02',[{query:'Premier récit',value:'0',extracted_value:0},{query:'Second récit',value:'< 1',extracted_value:0}]),
        row('2026-11-03',[{query:'Premier récit',value:'100',extracted_value:100},{query:'Second récit',value:'30',extracted_value:30}]),
        row('2026-12-01',[{query:'Premier récit',value:'100',extracted_value:100}])
      ]}});
    };
    const trends=await searchTrendsHistory('cle-de-test',opts);
    assert.deepEqual(trends.series.map(series=>series.points),[[['2026-11-02',0],['2026-11-03',100]],[['2026-11-03',30]]]);
    assert.equal(trends.belowOne,true);
    global.fetch=async()=>new Response(null,{status:429});
    await assert.rejects(searchTrendsHistory('cle-de-test',opts),error=>error.status===429);
    console.log('Gipsy : provenance, fanfiction dérivée écartée, adaptation et classement exponentiel vérifiés.');
  } finally {global.fetch=savedFetch;}
})().catch(error=>{console.error(error);process.exitCode=1;});
