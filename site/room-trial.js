/* Normal furniture operations and an isolated developer room. */
function furnitureWait(){
  const message='猫が家具の利用を終えてから、もう一度操作してください。';
  $('collectionNotice').textContent=message;
  $('layoutNotice').textContent=message;
}
function furnitureInUse(group){
  if((group==='tower'||group==='tunnel')&&furnitureInUseNow())return true;
  if(group==='shelter')return !tunnel.main&&(shelterBusy()||lifeNext==='shelterInspect');
  if(group==='tunnel')return tunnelReserved();
  if(group==='tower')return towerBusy()||lifeNext==='towerPrep';
  if(group==='bed')return (bedNearby()&&(['rest',...relaxActions].includes(lifeAction)))||
    (lifeAction==='move'&&lifeNext==='rest'&&lifeDestination&&distance(lifeDestination,stations.rest)<.2)||
    companions.some(a=>a.bedHeight>.02||a.action==='bedSleep'||a.next==='bedSleep');
  return (group==='toy'||group==='scratch')&&!!auxOwner(group);
}
function furnitureChanged(message){
  $('collectionNotice').textContent=message;
  $('layoutNotice').textContent=message;
  $('shelterType').value=shelterType;
  for(const [id,key] of [['roomBed','bed'],['roomScratch','scratch'],['roomToy','toy'],['roomTower','tower']])$(id).checked=roomOptions[key];
  $('scratchLife').disabled=!roomOptions.scratch;
  roomKey='';collectionRefresh();saveWrite();draw();
}
function collectionStore(group){
  if(!['shelter','tunnel','tower','bed','scratch','toy'].includes(group))return false;
  if(furnitureInUse(group)){furnitureWait();return false;}
  if(group==='shelter')shelterType='none';
  else roomOptions[group]=false;
  if(group==='toy'){playToolStop();toyVX=toyVZ=toyHeight=0;}
  furnitureChanged('収納しました。持ち物から再設置できます。');
  return true;
}
function furnitureFindSpot(draft,old,key){
  const original=draft[key],spots=[];
  for(let x=-6;x<=6;x+=1.5)for(let z=-4;z<=12;z+=2)spots.push([x,z]);
  spots.sort((a,b)=>distance(a,original)-distance(b,original));
  let error;
  for(const p of spots){
    draft[key]=p;error=layoutValidate(draft,old,[key]);
    if(!error)return '';
  }
  draft[key]=original;
  return error;
}
function tunnelPlacement(){
  if(roomOptions.tunnel)return true;
  if(shelterBusy()||towerBusy()){furnitureWait();return false;}
  const old=layoutRead(),draft=layoutRead();
  roomOptions.tunnel=true;
  const error=layoutValidate(draft,old,['tunnel'])&&furnitureFindSpot(draft,old,'tunnel');
  if(error){roomOptions.tunnel=false;furnitureChanged(error);return false;}
  layoutWrite(draft);
  const occupants=[...[{x:posX,z:posZ}],...companions];
  if(tunnelObstacle().some(o=>occupants.some(cat=>distance(o,[cat.x,cat.z])<o[2]))){
    roomOptions.tunnel=false;layoutWrite(old);furnitureWait();return false;
  }
  furnitureChanged('布製トンネルを設置しました。');
  return true;
}
function towerPlacement(enabled){
  if(!enabled)return collectionStore('tower');
  if(roomOptions.tower)return true;
  if(shelterBusy()||towerBusy()){furnitureWait();return false;}
  const old=layoutRead(),draft=layoutRead();
  roomOptions.tower=true;
  let error=layoutValidate(draft,old,['tower']);
  if(error)error=furnitureFindSpot(draft,old,'tower');
  if(error){
    roomOptions.tower=false;
    furnitureChanged('足元と周囲に空間を確保してください。');
    return false;
  }
  layoutWrite(draft);
  const center=[tower.x,tower.z];
  if(distance(center,[posX,posZ])<2.38||companions.some(a=>distance(center,[a.x,a.z])<2.38)){
    layoutWrite(old);roomOptions.tower=false;furnitureWait();return false;
  }
  furnitureChanged('キャットタワーを設置しました。');
  return true;
}
function sideSleepTargets(p,anchor,leg,side,blend){
  const upper=leg.side===side;
  const x=anchor[0]+side*(upper?.04:-.11);
  const y=anchor[1]-(upper?.32:.40);
  const z=anchor[2]+(leg.front?(upper?.53:.61):(upper?-.44:-.52));
  p[0]+=(x-p[0])*blend;p[1]+=(y-p[1])*blend;p[2]+=(z-p[2])*blend;
}
function trialRoomKitten(){
  if(!trialRoom||habitatFirstRun||lifetime.departed||companions.length>=2||breeding.pending)return false;
  const id='trial-kitten-'+crypto.randomUUID(), now=new Date().toISOString();
  const kitten=multiRuntime({id,name:'試験用の子猫',coat,traits:makeTraits(id,false,'female',''),
    personality:'curious',ageMonths:0,limit:200,adoptedAt:now,
    needs:{sat:78,water:78,energy:85,fun:72,trust:55},health:100,x:0,z:0,yaw:0,urge:12,bowel:10});
  const spot=breedBirthPosition(kitten,catMainId());
  if(!spot)return false;
  [kitten.x,kitten.z]=spot;companions.push(kitten);
  catRelationSync();multiRefresh();saveWrite();draw();
  return true;
}
function roomTrialDialog(){
  const panel=habitatEditor('飼育・家具・動作の試験');
  if(!trialRoom){
    const link=document.createElement('a'),url=new URL(location.href);
    url.search='?trial=1';url.hash='';
    link.href=url.href;link.target='_blank';link.rel='noopener';
    link.textContent='別タブで試験用の部屋を開く';
    panel.form.append(link);panel.open();return;
  }
  const status=document.createElement('p');
  status.setAttribute('role','status');
  status.textContent='試験用の部屋です。このタブの再読み込みで試験データを復元します。';
  panel.form.append(status);
  const rows=catSocialRows();
  const choice=habitatSelect(panel.form,'猫',rows.map(r=>careRow(r.id)?.name??r.id));
  const ageOptions=[2,4,8,24,84,120,144,168,180];
  const towerAge=habitatSelect(panel.form,'年齢を試す',ageOptions.map(m=>ageText(m)),3);
  const relationship=document.createElement('p');
  relationship.textContent=catRelationSnapshot().map(r=>r.ids.map(id=>rows.find(cat=>cat.id===id)?.name??id).join(' × ')+' ／ 親密度 '+r.bond.toFixed(1)+' ／ 同居 '+((r.livedTogether??0)/3600).toFixed(1)+'時間').join('、');
  panel.form.append(relationship);
  const commands=[
    ['選択した猫に年齢を適用',()=>{
      const id=rows[Number(choice.value)]?.id;
      const months=ageOptions[Number(towerAge.value)];
      if(id===catMainId()){ageMonths=months;if(!towerBusy()){catScale=calcScale();syncApproaches();}return true;}
      const cat=companions.find(a=>a.id===id);
      if(!cat)return false;
      cat.ageMonths=months;
      return true;
    }],
    ['親密度を低くする',()=>{for(const pair of catRelations)pair.bond=20;return catRelations.length>0;}],
    ['親密度を高くする',()=>{for(const pair of catRelations)pair.bond=85;return catRelations.length>0;}],
    ['同居を3日進める',()=>{for(const pair of catRelations)CatCohabitation.accrue(pair,3*86400);return catRelations.length>0;}],
    ['子猫を迎える',trialRoomKitten],
    ['選択した猫の外見を試す',()=>{appearanceTrial(careRow(rows[Number(choice.value)]?.id));return true;}],
    ['家具を解禁する',()=>{for(const item of collectionItems)collectionOwned.add(item.id);collectionRefresh();saveWrite();return true;}],
    ['伏せ',()=>trialMotion('down')],
    ['横寝',()=>trialMotion('relaxSide')],
    ['丸寝',()=>trialMotion('relaxCurl')],
    ['寝返り',()=>trialMotion('relaxRoll')],
    ['起き上がり',()=>trialMotion('relaxRise')],
    ['タワーへ飛び乗る',()=>towerLabRequest(true)],
    ['タワーから飛び降りる',()=>{if(!towerBusy())return false;towerLabDescend();return true;}],
    ['台の上を歩く',()=>towerLabWalk()],
    ['トンネルへ入る',()=>{
      const id=rows[Number(choice.value)]?.id;
      if(id===catMainId())return tunnelRequest();
      const cat=companions.find(a=>a.id===id);
      return !!cat&&companionTunnelRequest(cat);
    }],
    ['トンネルから出る',()=>{if(!tunnel.main||!shelterBusy())return false;tunnelLeave();return true;}],
  ];
  function trialMotion(action){
    const id=rows[Number(choice.value)]?.id;
    if(id===catMainId()&&!shelterBusy()&&!towerBusy()){
      if(action==='down'){setPose('down');setLife('rest','試験用の伏せ',7);}
      else if(action==='relaxRise')beginLife(action,'試験用の起き上がり');
      else relaxTest(action);
      return true;
    }
    const cat=companions.find(a=>a.id===id);
    if(!cat||action==='relaxRoll')return false;
    multiSet(cat,action==='relaxRise'?'watch':'sleep',7);
    cat.relax73=action==='relaxSide';
    return true;
  }
  for(const [label,run] of commands){
    const button=document.createElement('button');button.type='button';button.textContent=label;
    button.onclick=()=>{if(run())panel.dialog.close();else status.textContent='対象の猫、家具の設置状態、空き枠を確認してください。';};
    panel.form.append(button);
  }
  panel.open();
}
