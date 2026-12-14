/* Additional room furniture. The original fixtures keep their save slots. */
const Furniture = (() => {
  const limits = {food:3,water:3,litter:3,rest:4,shelter:3,tunnel:3,tower:2,scratch:3,toy:6,
    heater:2,fan:2,cooler:2,warm:3,cool:3,meter:2,plant:4,windowPlant:4,decor:6,floor:20,flat:12};
  const decor = {
    palm:{n:'アレカヤシ風',rx:.44,rz:.41,c:'#b98a68',group:'plant'},
    leaf:{n:'ペペロミア風',rx:.31,rz:.29,c:'#93a7a0',group:'plant'},
    windowPlant:{n:'窓辺の鉢植え',rx:.24,rz:.17,c:'#bc9265',region:'window'},
    hanging:{n:'吊り下げオリヅルラン風',rx:.35,rz:.22,c:'#b59e79',region:'high'},
    lamp:{n:'フロアライト',rx:.30,rz:.29,c:'#c9a377'},
    shelf:{n:'本棚',rx:.62,rz:.27,c:'#ac876a'},
    mat:{n:'小さな敷物',rx:1.13,rz:.60,c:'#b5baa2',region:'flat'},
    picture:{n:'壁掛け絵画',rx:.40,rz:.19,c:'#ab8b70',region:'wall'},
    clock:{n:'壁掛け時計',rx:.24,rz:.19,c:'#b89d7a',region:'wall'},
    ornament:{n:'季節の壁飾り',rx:.33,rz:.19,c:'#ba8780',region:'wall'},
  };
  const groups = {生活:['food','water','litter'],休息:['rest','shelter','tower'],
    遊び:['tunnel','scratch','toy'],温度調整:['heater','fan','cooler','warm','cool','meter'],
    装飾:Object.keys(decor)};
  function group(kind){return decor[kind]?.group || (kind==='windowPlant'?kind:decor[kind]?'decor':kind);}
  function flat(kind){return Boolean(decor[kind]?.region);}
  function clean(raw) {
    if(!Array.isArray(raw)) return [];
    const ids=new Set(), slots={};
    return raw.slice(0,64).filter(item=>{
      if(!item || !/^f-[a-z0-9-]{1,70}$/.test(item.id) || ids.has(item.id) ||
        !Object.values(groups).some(kinds=>kinds.includes(item.kind)) ||
        !Array.isArray(item.p)||item.p.length!==2||!item.p.every(v=>Number.isFinite(v)&&Math.abs(v)<=30)) return false;
      const key=group(item.kind);
      if((slots[key]||0)>=limits[key])return false;
      ids.add(item.id);slots[key]=(slots[key]||0)+1;
      return true;
    }).map(item=>({id:item.id,kind:item.kind,p:item.p.slice(),stored:item.stored===true,
      variant:Number.isInteger(item.variant)?Math.max(0,Math.min(2,item.variant)):0,
      ...(item.kind==='litter'?{clean:Number.isFinite(item.clean)?Math.max(0,Math.min(100,item.clean)):100}:{} )}));
  }
  return {limits,decor,groups,group,flat,clean};
})();
if(typeof module!=='undefined')module.exports=Furniture;

let furnitureItems=[], furnitureByType={}, furnitureBlocks=[], furnitureMesh=null;
let furnitureContext=null, furnitureMain=null;
const furnitureActionKind={eat:'food',foodAsk:'food',drink:'water',bedSleep:'rest',scratch:'scratch',
  toyPlay:'toy',litterUse:'litter',tunnelVisit:'tunnel',towerPrep:'tower'};
function furnitureReservation(id){
  if(id==='main'){
    if(furnitureMain?.kind==='tower'&&(towerBusy()||lifeAction==='move'&&lifeNext==='towerPrep'))return furnitureMain;
    if(furnitureMain?.kind==='tunnel'&&tunnel.main&&(shelterBusy()||lifeNext==='shelterInspect'))return furnitureMain;
    const act=lifeAction==='move'?lifeNext:lifeAction;
    const kind=act==='rest'?'rest':furnitureActionKind[act];
    return furnitureMain?.kind===kind?furnitureMain:null;
  }
  const cat=companions.find(a=>a.id===id);
  if(!cat?.furniture)return null;
  const act=cat.action==='move'?cat.next:cat.action;
  if(act==='tunnelVisit'&&cat.furniture.kind==='shelter')return cat.furniture;
  return cat.furniture.kind===(furnitureActionKind[act]||(litterActions.includes(act)?'litter':null))?cat.furniture:null;
}
function furnitureCandidates(kind,id,x,z){
  return furnitureList(kind).filter(item=>!['main',...companions.map(a=>a.id)].some(other=>other!==id&&furnitureReservation(other)===item))
    .sort((a,b)=>Math.hypot(a.p[0]-x,a.p[1]-z)-Math.hypot(b.p[0]-x,b.p[1]-z));
}
function furnitureEnter(item){
  if(!item||furnitureContext?.item===item)return ()=>{};
  if(furnitureContext){
    const outer=furnitureContext;
    outer.suspend();
    const leave=furnitureEnter(item);
    return ()=>{leave();outer.resume();};
  }
  const previous=furnitureContext, kind=item.kind;
  const p=item.p, obstacles=[];
  let apply=()=>{};
  let restore=()=>{};
  if(['food','water','rest','scratch','toy'].includes(kind)){
    const old=stations[kind],key=kind==='rest'?'bed':kind,was=roomOptions[key];
    apply=()=>{stations[kind]=p;if(Object.hasOwn(roomOptions,key))roomOptions[key]=true;};
    restore=()=>{stations[kind]=old;if(Object.hasOwn(roomOptions,key))roomOptions[key]=was;};
    if(kind==='food'||kind==='water')obstacles.push([...old,BOWL_R+.52*catScale]);
    if(kind==='scratch'&&roomOptions.scratch)obstacles.push([...old,.32*SCRATCH_X+.55*catScale]);
    if(kind==='toy'&&roomOptions.toy)obstacles.push([...old,toyCoreRadius()+.55*catScale]);
  }else if(kind==='tunnel'||kind==='shelter'||kind==='tower'){
    const fixture=kind==='tower'?tower:tunnel;
    const old=[fixture.x,fixture.z];
    if(kind!=='tower')obstacles.push(...tunnelObstacle());
    else if(roomOptions.tower)obstacles.push(...TowerLab.blockers(...old,.38*catScale));
    const key=kind==='shelter'?'tunnel':kind,was=roomOptions[key],angle=tunnel.angle;
    apply=()=>{[fixture.x,fixture.z]=p;roomOptions[key]=true;if(kind==='shelter')tunnel.angle=0;};
    restore=()=>{[fixture.x,fixture.z]=old;roomOptions[key]=was;tunnel.angle=angle;};
  }else if(kind==='litter'){
    const original=litter;
    const tray=item.tray??={...litter,x:p[0],z:p[1],clean:item.clean??100,waste:[]};
    obstacles.push([original.x,original.z,original.obstacle]);
    apply=()=>{litter=tray;};
    restore=()=>{item.clean=tray.clean;litter=original;};
  }
  const frame={item,obstacles,
    suspend(){restore();furnitureContext=previous;},
    resume(){apply();furnitureContext=frame;}};
  frame.resume();
  return frame.suspend;
}
function furnitureWith(item,run){
  const leave=furnitureEnter(item);
  try{return run();}finally{leave();}
}
function furnitureWithoutContext(run){
  const frame=furnitureContext;
  if(!frame)return run();
  frame.suspend();
  try{return run();}finally{frame.resume();}
}
function furnitureCompanionRoute(cat,action,route){
  if(furnitureContext)return furnitureWithoutContext(()=>furnitureCompanionRoute(cat,action,route));
  const kind=furnitureActionKind[action];
  if(!kind||!['food','water','rest','scratch','toy','litter'].includes(kind))return route(null);
  const original=kind==='rest'?roomOptions.bed:kind==='toy'||kind==='scratch'?roomOptions[kind]:true;
  const free=kind==='rest'?!sharedBedOwner():['toy','scratch','litter'].includes(kind)?auxAvailable(kind,cat.id):sharedAvailable(action==='drink'?'drink':'eat',cat.id);
  const primary=original&&free?(kind==='litter'?[litter.x,litter.z]:stations[kind]):null;
  const candidates=furnitureCandidates(kind,cat.id,cat.x,cat.z);
  const distanceTo=p=>Math.hypot(p[0]-cat.x,p[1]-cat.z);
  if(primary){
    const i=candidates.findIndex(item=>distanceTo(item.p)>=distanceTo(primary));
    candidates.splice(i===-1?candidates.length:i,0,null);
  }
  for(const item of candidates){
    if(furnitureWith(item,()=>route(item))){
      cat.furniture=item;return true;
    }
  }
  return false;
}
function furnitureTowerRequest(nap){
  if(furnitureContext)return furnitureWithoutContext(()=>furnitureTowerRequest(nap));
  if(towerBusy())return false;
  const candidates=furnitureCandidates('tower','main',posX,posZ);
  if(roomOptions.tower)candidates.push(null);
  candidates.sort((a,b)=>distance(a?.p||[tower.x,tower.z],[posX,posZ])-distance(b?.p||[tower.x,tower.z],[posX,posZ]));
  for(const item of candidates){
    if(furnitureWith(item,()=>towerLabRequestPrimary(nap))){
      furnitureMain=item;return true;
    }
  }
  return false;
}
function furnitureMainRoute(dest,next,reason,style,keepQueue){
  const kind=next==='rest'?'rest':furnitureActionKind[next];
  const candidates=furnitureCandidates(kind,'main',posX,posZ);
  if(!candidates.length)return goLifePrimary(dest,next,reason,style,keepQueue);
  const canUsePrimary=next==='rest'?!sharedBedOwner():
    next==='scratch'?auxAvailable(kind,'main'):sharedAvailable(next,'main');
  if(canUsePrimary)candidates.push(null);
  const origin=[posX,posZ];
  candidates.sort((a,b)=>distance(a?.p||stations[kind],origin)-distance(b?.p||stations[kind],origin));
  for(const item of candidates){
    const point=item&&next==='rest'?item.p:
      item&&next==='scratch'?[item.p[0]-scratchDistance(),item.p[1]]:dest;
    furnitureWith(item,()=>goLifePrimary(point,next,reason,style,keepQueue));
    if(lifeAction==='move'&&lifeNext===next){furnitureMain=item;return;}
  }
  furnitureMain=null;
  if(!candidates.includes(null))goLifePrimary(dest,next,reason,style,keepQueue);
}
function furnitureCleanTrays(){
  for(const item of furnitureItems){
    if(item.kind!=='litter')continue;
    item.clean=100;
    if(item.tray){item.tray.clean=100;item.tray.waste=[];}
  }
  furnitureMesh=null;
}
function furnitureSave(){
  return Furniture.clean(furnitureItems.map(item=>item.tray?{...item,clean:item.tray.clean}:item));
}
function furnitureDef(kind){return Furniture.decor[kind]||layoutDefs[kind];}
function furnitureList(kind){return furnitureByType[kind]||[];}
function furnitureInstall(items){
  furnitureItems=items.map(item=>furnitureItems.find(current=>current.id===item.id&&
    current.kind===item.kind&&current.stored===item.stored&&current.variant===item.variant&&
    current.p[0]===item.p[0]&&current.p[1]===item.p[1])||item);
  furnitureByType={};
  furnitureBlocks=[];
  for(const item of furnitureItems){
    if(item.stored)continue;
    (furnitureByType[item.kind]??=[]).push(item);
    const {rx,rz}=furnitureDef(item.kind);
    if(Furniture.flat(item.kind)||item.kind==='rest'||Habitat.devices[item.kind]?.mat)continue;
    const [x,z]=item.p;
    if(item.kind==='tunnel'){
      for(const u of [-1.18,0,1.18])furnitureBlocks.push([x+Math.cos(tunnel.angle)*u,z-Math.sin(tunnel.angle)*u,tunnelRadius+.32,item]);
    }else if(item.kind==='tower'){
      for(const obstacle of TowerLab.blockers(x,z,.38))furnitureBlocks.push([...obstacle,item]);
    }else{
      const r=item.kind==='litter'?litter.obstacle:Math.hypot(rx,rz)+.38;
      furnitureBlocks.push([x,z,r,item]);
    }
  }
  furnitureMesh=null;
  roomKey='';
}
function furnitureBlockers(){
  return furnitureContext?furnitureBlocks.filter(block=>block[3]!==furnitureContext.item).concat(furnitureContext.obstacles):furnitureBlocks;
}
function furniturePrimaryCount(kind,draft){
  return Object.hasOwn(layoutDefs,kind)&&layoutActive(kind,draft)?1:0;
}
function furnitureLimit(item,draft){
  const active=draft.items.filter(other=>other!==item&&!other.stored);
  const key=Furniture.group(item.kind);
  const count=active.filter(other=>Furniture.group(other.kind)===key).length+furniturePrimaryCount(item.kind,draft);
  if(count>=Furniture.limits[key])return furnitureDef(item.kind).n+'の設置上限です。';
  const flat=Furniture.flat(item.kind);
  const primary=Object.keys(layoutDefs).filter(k=>k!=='rug'&&layoutActive(k,draft)).length;
  if(active.filter(other=>Furniture.flat(other.kind)===flat).length+(flat?1:primary)>=Furniture.limits[flat?'flat':'floor'])
    return flat?'背景・床面装飾は合計12個までです。':'床置き家具は合計20個までです。';
  return '';
}
function furnitureRegion(item,p){
  const def=furnitureDef(item.kind), region=def.region;
  if(region==='window')return [clamp(p[0],-2.02,1.45),ROOM_FLOOR.zmin+.34];
  if(region==='high'||region==='wall')return [clamp(p[0],ROOM_FLOOR.xmin+def.rx,ROOM_FLOOR.xmax-def.rx),ROOM_FLOOR.zmin+(region==='high'?.86:.12)];
  return p;
}
function furnitureExtent(kind){
  const {rx,rz}=furnitureDef(kind);
  if(kind==='tower')return TowerLab.extent(rx,rz);
  if(kind!=='tunnel')return [rx,rz];
  return [Math.abs(Math.cos(tunnel.angle))*rx+Math.abs(Math.sin(tunnel.angle))*rz,
    Math.abs(Math.sin(tunnel.angle))*rx+Math.abs(Math.cos(tunnel.angle))*rz];
}
function furniturePlacementError(item,draft){
  const {kind,p}=item, def=furnitureDef(kind);
  const [rx,rz]=furnitureExtent(kind);
  const region=def.region;
  const [x,z]=p;
  const bounds=region?ROOM_FLOOR:ROOM_LAYOUT;
  if(x-rx<bounds.xmin||x+rx>bounds.xmax||(!region||region==='flat')&&(z-rz<bounds.zmin||z+rz>bounds.zmax))
    return def.n+'が部屋の外に出ています。';
  if(region&&region!=='flat'&&distance(p,furnitureRegion(item,p))>.02)return def.n+'は専用の場所に置いてください。';
  if(region==='wall'&&x+rx>-2.38&&x-rx<1.9)return '窓の横の壁に置いてください。';
  function overlap(other,q){
    const otherRegion=furnitureDef(other).region;
    if(region==='flat'||other==='rug'||otherRegion==='flat'||region!==otherRegion)return false;
    const [a,b]=furnitureExtent(other);
    return Math.abs(x-q[0])<rx+a+.12&&Math.abs(z-q[1])<rz+b+.12;
  }
  for(const other of draft.items){
    if(other!==item&&!other.stored&&overlap(other.kind,other.p))return def.n+'と'+furnitureDef(other.kind).n+'が重なっています。';
  }
  for(const kind of Object.keys(layoutDefs)){
    if(layoutActive(kind,draft)&&overlap(kind,draft[kind]))return def.n+'と'+layoutDefs[kind].n+'が重なっています。';
  }
  return '';
}
function furnitureFind(item,draft){
  const points=[];
  for(let z=ROOM_LAYOUT.zmin+.4;z<ROOM_LAYOUT.zmax;z+=.65){
    for(let x=ROOM_LAYOUT.xmin+.4;x<ROOM_LAYOUT.xmax;x+=.65)points.push(furnitureRegion(item,[x,z]));
    if(furnitureDef(item.kind).region&&furnitureDef(item.kind).region!=='flat')break;
  }
  points.sort((a,b)=>distance(a,item.p)-distance(b,item.p));
  return points.find(p=>!furniturePlacementError({...item,p}, {...draft,items:draft.items.filter(v=>v!==item)}));
}
function furnitureCommit(draft, originalCommit){
  if(!draft.items)return originalCommit(draft);
  const before=furnitureItems;
  const changed=JSON.stringify(furnitureSave())!==JSON.stringify(draft.items);
  if(changed&&draft.items.filter(item=>!item.stored).some(item=>furnitureLimit(item,draft)))return '家具の設置上限を超えています。';
  for(const item of draft.items){
    if(item.stored)continue;
    const error=furniturePlacementError(item,draft);
    if(error)return error;
  }
  if(!changed)return originalCommit(draft);
  if(['main',...companions.map(a=>a.id)].some(id=>{
    const current=furnitureReservation(id);
    if(!current)return false;
    const next=draft.items.find(item=>item.id===current.id);
    return !next||next.stored||distance(current.p,next.p)>.001;
  }))return '猫がこの家具を使い終わってから変更してください。';
  const previous=layoutRead();
  furnitureInstall(draft.items);
  const cats=[...(!lifetime.departed?[[posX,posZ]]:[]),...companions.map(cat=>[cat.x,cat.z])];
  if(furnitureBlocks.some(block=>!before.some(item=>!item.stored&&item.id===block[3].id&&distance(item.p,block[3].p)<.01)
    &&cats.some(p=>distance(p,block)<block[2]))){
    furnitureInstall(before);
    return '猫が置き場所を離れてから確定してください。';
  }
  let error=layoutValidate(draft,previous);
  if(!error)error=originalCommit(draft);
  if(!error&&!saveWrite())error='配置を保存できませんでした。';
  if(error){furnitureInstall(before);layoutWrite(previous);}
  return error;
}
function furnitureInUseNow(){
  return ['main',...companions.map(a=>a.id)].some(id=>furnitureReservation(id));
}
function furnitureAccessError(origin){
  const reachable=p=>pointClear(p)&&(distance(origin,p)<.04||planRoom(origin,p).length>0);
  for(const item of furnitureItems){
    const {kind,p:[x,z]}=item;
    if(item.stored||!['food','water','litter','rest','scratch','toy','shelter','tunnel','tower'].includes(kind))continue;
    let accessible;
    if(kind==='tower')accessible=furnitureWith(item,()=>reachable(towerLabPoint(0)));
    else if(kind==='tunnel'||kind==='shelter')accessible=furnitureWith(item,()=>companionTunnelSides().every(
      side=>tunnelMouthClear(side)&&reachable(tunnelPoint(side*tunnelReach()))));
    else if(kind==='litter')accessible=[-1,1].some(side=>reachable([x+side*(litter.hx+1.2),z+litter.turnRadius]));
    else if(kind==='scratch')accessible=furnitureWith(item,()=>reachable([x-scratchDistance(),z]));
    else if(kind==='rest')accessible=reachable([x,z]);
    else{
      const radius=kind==='toy'?Math.max(.94*catScale,toyCoreRadius()+.55*catScale+.045):BOWL_R+.65*catScale;
      accessible=furnitureWith(item,()=>Array.from({length:12},(_,i)=>i*Math.PI/6).some(angle=>
        reachable([x+radius*Math.cos(angle),z+radius*Math.sin(angle)])));
    }
    if(!accessible)return furnitureDef(kind).n+'へ近づく通路を空けてください。';
  }
  return '';
}
function furnitureEditorChoices(){
  const group=$('layoutCategory'), list=$('layoutExtraKind');
  const selection=list.value;
  list.replaceChildren(new Option('家具を選ぶ',''));
  for(const kind of Furniture.groups[group.value]||[]){
    const count=layoutDraft.items.filter(item=>!item.stored&&Furniture.group(item.kind)===Furniture.group(kind)).length+furniturePrimaryCount(kind,layoutDraft);
    list.add(new Option(furnitureDef(kind).n+'（'+count+'/'+Furniture.limits[Furniture.group(kind)]+'）',kind));
  }
  if([...list.options].some(o=>o.value===selection))list.value=selection;
  $('layoutExtraAdd').disabled=!list.value;
  for(const item of layoutDraft.items){
    if(item.stored)continue;
    const button=document.createElement('button');
    button.textContent=furnitureDef(item.kind).n+'・'+(layoutDraft.items.indexOf(item)+1);
    button.dataset.key=item.id;
    button.onclick=()=>{layoutSelected=item.id;layoutRender();};
    $('layoutChoices').append(button);
  }
}
function furnitureEditorAdd(){
  const kind=$('layoutExtraKind').value;
  if(!kind||!layoutDraft)return;
  if((kind==='tower'&&!collectionOwned.has('catTower'))||(kind==='tunnel'&&!collectionOwned.has('tunnel'))){
    $('layoutMessage').textContent='持ち物・ショップで入手すると追加できます。';return;
  }
  let item=layoutDraft.items.find(item=>item.kind===kind&&item.stored);
  if(!item&&layoutDraft.items.length>=64){$('layoutMessage').textContent='家具の持ち物がいっぱいです。';return;}
  const existing=Boolean(item);
  item??={id:'f-'+crypto.getRandomValues(new Uint32Array(2)).join('-'),kind,p:[0,0],stored:false,
    variant:layoutDraft.items.filter(v=>v.kind===kind).length%3};
  const error=furnitureLimit(item,layoutDraft);
  if(error){$('layoutMessage').textContent=error;return;}
  const p=furnitureFind(item,layoutDraft);
  if(!p){$('layoutMessage').textContent='設置できる場所を空けてください。';return;}
  item.p=p;item.stored=false;
  if(!existing)layoutDraft.items.push(item);
  layoutSelected=item.id;layoutChoices();layoutRender();
  $('layoutMessage').textContent='配置図で家具を移動できます。';
}
function furnitureEditorMap(){
  for(const item of layoutDraft.items){
    if(item.stored)continue;
    const def=furnitureDef(item.kind),[x,z]=item.p;
    const g=mapEl('g',{'data-key':item.id,style:'cursor:grab'});
    const [rx,rz]=item.kind==='tower'?[def.rx,def.rz]:furnitureExtent(item.kind);
    mapEl('rect',{...(item.kind==='tower'?{transform:'rotate('+(-TowerLab.rotation*180/Math.PI)+' '+x+' '+z+')'}:{}),x:x-rx,y:z-rz,width:rx*2,height:rz*2,rx:.10,fill:def.c,
      stroke:layoutSelected===item.id?'#416354':'#fffaeb','stroke-width':.075},g);
    mapEl('text',{x,y:z+.10,'font-size':.28,'text-anchor':'middle',fill:'#263d30','pointer-events':'none'},g).textContent=def.n;
  }
}
function furnitureExtraMesh({box,ell,quad,bowl}, item){
  const [x,z]=item.p, kind=item.kind, def=furnitureDef(kind),{rx,rz}=def;
  if(Habitat.devices[kind])return habitatDeviceMesh({box,ell},kind,[x,z]);
  if(kind==='tower')return towerLabMesh(quad,x,z);
  if(kind==='tunnel')return playTunnelMesh(quad,x,z);
  if(kind==='scratch')return playScratchMesh(quad,x,z,collectionEquipped.scratch);
  if(kind==='food'||kind==='water')return bowl(x,z,kind==='water',foodStock>0?1:0);
  if(kind==='rest'){
    if(collectionEquipped.bed==='bedPlatform')return playPlatformMesh(quad,x,z);
    ell(x,.16,z,rx,.26,rz,collectionColor('bed'),16,5);
  }else if(kind==='shelter'){
    for(let i=0;i<12;i++){
      const a=i*Math.PI/12,b=(i+1)*Math.PI/12;
      const p=(angle,d)=>[x+d,1.06+1.01*Math.sin(angle),z+rz*Math.cos(angle)];
      quad(p(a,-rx),p(b,-rx),p(b,rx),p(a,rx),i%4===0?'#c9b7a0':'#ba917e');
    }
    box(x-rx,0,z-rz,x+rx,.15,z+rz,'#bf9d80');
    for(const side of [-1,1])box(x-rx,0,z+side*rz-.05,x+rx,1.08,z+side*rz+.05,'#bc9583');
  }else if(kind==='litter'){
    box(x-rx,0,z-rz,x+rx,.09,z+rz,'#a6b7af');
    box(x-rx+.06,.09,z-rz+.07,x+rx-.06,.10,z+rz-.07,'#dfcda7');
    for(const side of [-1,1])box(x-rx,.09,z+side*rz-.055,x+rx,.24,z+side*rz+.055,'#a6b7af');
    for(const w of item.tray?.waste||[])ell(w.x,.105,w.z,.15,.044,.11,w.covered?'#c9b997':'#9d856d',8,3);
  }else if(kind==='toy'){
    ell(x,.23,z,.22,.22,.22,['#bf8e85','#91a9b0','#bda668'][item.variant],12,6);
  }else if(kind==='mat'){
    box(x-rx,-.015,z-rz,x+rx,-.006,z+rz,['#bcc3a2','#cfa8a1','#a2b5bc'][item.variant]);
    for(const side of [-1,1])box(x-rx+.06,-.006,z+side*(rz-.09)-.02,x+rx-.06,-.003,z+side*(rz-.09)+.02,'#e7ddc9');
  }else if(kind==='lamp'){
    ell(x,.05,z,rx,.05,rz,'#786e58',10,3);
    box(x-.032,.06,z-.032,x+.032,1.88,z+.032,'#a88b5b');
    ell(x,1.88,z,.28,.22,.28,'#ede0b6',12,4);
  }else if(kind==='shelf'){
    box(x-rx,0,z-rz,x+rx,1.7,z-rz+.07,def.c);
    for(const offset of [-rx,rx-.06])box(x+offset,0,z-rz,x+offset+.06,1.71,z+rz,def.c);
    for(const y of [.10,.61,1.12,1.65])box(x-rx,y,z-rz,x+rx,y+.055,z+rz,def.c);
    for(const y of [.16,.67,1.18])for(let i=0;i<7;i++){
      const u=x-.49+i*.13;
      box(u,y,z-.15,u+.10,y+.27+(i%3)*.04,z+.16,['#b47364','#7f9582','#d2ae76'][i%3]);
    }
  }else if(kind==='picture'||kind==='clock'||kind==='ornament'){
    const y=kind==='ornament'?2.25:1.95;
    if(kind==='clock'){
      ell(x,y,z,rx,rx,.06,'#937e66',12,5);
      ell(x,y,z+.04,rx*.86,rx*.86,.025,'#f1e5c9',12,5);
      box(x-.018,y,z+.063,x+.018,y+.14,z+.072,'#6e6455');
      box(x,y-.014,z+.063,x+.10,y+.014,z+.072,'#6e6455');
    }else{
      box(x-rx,y-.33,z-.025,x+rx,y+.33,z+.025,def.c);
      box(x-rx+.045,y-.28,z+.025,x+rx-.045,y+.28,z+.04,'#efe1cc');
      for(let i=0;i<3;i++)ell(x+(i-1)*.15,y+(i%2)*.09,z+.05,.11,.11,.018,
        (kind==='picture'?['#acc2a0','#dbb281','#9ab4b8']:[['#d7a4b3','#96b592','#bbb77d','#a2b7cb'][habitatNow.season],'#c2a873','#a57d72'])[i],8,4);
    }
  }else{
    const palm=kind==='palm', hanging=kind==='hanging', window=kind==='windowPlant';
    const y=hanging?2.69:window?.96:0;
    const pot=palm?.26:window?.15:.20, height=palm?.43:.29;
    const color=[def.c,'#b87964','#8fa7a2'][item.variant];
    if(window)box(x-.27,y-.07,z-.19,x+.27,y,z+.18,'#c8ac84');
    if(hanging)box(x-.013,y+.24,z-.013,x+.013,3.49,z+.013,'#8e7860');
    ell(x,y+height*.5,z,pot,height*.60,pot*.85,color,10,4);
    ell(x,y+height*.92,z,pot*.9,.038,pot*.75,'#6d5941',10,3);
    for(let i=0;i<7;i++){
      const a=i*2.399, dx=Math.cos(a), dz=Math.sin(a), r=palm?.62:.27;
      const lift=hanging?-.31-i%3*.06:palm?.60+(i%3)*.23:.13+(i%3)*.10;
      const base=[x,y+height,z], bend=[x+dx*r*.52,y+height+lift*.9,z+dz*r*.52],
        end=[x+dx*r,y+height+lift,z+dz*r];
      if(!palm&&!hanging){
        ell(end[0],end[1],end[2],.14,.045,.11,i%2?'#7b9e68':'#568357',8,3,a);
      }
      const width=palm?.082:.05;
      quad(base,[bend[0]-dz*width,bend[1]+.025,bend[2]+dx*width],end,
        [bend[0]+dz*width,bend[1],bend[2]-dx*width],i%2?'#86a770':'#5c8a59');
    }
  }
}
