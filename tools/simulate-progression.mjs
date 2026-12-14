import '../site/progression.js';

const { normalPlan, initialPoints, fees } = globalThis.Progression;
const patterns = { A:[7,8], B:[7,6], C:[5,7], D:[4,7], E:[2,7], F:[1,7] };
const milestones = [180,360,720,1080];
const early = normalPlan.filter(item=>item.day<=180);
const sum = items=>items.reduce((total,item)=>total+item.cost,0);
const essential = ['box','tunnel','catTower','bedPlatform','bedLarge'];
const orders = {
  early:(a,b)=>a.day-b.day||a.cost-b.cost,
  functional:(a,b)=>Number(essential.includes(b.id))-Number(essential.includes(a.id))||a.day-b.day||a.cost-b.cost,
  cheapest:(a,b)=>a.cost-b.cost||a.day-b.day,
  unlock:(a,b)=>a.day-b.day,
};

for(const [name,[days,rate]] of Object.entries(patterns)){
  for(const [order,compare] of Object.entries(orders)){
    for(const lifeEvents of [false,true]){
      const catalog=[...normalPlan].sort(compare);
      const acquired=new Map(), report=[];
      let points=initialPoints, income=initialPoints, nextFee=0, earlyDay=null;
      const events=lifeEvents?[fees.breeding,fees.adoption]:[];
      for(let day=0;day<=1080;day++){
        if(day<1080&&day%7<days){income+=rate;points+=rate;}
        if(day>=90&&nextFee<events.length&&points>=events[nextFee])points-=events[nextFee++];
        const reserve=day>=90&&nextFee<events.length;
        if(!reserve)for(const item of catalog){
          if(day<item.day||acquired.has(item.id)||points<item.cost)continue;
          if(order==='early'&&item.day>180&&!early.every(first=>acquired.has(first.id)))continue;
          points-=item.cost; acquired.set(item.id,day);
        }
        if(earlyDay===null&&early.every(item=>acquired.has(item.id)))earlyDay=day;
        if(milestones.includes(day))report.push({day,income,availableCost:sum(catalog.filter(item=>item.day<=day)),count:acquired.size,points});
      }
      console.log(JSON.stringify({name,order,lifeEvents,earlyDay,essential:Object.fromEntries(essential.map(id=>[id,acquired.get(id)??null])),allDay:acquired.size===catalog.length?Math.max(...acquired.values()):null,report}));
    }
  }
}
