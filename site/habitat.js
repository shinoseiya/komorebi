/* Shared world clock, interior catalogue and thermal model. No network inputs. */
const Habitat = (() => {
  const hour = 3600000;
  const seasonHours = 90;
  const weatherHours = 4;
  const weatherThresholds = [[.52,.79,1],[.62,.80,1],[.55,.82,1],[.43,.68,.84]];
  const catalogue = {
    wall: ['標準', '漆喰', '若草', '桜色', '藍', '砂色', '板張り', '花柄', '淡灰', 'ミント'],
    floor: ['明るい木', '濃い木', '白木', '畳', 'タイル', '石材', 'カーペット', 'パステル'],
    window: ['洋窓', '格子窓', '丸窓', '大窓', '障子風'],
    frame: ['白木', '胡桃', '白', '墨', '緑'],
    curtain: ['なし', '生成り', '薄桃', '若草', '藍', 'レース', '縞', '短いカフェカーテン'],
    door: ['なし', '木戸', '框戸', 'ガラス戸', '引き戸'],
    trim: ['標準', '白い巾木', '濃い木の柱', '淡い木の柱'],
    view: ['庭', '里山', '並木', '池', '野原', '街並み'],
    light: ['自然光', '暖色', '白色', '淡い琥珀'],
  };
  const themes = {
    ナチュラル: {},
    和室: {wall:1,floor:3,window:4,frame:1,door:4,trim:3,view:1},
    パステル: {wall:3,floor:7,window:2,frame:2,curtain:2,light:2},
    モダン: {wall:8,floor:4,window:3,frame:3,curtain:5,door:3,view:5,light:2},
    カントリー: {wall:7,floor:1,curtain:6,door:2,trim:2,light:1},
    サンルーム: {wall:9,floor:2,window:3,frame:4,curtain:7,view:3,light:3},
  };
  const devices = {
    heater: {n:'ストーブ',home:[-4.6,12],rx:.64,rz:.40,c:'#a77965',range:4,local:6,room:5},
    fan: {n:'扇風機',home:[4.6,12],rx:.58,rz:.40,c:'#8da9a3',range:4,local:-4,room:0},
    meter: {n:'温度計',home:[0,14],rx:.25,rz:.19,c:'#bac5a7',range:0,local:0,room:0},
    warm: {n:'暖かいマット',home:[-3.2,8],rx:1.25,rz:.74,c:'#c88e79',mat:true,local:5,room:0},
    cool: {n:'ひんやりマット',home:[3.2,8],rx:1.25,rz:.74,c:'#82adb8',mat:true,local:-5,room:0},
  };
  const clamp = (v,a,b) => Math.max(a,Math.min(b,v));
  const defaults = Object.fromEntries(Object.keys(catalogue).map(key=>[key,0]));
  const thermalFloor = [0,0,0,.9,-1.5,-1.2,1.5,0];
  const temperatures = [16,29,18,5];
  const weatherNames = ['晴れ','曇り','雨','雪'];
  const seasonNames = ['春','夏','秋','冬'];
  function sanitize(raw, now=Date.now(), rug) {
    const finite = (v,fallback) => Number.isFinite(v)?v:fallback;
    const interior = Object.fromEntries(Object.entries(catalogue).map(([key,items])=>{
      const value=raw?.interior?.[key];
      return [key,Number.isInteger(value)&&value>=0&&value<items.length?value:0];
    }));
    const furniture = Object.fromEntries(Object.entries(devices).map(([key,item])=>{
      let position=raw?.furniture?.[key];
      if (raw?.version!==2) {
        position=item.mat?(raw?.mat===key?(rug??item.home):null):position?.installed===true?item.home:null;
      }
      const valid=Array.isArray(position)&&position.length===2&&position.every(Number.isFinite);
      return [key,valid?position.slice():null];
    }));
    return {version:2,epoch:clamp(finite(raw?.epoch,now),0,now),last:clamp(finite(raw?.last,now),0,now),
      room:clamp(finite(raw?.room,22),4,40),interior,theme:Object.hasOwn(themes,raw?.theme)?raw.theme:'',
      furniture};
  }
  function fraction(n) {
    let value=Math.imul(n|0 ^ 0x513ab22d,0x45d9f3b);
    value=Math.imul(value ^ value>>>16,0x45d9f3b);
    return ((value^value>>>16)>>>0)/4294967296;
  }
  function climate(state, now, override={}) {
    const elapsed=Math.max(0,(now-state.epoch)/hour);
    const season=override.season??Math.floor(elapsed/seasonHours)%4;
    const roll=fraction(Math.floor(elapsed/weatherHours)+Math.floor(state.epoch/hour));
    const weather=override.weather??[...weatherThresholds[season],1].findIndex(threshold=>roll<threshold);
    const date=new Date(now);
    const time=override.time??(date.getHours()+date.getMinutes()/60);
    const dawn=5+[0,-.4,.3,.7][season], dusk=19+[0,.6,-.4,-.9][season];
    const smooth=(a,b,v)=>{const t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t);};
    const daylight=smooth(dawn-.4,dawn+1.4,time)*(1-smooth(dusk-1.5,dusk+.5,time));
    const sunset=smooth(dusk-3,dusk-1.2,time)*(1-smooth(dusk-.7,dusk+.45,time));
    const sun=daylight*[1,.52,.24,.55][weather];
    const outside=override.outside??(temperatures[season]+4*Math.cos((time-14)*Math.PI/12)+[1,0,-2,-4][weather]+
      3*(fraction(Math.floor(elapsed/24)+43)-.5));
    const phase=time<dawn||time>=dusk?'夜':time<9?'朝':time<16?'昼':'夕方';
    return {season,weather,time,daylight,sunset,sun,outside,phase,lamp:phase==='夜',
      sleepy:phase==='夜'?(time>=22||time<4?1:.65):0};
  }
  const activity={rest:.48,move:.28,dozeChance:.17,thermalRetry:38,thermalDelta:3.6};
  function output(key,room) {
    const device=devices[key];
    if(device.local===0)return 0;
    return device.local>0?clamp((23-room)/5,0,1):clamp((room-25)/5,0,1);
  }
  function advance(state,now,override={}) {
    const elapsed=clamp((now-state.last)/hour,0,72);
    const weather=climate(state,now,override);
    const passive=21+(weather.outside-21)*.63+weather.sun*2;
    // The equilibrium of the proportional thermostat avoids oscillation after long absences.
    const heated=state.furniture.heater?clamp((23-passive)/2,0,devices.heater.room):0;
    const target=clamp(passive+heated,5,39);
    state.room=clamp(state.room+(target-state.room)*(-Math.expm1(-elapsed/1.7)),4,40);
    state.last=now;
    return {...weather,room:override.room??state.room};
  }
  function feel(state,env,x,z,cat={}) {
    let correction=thermalFloor[state.interior.floor];
    const near=(p,range)=>p ? Math.max(0,1-Math.hypot(x-p[0],z-p[1])/range):0;
    correction+=near(cat.sun,2.8)*env.sun*3;
    correction+=near(cat.bed,1.7)*2;
    for(const [key,item] of Object.entries(devices)){
      const p=state.furniture[key];
      if(!p||!item.local)continue;
      const contact=item.mat?Number(Math.abs(x-p[0])<=item.rx&&Math.abs(z-p[1])<=item.rz):near(p,item.range);
      correction+=item.local*output(key,env.room)*contact;
    }
    const temperature=env.room+clamp(correction,-7,10);
    const ideal=24+clamp((cat.age??12)-90,0,100)*.016;
    return {temperature,delta:temperature-ideal,comfort:clamp(1-Math.abs(temperature-ideal)/12,0,1)};
  }
  const palette=(season,view)=>[['#c5d9a0','#dbabc2'],['#86b57e','#518c67'],['#c79267','#a95949'],['#c9d9da','#e7edee']][season]
    .map((color,i)=>view===3&&i===0?'#83b3c0':color);
  const floors=[
    ['#e9dbc2','#e5d5b9',.65,3.4],['#966a49','#80583d',.52,3.2],['#f0e9d8','#e5dfce',.72,4],
    ['#c0bc8c','#b8b585',1.65,3.3],['#dee2df','#c5d0cb',1.1,1.1],['#abb0ad','#a0a7a4',1.15,2.2],
    ['#bb938d','#bb938d',2.3,8],['#ecd0bf','#e1d7e8',.95,2.2],
  ];
  const walls=['','#eae5dc','#c2cdb1','#ecd3d6','#8e9ab6','#ddc5a7','#bea080','#ebdce0','#ced2d3','#bfd7ca'];
  const mix=(a,b,t)=>'#'+[1,3,5].map(i=>Math.round(parseInt(a.slice(i,i+2),16)*(1-t)+parseInt(b.slice(i,i+2),16)*t).toString(16).padStart(2,'0')).join('');
  function roomTint(light,env) {
    const tint=[[1,1,1],[1,.982,.95],[.987,1,1],[1,.987,.965]][light];
    return [tint[0],tint[1]*(1-.025*env.sunset),tint[2]*(1-.055*env.sunset)];
  }
  function lampMeshes(state,env,{box,quad},left,right,back,height,wall) {
    const shade=['#fff0c7','#ffda9d','#edf5fc','#ffe5ae'][state.interior.light];
    const z=back+.017, lampX=-.28, width=.53;
    if(env.lamp){
      for(let i=0;i<18;i++){
        const x=left+(right-left)*i/18,end=left+(right-left)*(i+1)/18;
        const reach=Math.max(0,1-Math.abs((x+end)/2-lampX)/4.1);
        quad([x,3.08,z],[end,3.08,z],[end,height,z],[x,height,z],mix(mix(wall,'#615d59',.43),shade,reach*.78));
      }
    }
    box(lampX-width,3.25,back+.13,lampX+width,3.45,back+.43,'#766c5e');
    box(lampX-width+.06,3.22,back+.34,lampX+width-.06,3.34,back+.48,env.lamp?shade:'#d9d1bf');
  }
  function windowMeshes(state,env,{box,quad,ell},back) {
    const {window:style,frame,curtain,door,trim,view}=state.interior;
    const frameColor=['#c5a785','#856748','#e9e6db','#555b60','#86a18a'][frame];
    const width=style===3?5.9:4.05, half=width/2, left=-.28-half, right=-.28+half;
    const low=style===3?.55:.92, high=3.05, center=(low+high)/2, radius=(high-low)/2;
    const sky=mix(mix('#293755',['#b6dae6','#c2c7d0','#a0abbc','#d0d9e9'][env.weather],env.daylight),'#efab8b',env.sunset*.69);
    const greens=palette(env.season,view).map(color=>mix('#253646',color,.29+.71*env.daylight));
    const pane=(a,b,c,d,z,color)=>quad([a,c,z],[b,c,z],[b,d,z],[a,d,z],color);
    const round=style===2;
    const inside=(x,y)=>!round||Math.hypot((x+.28)/radius,(y-center)/radius)<.87;
    const far=back+.13;
    if(round){
      ell(-.28,center,far,radius+.08,radius+.08,.033,frameColor,28,14);
      for(let i=0;i<22;i++){
        const a=low+i*(high-low)/22,b=a+(high-low)/22;
        const span=Math.sqrt(Math.max(0,1-((a+b-2*center)/(2*radius))**2))*radius*.95;
        pane(-.28-span,-.28+span,a,b,far+.04,a<center-.15?greens[0]:sky);
      }
    }else{
      box(left-.09,low-.09,far-.028,right+.09,high+.09,far+.01,frameColor);
      pane(left,right,low,high,far+.035,sky);
      pane(left,right,low,low+.49,far+.046,greens[0]);
    }
    for(let i=0;i<9;i++){
      const x=left+.30+i*(width-.6)/8;
      const y=low+.43+(view===2?.16:0);
      if(!inside(x,y))continue;
      if(view===5)box(x-.13,y-.23,far+.045,x+.15,y+.27+(i%3)*.09,far+.065,greens[1]);
      else if(view===3)ell(x,y-.22,far+.05,.25,.055,.012,greens[1],8,4);
      else if(view===1&&i%2===0)ell(x,y-.28,far+.05,round?.29:.59,.36+(i%3)*.11,.012,greens[1],10,6);
      else if(view===4)ell(x,y-.23,far+.05,.23,.07,.013,greens[1],8,4);
      else if(view===2){
        const trunk=mix(greens[1],'#4e3a3a',.55);
        box(x-.021,y-.22,far+.05,x+.021,y+.11,far+.062,trunk);
        ell(x,y+.14,far+.07,.14,.23,.024,greens[1],8,5);
      }else if(view===0)ell(x,y,far+.05,.18,.13+(i%3)*.07,.02,greens[1],8,4);
    }
    if(env.weather>=2){
      const snowy=env.weather===3;
      const wet=mix(snowy?'#4b596c':'#293755',snowy?'#eef1f4':'#95aab5',env.daylight*.82);
      const span=round?radius*.53:half-.06, y=low+(round?.26:.08);
      pane(-.28-span,-.28+span,y,y+.11,far+.078,wet);
    }
    if(!round){
      const bars=style===1?3:style===4?5:1;
      for(let i=1;i<=bars;i++){const x=left+i*width/(bars+1);box(x-.025,low,far+.09,x+.025,high,far+.13,frameColor);}
      for(let i=1;i<=(style===4?4:style===1?3:1);i++){
        const y=low+i*(high-low)/(style===4?5:style===1?4:2);
        box(left,y-.026,far+.09,right,y+.026,far+.13,frameColor);
      }
    }
    if(curtain){
      const color=['','#ded1b5','#d7a7aa','#adbd98','#8193ad','#eeeae3','#d4b68e','#e2cfbd'][curtain];
      const top=high+.12,bottom=curtain===7?top-.42:high-1.65;
      box(left-.2,top,far+.16,right+.2,top+.05,far+.22,frameColor);
      for(const side of [-1,1])for(let i=0;i<7;i++){
        const x=(side<0?left-.12:right-.39)+i*.079;
        const fold=i%2?far+.22:far+.27;
        box(x,bottom+(i%3)*.07,far+.18,x+.08,top,fold,i%2?color:mix(color,'#81705e',.12));
      }
    }
    if(door){
      const x=4.35,color=['','#a98263','#ba9a7a','#a6a99a','#d1bea0'][door];
      box(x,0,far-.05,x+1.86,2.82,far+.03,frameColor);
      box(x+.09,.05,far+.034,x+1.77,2.71,far+.07,color);
      if(door===2||door===3)box(x+.27,1.05,far+.071,x+1.60,2.51,far+.09,door===3?'#b3ccd0':'#9f7e60');
      if(door===4)box(x+.91,.06,far+.08,x+.95,2.67,far+.11,frameColor);
      ell(x+1.52,1.07,far+.12,.045,.045,.027,'#746352',8,4);
    }
    if(trim>=2)for(const x of [-7.7,7.4])box(x,0,back+.06,x+.22,3.48,back+.23,trim===2?'#9e7e66':'#d2b494');
  }
  return {catalogue,defaults,themes,devices,sanitize,climate,advance,feel,output,activity,roomTint,lampMeshes,
    seasonNames,weatherNames,floors,walls,windowMeshes,lightBlend:mix};
})();
