/* Lightweight extensions of the existing face, toy, bed and shelter systems. */
const playFacePreview={id:null,type:'normal',value:0};
let playTool='',playLastLure=-100,playPointer=null;
const tunnel={side:1,exit:1,hidden:false,waiting:false};
const tunnelLength=1.48,tunnelRadius=.76;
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
  playLastLure=time;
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
function tunnelPoint(u){return shelterWorld([shelter.x+u,shelter.z]);}
function tunnelHeading(side){return -side*Math.PI/2+shelterAngle();}
function tunnelRequest(){
  const options=[-1,1].map(side=>({side,p:tunnelPoint(side*(tunnelLength+1.19))}))
    .filter(v=>pointClear(v.p)).sort((a,b)=>distance(a.p,[posX,posZ])-distance(b.p,[posX,posZ]));
  for(const {side,p} of options){
    tunnel.side=side;
    goLife(p,'shelterInspect','トンネルの入口を調べる');
    if(lifeAction==='move'&&lifeNext==='shelterInspect')return true;
  }
  return false;
}
function tunnelReset(){tunnel.hidden=false;tunnel.waiting=false;}
function tunnelLeave(pending){
  if(pending)shelterPending=pending;
  if(lifeAction==='shelterInspect'){tunnelReset();shelterFinish();return;}
  if(lifeAction!=='shelterExit')shelterExitRequested=true;
}
function tunnelExit(){
  const obstruction=blockers().filter(o=>o[0]!==shelter.x||o[1]!==shelter.z);
  const safe=side=>{
    const p=tunnelPoint(side*(tunnelLength+1.19));
    return pointClear(p)&&clearWith([shelter.x,shelter.z],p,obstruction);
  };
  if(!safe(tunnel.exit)){if(safe(-tunnel.exit))tunnel.exit*=-1;else return false;}
  yaw=targetYaw=tunnelHeading(-tunnel.exit);
  setPose('stand');
  shelterSet('shelterExit','トンネルから頭を先に出す',10);
  return true;
}
function tunnelUpdate(dt){
  if(lifeAction==='shelterInspect'){
    if(lifeElapsed<lifeDuration)return;
    const obstruction=blockers().filter(o=>o[0]!==shelter.x||o[1]!==shelter.z);
    if(!clearWith([posX,posZ],[shelter.x,shelter.z],obstruction)){shelterFinish();return;}
    yaw=targetYaw=tunnelHeading(tunnel.side);
    shelterInside=true;setPose('stand');shelterSet('shelterEnter','頭からトンネルに入る',10);return;
  }
  if(lifeAction==='shelterLook'){
    if(lifeElapsed>=lifeDuration||shelterExitRequested)tunnelExit();
    return;
  }
  const entering=lifeAction==='shelterEnter';
  if(!entering&&lifeAction!=='shelterExit')return;
  const u=shelterLocal([posX,posZ])[0]-shelter.x;
  const destination=entering?0:tunnel.exit*(tunnelLength+1.19);
  const remaining=Math.abs(destination-u);
  const step=Math.min(remaining,dt*(entering?.78:.84)*Math.max(.7,catScale));
  const next=u+Math.sign(destination-u)*step;
  [posX,posZ]=tunnelPoint(next);
  travelMoved=step;travelSpeed=step/Math.max(.001,dt);mode='walk';
  tunnel.hidden=Math.abs(next)<.28;
  if(remaining-step>.0001)return;
  if(!entering){tunnelReset();shelterFinish();return;}
  const decision=Math.random();
  tunnel.exit=decision<.25?tunnel.side:-tunnel.side;
  tunnel.waiting=decision>=.7&&!shelterExitRequested;
  shelterSet('shelterLook','トンネルの中で静かにしている',tunnel.waiting?3.2:.22);
  if(!tunnel.waiting)tunnelExit();
}
function playTunnelMesh(quad){
  const at=(u,h,z)=>{const p=shelterWorld([shelter.x+u,shelter.z+z]);return [p[0],h,p[1]];};
  const tube=(u,a,r)=>at(u,.64+Math.sin(a)*r,Math.cos(a)*r);
  const cuts=[-1.48,-1.34,-.98,-.90,-.48,-.40,.04,.12,.54,.62,1.03,1.11,1.34,1.48];
  for(let i=0;i<cuts.length-1;i++){
    const a=cuts[i],b=cuts[i+1],ring=i===0||i===cuts.length-2||i%2===0;
    for(let j=0;j<14;j++){
      const c=Math.PI*2*j/14,d=Math.PI*2*(j+1)/14;
      quad(tube(a,c,tunnelRadius),tube(b,c,tunnelRadius),tube(b,d,tunnelRadius),tube(a,d,tunnelRadius),ring?'#becabb':'#7a9d90');
      if(i===0||i===cuts.length-2){
        const u=i===0?a:b;
        quad(tube(u,c,tunnelRadius),tube(u,d,tunnelRadius),tube(u,d,.66),tube(u,c,.66),'#45695f');
      }
    }
  }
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
