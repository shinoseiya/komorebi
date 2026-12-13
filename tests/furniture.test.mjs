import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createContext,runInContext} from 'node:vm';
import test from 'node:test';

const load=async name=>readFile(new URL('../site/'+name,import.meta.url),'utf8');
async function fixture(){
  const vm=createContext({});
  runInContext(await load('room-furniture.js'),vm);
  runInContext(`
    const stations={food:[2,3],water:[4,3],rest:[-3,1],scratch:[2,6],toy:[0,4]};
    const layoutDefs={food:{rx:.4,rz:.4,n:'食器'},tower:{rx:2.38,rz:3.17,n:'台'},rug:{rx:1.55,rz:.8,n:'敷物'}};
    const Habitat={devices:{}};
    const ROOM_LAYOUT={xmin:-7,xmax:7,zmin:-5,zmax:18};
    const ROOM_FLOOR={...ROOM_LAYOUT,zmin:-5.55};
    const BOWL_R=.43,catScale=1;
    const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
    const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
    const layoutActive=()=>true, towerBusy=()=>false;
    let roomOptions={}, lifeAction='watch',lifeNext=null,roomKey='';
    let companions=[{id:'a',x:-3,z:3,action:'watch'},{id:'b',x:-4,z:3,action:'watch'}];
    const litterActions=[];
    const sharedAvailable=()=>true;
    const make=(id,kind,p,stored=false)=>({id:'f-'+id,kind,p,stored,variant:0});
  `,vm);
  return code=>runInContext(code,vm);
}

test('additional pieces preserve stable IDs and storage, and legacy saves need no additional pieces',async()=>{
  const run=await fixture();
  assert.equal(run('Furniture.clean(undefined).length'),0);
  assert.equal(run(`
    const existing=[make('one','palm',[5,5]),make('two','palm',[-4,2],true)];
    furnitureInstall(Furniture.clean(JSON.parse(JSON.stringify(existing))));
    furnitureList('palm').length===1&&furnitureBlocks.length===1&&
      furnitureSave()[1].id==='f-two'&&furnitureSave()[1].stored
  `),true);
});

test('plant counts use a shared floor plant allowance and flat pieces do not block movement',async()=>{
  const run=await fixture();
  assert.equal(run(`
    const plants=Array.from({length:4},(_,n)=>make(n,'palm',[0,10+n]));
    const rug=make('rug','mat',[0,4]);
    const window=make('win','windowPlant',[0,-5.21]);
    const hanging=make('hang','hanging',[0,-4.69]);
    furnitureInstall([...plants,rug,window,hanging]);
    const draft={items:[...plants,rug,window,hanging],food:stations.food,rug:[0,4],tower:[0,12]};
    !!furnitureLimit(make('leaf','leaf',[5,5]),draft)&&furnitureBlocks.length===4&&
      !furniturePlacementError(rug,draft)&&
      distance(furnitureRegion(window,[0,10]),window.p)<.001
  `),true);
});

test('two companions can reserve separate bowls and the original position survives a scoped route',async()=>{
  const run=await fixture();
  assert.equal(run(`
    const left=make('left','food',[-3,4]),right=make('right','food',[-4,5]);
    furnitureInstall([left,right]);
    const route=cat=>furnitureCompanionRoute(cat,'eat',item=>{
      if(!item||stations.food!==item.p)return false;
      cat.action='move';cat.next='eat';return true;
    });
    route(companions[0])&&route(companions[1])&&
      furnitureReservation('a')===left&&furnitureReservation('b')===right&&
      furnitureWith(left,()=>furnitureWithoutContext(()=>stations.food[0]))===2&&
      stations.food[0]===2
  `),true);
});

test('same kind temperature devices use the strongest local effect and ignore stored devices',async()=>{
  const vm=createContext({});
  runInContext(await load('habitat.js'),vm);
  assert.equal(runInContext(`
    const data=Habitat.sanitize(null,0,[0,0]);
    data.furniture.heater=[0,0];
    const env={room:10,sun:0};
    const single=Habitat.feel(data,env,0,0);
    const duplicate=Habitat.feel(data,env,0,0,{devices:{heater:[{p:[0,0]}]}});
    single.local===duplicate.local&&single.local>0
  `,vm),true);
});
