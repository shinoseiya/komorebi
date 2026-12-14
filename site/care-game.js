/* The same contact and care tools serve every rendered resident. */
const careFrame={camera:null,age:0,meshes:new Map(),room:null};
const careProfiles=new Map(), careVisuals=new Map();
const careDefaultProfile=CatCare.profile('komorebi','calm');
let careTool='',careStroke=null,careLast=null,careSoundAt=0;
let careSnack=null,careSnackAt=0;
let careRoomProjection=null,careDebugVisible=false;

const trustCare={strokeRate:.48, playRate:.38, snack:.35, meal:.28,
  clean:.2, request:.85, presence:.025, playWindow:14};
let trustPlayUntil=-1, trustPresence=0;
function trustChange(n,amount){n.trust=clamp(n.trust+amount,0,100);}
function trustForResidents(amount){
  if(!lifetime.departed)trustChange(needs,amount(needs,lifeAction));
  for(const cat of companions)trustChange(cat.needs,amount(cat.needs,cat.action));
}
function trustPlayStart(){trustPlayUntil=time+trustCare.playWindow;}
function trustPlay(n,dt){
  if(time<trustPlayUntil&&!document.hidden){trustChange(n,trustCare.playRate*dt);progressionAward('play');}
}
function trustStay(dt){
  if(document.hidden)return;
  trustPresence+=Math.min(dt,.1);
  if(trustPresence<60)return;
  trustPresence-=60;
  trustForResidents(n=>n.sat>=40&&n.water>=40?trustCare.presence:0);
}
function careProfile(id,p){
  const cached=careProfiles.get(id);
  if(cached?.p===p)return cached.traits;
  const traits=CatCare.profile(id,p);
  careProfiles.set(id,{p,traits});
  return traits;
}
function careRow(id){
  if(id===catMainId()&&!lifetime.departed)return {id,main:true,x:posX,z:posZ,scale:catScale,
    ageMonths,needs,personality,action:lifeAction,name:lifetime.name};
  const a=companions.find(cat=>cat.id===id);
  return a?{...a,a,scale:multiScale(a)}:null;
}
function careStateSnapshot(){
  const result={};
  for(const row of catSocialRows()){
    const state=contactState73(row.id);
    if(state.load>0||state.until>time)result[row.id]={
      load:state.load,wait:Math.max(0,state.until-time),at:state.wall,
    };
  }
  return result;
}
function careRestore(raw){
  contact73.clear();
  careProfiles.clear();
  careVisuals.clear();
  careCancel();
  careSnack=null;careSnackAt=0;careFrame.meshes.clear();roomKey='';
  if(!raw||typeof raw!=='object')return;
  for(const id of [catMainId(),...companions.map(a=>a.id)]){
    const saved=Object.hasOwn(raw,id)?raw[id]:null, row=careRow(id);
    if(!row||!Number.isFinite(saved?.load)||!Number.isFinite(saved.at))continue;
    const wall=Date.now(), elapsed=Math.max(0,(wall-saved.at)/1000);
    const load=CatCare.recover(Math.max(0,Math.min(12,saved.load)),elapsed,careProfile(id,row.personality),row.needs.trust);
    const wait=Number.isFinite(saved.wait)?Math.max(0,Math.min(60,saved.wait)-elapsed):0;
    if(load>0||wait>0)contact73.set(id,{at:time,wall,load,until:time+wait});
  }
}
function careRecover(id,state,now){
  const cached=careProfiles.get(id);
  state.load=CatCare.recover(state.load,(now-state.wall)/1000,cached?.traits??careDefaultProfile,state.trust??35);
  state.wall=now;
}
function careFrameStart(){
  careFrame.age++;
  careFrame.camera=sceneCamera(canvas.clientWidth,canvas.clientHeight);
}
function careCapture(){
  if(!lifeActive||habitatFirstRun||lifetime.departed)return;
  const id=catDrawId||catMainId();
  let mesh=careFrame.meshes.get(id);
  if(!mesh){mesh={vertices:new Float32Array(P.length)};careFrame.meshes.set(id,mesh);}
  mesh.vertices.set(P);
  mesh.frame=careFrame.age;mesh.x=posX;mesh.z=posZ;mesh.yaw=yaw;mesh.scale=catScale;
}
function careProject(vertices,offsetX=0,offsetZ=0,angle=0){
  const projected=new Float32Array(vertices.length),camera=careFrame.camera;
  const cx=canvas.clientWidth*.5,cy=canvas.clientHeight*.5,scale=camera.scale;
  const c=Math.cos(angle),s=Math.sin(angle);
  for(let i=0;i<vertices.length;i+=3){
    const x=c*vertices[i]+s*vertices[i+2]+offsetX,z=-s*vertices[i]+c*vertices[i+2]+offsetZ,y=vertices[i+1]-.89;
    projected[i]=cx+(x-camera.x)*scale;
    projected[i+1]=cy-(y*camera.cos-z*camera.sin-camera.y)*scale;
    projected[i+2]=y*camera.sin+z*camera.cos;
  }
  return projected;
}
function careFace(v,x,y,a,b,c,cull){
  return CatCare.depth(x,y,v[a],v[a+1],v[a+2],v[b],v[b+1],v[b+2],v[c],v[c+1],v[c+2],cull);
}
function careHit(x,y){
  if(!careFrame.camera||!lifeActive||habitatFirstRun)return null;
  const candidates=[];
  for(const [id,mesh] of careFrame.meshes){
    if(mesh.frame!==careFrame.age)continue;
    const projected=careProject(mesh.vertices,mesh.x,mesh.z,mesh.yaw);
    candidates.push({id,mesh,projected});
  }
  let room;
  for(const [dx,dy] of [[0,0],[-5,0],[5,0],[0,-5],[0,5]]){
    let best=null;
    for(const {id,mesh,projected} of candidates){
      if((dx||dy)&&mesh.scale>.82)continue;
      for(let i=0;i<F.length;i+=3){
        const a=F[i]*3,b=F[i+1]*3,c=F[i+2]*3;
        const hit=careFace(projected,x+dx,y+dy,a,b,c,true);
        if(!hit||best&&hit.z<=best.depth)continue;
        const originalZ=(1-hit.u-hit.v)*V[a+2]+hit.u*V[b+2]+hit.v*V[c+2];
        best={id,part:originalZ< -1.08?'tail':'body',depth:hit.z};
      }
    }
    if(!best)continue;
    if(careFrame.room){
      if(!room){
        const camera=careFrame.camera;
        const key=[canvas.clientWidth,canvas.clientHeight,camera.scale,camera.x,camera.y,camera.cos,camera.sin].join(':');
        if(careRoomProjection?.mesh!==careFrame.room||careRoomProjection.key!==key)
          careRoomProjection={mesh:careFrame.room,key,vertices:careProject(careFrame.room.p)};
        room=careRoomProjection.vertices;
      }
      for(let i=0;i<room.length;i+=9){
        if(Math.max(room[i+2],room[i+5],room[i+8])<=best.depth+.007)continue;
        const cover=careFace(room,x+dx,y+dy,i,i+3,i+6,false);
        if(cover?.z>best.depth+.007){best=null;break;}
      }
    }
    if(best)return best;
  }
  return null;
}
function careGestureWeight(id){
  const reaction=careVisuals.get(id);
  if(!reaction)return 0;
  const age=time-reaction.time;
  return age<1.05?Math.sin(Math.PI*Math.min(1,age/1.05))*reaction.stage/5:0;
}
function carePawWeight(id){
  const reaction=careVisuals.get(id);
  if(!reaction?.swat)return 0;
  const age=time-reaction.time;
  return age>.06&&age<.43?Math.sin(Math.PI*(age-.06)/.37):0;
}
function careHappyWeight(id){
  const effect=careVisuals.get(id);
  return effect?.pleasant?Math.max(0,1-(time-effect.time)/1.25)*.56:0;
}
function careEngaged(id){
  return careStroke?.cat===id&&careStroke.stroking||time<(careVisuals.get(id)?.hold??0);
}
function careChoice(id,p,action){
  return CatCare.choice(careProfile(id,p),action,contactState73(id).load,toyType==='kickDoll'?toyType:toyKind());
}
function careReact(id,kind,speed=0,seconds=0,credit=0){
  const row=careRow(id);
  if(!row)return false;
  const state=contactState73(id),traits=careProfile(id,row.personality);
  const aboveFloor=row.main&&['towerWatch','towerNap'].includes(row.action);
  const busy=['eat','drink','careSnackEat','litterUse','relaxRise'].includes(row.action)||
    litterActions.includes(row.action)||row.action==='move'||row.action.startsWith('cat')||
    row.needs.water<38||row.needs.sat<32&&foodStock>0||row.main&&(shelterBusy()||towerBusy()&&!aboveFloor);
  const resting=aboveFloor||['rest','sleep','bedSleep','coolRest','catRest','doze',...relaxActions].includes(row.action);
  const ready=habitatFeel(row.x,row.z,row.ageMonths).activity;
  state.trust=row.needs.trust;
  const result=CatCare.response(state.load,kind,{traits,trust:row.needs.trust,fun:row.needs.fun,
    energy:row.needs.energy,age:row.ageMonths,temp:ready,sleepy:Math.max(resting?.7:0,habitatNow.sleepy),
    busy,seconds,speed,hungry:row.needs.sat<45});
  state.load=result.load;
  careLast={id,kind,stage:result.stage};
  if(result.pleasant&&time>=state.until){
    trustChange(row.needs,trustCare.strokeRate*credit);if(credit>0)progressionAward('touch');
    if(row.action==='attentionAsk'&&credit>0&&time>=(state.trustRequestAt??0)){
      trustChange(row.needs,trustCare.request);
      state.trustRequestAt=time+20;
    }
    row.needs.fun=clamp(row.needs.fun+.58,0,100);
    attentionContact71(id);
    if(row.main){
      touchPetStrength=result.patience;
      if(resting){if(gesture==='none')startGesture('blink');}
      else if(lifeAction!=='ownerPet')beginLife('ownerPet','静かになでてもらう');
      if(lifeAction==='ownerPet')lifeDuration=Math.max(lifeDuration,lifeElapsed+.8);
    }else if(row.action==='pet')row.a.duration=Math.max(row.a.duration,row.a.elapsed+.8);
    else if(!resting)multiSet(row.a,'pet',2.4);
    careVisuals.set(id,{stage:0,time,hold:time+.8,pleasant:true});
    if(time>=careSoundAt){audioRate('purr',3,.13);careSoundAt=time+2.8;}
  }else if(result.stage>=1){
    const old=careVisuals.get(id), renewed=!old||result.stage>old.stage||time-old.time>.85;
    if(renewed)careVisuals.set(id,{stage:result.stage,time,hold:time+.6,swat:result.stage>=4&&!busy&&!resting});
    if(result.stage>=3){
      state.until=Math.max(state.until,time+(result.stage>=4?20:7));
      row.needs.fun=clamp(row.needs.fun-(result.stage>=4?.6:.3),0,100);
      if(result.stage===5)row.needs.trust=clamp(row.needs.trust-.18,0,100);
      if(time>=careSoundAt){audioRate(result.stage>=4?'hiss':'complain',2.7,.26);careSoundAt=time+2.7;}
      if(result.stage>=4&&!busy&&renewed){
        if(row.main){
          rejectSide=1;
          beginLife('ownerReject','手から距離を取る');
        }else{
          const exits=[[-1.8,0],[1.8,0],[0,2.5],[0,-2.5]].map(([x,z])=>[row.x+x,row.z+z]);
          if(!multiRoute(row.a,'careAvoid',exits))multiSet(row.a,'ownerDecline',2.6);
        }
      }
      if(result.stage>=4){careCancel();return false;}
    }
  }
  return true;
}
function careStart(id,hit,x,y){
  const row=careRow(hit.id);
  if(!row)return;
  careStroke={id,cat:hit.id,x,y,last:performance.now(),start:performance.now(),stroking:false,origin:[row.x,row.z]};
  if(hit.part==='tail'&&!careTool)careReact(hit.id,'tail');
  if(careTool==='brush')careShowBrush(x,y);
}
function careMove(e,x,y){
  const stroke=careStroke, now=performance.now();
  if(!stroke||stroke.id!==e.pointerId)return;
  const movement=Math.hypot(x-stroke.x,y-stroke.y);
  if(movement<1.4||movement<22&&now-stroke.last<130)return;
  const hit=careHit(x,y);
  if(hit?.id!==stroke.cat){careCancel();return;}
  const credit=Math.min(.22,(now-stroke.last)/1000);
  const speed=movement/Math.max(1,screenScale())/Math.max(.012,(now-stroke.last)/1000);
  stroke.last=now;stroke.x=x;stroke.y=y;stroke.stroking=true;
  if(careTool==='brush'&&hit.part==='tail'){careHideBrush();return;}
  if(careTool==='brush')careShowBrush(x,y);
  careReact(hit.id,careTool==='brush'?'brush':hit.part==='tail'?'tail':'pet',speed,(now-stroke.start)/1000,credit);
}
function careShowBrush(x,y){
  const brush=$('careBrush');
  brush.hidden=false;
  brush.style.transform='translate('+x+'px,'+y+'px) rotate(-32deg)';
}
function careHideBrush(){if($('careBrush'))$('careBrush').hidden=true;}
function careCancel(){careStroke=null;careHideBrush();}
function careSelectTool(tool){
  careCancel();careTool=tool;
  $('careToolStatus').hidden=!tool;
  $('careToolLabel').textContent=tool==='brush'?'ブラシでそっとなぞる':tool==='snack'?'床をタップして置く':'';
}
function careDrop(x,y){
  const p=screenWorld(x,y,0);
  if(careSnack||time<careSnackAt||!pointClear(p))return false;
  careSnack={p,until:time+55,claim:null,tried:new Set()};
  careSnackAt=time+35;roomKey='';
  return true;
}
function careSnackOffer(id){
  const snack=careSnack,row=careRow(id);
  if(!snack||!row||snack.claim||snack.tried.has(id)||distance(snack.p,[row.x,row.z])>10)return false;
  snack.tried.add(id);
  if(Math.random()>CatCare.snackChance(careProfile(id,row.personality),row.needs,habitatNow.sleepy,contactState73(id).load))return false;
  const targets=[[0,-.94],[0,.94],[-.94,0],[.94,0]].map(([x,z])=>[snack.p[0]+x*row.scale,snack.p[1]+z*row.scale]).filter(pointClear);
  if(!targets.length)return false;
  snack.claim=id;
  if(row.main){
    targets.sort((a,b)=>distance([row.x,row.z],a)-distance([row.x,row.z],b));
    goLife(targets[0],'careSnackSniff','おやつの匂いを確かめる');
    if(lifeNext==='careSnackSniff')return true;
  }else if(multiRoute(row.a,'careSnackSniff',targets))return true;
  snack.claim=null;
  return false;
}
function careSnackReach(id){
  const row=careRow(id);
  return !!(careSnack?.claim===id&&row&&distance(careSnack.p,[row.x,row.z])<1.65*row.scale);
}
function careSnackEat(id){
  if(!careSnackReach(id))return false;
  const row=careRow(id);
  row.needs.sat=Math.min(100,row.needs.sat+2);
  row.needs.fun=Math.min(100,row.needs.fun+3);
  trustChange(row.needs,trustCare.snack);
  careSnack=null;roomKey='';
  return true;
}
function careSnackMesh(box){
  if(!careSnack)return;
  const [x,z]=careSnack.p;
  for(const dx of [-.08,.06])box(x+dx-.038,.008,z-.075,x+dx+.038,.064,z+.024,'#aa724d');
}
function careTick(){
  if(careSnack){
    const row=careSnack.claim&&careRow(careSnack.claim);
    if(time>=careSnack.until){careSnack=null;roomKey='';}
    else if(careSnack.claim&&(!row||!['careSnackSniff','careSnackEat'].includes(row.action)&&
      !(row.action==='move'&&(row.main?lifeNext:row.a.next)==='careSnackSniff')))careSnack.claim=null;
  }
  if(careStroke&&performance.now()-careStroke.last>600){
    const row=careRow(careStroke.cat);
    if(!row||distance(careStroke.origin,[row.x,row.z])>Math.max(.65,row.scale))careCancel();
    else careStroke.stroking=false;
  }
}
function careOnboarding(){
  const first=$('careWelcome');
  if(!first)return;
  first.hidden=!habitatFirstRun;
  const art=first.querySelector('.careWelcomeArt');
  if(!habitatFirstRun||!art||art.dataset.requested)return;
  art.dataset.requested='true';
  art.addEventListener('load',()=>{art.hidden=false;},{once:true});
  art.addEventListener('error',()=>{art.hidden=true;},{once:true});
  art.src='./assets/title.webp';
}
function careDrawDiagnostics(){
  if(!careDebugVisible)return;
  const overlay=$('careOverlay');
  overlay.setAttribute('viewBox','0 0 '+canvas.clientWidth+' '+canvas.clientHeight);
  overlay.replaceChildren();
  for(const [id,mesh] of careFrame.meshes){
    if(mesh.frame!==careFrame.age)continue;
    const vertices=careProject(mesh.vertices,mesh.x,mesh.z,mesh.yaw);
    for(const tail of [false,true]){
      let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
      for(let i=0;i<vertices.length;i+=3){
        if((V[i+2]<-1.08)!==tail)continue;
        left=Math.min(left,vertices[i]);right=Math.max(right,vertices[i]);
        top=Math.min(top,vertices[i+1]);bottom=Math.max(bottom,vertices[i+1]);
      }
      if(!Number.isFinite(left))continue;
      const rect=document.createElementNS('http://www.w3.org/2000/svg','rect');
      for(const [key,value] of Object.entries({x:left,y:top,width:right-left,height:bottom-top,fill:'none',
        stroke:tail?'#ab5e39':id===careStroke?.cat?'#2d6451':'#577a3b','stroke-width':2,'stroke-dasharray':tail?'4 3':'none'}))
        rect.setAttribute(key,value);
      overlay.append(rect);
    }
  }
}
function careDiagnostics(){
  const panel=habitatEditor('猫との触れ合いを確認');
  const data=document.createElement('pre');
  data.style.whiteSpace='pre-wrap';
  for(const row of catSocialRows()){
    const profile=careProfile(row.id,row.personality),state=contactState73(row.id);
    const feel=habitatFeel(row.x,row.z,row.ageMonths);
    data.textContent+=[row.id+' / '+row.ageMonths.toFixed(1)+'か月',
      '性格 '+row.personality+' / '+JSON.stringify(profile),
      '親密度 '+row.needs.trust.toFixed(1)+'・機嫌 '+row.needs.fun.toFixed(1)+'・不快感 '+state.load.toFixed(2),
      '行動 '+row.action+(row.main?' / '+lifeReason:''),
      '回復待ち '+Math.max(0,state.until-time).toFixed(1)+'秒・体感 '+feel.temperature.toFixed(1)+'℃・活動量 '+Math.round(feel.activity*100)+'%',
    ].join('\n')+'\n\n';
  }
  data.textContent+='直前の接触 '+JSON.stringify(careLast)+'\n現在の対象 '+(careStroke?.cat??'なし')+'\n夜の眠気 '+habitatNow.sleepy;
  const bounds=document.createElement('button');
  bounds.type='button';
  bounds.textContent=careDebugVisible?'判定範囲を隠す':'身体と尻尾の範囲を表示';
  bounds.onclick=()=>{
    careDebugVisible=!careDebugVisible;
    $('careOverlay').toggleAttribute('hidden',!careDebugVisible);
    panel.dialog.close();
    draw();
  };
  panel.form.append(data,bounds);
  panel.open();
}
