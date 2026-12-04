export const editorialCriteria=[
  {id:'droits',label:'Droits et crédits', description:'Identifier les créateurs et les éventuels ayants droit. Vérifier la chaîne des droits, les options, le format exploitable, la durée et les territoires.'},
  {id:'public',label:'Public et classification', description:'Décrire la cible et les éléments qui influencent la classification, comme la violence, la sexualité ou la peur. Séparer public envisagé et classification officielle.'},
  {id:'recit',label:'Récit et format', description:'Relier le genre, le moteur narratif et les précédents pertinents à un format et une technique de production réalistes.'},
  {id:'diffusion',label:'Compatibilité avec Mediawan', description:'Identifier une piste concrète de production, de distribution ou de diffusion. Pour un programme existant, préciser le territoire, le public, la version linguistique et les éléments livrables à vérifier.'},
  {id:'preuves',label:'Qualité des preuves', description:'Relier chaque conclusion à des sources identifiées. Interpréter le signal au regard de sa période et de ses limites. Consigner ce qui reste à vérifier.'}
];

export const editorialCriteriaInstruction=`Utilise ces critères éditoriaux Mediawan : ${editorialCriteria.map(({id,description})=>id+' : '+description).join(' ')}
Les priorités complémentaires orientent les choix entre pistes plausibles. Elles ne dispensent jamais de vérifier les droits, la classification et les éléments de diffusion. L'absence de preuve reste à vérifier. Aucun avis ne donne une autorisation de diffusion.`;

export function editorialChecklist(rows) {
  return editorialCriteria.map(({id,label})=>{
    const row=Array.isArray(rows)?rows.find(candidate=>candidate?.id===id):null;
    const assessment=['etaye','a_verifier','ecart'].includes(row?.etat)?row.etat:'a_verifier';
    const detail=typeof row?.motif==='string'?row.motif.trim().slice(0,230):'';
    if(id==='droits'&&assessment==='etaye')return {id,label,state:'a_verifier',
      detail:'Confirmer auprès des ayants droit les autorisations, les territoires et la durée d’exploitation.'};
    return {id,label,state:assessment,detail};
  });
}
