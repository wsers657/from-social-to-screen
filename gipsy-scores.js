// Scores exponentiels des sous-genres et des genres de fiction originale.
// Même formule que les œuvres (scoreFiction : taux hebdomadaire × R² × 100) appliquée
// à la somme hebdomadaire d'une cohorte fixe d'œuvres (fictionSubgenreCurves).
import {fictionSubgenreCurves,scoreFiction} from './gipsy-model.js';

// Seuils de volume repris de gipsy-model.js (minimumVolume) pour chaque mesure.
const minimumVolume={pageviews:100,views:100,reads:100,readers:100,subscribers:20,likes:20};
const pairTotal=(points,index)=>index<0?0:points[index][1]+(points[index+1]?.[1]??0);

export function cohortScore(works,asOf,weeks,basis='any') {
  return scoreCohort(fictionSubgenreCurves(works,asOf,weeks,basis)[0]);
}

export function scoreCohort(cohort) {
  if(!cohort)return null;
  const points=cohort.series.points;
  // Clés de cohorte : wikimedia|en|pageviews ou plateforme|mesure|périmètre.
  const metric=cohort.series.basis==='wikipedia'?'pageviews':cohort.key.split('|')[1];
  const model={rate:cohort.model.rate,r2:cohort.model.r2,volume:points.reduce((sum,[,value])=>sum+value,0),
    minimum:minimumVolume[metric]??0,recent:pairTotal(points,points.length-2),prior:pairTotal(points,points.length-4)};
  return {...scoreFiction(model),rate:model.rate,r2:model.r2,covered:cohort.covered,total:cohort.total,basis:cohort.series.basis,asOf:cohort.asOf};
}

export function fictionScoreBoard(works,asOf,weeks,basis='any') {
  const byGenre=new Map();
  for(const work of works) {
    const genre=byGenre.get(work.genre)||new Map();
    genre.set(work.subgenre,[...(genre.get(work.subgenre)||[]),work]);
    byGenre.set(work.genre,genre);
  }
  return [...byGenre].map(([genre,subgenres])=>({
    genre,score:cohortScore([...subgenres.values()].flat(),asOf,weeks,basis),
    subgenres:[...subgenres].map(([subgenre,members])=>({subgenre,total:members.length,score:cohortScore(members,asOf,weeks,basis)}))
      .sort((a,b)=>(b.score?.value??-Infinity)-(a.score?.value??-Infinity)||b.total-a.total)
  })).sort((a,b)=>(b.score?.value??-Infinity)-(a.score?.value??-Infinity));
}
