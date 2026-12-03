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
    assert.equal(base.works.length,20);
    assert.equal(base.works.find(work=>work.title==='Reborn Rich').adaptation.status,'confirmed');
    assert.equal(base.works.find(work=>work.title==='Nevermore').adaptation,undefined);
    assert.equal(base.works.find(work=>work.title==='The Mafia Nanny').adaptation.status,'announced');
    assert.equal(calls.includes('api.perplexity.ai'),false);
    const ranked=gipsyRanking({...base,query:'romance',asOf},6);
    assert.ok(ranked.some(genre=>genre.points.length===6&&Number.isFinite(genre.score)));
    assert.ok(ranked.flatMap(genre=>genre.subgenres).some(group=>group.points.length===6&&Number.isFinite(group.score)));
    assert.ok(ranked.flatMap(genre=>genre.subgenres).flatMap(group=>group.works).some(work=>work.measures.points.length===6));
    assert.deepEqual(gipsyRanking({...base,query:'GTA 6',asOf},6),[]);
    assert.deepEqual(gipsyRanking({...base,query:'Dragon Ball',asOf},6),[]);
    const fanfics=gipsyRanking({...base,query:'fanfiction',asOf},6).flatMap(genre=>genre.subgenres).flatMap(group=>group.works);
    assert.equal(fanfics.length,4);
    assert.ok(fanfics.every(work=>work.origin?.url));
    assert.ok(gipsyRanking({...base,query:'Manacled',asOf},6)[0].subgenres[0].works.some(work=>work.title==='Alchemised'));
    assert.ok(!gipsyRanking({...base,query:'',asOf},6,'candidates').flatMap(genre=>genre.subgenres).flatMap(group=>group.works).some(work=>work.title==='The Mafia Nanny'));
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
    console.log('Gipsy : provenance, fanfiction dérivée écartée, adaptation et classement exponentiel vérifiés.');
  } finally {global.fetch=savedFetch;}
})().catch(error=>{console.error(error);process.exitCode=1;});
