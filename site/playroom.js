/* Lightweight extensions of the existing face, toy, bed and shelter systems. */
const playFacePreview={id:null,type:'normal',value:0};
let playTool='',playLastLure=-100,playPointer=null;
const tunnel={x:4.5,z:8,angle:-.59,main:false,side:1,exit:1,hidden:false,waiting:false};
const tunnelLength=1.90,tunnelRadius=.87,tunnelInnerRadius=.78;
const tunnelShoulder=1.10,tunnelInnerRise=1.10;

const tunnelPaths=new WeakMap();
let tunnelCollisionKey='',tunnelCollision=[];
function tunnelPath(){
  const design=routeFurnitureDesign('tunnel');
  if(!design?.path)return null;
  if(tunnelPaths.has(design))return tunnelPaths.get(design);
  const segments=[];
  let length=0;
  for(let i=1;i<design.path.length;i++){
    const [x,z]=design.path[i-1], [endX,endZ]=design.path[i], size=Math.hypot(endX-x,endZ-z);
    segments.push({x,z,dx:(endX-x)/size,dz:(endZ-z)/size,size,start:length});
    length+=size;
  }
  const path={length,segments};
  tunnelPaths.set(design,path);
  return path;
}
function tunnelHalf(){return tunnelPath()?.length/2||tunnelLength;}
function tunnelReach(){return tunnelHalf()+1.19;}
function tunnelSegment(path,d){return path.segments.find(seg=>d<seg.start+seg.size)||path.segments.at(-1);}
function tunnelLocal(u,v,path){
  if(!path)return [u,v];
  const d=u+path.length/2, seg=tunnelSegment(path,d), delta=d-seg.start;
  const prev=tunnelSegment(path,d-.30),next=tunnelSegment(path,d+.30);
  const size=Math.hypot(prev.dx+next.dx,prev.dz+next.dz);
  return [seg.x+seg.dx*delta-(prev.dz+next.dz)*v/size, seg.z+seg.dz*delta+(prev.dx+next.dx)*v/size];
}
function tunnelPoint(u,v=0){
  const c=Math.cos(tunnel.angle),s=Math.sin(tunnel.angle);
  const [x,z]=tunnelLocal(u,v,tunnelPath());
  return [tunnel.x+c*x+s*z,tunnel.z-s*x+c*z];
}
function tunnelDesignExtent(){
  const path=tunnelPath();
  const points=path ? routeFurnitureDesign('tunnel').path : [[-tunnelLength,0],[tunnelLength,0]];
  const c=Math.cos(tunnel.angle),s=Math.sin(tunnel.angle);
  return [Math.max(...points.map(([x,z])=>Math.abs(c*x+s*z)))+tunnelRadius,
    Math.max(...points.map(([x,z])=>Math.abs(-s*x+c*z)))+tunnelRadius];
}
function tunnelObstacle(){
  if(!roomOptions.tunnel)return [];
  const design=routeFurnitureDesign('tunnel');
  const key=tunnel.x+'|'+tunnel.z+'|'+tunnel.angle+'|'+design?.id;
  if(key!==tunnelCollisionKey){
    tunnelCollisionKey=key;
    const half=tunnelHalf(), end=half-.72, count=Math.max(2,Math.ceil(2*end/1.18));
    tunnelCollision=Array.from({length:count+1},(_,i)=>[...tunnelPoint(-end+2*end*i/count),tunnelRadius+.32]);
  }
  return tunnelCollision;
}
function tunnelOtherObstacles(){
  const own=tunnelObstacle();
  return blockers().filter(obstacle=>!own.includes(obstacle));
}
function tunnelReserved(){
  return (tunnel.main&&(shelterBusy()||lifeNext==='shelterInspect')&&(furnitureMain?.kind==='tunnel'?furnitureMain:null)===(furnitureContext?.item??null))||
    companions.some(a=>(a.next==='tunnelVisit'||a.action==='tunnelVisit')&&furnitureReservation(a.id)===(furnitureContext?.item??null));
}
function tunnelMouthClear(side){
  const end=tunnelPoint(side*tunnelReach());
  return pointClear(end)&&clearWith(end,tunnelPoint(side*(tunnelHalf()-.35)),tunnelOtherObstacles());
}
function companionTunnelRequest(cat){
  const candidates=furnitureCandidates('tunnel',cat.id,cat.x,cat.z);
  if(roomOptions.tunnel)candidates.push(null);
  for(const item of candidates){
    if(furnitureWith(item,()=>companionTunnelRoute(cat))){cat.furniture=item;return true;}
  }
  return false;
}
function companionFurnitureShelter(cat){
  for(const item of furnitureCandidates('shelter',cat.id,cat.x,cat.z)){
    if(furnitureWith(item,()=>companionTunnelRoute(cat))){cat.furniture=item;return true;}
  }
  return false;
}
function companionTunnelSides(){return furnitureContext?.item.kind==='shelter'?[1]:[-1,1];}
function companionTunnelRoute(cat){
  if(!roomOptions.tunnel||tunnelReserved())return false;
  return multiWith(cat,()=>{
    const entries=companionTunnelSides().filter(tunnelMouthClear).map(side=>({p:tunnelPoint(side*tunnelReach()),h:tunnelHeading(side)}));
    return entries.length>0&&multiRoute(cat,'tunnelVisit',entries);
  });
}
function companionTunnelStep(cat,dt){
  const visit=cat.tunnelVisit;
  if(!visit)return;
  if(visit.phase==='wait'){
    visit.hidden=true;
    if(cat.elapsed<visit.until)return;
    const valid=multiWith(cat,()=>companionTunnelSides().filter(tunnelMouthClear));
    if(!valid.length){visit.until=cat.elapsed+.4;return;}
    if(!valid.includes(visit.exit))visit.exit=valid[0];
    visit.phase='exit';cat.yaw=tunnelHeading(-visit.exit);
  }
  const target=visit.phase==='enter'?0:visit.exit*tunnelReach();
  const delta=target-visit.u;
  const step=Math.min(Math.abs(delta),dt*.82*multiScale(cat));
  visit.u+=Math.sign(delta)*step;
  [cat.x,cat.z]=tunnelPoint(visit.u);
  cat.phase+=step/(.46*multiScale(cat))*Math.PI*2;cat.walk=1;
  visit.hidden=Math.abs(visit.u)<tunnelHalf()-.65;
  if(Math.abs(delta)-step>1e-6)return;
  if(visit.phase==='enter'){
    visit.phase='wait';visit.until=cat.elapsed+(furnitureContext?.item.kind==='shelter'?8+Math.random()*8:.4+Math.random()*1.8);
    return;
  }
  cat.tunnelVisit=null;multiSet(cat,'watch',3);
}
function companionTunnelEnter(cat){
  const side=furnitureContext?.item.kind==='shelter'||distance([cat.x,cat.z],tunnelPoint(tunnelReach()))<distance([cat.x,cat.z],tunnelPoint(-tunnelReach()))?1:-1;
  if(!multiWith(cat,()=>tunnelMouthClear(side))){multiSet(cat,'watch',3);return;}
  cat.tunnelVisit={u:side*tunnelReach(),exit:furnitureContext?.item.kind==='shelter'||Math.random()<.25?side:-side,phase:'enter',hidden:false};
  multiSet(cat,'tunnelVisit',Infinity);cat.yaw=tunnelHeading(side);
}
const playMix=(a,b,t)=>a+(b-a)*t;

function playFaceAmount(id){
  if(playFacePreview.id===id)return playFacePreview.type==='anger'?playFacePreview.value:0;
  const state=contact73.get(id);
  const load=state?Math.max(0,state.load-Math.max(0,Date.now()-state.wall)*.00013):0;
  return Math.max(careGestureWeight(id)*.8,clamp((load-1.6)/7.2,0,1));
}
function playLidTop(x,amount){
  return 1.405-amount*(.035+.60*Math.max(0,.22-Math.abs(x)));
}
function playFaceDialog(){
  const panel=habitatEditor('表情を確認');
  const rows=catSocialRows();
  const choose=habitatSelect(panel.form,'猫',rows.map(r=>careRow(r.id)?.name??r.id));
  const expression=habitatSelect(panel.form,'表情',['通常','軽い不快','強い不快','怒り','警戒','眠気']);
  const strength=document.createElement('input');
  strength.type='range';strength.min='0';strength.max='100';strength.value='100';
  habitatField(panel.form,'強さ',strength);
  const clear=()=>{playFacePreview.id=null;draw();};
  const update=()=>{
    const mode=Number(expression.value);
    playFacePreview.id=rows[Number(choose.value)]?.id??null;
    playFacePreview.type=mode===4?'alert':mode===5?'sleep':mode?'anger':'normal';
    playFacePreview.value=[0,.24,.58,1,.8,.85][mode]*Number(strength.value)/100;
    draw();
  };
  choose.onchange=expression.onchange=strength.oninput=update;
  panel.dialog.addEventListener('close',clear,{once:true});
  panel.open();
}
function playBlink(id,base){
  return playFacePreview.id===id&&playFacePreview.type==='sleep'?Math.max(base,playFacePreview.value):base;
}
function playAlert(id){
  return playFacePreview.id===id&&playFacePreview.type==='alert'?playFacePreview.value:0;
}
function playToolStop(){
  toyDrag=false;playPointer=null;
  if(!playTool)return;
  playTool='';
  $('touchMode').value='touch';
  $('playToolStatus').hidden=true;
  $('playLine').setAttribute('d','');
}
function playKickPulse(t){
  return 1-.92*(smooth(2.12,2.26,t)-smooth(2.57,2.74,t));
}
function playToolStart(mode){
  careSelectTool('');playToolStop();
  if(!collectionEquip(mode)&&!collectionPlaced(mode))return false;
  playTool=mode;
  if(mode==='feather')$('touchMode').value='feather';
  $('playToolLabel').textContent=mode==='feather'?'床をなぞって猫じゃらしを動かす':'ボールをなぞって転がす';
  $('playToolStatus').hidden=false;
  return true;
}
function playReleasePointer(e){
  if(playPointer!==e.pointerId)return;
  const active=toyDrag;
  playPointer=null;toyDrag=false;
  if(active)playFeatherRelease(e.type!=='pointerup');
}
function playCordDraw(e){
  if(playTool!=='feather')return;
  const [x,y]=pointerXY(e),[tx,ty]=projectWorld([stations.toy[0],.10,stations.toy[1]]);
  const svg=$('playString');
  svg.setAttribute('viewBox','0 0 '+canvas.clientWidth+' '+canvas.clientHeight);
  $('playLine').setAttribute('d','M'+(x+25)+' '+(y-31)+' Q'+(tx+22)+' '+(ty-9)+' '+tx+' '+ty);
}
function playFeatherRelease(cancelled){
  $('playLine').setAttribute('d','');
  if(cancelled||time-playLastLure<1.7||!playReady72(needs,health)||!auxAvailable('toy','main'))return;
  playLastLure=time;trustPlayStart();
  const interest=toyInterestFactor()*careChoice(catMainId(),personality,'toy')*habitatFeel(posX,posZ,ageMonths).activity;
  if(Math.random()<clamp(interest*.88,.12,.88))lifeIntent='play';
}
function playDollMesh(x,z,box,ell){
  const dx=Math.sin(toyAngle)*.16,dz=Math.cos(toyAngle)*.16;
  ell(x,.079,z,.086,.075,.22,'#c48468',12,5,toyAngle);
  ell(x+dx,.085,z+dz,.078,.069,.082,'#e5b98e',10,5,toyAngle);
  ell(x-dx,.065,z-dz,.06,.055,.064,'#9f6e67',10,4,toyAngle);
  box(x-.022,.127,z-.038,x+.022,.133,z+.038,'#f1d1ad');
}
function tunnelHeading(side){
  const path=tunnelPath(),seg=path&&(side>0?path.segments.at(-1):path.segments[0]);
  return -side*Math.PI/2+tunnel.angle+(seg?Math.atan2(-seg.dz,seg.dx):0);
}
function tunnelRequest(){
  if(shelterBusy()||towerBusy()||litterBusy())return false;
  const candidates=furnitureCandidates('tunnel','main',posX,posZ);
  if(roomOptions.tunnel)candidates.push(null);
  candidates.sort((a,b)=>distance(a?.p||[tunnel.x,tunnel.z],[posX,posZ])-distance(b?.p||[tunnel.x,tunnel.z],[posX,posZ]));
  for(const item of candidates){
    if(furnitureWith(item,tunnelRequestPrimary)){furnitureMain=item;return true;}
  }
  return false;
}
function tunnelRequestPrimary(){
  if(!roomOptions.tunnel||tunnelReserved()||shelterBusy()||towerBusy()||litterBusy())return false;
  const options=[-1,1].filter(tunnelMouthClear).map(side=>({side,p:tunnelPoint(side*tunnelReach())}))
    .filter(v=>pointClear(v.p)).sort((a,b)=>distance(a.p,[posX,posZ])-distance(b.p,[posX,posZ]));
  for(const {side,p} of options){
    tunnel.side=side;tunnel.main=true;
    goLife(p,'shelterInspect','トンネルの入口を調べる');
    if(lifeAction==='move'&&lifeNext==='shelterInspect')return true;
  }
  tunnelReset();return false;
}
function tunnelReset(){tunnel.main=false;tunnel.hidden=false;tunnel.waiting=false;}
function tunnelLeave(pending){
  if(pending)shelterPending=pending;
  if(lifeAction==='shelterInspect'){tunnelReset();shelterFinish();return;}
  if(lifeAction!=='shelterExit')shelterExitRequested=true;
}
function tunnelExit(){
  const safe=tunnelMouthClear;
  if(!safe(tunnel.exit)){if(safe(-tunnel.exit))tunnel.exit*=-1;else return false;}
  yaw=targetYaw=tunnelHeading(-tunnel.exit);tunnel.u=0;
  setPose('stand');
  shelterSet('shelterExit','トンネルから頭を先に出す',10);
  return true;
}
function tunnelUpdate(dt){
  if(lifeAction==='shelterInspect'){
    if(lifeElapsed<lifeDuration)return;
    if(!tunnelMouthClear(tunnel.side)){shelterFinish();return;}
    tunnel.u=tunnel.side*tunnelReach();
    yaw=targetYaw=tunnelHeading(tunnel.side);
    shelterInside=true;setPose('stand');shelterSet('shelterEnter','頭からトンネルに入る',10);return;
  }
  if(lifeAction==='shelterLook'){
    if(lifeElapsed>=lifeDuration||shelterExitRequested)tunnelExit();
    return;
  }
  const entering=lifeAction==='shelterEnter';
  if(!entering&&lifeAction!=='shelterExit')return;
  const u=tunnel.u;
  const destination=entering?0:tunnel.exit*tunnelReach();
  const remaining=Math.abs(destination-u);
  const step=Math.min(remaining,dt*(entering?.78:.84)*Math.max(.7,catScale));
  const next=u+Math.sign(destination-u)*step;
  tunnel.u=next;[posX,posZ]=tunnelPoint(next);
  travelMoved=step;travelSpeed=step/Math.max(.001,dt);mode='walk';
  tunnel.hidden=Math.abs(next)<tunnelHalf()-.65;
  if(remaining-step>.0001)return;
  if(!entering){tunnelReset();shelterFinish();return;}
  const decision=Math.random();
  tunnel.exit=decision<.25?tunnel.side:-tunnel.side;
  tunnel.waiting=decision>=.7&&!shelterExitRequested;
  shelterSet('shelterLook','トンネルの中で静かにしている',tunnel.waiting?3.2:.22);
  if(!tunnel.waiting)tunnelExit();
}
function playTunnelMesh(quad,x=tunnel.x,z=tunnel.z){
  const c=Math.cos(tunnel.angle),s=Math.sin(tunnel.angle);
  const design=routeFurnitureDesign('tunnel'), path=tunnelPath(), half=tunnelHalf();
  const at=(u,h,v)=>{const [a,b]=tunnelLocal(u,v,path);return [x+c*a+s*b,h,z-s*a+c*b];};
  const profile=Array.from({length:13},(_,i)=>i*Math.PI/12);
  const section=(u,i,inner)=>{
    const width=inner?tunnelInnerRadius:tunnelRadius;
    if(i===0)return at(u,inner?.04:0,width);
    if(i===14)return at(u,inner?.04:0,-width);
    const a=profile[i-1],rise=tunnelInnerRise+(inner?0:.09);
    return at(u,tunnelShoulder+Math.sin(a)*rise,Math.cos(a)*width);
  };
  const cuts=[-1,-.93,-.68,-.62,-.36,-.30,-.03,.03,.30,.36,.62,.68,.93,1].map(u=>u*half);
  if(path)for(const seg of path.segments.slice(1))cuts.push(seg.start-half);
  cuts.sort((a,b)=>a-b);
  for(let i=0;i<cuts.length-1;i++){
    const a=cuts[i],b=cuts[i+1],ring=i===0||i===cuts.length-2||i%2===0;
    for(let j=0;j<14;j++){
      quad(section(a,j,false),section(b,j,false),section(b,j+1,false),section(a,j+1,false),ring?'#becabb':design?.color||'#7a9d90');
      if(i===0||i===cuts.length-2){
        const u=i===0?a:b;
        quad(section(u,j,false),section(u,j+1,false),section(u,j+1,true),section(u,j,true),'#45695f');
      }
    }
  }
  for(let i=1;i<cuts.length;i++)quad(at(cuts[i-1],.04,-.42),at(cuts[i-1],.04,.42),at(cuts[i],.04,.42),at(cuts[i],.04,-.42),'#9fb3a5');
}
function playPlatformMesh(quad,x,z){
  const pt=(r,a,y)=>[x+Math.cos(a)*BED.rx*r,y,z+Math.sin(a)*BED.rz*r];
  for(let i=0;i<20;i++){
    const a=i*Math.PI/10,b=(i+1)*Math.PI/10;
    const inner=pt(.74,a,.332),next=pt(.74,b,.332);
    quad([x,.332,z],inner,next,[x,.332,z],'#b2c6aa');
    quad(inner,pt(.94,a,.074),pt(.94,b,.074),next,'#aaba9f');
    quad(pt(.94,a,.074),pt(.94,a,0),pt(.94,b,0),pt(.94,b,.074),'#9f8168');
  }
}
const scratchRamp={front:-.58,back:.60,width:.55,base:.085,slope:Math.tan(Math.PI/6)};
function playScratchPaw(scale,stroke){
  const x=scratchRamp.front+.28+stroke*.18;
  const y=scratchRamp.base+(x-scratchRamp.front)*scratchRamp.slope;
  return [y/scale,(scratchDistance(scale)+x)/scale];
}
function playScratchMesh(quad,x,z,id){
  const {front,back,width,base,slope}=scratchRamp;
  const top=id==='scratchSisal'?'#c7b48c':'#c8a478';
  const side=id==='woodScratch'?'#79634b':id==='scratchWood'?'#986d4d':'#b78e62';
  const surface=(u,v,lift=0)=>[x+u,base+(u-front)*slope+lift,z+v];
  const floor=(u,v)=>[x+u,0,z+v];
  const a=surface(front,-width),b=surface(back,-width);
  const c=surface(back,width),d=surface(front,width);
  quad(a,d,c,b,top);
  quad(floor(front,-width),a,b,floor(back,-width),side);
  quad(floor(front,width),floor(back,width),c,d,side);
  quad(floor(back,-width),b,c,floor(back,width),side);
  quad(floor(front,-width),floor(front,width),d,a,side);
  for(let i=0;i<14;i++){
    const u=front+.04+i*.077,v=u+.027;
    quad(surface(u,-width+.04,.003),surface(u,width-.04,.003),
      surface(v,width-.04,.003),surface(v,-width+.04,.003),'#a68157');
  }
}
