const CatAppearance=(()=>{
  const coats=['茶トラ','サバトラ','クリーム','淡い単色','白','黒','灰','キジトラ','白黒','茶白','キジ白','サバ白','三毛','サビ'];
  const rare=['シルバー','チョコレート','ポイント','淡色三毛'];
  const presets={
    '日本猫風':{fur:0},
    'アメリカンショートヘア風':{color:1,face:1.08,width:4},
    'ブリティッシュショートヘア風':{color:6,face:1.10,body:1.13,fur:0},
    'スコティッシュフォールド風':{fold:1,face:1.09},
    'ペルシャ風':{fur:2,face:1.10,muzzle:0},
    'メインクーン風':{fur:2,size:1.06,tailBulk:2},
    'ノルウェージャンフォレストキャット風':{fur:2,ear:1.18},
    'ジャパニーズボブテイル風':{tailShape:2},
    'アビシニアン風':{body:.87,ear:1.16,color:7}
  };
  const defaults={color:-1,fur:0,fold:0,tailShape:0,tailBulk:1,muzzle:1,spread:1,mark:2,white:0,width:2,rare:0};
  const max={color:coats.length-1,fur:2,fold:1,tailShape:2,tailBulk:2,muzzle:2,spread:2,mark:4,white:4,width:4,rare:rare.length};
  const odds={unusual:.15,rare:.04,mutation:.01,inheritedBoost:.07};
  function normalize(raw={},allowRare=true){
    return Object.fromEntries(Object.entries(defaults).map(([key,fallback])=>{
      const value=raw?.[key];
      return [key,(allowRare||key!=='rare')&&Number.isInteger(value)&&value>=(key==='color'?-1:0)&&value<=max[key]?value:fallback];
    }));
  }
  function founder(raw){const t=normalize(raw);return [t,{...t}];}
  function alleles(raw){return Array.isArray(raw)&&raw.length===2?raw.map(v=>normalize(v)):founder();}
  function express(raw){
    const [a,b]=alleles(raw);
    return {...a,fur:Math.min(a.fur,b.fur),fold:Math.min(a.fold,b.fold),
      rare:a.rare===b.rare?a.rare:0};
  }
  function inherit(left,right,random,mutate=true){
    const first=alleles(left)[Math.floor(random()*2)],second=alleles(right)[Math.floor(random()*2)];
    const [a,b]=random()<.5?[first,second]:[second,first];
    const roll=random();
    const inherited=[a.rare,b.rare].filter(Boolean);
    const limit=odds.rare+odds.mutation+(inherited.length?odds.inheritedBoost:0);
    if(mutate&&roll<limit){
      const variant=inherited.length?inherited[0]:roll<odds.mutation?3:[1,2,4][Math.floor(random()*3)];
      return [{...a,rare:variant},{...b,rare:variant}];
    }
    if(mutate&&roll<limit+odds.unusual)
      return [{...a,tailBulk:b.tailBulk,mark:Math.round((a.mark+b.mark)/2)},b];
    return [a,b];
  }
  function candidate(base,preset,filters,random){
    const style=presets[preset]??{};
    const appearance=normalize({color:Math.floor(random()*coats.length),fur:Math.floor(random()*3),...style,...filters},false);
    const traits={...base,pattern:'original',appearance};
    for(const key of ['size','face','ear','body'])if(style[key]!==undefined)traits[key]=style[key];
    if(filters.body!==undefined)traits.body=filters.body;
    return traits;
  }
  return {coats,rare,presets,odds,normalize,founder,alleles,express,inherit,candidate};
})();
if(typeof module!=='undefined')module.exports={...CatAppearance,calicoColor};

const appearanceSurfaces=new WeakMap();
function appearanceSurface(traits){
  const a=traits.appearance;
  if(!a||!(a.fur||a.fold||a.tailShape||a.tailBulk!==1||a.muzzle!==1||a.spread!==1))return null;
  if(appearanceSurfaces.has(traits))return appearanceSurfaces.get(traits);
  const delta=new Float32Array(V.length);
  for(let i=0;i<nv;i++){
    const k=i*3,x=V[k],y=V[k+1],z=V[k+2];
    const ear=smooth(1.54,1.79,y)*smooth(.13,.23,Math.abs(x))*headW[i];
    const ruff=smooth(.42,.79,y)*(1-smooth(1.15,1.48,y))*smooth(.22,.60,z)*(1-smooth(.78,.96,z));
    const flank=smooth(.36,.7,y)*(1-smooth(.8,1.25,y))*(1-smooth(.24,.65,z))*(1-tailW[i]);
    const muzzle=smooth(.73,.96,z)*smooth(.84,1.02,y)*(1-smooth(1.28,1.50,y));
    delta[k]=x*(a.fur*(ruff*.14+flank*.045))+Math.sign(x)*ear*(a.spread-1)*.055;
    delta[k+1]=-a.fold*ear*.24-a.fur*ruff*.04*bodyW[i];
    delta[k+2]=a.fold*ear*.12+(a.muzzle-1)*muzzle*.075+a.fur*ruff*.04;
    if(tailW[i]){
      // Expand around the existing tail bones so animation keeps the same centerline.
      const bulk=(a.tailBulk-1)*.24+a.fur*.22+(a.tailShape===2?.12:0);
      const rear=Math.max(0,-z-.86);
      delta[k]+=x*bulk*tailW[i];
      delta[k+1]+=(y-(.62+Math.min(.32,rear*.27)))*bulk*.38*tailW[i];
    }
  }
  appearanceSurfaces.set(traits,delta);
  return delta;
}
function calicoColor(a,x,y,z,seed){
  const smooth=(start,end,value)=>{const t=Math.max(0,Math.min(1,(value-start)/(end-start)));return t*t*(3-2*t);};
  const phase=(seed%4093)*.017;
  const side=(seed%2?1:-1)*x;
  const ripple=.065*Math.sin(8*x+4*z+phase)+.055*Math.sin(11*z-3*y+phase*1.7);
  const crown=smooth(.45,.81,z)*smooth(1.12,1.49,y);
  const saddle=smooth(.49,.88,y)*(1-smooth(.35,.83,z));
  const rear=smooth(.88,1.26,-z);
  const flank=saddle*(.60+.26*Math.sin(z*3.8+5*side+phase)+.14*Math.cos(z*8-y*7+phase));
  const field=Math.max(crown,flank,rear*.92);
  const boundary=.34+a.white*.072+ripple;
  const pigment=smooth(boundary-.045,boundary+.055,field);
  const division=side+.21*Math.sin(3.7*z+phase)*(1-crown)+.11*Math.cos(6*y-4*z+phase);
  const orange=smooth(-.028,.035,division);
  const shade=.96+.04*Math.cos(14*z+8*x+phase);
  const white=[244,239,229],ginger=a.rare===4?[205,166,138]:[181,100,48];
  const dark=a.rare===4?[151,144,153]:[57,46,43];
  return white.map((base,i)=>base*(1-pigment)+(dark[i]*(1-orange)+ginger[i]*orange)*shade*pigment);
}
function appearanceColor(a,r,g,b,x,y,z,seed){
  if(a.rare===4||a.color===12&&!a.rare)return calicoColor(a,x,y,z,seed);
  if(a.color===-1&&!a.rare)return null;
  const palette=[[215,139,65],[158,157,159],[235,202,150],[217,196,174],[241,237,226],
    [48,45,47],[131,138,146],[150,117,75],[53,48,51],[217,139,65],[150,117,75],[155,157,162],
    [221,210,190],[84,62,54]];
  const special=[[207,216,227],[124,80,61],[227,211,181],[220,205,193]];
  const c=special[a.rare-1]??palette[a.color];
  const stripes=[0,1,7,9,10,11].includes(a.color);
  const wave=Math.cos(z*(24-a.width*3)+Math.abs(x)*4+Math.sin(y*9));
  const texture=.78+(r*.3+g*.5+b*.2)/950-(stripes?.24*smooth(.25,.8,wave)*(a.mark+2)/4:0);
  const patch=Math.sin(z*6+x*7)+.55*Math.cos(y*7-x*5);
  let ink=c;
  if(a.color>=12)ink=patch>.37?[188,113,66]:patch<-.46?[71,61,59]:c;
  const socks=(1-smooth(.14+a.white*.045,.26+a.white*.045,y))*smooth(.05,.15,Math.abs(x));
  const bib=smooth(.26-a.white*.065,.64-a.white*.065,z)*smooth(.24,.49,y)*(1-smooth(.92,1.18,y));
  const white=Math.max(socks,bib)*((a.color>=8&&a.color<=11)?1:a.white*.16);
  const point=a.rare===3?Math.max(1-smooth(.12,.63,y),smooth(.8,1.4,-z),smooth(.74,1.1,z)*smooth(1,1.7,y))*.66:0;
  return ink.map((value,i)=>((value*texture)*(1-point)+[77,53,45][i]*point)*(1-white)+[242,238,228][i]*white);
}
