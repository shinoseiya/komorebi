/* Opt-in prototype. Routes are defined in the tower's own coordinates. */
const TowerLab=(()=>{
  const decks=[[-3.72,0],[-1.35,.82],[2.12,1.66]];
  const rotation=25*Math.PI/180, angle=Math.PI/2+rotation;
  const c=Math.cos(angle),s=Math.sin(angle);
  const point=(x,z,u,v)=>[x+c*u+s*v,z-s*u+c*v];
  const extent=(rx,rz)=>[Math.abs(s)*rx+Math.abs(c)*rz,Math.abs(c)*rx+Math.abs(s)*rz];
  const blockers=(x,z,margin)=>[-1.28,.45,2.18].map(u=>[...point(x,z,u,0),1.84+margin]);
  const mix=(a,b,t)=>a+(b-a)*t;
  const limit=t=>Math.max(0,Math.min(1,t));
  const ease=t=>{const u=limit(t);return u*u*(3-2*u);};
  function sample(from,to,t,output={},levels=decks){
    const u=limit(t),up=to>from,begin=levels[from][1],end=levels[to][1];
    const reach=up?ease(u/.68):ease((u-.09)/.83);
    const arc=Math.sin(Math.PI*u);
    output.progress=ease(u);
    output.y=mix(begin,end,reach)+(up?.22:.13)*arc;
    output.pitch=(up?-.46:.41)*arc*(1-ease((u-.73)/.29));
    output.extend=arc*(up?1:.47);
    output.front=ease((u-.53)/.30)*(1-ease((u-.93)/.10));
    output.hind=Math.sin(Math.PI*limit(u/.39))*(up?1:.54);
    return output;
  }
  return {decks,rotation,angle,point,extent,blockers,sample};
})();
const towerLab={level:0,from:0,to:0,ascending:true,speed:1,step:false,
  flight:{pitch:0,extend:0,front:0,hind:0}};
const tallTowerDecks=[...TowerLab.decks,[3.82,2.45]];
function towerDecks(){return routeFurnitureDesign('tower')?.levels===3?tallTowerDecks:TowerLab.decks;}
function towerDesignExtent(){
  const item=routeFurnitureDesign('tower');
  return TowerLab.extent(1.55*(item?.width||1),item?.levels===3?5:3.17);
}
function towerDesignBlockers(x,z,margin){
  const result=TowerLab.blockers(x,z,margin);
  if(routeFurnitureDesign('tower')?.width)for(const block of result)block[2]+=.2;
  if(towerDecks().length===4)result.push([...TowerLab.point(x,z,3.82,0),1.85+margin]);
  return result;
}
function towerLabPoint(level){
  return TowerLab.point(tower.x,tower.z,towerDecks()[level][0],0);
}
function towerLabHeading(up){return (up?Math.PI/2:-Math.PI/2)+TowerLab.angle;}
function towerLabClear(){
  const floor=towerLabPoint(0);
  return towerFloorClear(floor);
}
function towerLabReset(){
  towerLab.level=towerLab.from=towerLab.to=0;towerLab.ascending=true;
  towerLab.flight.pitch=towerLab.flight.extend=towerLab.flight.front=towerLab.flight.hind=0;
}
function towerLabTime(dt){
  if(towerLab.step){towerLab.step=false;return 1/30;}
  return dt*towerLab.speed;
}
function towerLabStart(goal){
  towerLab.from=towerLab.level;towerLab.to=goal;
  const ascending=goal>towerLab.level;
  towerFrom=[posX,posZ];towerTo=towerLabPoint(goal);
  yaw=targetYaw=Math.atan2(towerTo[0]-posX,towerTo[1]-posZ);
  setPose('stand');
  towerSet(ascending?'towerUp':'towerDown',ascending?'足場へ跳び乗る':'下の足場へ降りる',ascending?.46:.43);
}
function towerLabUpdate(dt){
  const action=lifeAction,u=clamp(lifeElapsed/lifeDuration,0,1);
  towerAir=0;
  if(action==='towerPrep'&&u>=1){
    if(towerLab.level===0&&(!towerEligible()||!towerLabClear())){towerReset();lifeAction='idle';beginLife('watch','台から離れて様子を見る');return;}
    if(towerLab.level>0&&(!towerAgeWeight(ageMonths)||towerPending||towerRemove||lifeIntent||needs.water<40||needs.sat<35)){
      towerLabDescend();return;
    }
    towerLabStart(towerLab.level+1);return;
  }
  if(action==='towerUp'||action==='towerDown'){
    const pose=TowerLab.sample(towerLab.from,towerLab.to,u,towerLab.flight,towerDecks());
    towerY=pose.y;towerAir=pose.extend;
    posX=playMix(towerFrom[0],towerTo[0],pose.progress);
    posZ=playMix(towerFrom[1],towerTo[1],pose.progress);
    if(u>=1){
      towerLab.level=towerLab.to;towerY=towerDecks()[towerLab.level][1];towerAir=0;
      setPose('down');towerSet('towerLand','前足から着地して姿勢を整える',.23);
    }
    return;
  }
  if(action==='towerLand'&&u>=1){
    if(towerLab.level===0){
      const next=towerPending;towerReset();lifeAction='idle';towerCooldown=28;
      if(next)next();else beginLife('watch','床に戻る');
    }else if(towerLab.ascending&&towerLab.level<towerDecks().length-1&&towerAgeWeight(ageMonths)>0&&!towerPending&&!towerRemove){
      setPose('down');towerSet('towerPrep','最上段を見上げる',.62);
    }else if(towerLab.ascending&&towerLab.level===towerDecks().length-1){
      yaw=targetYaw=TowerLab.angle;
      setPose('sit');towerSet('towerWatch','最上段で周囲を見渡す',14);startGesture('watch');
    }else{
      towerLab.ascending=false;setPose('stand');towerSet('towerDownPrep','下の着地点を見る',.68);
    }
    return;
  }
  if(action==='towerDownPrep'&&u>=1){
    if(towerLab.level===1&&!towerLabClear()){towerSet('towerDownPrep','床が空くまで待つ',.9);return;}
    towerLabStart(towerLab.level-1);return;
  }
  if(action==='towerWalk'){
    const oldX=posX,oldZ=posZ;
    posX=playMix(towerFrom[0],towerTo[0],u);
    posZ=playMix(towerFrom[1],towerTo[1],u);
    travelMoved=Math.hypot(posX-oldX,posZ-oldZ);
    mode='walk';travelSpeed=travelMoved/Math.max(dt,.001);
    if(u>=1){mode='still';setPose('sit');towerSet('towerGroom','足場で毛づくろい',6);startGesture('groom');}
    return;
  }
  if(action==='towerGroom'&&u>=1){
    setPose('down');towerSet('towerNap','足場で休む',18);return;
  }
  if(action==='towerWatch'||action==='towerNap'){
    if(towerPending||towerRemove||lifeIntent||needs.water<48||needs.sat<47||Math.max(litter.urge,litter.bowel)>=70){towerLabDescend();return;}
    if(u>=1&&action==='towerWatch'&&!towerNapWanted&&Math.random()<.32&&towerLabWalk())return;
    if(u>=1&&action==='towerWatch'&&!towerNapWanted&&Math.random()<.35){
      setPose('sit');towerSet('towerGroom','足場で毛づくろい',4);startGesture('groom');return;
    }
    if(u>=1&&action==='towerWatch'){
      setPose('down');towerSet('towerNap','高い足場でひと休み',19);return;
    }
    if(u>=1)towerLabDescend();
  }
}
function towerLabWalk(){
  if(towerLab.level!==towerDecks().length-1||!['towerWatch','towerNap'].includes(lifeAction))return false;
  const u=towerDecks()[towerLab.level][0];
  const [x,z]=towerLabPoint(towerLab.level);
  const [a,b]=TowerLab.point(tower.x,tower.z,u,.38);
  const end=(posX-x)*(a-x)+(posZ-z)*(b-z)>0?-1:1;
  towerFrom=[posX,posZ];towerTo=TowerLab.point(tower.x,tower.z,u,end*.38);
  yaw=targetYaw=TowerLab.angle+(end<0?Math.PI:0);setPose('stand');
  towerSet('towerWalk','足場の中を歩く',1.18);
  return true;
}
function towerLabDescend(pending=null){
  if(pending)towerPending=pending;
  towerLab.ascending=false;
  if(towerFlight()||lifeAction==='towerLand'||lifeAction==='towerDownPrep')return;
  if(towerLab.level>0){setPose('stand');towerSet('towerDownPrep','下の着地点を見る',.68);return;}
  if(lifeAction==='towerPrep'){
    const next=towerPending;towerReset();lifeAction='idle';
    if(next)next();else beginLife('watch','跳び乗るのをやめる');
  }
}
function towerLabRequest(nap=false){return furnitureTowerRequest(nap);}
function towerLabRequestPrimary(nap=false){
  if(!towerEligible()||towerBusy()||litterBusy()||!towerLabClear())return false;
  towerLab.ascending=true;towerNapWanted=nap;
  goLife(towerLabPoint(0),'towerPrep','タワーの足元へ歩く');
  return lifeAction==='move'&&lifeNext==='towerPrep';
}
function towerLabMesh(quad,cx=tower.x,cz=tower.z){
  const at=(x,y,z)=>{const [u,v]=TowerLab.point(cx,cz,x,z);return [u,y,v];};
  function plank(x,z,h,w,d,thickness,top,side){
    const corners=(y)=>[at(x-w,y,z-d),at(x+w,y,z-d),at(x+w,y,z+d),at(x-w,y,z+d)];
    const a=corners(h),b=corners(h-thickness);
    quad(a[0],a[3],a[2],a[1],top);
    for(let i=0;i<4;i++){const j=(i+1)%4;quad(b[i],a[i],a[j],b[j],side);}
  }
  function post(x,z,h,bands=8){
    for(let i=0;i<10;i++){
      const a=i*Math.PI/5,b=(i+1)*Math.PI/5;
      const ring=(t,y)=>at(x+.17*Math.cos(t),y,z+.17*Math.sin(t));
      for(let j=0;j<bands;j++){
        const bottom=.12+(h-.12)*j/bands,top=.12+(h-.12)*(j+1)/bands;
        quad(ring(a,bottom),ring(a,top),ring(b,top),ring(b,bottom),j%2?'#bca581':'#a98e6c');
      }
    }
  }
  const design=routeFurnitureDesign('tower'),wide=design?.width||1,tall=towerDecks().length===4;
  const fabric=design?.id==='catTower'?null:design?.color;
  plank(tall?1.12:.45,0,.12,tall?3.9:2.72,1.55*wide,.12,'#b49776','#92745d');
  const lowerDeck=TowerLab.decks[1][0];
  post(lowerDeck-.39,-.56,.69,4);
  post(lowerDeck-.39,.56,.69,4);
  post(2.85,-.88,1.51);post(2.85,.88,1.51);
  plank(TowerLab.decks[1][0],0,.82,.68,.85*wide,.13,fabric||'#aec0a0','#819477');
  plank(TowerLab.decks[2][0],0,1.66,1.03,1.54*wide,.15,fabric||'#c6d4b8','#91a484');
  if(tall){
    post(4.18,-1,2.30);post(4.18,1,2.30);
    plank(3.82,0,2.45,1.08,1.54*wide,.15,fabric||'#c6d4b8','#91a484');
    plank(4.85,0,2.54,.05,1.54*wide,.10,fabric||'#abbd9a','#91a484');
  }else plank(3.1,0,1.75,.05,1.54*wide,.10,fabric||'#abbd9a','#91a484');
}
function towerLabDialog(){
  const panel=habitatEditor('キャットタワー試作');
  const note=document.createElement('p');note.textContent='持ち物・ショップでキャットタワーを設置してから試します。';
  panel.form.append(note);
  const speed=habitatSelect(panel.form,'再生速度',['通常','1/2倍','1/4倍','一時停止'],[1,.5,.25,0].indexOf(towerLab.speed));
  speed.onchange=()=>{towerLab.speed=[1,.5,.25,0][Number(speed.value)];};
  for(const [name,run] of [
    ['タワーの表示を切り替える',()=>{const box=$('roomTower');box.checked=!box.checked;box.dispatchEvent(new Event('change'));draw();}],
    ['最上段に静止配置',()=>{
      if(!roomOptions.tower||towerBusy())return;
      [posX,posZ]=towerLabPoint(2);towerLab.level=2;towerY=TowerLab.decks[2][1];
      yaw=targetYaw=towerLabHeading(false);setPose('sit');towerSet('towerWatch','最上段の接地を試す',60);draw();
    }],
    ['床から飛び乗る',()=>{towerLabRequest(true);panel.dialog.close();}],
    ['床へ飛び降りる',()=>{towerLabDescend();panel.dialog.close();}],
    ['コマ送り',()=>{towerLab.speed=0;speed.value='3';towerLab.step=true;simStep79(1/30);draw();drawRig();}],
    ['骨格と経路の表示を切り替える',()=>{$('rigShow').checked=!$('rigShow').checked;drawRig();}],
  ]){
    const b=document.createElement('button');b.type='button';b.textContent=name;b.onclick=run;panel.form.append(b);
  }
  panel.open();
}
