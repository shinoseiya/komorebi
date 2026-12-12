/* Per-cat preferences, contact response and screen-space picking. */
const CatCare=(()=>{
  const clamp=(v,min=0,max=1)=>Math.max(min,Math.min(max,v));
  function bias(seed){
    let hash=2166136261;
    for(const ch of seed)hash=Math.imul(hash^ch.codePointAt(0),16777619);
    return (hash>>>0)/4294967295-.5;
  }
  const bases={
    curious:[.68,.46,.76,.52,.40,.58,.62],
    affectionate:[.56,.76,.52,.70,.28,.53,.46],
    calm:[.33,.53,.42,.65,.38,.55,.33],
    cautious:[.43,.35,.44,.37,.72,.50,.50],
  };
  function profile(id,personality){
    const names=['energy','affection','curiosity','tolerance','caution','appetite','whim'];
    const base=bases[personality]??bases.calm;
    const record=Object.fromEntries(names.map((key,i)=>[key,clamp(base[i]+.36*bias(id+':'+key),.15,.85)]));
    record.likes=Object.fromEntries(['pet','brush','snack','bed','shelter','ball','yarn','mouse','feather','kickDoll'].map(key=>
      [key,clamp(.50+.66*bias(id+':like:'+key)+(key==='pet'?(record.affection-.5)*.25:0),.14,.86)]));
    return record;
  }
  function recover(load,seconds,traits,trust){
    return Math.max(0,load-Math.max(0,seconds)*(.082+.066*traits.tolerance+.046*clamp(trust/100)));
  }
  function response(load,kind,context){
    const {traits,trust,fun,energy,age,temp,sleepy,busy,seconds,speed}=context;
    const limit=1+.26*(traits.tolerance-.5)+.14*(trust/100-.5);
    const offHours=sleepy*.07+(energy<40?.06:0);
    const like=traits.likes[kind]??.18;
    const patience=clamp(.30+.30*traits.tolerance+.19*trust/100+.15*fun/100+.16*like+
      .12*(traits.whim-.5)*(fun-50)/50-offHours-
      .16*(1-temp)-(age<6?.04:0)-(context.hungry?.08:0));
    const gentle=kind!=='tail'&&speed>=.08&&speed<=5.2&&seconds<9&&patience>=.43&&!busy;
    const pressure=kind==='tail'?1.15:busy?.62:gentle?.045+(1-patience)*.08:
      .55+(speed>5.2?.65:0)+(seconds>=9?.46:0)+(kind==='brush'?.15:0);
    const next=clamp(load+pressure,0,12);
    const stage=[.9,2.6,4.55,6.8,8.8].filter(level=>next>=level*limit).length;
    return {load:next,stage,pleasant:gentle&&stage<2,patience};
  }
  function snackChance(traits,needs,sleepy,load){
    const interest=.11+.32*traits.appetite+.27*traits.likes.snack+
      .34*(1-needs.sat/100)+.10*needs.fun/100-.18*sleepy-.045*load;
    return clamp(interest*(needs.sat>=91?.4:1),.04,.92);
  }
  function choice(traits,action,load,toy){
    if(action==='toy'||action==='dash')return (.7+.55*traits.energy)*(action==='toy'?.75+.5*(traits.likes[toy]??.5):1);
    if(action==='affection'||action==='knead')return (.70+.6*traits.affection)*Math.max(.18,1-load*.12);
    if(action==='shelter')return .65+.46*traits.likes.shelter+.25*traits.caution;
    if(action==='rest')return .75+.5*traits.likes.bed;
    if(action==='walk'||action==='sniff')return .76+.48*traits.curiosity;
    return 1;
  }
  function depth(px,py,ax,ay,az,bx,by,bz,cx,cy,cz,cull){
    if(px<Math.min(ax,bx,cx)||px>Math.max(ax,bx,cx)||py<Math.min(ay,by,cy)||py>Math.max(ay,by,cy))return null;
    const den=(bx-ax)*(cy-ay)-(by-ay)*(cx-ax);
    if(Math.abs(den)<1e-8||cull&&den>0)return null;
    const u=((px-ax)*(cy-ay)-(py-ay)*(cx-ax))/den;
    const v=((bx-ax)*(py-ay)-(by-ay)*(px-ax))/den;
    if(u<0||v<0||u+v>1)return null;
    return {z:(1-u-v)*az+u*bz+v*cz,u,v};
  }
  return {profile,recover,response,snackChance,choice,depth};
})();
