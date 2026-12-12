/* Adapt the shared habitat model to the existing room, cat and save systems. */
let habitatState=Habitat.sanitize();
let habitatNow=Habitat.advance(habitatState,Date.now());
let habitatOverride={};
const habitatRetry=new Map();
const habitatComfort=new Map();
let habitatFirstRun=false;

function habitatTick(){
  const now=Date.now();
  const natural=Habitat.advance(habitatState,now);
  const next=Object.keys(habitatOverride).length?{...Habitat.climate(habitatState,now,habitatOverride),room:habitatOverride.room??natural.room}:natural;
  const lightKey=env=>[env.season,env.weather,Math.floor(env.daylight*16),Math.floor(env.sunset*12)].join(':');
  if(lightKey(next)!==lightKey(habitatNow))roomKey='';
  habitatNow=next;
}
function habitatRestore(data,savedAt){
  const before=Date.parse(savedAt),now=Date.now();
  habitatState=Habitat.sanitize(data&&typeof data==='object'?data:{epoch:Number.isFinite(before)?before:now},now);
  habitatComfort.clear();
  habitatRetry.clear();
  habitatTick();
  roomKey='';
}
function habitatAvailable(key,layout=layoutRead()){
  const item=Habitat.devices[key];
  if(key==='kotatsu')return shelterType!=='none'&&!roomOptions.tower;
  return Object.entries(layoutDefs).every(([id,shape])=>!layoutActive(id)||
    Math.hypot(layout[id][0]-item.x,layout[id][1]-item.z)>Math.hypot(shape.rx,shape.rz)+item.radius+.12)&&
    (!roomOptions.tower||Math.hypot(tower.x-item.x,tower.z-item.z)>item.radius+1.6);
}
function habitatBlockers(){
  return ['heater','fan','meter'].filter(key=>habitatState.furniture[key].installed&&habitatAvailable(key))
    .map(key=>{const item=Habitat.devices[key];return [item.x,item.z,item.radius+.43];});
}
function habitatFeel(x,z,age,inside=false){
  return Habitat.feel(habitatState,habitatNow,x,z,{age,inside,sun:stations.sun,rug:stations.rug,
    bed:roomOptions.bed?stations.rest:null,available:habitatAvailable});
}
function habitatNeed(id,n,x,z,age,inside=false){
  const therm=habitatFeel(x,z,age,inside);
  habitatComfort.set(id,therm);
  // Mild, bounded needs pressure. Health and lifetime rules remain independent.
  if(therm.comfort<.55)n.fun=Math.max(Math.min(n.fun,35),n.fun-(.55-therm.comfort)*.4);
  if(therm.delta>5)n.water=Math.max(Math.min(n.water,38),n.water-Math.min(.3,(therm.delta-5)*.025));
}
function habitatRest(id,x,z,age,main){
  const current=habitatFeel(x,z,age);
  if(Math.abs(current.delta)<4.5||time<(habitatRetry.get(id)??0))return null;
  habitatRetry.set(id,time+27);
  const cold=current.delta<0, f=habitatState.furniture;
  if(cold&&main&&f.kotatsu.on&&habitatAvailable('kotatsu')&&habitatNow.room<23&&shelterCooldown<=0&&shelterRequest(true))return 'shelter';
  const candidates=[];
  if(habitatState.mat===(cold?'warm':'cool'))candidates.push(stations.rug);
  if(cold&&main&&roomOptions.bed&&(!sharedBedOwner()||sharedBedOwner()==='main'))candidates.push(stations.rest);
  const key=cold?'heater':'fan', item=Habitat.devices[key];
  if(f[key].on&&habitatAvailable(key))candidates.push([item.x,item.z-1.7],[item.x,item.z+1.7]);
  if(cold&&habitatNow.sun>.3)candidates.push(stations.sun);
  if(!cold)candidates.push([-3.2,9],[3.2,9]);
  return candidates.filter(pointClear).map(p=>({p,delta:habitatFeel(...p,age).delta}))
    .filter(v=>Math.abs(v.delta)+.95<Math.abs(current.delta))
    .sort((a,b)=>Math.abs(a.delta)-Math.abs(b.delta))[0]?.p??null;
}
function habitatTint(){
  const ambient=.82+.18*habitatNow.daylight;
  const tint=[[1,1,1],[1,.96,.89],[.97,1,1],[1,.98,.92]][habitatState.interior.light];
  return [ambient*tint[0],ambient*tint[1]*(1-.08*habitatNow.sunset),ambient*tint[2]*(1-.18*habitatNow.sunset)];
}
function habitatFurnitureMeshes({box,ell},now){
  const f=habitatState.furniture;
  for(const key of ['heater','fan','meter']){
    if(!f[key].installed||!habitatAvailable(key))continue;
    const {x,z}=Habitat.devices[key];
    if(key==='heater'){
      box(x-.58,0,z-.37,x+.58,.15,z+.37,'#74635c');
      box(x-.50,.15,z-.31,x+.50,.96,z+.27,'#776b67');
      box(x-.39,.28,z+.27,x+.39,.79,z+.31,f[key].on?'#ef9361':'#4e4846');
      for(let i=-3;i<=3;i++)box(x+i*.11,.26,z+.31,x+i*.11+.025,.83,z+.34,'#58504c');
    }else if(key==='fan'){
      ell(x,.065,z,.56,.065,.40,'#9aacab',12,4);
      box(x-.055,.11,z-.055,x+.055,1.27,z+.055,'#819694');
      ell(x,1.38,z,.51,.51,.11,'#b2c4c3',16,8);
      ell(x,1.38,z+.11,.43,.43,.045,'#759590',16,8);
      for(let i=0;i<3;i++){
        const angle=i*Math.PI*2/3+(f[key].on?now:0);
        ell(x+Math.sin(angle)*.24,1.38+Math.cos(angle)*.24,z+.159,.094,.094,.019,'#d8e3d9',8,4);
      }
      ell(x,1.38,z+.18,.10,.10,.034,'#607775',10,4);
    }else{
      box(x-.24,0,z-.17,x+.24,.49,z+.13,'#e5d9c6');
      box(x-.15,.21,z+.13,x+.15,.40,z+.15,'#b1c5b5');
      box(x-.12,.255,z+.15,x-.12+((habitatNow.room-4)/36)*.24,.30,z+.16,'#5b7e70');
    }
  }
}
function habitatTouch(event){
  const touch=pointerXY(event);
  const controls=['heater','fan','meter'].filter(key=>habitatState.furniture[key].installed&&habitatAvailable(key))
    .map(key=>[key,Habitat.devices[key].x,key==='fan'?1.3:key==='heater'?.55:.27,Habitat.devices[key].z]);
  if(habitatState.furniture.kotatsu.installed&&habitatAvailable('kotatsu'))controls.push(['kotatsu',shelter.x,2.18,shelter.z]);
  for(const [key,x,y,z] of controls){
    const [sx,sy]=projectWorld([x,y,z]);
    if(Math.hypot(sx-touch[0],sy-touch[1])>Math.max(16,screenScale()*.62))continue;
    if(key==='meter')habitatMessage('室温 '+habitatNow.room.toFixed(1)+' ℃');
    else{
      const device=habitatState.furniture[key];
      habitatTick();
      device.on=!device.on;
      roomKey='';
      saveWrite();
      habitatMessage(Habitat.devices[key].name+(device.on?'をオンにしました':'をオフにしました'));
    }
    return true;
  }
  return false;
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
function habitatFurnitureDialog(){
  const panel=habitatEditor('季節家具');
  const hint=document.createElement('p');
  hint.className='foot';
  hint.textContent='こたつは今の隠れ家、マットはじゅうたんの場所を使います。ストーブ・扇風機・温度計は手前の定位置に置きます。';
  panel.form.append(hint);
  const controls=Object.fromEntries(Object.entries(Habitat.devices).map(([key,item])=>{
    const f=habitatState.furniture[key];
    return [key,habitatSelect(panel.form,item.name,key==='meter'?['収納','設置']:['収納','設置・オフ','設置・オン'],f.installed?(f.on?2:1):0)];
  }));
  const mat=habitatSelect(panel.form,'マット',['じゅうたん','暖かいマット','ひんやりマット'],['','warm','cool'].indexOf(habitatState.mat));
  if(habitatState.furniture.meter.installed&&habitatAvailable('meter')){
    const reading=document.createElement('output');
    reading.textContent='室温 '+habitatNow.room.toFixed(1)+' ℃';
    panel.form.append(reading);
  }
  panel.open(()=>{
    const furniture=Object.fromEntries(Object.entries(controls).map(([key,el])=>[key,{installed:Number(el.value)>0,on:Number(el.value)===2}]));
    if(furniture.kotatsu.installed!==habitatState.furniture.kotatsu.installed&&shelterBusy())return '猫が隠れ家を出てから変更してください。';
    for(const [key,value] of Object.entries(furniture)){
      if(value.installed&&!habitatAvailable(key))return Habitat.devices[key].name+'を置くスペースを空けてください。';
      const item=Habitat.devices[key];
      if(key!=='kotatsu'&&value.installed&&!habitatState.furniture[key].installed&&
        [[posX,posZ],...companions.map(a=>[a.x,a.z])].some(p=>Math.hypot(p[0]-item.x,p[1]-item.z)<item.radius+.8))
        return '猫が設置場所を離れてから変更してください。';
    }
    habitatTick();
    const previous=habitatState;
    habitatState={...previous,furniture,mat:['','warm','cool'][Number(mat.value)]};
    roomKey='';
    if(!saveWrite()){habitatState=previous;return '季節家具を保存できませんでした。';}
  });
}
function habitatPreview(image,previewCoat,traits){
  const old={coat,activeTraits,posX,posZ,yaw,lifeActive,zoom};
  try{
    coat=previewCoat;activeTraits=traits;posX=posZ=0;yaw=.58;lifeActive=false;zoom=.95;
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
    const previous={name:lifetime.name,traits:lifetime.traits,genome:lifetime.genome,coat};
    if(first)lifetime.name=name.value.trim();
    activeTraits=lifetime.traits=traits();
    coat=Number(color.value);
    lifetime.genome=geneFounder(catMainId(),activeTraits,coat,personality);
    $('coat').value=String(coat);
    recolor();
    if(!saveWrite()){
      ({coat}=previous);
      Object.assign(lifetime,{name:previous.name,traits:previous.traits,genome:previous.genome});
      activeTraits=lifetime.traits;
      $('coat').value=String(coat);
      recolor();
      return '外見を保存できませんでした。';
    }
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
  const data=document.createElement('pre');
  data.style.whiteSpace='pre-wrap';
  panel.form.append(data);
  const update=()=>{
    const condition=habitatFeel(posX,posZ,ageMonths,shelterInside);
    data.textContent=[
      Habitat.seasonNames[habitatNow.season]+' / '+habitatNow.phase+' / '+Habitat.weatherNames[habitatNow.weather],
      '外気 '+habitatNow.outside.toFixed(1)+' ℃・室温 '+habitatNow.room.toFixed(1)+' ℃',
      '体感 '+condition.temperature.toFixed(1)+' ℃・快適度 '+Math.round(100*condition.comfort)+'%',
      '機嫌 '+Math.round(needs.fun)+'・行動 '+lifeAction+'・選択 '+lastChoice,
      $('lifeLog').firstChild?.textContent??'',
      ...Object.entries(Habitat.devices).filter(([key])=>habitatState.furniture[key].installed&&habitatAvailable(key))
        .map(([key,value])=>value.name+' '+(habitatState.furniture[key].on?'オン':'オフ')+
          '（最大局所補正 '+value.local+' ℃・室温目標補正 '+value.room+' ℃）'),
      '描画上限 '+Math.round(1000/frameInterval79())+' fps・直近描画 '+Number(renderCost79).toFixed(1)+' ms',
    ].join('\n');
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
  $('habitatFurniture').onclick=habitatFurnitureDialog;
  $('habitatDebug').onclick=habitatDebugDialog;
  $('habitatAppearance').onclick=()=>habitatProfileDialog(false);
  $('habitatFirst').hidden=!habitatFirstRun;
  $('habitatFirst').onclick=()=>habitatProfileDialog(true);
  for(const button of document.querySelectorAll('[data-appearance-preview]'))button.onclick=()=>habitatStandardPreview(button);
  let tap;
  canvas.addEventListener('pointerdown',event=>{tap=[event.pointerId,event.clientX,event.clientY];},true);
  canvas.addEventListener('click',event=>{
    if(!tap||Math.hypot(event.clientX-tap[1],event.clientY-tap[2])>10)return;
    tap=null;
    if(!layoutEditing&&!collectionEditing)habitatTouch(event);
  });
  setInterval(()=>{if(!document.hidden)habitatTick();},30000);
  setInterval(()=>{
    if(document.hidden||layoutEditing||collectionEditing||window.__pauseTest||lifetime.departed)return;
    const residents=new Set([catMainId(),...companions.map(a=>a.id)]);
    for(const states of [habitatComfort,habitatRetry]){
      for(const id of states.keys())if(!residents.has(id))states.delete(id);
    }
    habitatNeed(catMainId(),needs,posX,posZ,ageMonths,shelterInside);
    if(shelterInside&&habitatState.furniture.kotatsu.installed&&habitatState.furniture.kotatsu.on&&
      habitatComfort.get(catMainId()).delta>7)shelterLeave();
    for(const a of companions)habitatNeed(a.id,a.needs,a.x,a.z,a.ageMonths);
  },5000);
}
