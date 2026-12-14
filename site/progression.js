(() => {
  const DAY = 86400000;
  const initialPoints = 30;
  const fees = { breeding: 150, adoption: 200 };
  const rewards = { visit: 1, food: 1, water: 1, litter: 1, touch: 1, play: 1, care: 2 };
  const expansions = [1, 1.2, 1.4, 1.6, 1.8, 2, 2.2];
  const specialFood = [
    { id: 'treat', name: '特別なおやつ', cost: 3, sat: 2, fun: 6 },
    { id: 'fishMeal', name: '魚のごちそう', cost: 5, sat: 8, fun: 8 },
    { id: 'meatMeal', name: '肉のごちそう', cost: 5, sat: 8, fun: 8 },
    { id: 'feast', name: '豪華な特別食', cost: 10, sat: 14, fun: 12 },
    { id: 'arrivalMeal', name: 'かつおのごちそう', cost: 5, sat: 8, fun: 10, day:0, arrival:true },
  ];
  // Milestones use fixed periods of 30 real days so the economy has the same pace in every time zone.
  const months = count => count * 30;
  const roomStage = days => Math.min(expansions.length-1,Math.max(0,Math.floor(days/months(6))));
  const legacy = {
    box:[3,60], house:[3,60], den:[90,60], tunnel:[7,60], catTower:[14,100], bedPlatform:[21,80],
    foodSquare:[30,35], waterSquare:[30,35], scratchOval:[30,35], foodCream:[30,30], waterCream:[30,30],
    bedRose:[60,45], bedBlue:[60,45], foodPink:[120,30], waterPink:[120,30],
    scratchSisal:[120,45], scratchWood:[120,45], rugSage:[120,40], rugRose:[150,40],
    wallBlue:[150,35], wallFlower:[150,40], fish:[150,40], spool:[150,35], kickDoll:[150,45],
  };
  const designs = [
    ['bedLarge','bed','ふっくら寝床',80,21,'#d5b9a2'],
    ['tunnelPetal','tunnel','花柄トンネル',60,60,'#db9da9'],
    ['towerSage','tower','若草のタワー',100,90,'#93b995'],
    ['tunnelLong','tunnel','ロングトンネル',110,180,'#739f9b',{path:[[-2.65,0],[2.65,0]]}],
    ['nordicBed','bed','北欧風クッション',85,270,'#a0b9c6'],
    ['nordicBowl','food','北欧風の食器',45,270,'#a0b9c6'],
    ['tunnelElbow','tunnel','L字トンネル',135,360,'#b69780',{path:[[-2.45,-.75],[.75,-.75],[.75,1.85]]}],
    ['towerWood','tower','木製風のタワー',125,450,'#af8862'],
    ['woodScratch','scratch','木製シリーズの爪とぎ',55,450,'#b2956f'],
    ['towerThree','tower','3段タワー',165,540,'#baa0c2',{levels:3}],
    ['towerWide','tower','ワイドタワー',135,630,'#8da9bb',{width:1.2}],
    ['tunnelCurve','tunnel','湾曲トンネル',125,630,'#a887ab',{path:[[-2.05,-.6],[-.8,.10],[.65,.50],[2.05,.43]]}],
    ['tunnelLarge','tunnel','大型の湾曲トンネル',165,720,'#85ad92',{path:[[-2.75,-.6],[-1,.43],[.8,.87],[2.65,.68]]}],
    ['linenBed','bed','麻布の寝床',85,810,'#b9a387'],
    ['towerGrand','tower','大型3段タワー',210,900,'#b89b79',{levels:3,width:1.14}],
    ['jadeWater','water','翡翠の水飲み皿',55,990,'#79ab93'],
    ['anniversaryBed','bed','三周年の記念寝床',150,1080,'#c4a1c2'],
    ['springBed','bed','春の花びらクッション',45,0,'#e7abbc',{season:'spring'}],
    ['summerBed','bed','夏空の涼しげな寝床',45,0,'#91c9cb',{season:'summer'}],
    ['autumnBed','bed','秋の木の葉クッション',45,0,'#d6a174',{season:'autumn'}],
    ['winterBed','bed','冬のあったか寝床',45,0,'#cba3b7',{season:'winter'}],
    ['arrivalBed','bed','星明かりのクッション',75,0,'#9697bf',{arrival:true}],
    ['arrivalRug','rug','小さな星のじゅうたん',75,0,'#ad9fc2',{arrival:true}],
    ['arrivalBowl','water','月色のうつわ',55,0,'#b1b9da',{arrival:true}],
    ['arrivalSpool','toy','藍色の糸巻き',55,0,'#686fa0',{arrival:true}],
  ].map(([id,group,name,cost,day,color,style])=>({id,group,name,cost,day,color,desc:'',like:.8,variation:true,...style}));
  const arrivalSettings = { cycle: 12, duration: 4, products: [...designs,...specialFood].filter(v=>v.arrival).map(v=>v.id) };
  function arrival(startedAt, now) {
    const cycle = Math.max(0, Math.floor((now-startedAt)/(arrivalSettings.cycle*DAY)));
    const start = startedAt+(cycle*arrivalSettings.cycle+2+(cycle*7)%4)*DAY;
    return { id: arrivalSettings.products[cycle%arrivalSettings.products.length],
      start, end:start+arrivalSettings.duration*DAY };
  }
  function catalog(base) {
    return [...base.map(item=>{
      const [day,cost] = legacy[item.id] || [0,item.cost];
      return {...item,day,cost,starter:item.cost===0&&!legacy[item.id]};
    }),...designs];
  }

  const normalPlan = [...Object.entries(legacy).map(([id,[day,cost]])=>({id,day,cost})),
    ...designs.filter(item=>!item.season&&!item.arrival)];
  const dayKey = at => {
    const d = new Date(at);
    return d.getFullYear()*10000+(d.getMonth()+1)*100+d.getDate();
  };
  function sanitize(raw, now=Date.now(), fallback=now) {
    const valid = value => Number.isFinite(value)&&value>0;
    const startedAt = valid(raw?.startedAt) ? raw.startedAt : Math.min(valid(fallback)?fallback:now,now);
    const day = Number.isInteger(raw?.day)&&raw.day>=0 ? raw.day : 0;
    const earned = Array.isArray(raw?.earned) ? [...new Set(raw.earned.filter(key=>Object.hasOwn(rewards,key)))] : [];
    const pantry = Object.fromEntries(specialFood.map(({id})=>[id,Math.max(0,Math.min(Number.MAX_SAFE_INTEGER,Math.floor(Number(raw?.pantry?.[id])||0)))]));
    const area = Number.isInteger(raw?.area) ? Math.max(0,Math.min(6,raw.area)) : 0;
    const lastSeen = valid(raw?.lastSeen) ? raw.lastSeen : startedAt;
    return { startedAt, day, earned, pantry, area, lastSeen, arrival:arrival(startedAt,Math.max(now,lastSeen)) };
  }
  function grant(state, key, now) {
    const day = dayKey(now);
    if (!Object.hasOwn(rewards,key)||day<state.day) return 0;
    if (day>state.day) { state.day=day; state.earned=[]; }
    if (state.earned.includes(key)) return 0;
    state.earned.push(key);
    return rewards[key];
  }
  const ageDays = (state,now) => Math.max(0,Math.floor((now-state.startedAt)/DAY));
  function availability(item,state,now,season) {
    const at = Math.max(now,state.lastSeen);
    if(item.day>ageDays(state,at)) return item.day % 30===0 ? (item.day/30)+'か月で解禁' : item.day+'日で解禁';
    if(item.season&&item.season!==season) return '季節外';
    if(item.arrival&&(state.arrival.id!==item.id||at<state.arrival.start||at>=state.arrival.end)) return '入荷待ち';
    return '';
  }
  globalThis.Progression = {DAY,initialPoints,fees,rewards,expansions,months,roomStage,specialFood,catalog,normalPlan,dayKey,sanitize,grant,ageDays,availability,arrival};
})();
