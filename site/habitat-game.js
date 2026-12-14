/* Adapt the shared habitat model to the existing room, cat and save systems. */
let habitatState=Habitat.sanitize();
let habitatNow=Habitat.advance(habitatState,Date.now());
let habitatOverride={};
const habitatRetry=new Map();
const habitatSolidCache=new Map();
let habitatFirstRun=false;

function habitatTick(){
  const now=Date.now();
  const natural=Habitat.advance(habitatState,now);
  const preview=Object.keys(habitatOverride).length?Habitat.climate(habitatState,now,habitatOverride):null;
  const next=preview?{...preview,room:habitatOverride.room??preview.roomTarget}:natural;
  const lightKey=env=>[env.season,env.weather,env.lamp,Math.floor(env.daylight*16),Math.floor(env.sunset*12)].join(':');
  if(lightKey(next)!==lightKey(habitatNow))roomKey='';
  habitatNow=next;
}
function habitatRestore(data,savedAt,rug){
  const before=Date.parse(savedAt),now=Date.now();
  habitatState=Habitat.sanitize(data&&typeof data==='object'?data:{epoch:Number.isFinite(before)?before:now},now,rug);
  const draft=layoutRead();
  for(const [key,item] of Object.entries(Habitat.devices)){
    const p=draft[key];
    if(!p)continue;
    p[0]=clamp(p[0],ROOM_LAYOUT.xmin+item.rx,ROOM_LAYOUT.xmax-item.rx);
    p[1]=clamp(p[1],ROOM_LAYOUT.zmin+item.rz,ROOM_LAYOUT.zmax-item.rz);
    if(!habitatPlacementClear(key,p,draft))draft[key]=habitatFindPlacement(key,draft)??p;
  }
  habitatLayoutWrite(draft);
  habitatRetry.clear();
  habitatTick();
  roomKey='';
}
function habitatLayoutWrite(draft){
  for(const key of Object.keys(Habitat.devices))habitatState.furniture[key]=draft[key]?.slice()??null;
  habitatSolidCache.clear();
}
function habitatPlacementClear(key,p,draft){
  const item=Habitat.devices[key];
  if(p[0]-item.rx<ROOM_LAYOUT.xmin||p[0]+item.rx>ROOM_LAYOUT.xmax||p[1]-item.rz<ROOM_LAYOUT.zmin||p[1]+item.rz>ROOM_LAYOUT.zmax)return false;
  if(roomOptions.tower&&distance(p,[tower.x,tower.z])<Math.hypot(item.rx,item.rz)+1.45)return false;
  return Object.entries(layoutDefs).every(([id,other])=>id===key||!layoutActive(id,draft)||item.mat&&id==='rug'||
    distance(p,draft[id])>=Math.hypot(item.rx,item.rz)+Math.hypot(other.rx,other.rz)+.12);
}
function habitatFindPlacement(key,draft){
  const home=Habitat.devices[key].home;
  if(habitatPlacementClear(key,home,draft))return home.slice();
  for(let z=7;z<=17;z++)for(let x=-6;x<=6;x++)if(habitatPlacementClear(key,[x,z],draft))return [x,z];
  return null;
}
function habitatBlockers(clearance=.43){
  if(habitatSolidCache.has(clearance))return habitatSolidCache.get(clearance);
  const blocks=[];
  for(const [key,def] of Object.entries(Habitat.devices)){
    const p=habitatState.furniture[key];
    if(p&&!def.mat)blocks.push([...p,Math.hypot(def.rx,def.rz)+clearance]);
  }
  habitatSolidCache.set(clearance,blocks);
  return blocks;
}
function habitatFeel(x,z,age,state=habitatState){
  return Habitat.feel(state,habitatNow,x,z,{age,sun:stations.sun,bed:roomOptions.bed?stations.rest:null,devices:furnitureByType});
}
function habitatNeed(n,x,z,age){
  const therm=habitatFeel(x,z,age);
  if(therm.comfort<.55)n.fun=Math.max(Math.min(n.fun,35),n.fun-(.55-therm.comfort)*.4);
  if(therm.delta>5)n.water=Math.max(Math.min(n.water,38),n.water-Math.min(.3,(therm.delta-5)*.025));
}
function habitatRest(id,x,z,age,main,current=habitatFeel(x,z,age)){
  const activity=Habitat.activity;
  if(Math.abs(current.delta)<activity.thermalDelta||time<(habitatRetry.get(id)??0))return null;
  habitatRetry.set(id,time+activity.thermalRetry);
  const cold=current.delta<0, f=habitatState.furniture;
  const candidates=[];
  for(const key of cold?['warm','heater']:['cool','fan','cooler']){
    if(Habitat.output(key,habitatNow.room)<=0)continue;
    for(const position of [f[key],...furnitureList(key).map(item=>item.p)]){
      if(!position)continue;
      if(Habitat.devices[key].mat)candidates.push(position);
      else{
        const [u,v]=position;
        candidates.push([u,v-1.7],[u,v+1.7],[u-1.7,v],[u+1.7,v]);
      }
    }
  }
  if(cold&&main&&roomOptions.bed&&(!sharedBedOwner()||sharedBedOwner()==='main'))candidates.push(stations.rest);
  if(cold&&habitatNow.sun>.3)candidates.push(stations.sun);
  if(!cold)candidates.push([-3.2,9],[3.2,9]);
  const spot=candidates.filter(pointClear).map(p=>({p,score:Math.abs(habitatFeel(...p,age).delta)+distance([x,z],p)*.035}))
    .filter(v=>v.score+.95<Math.abs(current.delta)).sort((a,b)=>a.score-b.score)[0];
  return spot?{point:spot.p,cold}:null;
}
function habitatActionWeight(action,amount){
  return Habitat.actionWeight(action,amount,habitatNow);
}
function habitatRestDuration(amount){
  return 1+.32*(1-amount);
}
function habitatPlayDuration(amount){
  return .75+.25*amount;
}
function habitatTint(){
  return Habitat.roomTint(habitatState.interior.light,habitatNow);
}
function habitatFurnitureMeshes({box,ell}){
  for(const [key,item] of Object.entries(Habitat.devices)){
    const position=habitatState.furniture[key];
    if(position)habitatDeviceMesh({box,ell},key,position);
  }
}
function habitatDeviceMesh({box,ell},key,position){
    const item=Habitat.devices[key];
    const [x,z]=position;
    if(key==='heater'){
      box(x-.64,0,z-.40,x+.64,.15,z+.40,'#615450');
      box(x-.56,.15,z-.33,x+.56,1.05,z+.29,'#947464');
      box(x-.49,.24,z+.29,x+.49,.86,z+.33,'#574944');
      box(x-.37,.34,z+.33,x+.37,.75,z+.35,'#b97c57');
      for(let i=-3;i<=3;i++)box(x+i*.11,.25,z+.35,x+i*.11+.025,.87,z+.39,'#655650');
      ell(x+.38,.96,z+.305,.07,.07,.027,'#dac4a8',8,4);
    }else if(key==='fan'){
      ell(x,.065,z,.56,.065,.38,'#9aacab',12,4);
      box(x-.055,.11,z-.055,x+.055,1.27,z+.055,'#819694');
      ell(x,1.38,z,.53,.53,.11,'#b2c4c3',14,6);
      ell(x,1.38,z+.11,.46,.46,.042,'#567e76',14,6);
      for(let i=0;i<3;i++){
        const angle=i*Math.PI*2/3;
        ell(x+Math.sin(angle)*.25,1.38+Math.cos(angle)*.25,z+.16,.115,.115,.019,'#d8e3d9',8,4);
      }
      ell(x,1.38,z+.18,.11,.11,.034,'#607775',10,4);
    }else if(key==='cooler'){
      box(x-.51,0,z-.42,x+.51,.13,z+.42,'#687780');
      box(x-.45,.13,z-.36,x+.45,1.38,z+.36,'#bdcdd3');
      box(x-.36,1.38,z-.32,x+.36,1.49,z+.31,'#d9e4e5');
      box(x-.33,1.02,z+.36,x+.33,1.32,z+.40,'#577383');
      for(let i=0;i<3;i++){
        const y=1.06+i*.085;
        box(x-.31,y,z+.40,x+.31,y+.025,z+.42,'#a4c8d2');
      }
      box(x-.28,.32,z+.36,x+.28,.73,z+.38,'#91a6b1');
      for(let i=0;i<4;i++){
        const y=.37+i*.085;
        box(x-.24,y,z+.38,x+.24,y+.024,z+.40,'#c3d2d7');
      }
    }else if(key==='meter'){
      box(x-.24,0,z-.17,x+.24,.49,z+.13,'#e5d9c6');
      box(x-.15,.21,z+.13,x+.15,.40,z+.15,'#b1c5b5');
      box(x-.10,.26,z+.15,x+.10,.29,z+.16,'#5b7e70');
    }else{
      const {rx,rz}=item;
      box(x-rx,-.010,z-rz,x+rx,.013,z+rz,Habitat.lightBlend(item.c,'#6d5e52',.28));
      box(x-rx+.09,.011,z-rz+.075,x+rx-.09,.022,z+rz-.075,item.c);
      for(const seam of [-.40,0,.40])box(x-rx+.13,.021,z+seam,x+rx-.13,.024,z+seam+.016,Habitat.lightBlend(item.c,'#fff3df',.27));
    }
}
function habitatControlAt(event){
  const p=habitatState.furniture.meter;
  if(!p)return null;
  const [x,y]=pointerXY(event),[sx,sy]=projectWorld([p[0],.27,p[1]]);
  return Math.hypot(sx-x,sy-y)<=Math.max(16,screenScale()*.4)?'meter':null;
}
function habitatOperate(){
  habitatMessage('室温 '+habitatNow.room.toFixed(1)+' ℃');
}
let habitatMessageTimer;
function habitatMessage(message){
  const status=$('habitatNotice');
  status.textContent=message;
  clearTimeout(habitatMessageTimer);
  habitatMessageTimer=setTimeout(()=>{status.textContent='';},3500);
}
function renameResident(id,name){
  name=name.trim();
  if(!name||name.length>20)return false;
  const resident=!lifetime.departed&&id===catMainId()?lifetime:companions.find(cat=>cat.id===id);
  if(!resident)return false;
  const previousName=resident.name;
  resident.name=name;
  const pending=breeding.pending;
  const previousParent=pending?.parentName;
  if(pending?.parentId===id)pending.parentName=name;
  if(!saveWrite()){
    resident.name=previousName;
    if(pending?.parentId===id)pending.parentName=previousParent;
    return false;
  }
  lifetimeUIKey='';
  lifetimeRefresh();
  multiRefresh();
  breedRefresh();
  return true;
}

function habitatEditor(title){
  const dialog=$('habitatDialog');
  const form=dialog.querySelector('form');
  form.replaceChildren();
  const heading=document.createElement('h2');
  heading.textContent=title;
  form.append(heading);
  const actions=document.createElement('div');
  actions.className='buttons';
  const cancel=document.createElement('button');
  cancel.type='button';
  cancel.textContent='閉じる';
  cancel.onclick=()=>dialog.close();
  actions.append(cancel);
  const apply=document.createElement('button');
  apply.type='submit';
  apply.textContent='保存';
  actions.append(apply);
  const status=document.createElement('p');
  status.setAttribute('role','status');
  function open(save){
    apply.hidden=!save;
    form.append(status,actions);
    form.onsubmit=event=>{
      event.preventDefault();
      const error=save?.();
      if(error)status.textContent=error;
      else dialog.close();
    };
    if(!dialog.open)dialog.showModal();
  }
  return {form,open,apply,dialog};
}
function habitatField(parent,label,control){
  const line=document.createElement('label');
  line.append(label,control);
  parent.append(line);
  return control;
}
function habitatSelect(parent,label,names,value=0){
  const control=document.createElement('select');
  names.forEach((name,index)=>control.add(new Option(name,index)));
  control.value=String(value);
  return habitatField(parent,label,control);
}
function habitatRenameDialog(cat,after){
  const panel=habitatEditor('名前を変更');
  const name=habitatField(panel.form,'猫の名前',document.createElement('input'));
  name.required=true;
  name.maxLength=20;
  name.value=cat.name;
  panel.open(()=>{
    if(!renameResident(cat.id,name.value))return '名前を保存できませんでした。1〜20文字で入力してください。';
    after();
  });
}
function habitatInteriorDialog(){
  const panel=habitatEditor('部屋の内装');
  const themeNames=Object.keys(Habitat.themes);
  const theme=habitatSelect(panel.form,'内装セット',['個別設定',...themeNames],themeNames.indexOf(habitatState.theme)+1);
  const labels={wall:'壁紙',floor:'床材',window:'窓の形',frame:'窓枠',curtain:'カーテン',door:'建具',trim:'柱・巾木',view:'窓の外',light:'照明'};
  const controls=Object.fromEntries(Object.entries(Habitat.catalogue).map(([key,names])=>
    [key,habitatSelect(panel.form,labels[key],names,habitatState.interior[key])]));
  theme.onchange=()=>{
    if(!Number(theme.value))return;
    const values={...Habitat.defaults,...Habitat.themes[themeNames[Number(theme.value)-1]]};
    for(const [key,element] of Object.entries(controls))element.value=String(values[key]);
  };
  for(const element of Object.values(controls))element.onchange=()=>{theme.value='0';};
  const draft=()=>({...habitatState,theme:themeNames[Number(theme.value)-1]??'',
      interior:Object.fromEntries(Object.entries(controls).map(([key,element])=>[key,Number(element.value)]))});
  const preview=document.createElement('button');
  preview.type='button';
  preview.textContent='内装をプレビュー';
  const image=document.createElement('img');
  image.alt='変更後の部屋';
  image.hidden=true;
  preview.onclick=()=>{
    const previous=habitatState;
    try{
      habitatState=draft();
      roomKey='';
      draw(true);
      image.src=canvas.toDataURL('image/jpeg',.7);
      image.hidden=false;
    }finally{
      habitatState=previous;
      roomKey='';
      draw();
    }
  };
  panel.form.append(preview,image);
  panel.open(()=>{
    const previous=habitatState;
    habitatState=draft();
    roomKey='';
    if(!saveWrite()){habitatState=previous;return '内装を保存できませんでした。';}
  });
}
function habitatPreview(image,previewCoat,traits,angle=.58){
  const old={coat,activeTraits,posX,posZ,yaw,lifeActive,zoom};
  try{
    coat=previewCoat;activeTraits=traits;posX=posZ=0;yaw=angle;lifeActive=false;zoom=.95;
    recolor();draw(true);
    image.src=canvas.toDataURL('image/jpeg',.65);
  }finally{
    ({coat,activeTraits,posX,posZ,yaw,lifeActive,zoom}=old);
    recolor();draw();
  }
}
function habitatStandardPreview(button){
  const multiple=button.dataset.appearancePreview==='multiAdopt';
  const prefix=multiple?'multi':'adopt';
  const panel=habitatEditor('外見のプレビュー');
  const image=document.createElement('img');
  image.alt='実際の猫モデルでの外見';
  panel.form.append(image);
  panel.open();
  habitatPreview(image,Number($(prefix+'Coat').value),makeTraits('preview',false,$(prefix+'Sex').value,$(prefix+'Pattern').value));
}
function habitatProfileDialog(first){
  if(first){habitatCandidateDialog();return;}
  if(lifetime.departed)return;
  const panel=habitatEditor(first?'最初の猫を設定':'主猫の外見の移行設定');
  if(!first&&(breeding.pending||breeding.births.length||companions.length||lifetime.memorials.length)){
    const message=document.createElement('p');
    message.textContent='血統や既存の記録を保つため、繁殖や同居、世代交代が始まっているデータでは変更できません。';
    panel.form.append(message);
    panel.open();
    return;
  }
  const name=habitatField(panel.form,'名前',document.createElement('input'));
  name.value=lifetime.name;
  name.required=true;
  name.maxLength=20;
  name.hidden=!first;
  if(!first)name.parentElement.hidden=true;
  const sex=habitatSelect(panel.form,'性別',['メス','オス'],lifetime.traits.sex==='male'?1:0);
  const color=habitatSelect(panel.form,'毛色',geneLabels.coat,coat);
  const patterns=Object.keys(traitPatterns);
  const pattern=habitatSelect(panel.form,'模様',Object.values(traitPatterns),patterns.indexOf(lifetime.traits.pattern));
  const bodyOptions={
    body:['ほっそり','標準','ふっくら'],
    ear:['小さめ','標準','大きめ'],
    tail:['短め','標準','長め'],
  };
  const shapes=Object.fromEntries(Object.entries(bodyOptions).map(([key,names])=>
    [key,habitatSelect(panel.form,{body:'体型',ear:'耳',tail:'尻尾'}[key],['今の形',...names])]));
  const image=document.createElement('img');
  image.alt='実際の猫モデルでの外見';
  panel.form.append(image);
  const traits=()=>{
    const value={...lifetime.traits,sex:Number(sex.value)?'male':'female',pattern:patterns[Number(pattern.value)]};
    delete value.appearance;
    for(const [key,element] of Object.entries(shapes)){
      const index=Number(element.value);
      if(index)value[key]=[traitRanges[key][0],1,traitRanges[key][1]][index-1];
    }
    return value;
  };
  const preview=()=>habitatPreview(image,Number(color.value),traits());
  sex.onchange=color.onchange=pattern.onchange=preview;
  for(const element of Object.values(shapes))element.onchange=preview;
  panel.open(()=>{
    if(!first&&!confirm('主猫の外見と遺伝情報を再設定しますか？年齢・生活記録・親密度は引き継がれます。'))return '変更を取り消しました。';
    if(first&&!name.value.trim())return '猫の名前を入力してください。';
    const previous={name:lifetime.name,traits:lifetime.traits,genome:lifetime.genome,coat,progression,collectionPoints};
    const onboarding=habitatFirstRun;
    if(first)lifetime.name=name.value.trim();
    activeTraits=lifetime.traits=traits();
    coat=Number(color.value);
    lifetime.genome=geneFounder(catMainId(),activeTraits,coat,personality);
    $('coat').value=String(coat);
    recolor();
    if(first){habitatFirstRun=false;progressionFirstVisit();}
    if(!saveWrite()){
      habitatFirstRun=onboarding;
      ({coat,progression,collectionPoints}=previous);
      Object.assign(lifetime,{name:previous.name,traits:previous.traits,genome:previous.genome});
      activeTraits=lifetime.traits;
      $('coat').value=String(coat);
      recolor();
      return '外見を保存できませんでした。';
    }
    careOnboarding();
    $('habitatFirst').hidden=true;
    lifetimeUIKey='';
    lifetimeRefresh();
    draw();
  });
  preview();
}
function habitatDebugDialog(){
  const panel=habitatEditor('生活環境の試験');
  const timeByIndex=[null,7,12,17,23];
  const timeIndex=habitatSelect(panel.form,'時間帯',['端末時刻','朝','昼','夕方','夜'],timeByIndex.indexOf(habitatOverride.time??null));
  const season=habitatSelect(panel.form,'季節',['自動',...Habitat.seasonNames],(habitatOverride.season??-1)+1);
  const weather=habitatSelect(panel.form,'天候',['自動',...Habitat.weatherNames],(habitatOverride.weather??-1)+1);
  const room=habitatField(panel.form,'試験室温（℃）',document.createElement('input'));
  room.type='number';room.min='4';room.max='40';room.value=habitatOverride.room??'';
  const outside=habitatField(panel.form,'試験外気温（℃）',document.createElement('input'));
  outside.type='number';outside.min='-15';outside.max='45';outside.value=habitatOverride.outside??'';
  const devices=Object.entries(Habitat.devices).filter(([,item])=>item.local);
  const compare=habitatSelect(panel.form,'局所効果を比較',['選択しない',...devices.map(([,item])=>item.n)]);
  const data=document.createElement('pre');
  data.style.whiteSpace='pre-wrap';
  const measure=document.createElement('button');
  measure.type='button';
  measure.textContent='描画のFPSを計測';
  panel.form.append(data,measure);
  let fps;
  const update=()=>{
    const condition=habitatFeel(posX,posZ,ageMonths);
    const device=devices[Number(compare.value)-1];
    let comparison='';
    if(device){
      const [key,item]=device;
      const position=habitatState.furniture[key]??item.home;
      const installed={...habitatState.furniture,[key]:position};
      const stored={...installed,[key]:null};
      const sample=[position[0],position[1]+(item.mat?0:-1.7)];
      const withDevice=habitatFeel(...sample,ageMonths,{...habitatState,furniture:installed});
      const withoutDevice=habitatFeel(...sample,ageMonths,{...habitatState,furniture:stored});
      comparison=item.n+'の比較（'+sample.map(p=>p.toFixed(1)).join(', ')+'） 設置 '+withDevice.temperature.toFixed(1)+
        ' ℃ / 収納 '+withoutDevice.temperature.toFixed(1)+' ℃';
    }
    data.textContent=[
      Habitat.seasonNames[habitatNow.season]+' / '+habitatNow.phase+' / '+Habitat.weatherNames[habitatNow.weather],
      '外気 '+habitatNow.outside.toFixed(1)+' ℃・基準室温 '+habitatNow.room.toFixed(1)+' ℃',
      '体感 '+condition.temperature.toFixed(1)+' ℃・活動量 '+Math.round(100*condition.activity)+'%・快適度 '+Math.round(100*condition.comfort)+'%',
      '主猫の位置 '+[posX,posZ].map(p=>p.toFixed(1)).join(', '),
      '時間帯の眠気補正 '+Math.round(100*habitatNow.sleepy)+'%',
      '機嫌 '+Math.round(needs.fun)+'・行動 '+lifeAction+'・選択 '+lastChoice,
      '行動理由 '+lifeReason,
      ...devices.filter(([key])=>habitatState.furniture[key]).map(([key,item])=>
        item.n+' の局所補正（現在位置） '+Habitat.localEffect(key,habitatNow.room,posX,posZ,habitatState.furniture[key]).toFixed(1)+' ℃'),
      comparison,
      '描画上限 '+Math.round(1000/frameInterval79())+' fps・直近描画 '+Number(renderCost79).toFixed(1)+' ms'+
        (fps===undefined?'':'・現在 '+fps+' fps'),
    ].join('\n');
  };
  compare.onchange=update;
  measure.onclick=()=>{
    const start=performance.now(),frames=frameCount79;
    measure.disabled=true;
    setTimeout(()=>{
      if(!panel.dialog.open||!measure.isConnected)return;
      fps=((frameCount79-frames)*1000/(performance.now()-start)).toFixed(1);
      measure.disabled=false;
      update();
    },1500);
  };
  timeIndex.onchange=season.onchange=weather.onchange=room.onchange=outside.onchange=()=>{
    const next={};
    if(Number(timeIndex.value))next.time=timeByIndex[Number(timeIndex.value)];
    if(Number(season.value))next.season=Number(season.value)-1;
    if(Number(weather.value))next.weather=Number(weather.value)-1;
    if(room.value!==''&&room.checkValidity())next.room=Number(room.value);
    if(outside.value!==''&&outside.checkValidity())next.outside=Number(outside.value);
    habitatOverride=next;
    habitatTick();
    roomKey='';
    draw();
    update();
  };
  update();
  panel.open();
}
function installHabitatUI(){
  const dialog=document.createElement('dialog');
  dialog.id='habitatDialog';
  dialog.setAttribute('aria-label','生活環境と猫の設定');
  dialog.append(document.createElement('form'));
  document.body.append(dialog);
  $('habitatInterior').onclick=habitatInteriorDialog;
  $('habitatDebug').onclick=habitatDebugDialog;
  $('habitatAppearance').onclick=()=>habitatProfileDialog(false);
  $('habitatFirst').hidden=!habitatFirstRun;
  $('habitatFirst').onclick=()=>habitatProfileDialog(true);
  for(const button of document.querySelectorAll('[data-appearance-preview]'))button.onclick=()=>habitatStandardPreview(button);
  setInterval(()=>{if(!document.hidden)habitatTick();},30000);
  setInterval(()=>{
    if(document.hidden||layoutEditing||collectionEditing||window.__pauseTest||lifetime.departed)return;
    const residents=new Set([catMainId(),...companions.map(a=>a.id)]);
    for(const id of habitatRetry.keys())if(!residents.has(id))habitatRetry.delete(id);
    habitatNeed(needs,posX,posZ,ageMonths);
    for(const a of companions)habitatNeed(a.needs,a.x,a.z,a.ageMonths);
  },5000);
}
function habitatCandidateDialog(){
  const panel=habitatEditor('最初の猫を迎える');
  const styles=Object.keys(CatAppearance.presets);
  const color=habitatSelect(panel.form,'毛色・模様',['指定しない',...CatAppearance.coats]);
  const style=habitatSelect(panel.form,'猫種風の外見',['指定しない',...styles]);
  const furNames=['短毛','中毛','長毛'];
  const fur=habitatSelect(panel.form,'毛の長さ',['指定しない',...furNames]);
  const build=habitatSelect(panel.form,'体格',['指定しない','ほっそり','標準','がっしり']);
  const regenerate=document.createElement('button');
  regenerate.type='button';
  regenerate.textContent='別の候補を見る';
  const select=habitatSelect(panel.form,'候補',['1','2','3']);
  const image=document.createElement('img');
  image.alt='選択した猫のプレビュー';
  const detail=document.createElement('details');
  const summary=document.createElement('summary');
  summary.textContent='外見の詳細設定';
  detail.append(summary);
  const settings={
    color:['毛色・模様',CatAppearance.coats],fur:['毛の長さ',furNames],
    fold:['耳の形',['立ち耳','折れ耳']],spread:['耳の開き',['狭め','標準','広め']],
    tailShape:['尻尾の形',['通常','短尾','丸い短尾']],tailBulk:['尻尾の太さ',['細め','標準','太め']],
    muzzle:['鼻口部',['短め','標準','長め']],mark:['模様の濃さ',5],white:['白毛の割合',5],width:['模様の幅',5],
    tone:['色の濃淡',5],face:['顔の丸さ',5],ear:['耳の大きさ',5],size:['骨格の大きさ',5],body:['胴の幅',5],tail:['尻尾の長さ',5]
  };
  const controls={};
  for(const [key,[label,values]] of Object.entries(settings)){
    controls[key]=habitatSelect(detail,label,typeof values==='number'?Array.from({length:values},(_,i)=>String(i+1)):values);
  }
  panel.form.append(regenerate,select.parentElement,image,detail);
  const name=habitatField(panel.form,'名前',document.createElement('input'));
  name.value=lifetime.name;
  name.required=true;
  name.maxLength=20;
  let candidates=[];
  const chosen=()=>candidates[Number(select.value)];
  const preview=()=>habitatPreview(image,0,chosen());
  function show(){
    const t=chosen();
    for(const [key,control] of Object.entries(controls)){
      const range=traitRanges[key];
      control.value=String(range?Math.round(4*(t[key]-range[0])/(range[1]-range[0])):t.appearance[key]);
    }
    preview();
  }
  for(const [key,control] of Object.entries(controls))control.onchange=()=>{
    const t=chosen(),v=Number(control.value),range=traitRanges[key];
    if(range)t[key]=geneRound(range[0]+(range[1]-range[0])*v/4);
    else t.appearance[key]=v;
    appearanceSurfaces.delete(t);
    preview();
  };
  function generate(){
    const filters={};
    if(Number(color.value))filters.color=Number(color.value)-1;
    if(Number(fur.value))filters.fur=Number(fur.value)-1;
    if(Number(build.value))filters.body=[.89,1,1.11][Number(build.value)-1];
    candidates=Array.from({length:3},()=>{
      const id=crypto.randomUUID();
      return CatAppearance.candidate(makeTraits(id,false),styles[Number(style.value)-1],filters,Math.random);
    });
    for(let i=0;i<3;i++)select.options[i].textContent=(i+1)+'・'+CatAppearance.coats[candidates[i].appearance.color];
    select.value='0';
    show();
  }
  regenerate.onclick=color.onchange=fur.onchange=style.onchange=build.onchange=generate;
  select.onchange=show;
  panel.apply.textContent='この猫を迎える';
  panel.open(()=>{
    if(!name.value.trim())return '猫の名前を入力してください。';
    const previous={name:lifetime.name,traits:lifetime.traits,genome:lifetime.genome,coat,personality,progression,collectionPoints};
    const t=chosen();
    lifetime.name=name.value.trim();
    activeTraits=lifetime.traits=checkedTraits({...t,appearance:CatAppearance.normalize(t.appearance,false)},catMainId());
    coat=0;
    personality=geneDiscrete.personality[Math.floor(Math.random()*geneDiscrete.personality.length)];
    lifetime.genome=geneFounder(catMainId(),activeTraits,coat,personality);
    $('coat').value=String(coat);
    $('personality').value=personality;
    habitatFirstRun=false;
    progressionFirstVisit();
    catScale=calcScale();
    syncApproaches();
    recolor();
    if(!saveWrite()){
      habitatFirstRun=true;
      ({coat,personality,progression,collectionPoints}=previous);
      Object.assign(lifetime,{name:previous.name,traits:previous.traits,genome:previous.genome});
      activeTraits=lifetime.traits;
      $('coat').value=String(coat);
      $('personality').value=personality;
      catScale=calcScale();
      syncApproaches();
      recolor();
      return '猫の情報を保存できませんでした。';
    }
    careOnboarding();
    $('habitatFirst').hidden=true;
    lifetimeUIKey='';
    lifetimeRefresh();
    draw();
  });
  generate();
}
function appearanceTrial(r){
  if(!trialRoom||!r)return;
  const panel=habitatEditor('外見と遺伝の試験');
  const style=habitatSelect(panel.form,'猫種風の外見',Object.keys(CatAppearance.presets));
  const color=habitatSelect(panel.form,'毛色・模様',CatAppearance.coats);
  const fur=habitatSelect(panel.form,'毛の長さ',['短毛','中毛','長毛']);
  const rare=habitatSelect(panel.form,'繁殖限定の外見',['通常',...CatAppearance.rare]);
  const white=habitatSelect(panel.form,'白毛の割合',['少ない','やや少ない','標準','やや多い','多い'],2);
  const angle=habitatSelect(panel.form,'見る方向',['正面','横','背面','斜め'],3);
  const shuffle=document.createElement('button');
  shuffle.type='button';
  shuffle.textContent='模様を変える';
  panel.form.append(shuffle);
  let seed=traitSeed(crypto.randomUUID());
  const image=document.createElement('img');
  image.alt='試験中の猫の外見';
  panel.form.append(image);
  let traits;
  const show=()=>{
    traits=CatAppearance.candidate(r.main?lifetime.traits:r.a.traits,Object.keys(CatAppearance.presets)[Number(style.value)],
      {color:Number(color.value),fur:Number(fur.value),white:Number(white.value)},Math.random);
    traits.appearance.rare=Number(rare.value);
    traits.seed=seed;
    habitatPreview(image,0,traits,[0,Math.PI/2,Math.PI,.58][Number(angle.value)]);
  };
  style.onchange=color.onchange=fur.onchange=rare.onchange=white.onchange=angle.onchange=show;
  shuffle.onclick=()=>{seed=traitSeed(crypto.randomUUID());show();};
  panel.open(()=>{
    if(breeding.pending)return '出産を待ってから外見を変更してください。';
    const genome=geneFounder(r.id,traits,0,r.personality);
    if(r.main){
      coat=0;
      $('coat').value='0';
      activeTraits=lifetime.traits=traits;
      lifetime.genome=genome;
      catScale=calcScale();
      syncApproaches();
      recolor();
    }else Object.assign(r.a,{coat:0,traits,genome});
    saveWrite();
    draw();
  });
  show();
}
