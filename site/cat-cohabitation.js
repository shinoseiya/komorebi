const CatCohabitation=(()=>{
  const towerWeights=[[3,.30],[6,.80],[12,1],[84,.70],[120,.40],[144,.15],[180,0]];
  const day=86400;
  const settings={maxBond:100,pointsPerDay:8,maxSeconds:100*365*day,quietPerMinute:.035,encounter:.06,rest:.12};
  function towerWeight(months){
    if(!Number.isFinite(months)||months<3)return 0;
    return towerWeights.findLast(([start])=>months>=start)[1];
  }
  function accrue(relation,seconds,bonus=0){
    const elapsed=Math.max(0,Math.min(settings.maxSeconds,Number.isFinite(seconds)?seconds:0));
    relation.livedTogether=Math.min(settings.maxSeconds,(relation.livedTogether??0)+elapsed);
    relation.bond=Math.min(settings.maxBond,relation.bond+elapsed*settings.pointsPerDay/day+bonus);
  }
  function seed(relation,left,right,now){
    if(relation.livedTogether!==undefined)return;
    accrue(relation,Math.max(0,(now-Math.max(Date.parse(left),Date.parse(right)))/1000));
  }
  return {towerWeight,accrue,seed,settings};
})();
const towerAgeWeight=CatCohabitation.towerWeight;
if(typeof module!=='undefined')module.exports=CatCohabitation;
