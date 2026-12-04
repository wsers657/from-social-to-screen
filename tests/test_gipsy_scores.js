const assert=require('node:assert/strict');

(async()=>{
  const {cohortScore,fictionScoreBoard}=await import('../backend/edge/gipsy-scores.js');
  const asOf='2026-11-28';
  const days=Array.from({length:28},(_,index)=>new Date(Date.UTC(2026,10,1+index)).toISOString().slice(0,10));
  const work=(title,genre,subgenre,weekly)=>({title,author:'A',genre,subgenre,article:title,source:'https://en.wikipedia.org/wiki/'+title,
    series:{source:'wikipedia',url:'https://wikimedia.org/'+title,points:days.map((day,index)=>[day,weekly[Math.floor(index/7)]])}});
  const rising=[work('Up1','Fantasy','Isekai',[10,20,40,80]),work('Up2','Fantasy','Isekai',[20,40,80,160])];
  const falling=[work('Down','Fantasy','Dark fantasy',[160,80,40,20])];
  const empty={title:'Sans relevé',genre:'Romance',subgenre:'Campus',source:'https://example.org'};

  const up=cohortScore(rising,asOf,4);
  assert.equal(up.covered,2);
  assert.ok(up.value>0&&up.r2>.99&&up.reasons.length===0,'croissance nette et sans réserve');
  // Même formule que les œuvres : taux × R² × 100, arrondi au dixième.
  assert.equal(up.value,Math.round(up.rate*up.r2*1000)/10);
  assert.ok(cohortScore(falling,asOf,4).value<0,'les baisses gardent un score négatif');
  assert.equal(cohortScore([empty],asOf,4),null,'aucun score sans relevé');
  assert.equal(cohortScore(rising,asOf,6),null,'aucun score sans six semaines complètes');

  const board=fictionScoreBoard([...rising,...falling,empty],asOf,4);
  assert.deepEqual(board.map(item=>item.genre),['Fantasy','Romance']);
  assert.deepEqual(board[0].subgenres.map(item=>item.subgenre),['Isekai','Dark fantasy']);
  assert.equal(board[1].subgenres[0].score,null);
  assert.equal(board[0].score.covered,3);
  console.log('gipsy scores ok');
})().catch(error=>{console.error(error);process.exitCode=1;});
