import { createRequire } from 'node:module';
import { test } from 'node:test';
import assert from 'node:assert/strict';
const A=createRequire(import.meta.url)('../site/cat-appearance.js');
function rng(seed){
  return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
}
test('all starter presets preserve filters and reject breeding-only options',()=>{
  const random=rng(431);
  for(const preset of Object.keys(A.presets))for(let i=0;i<200;i++){
    const cat=A.candidate({seed:i},preset,{color:8,fur:2,rare:3},random);
    assert.equal(cat.appearance.color,8);
    assert.equal(cat.appearance.fur,2);
    assert.equal(cat.appearance.rare,0);
  }
});
test('old data keeps its default coat, recessive traits survive a generation',()=>{
  assert.equal(A.express(undefined).color,-1);
  const long=A.founder({fur:2,fold:1});
  const carrier=A.inherit(long,A.founder(),rng(33),false);
  assert.equal(A.express(carrier).fur,0);
  let exposed=0;
  const random=rng(86);
  for(let i=0;i<1000;i++)exposed+=Number(A.express(A.inherit(carrier,long,random,false)).fur===2);
  assert.ok(exposed>450&&exposed<550,exposed);
});
test('20,000 births per group measure ordinary and rare-parent expression',()=>{
  const simulate=(left,right,seed)=>{
    const random=rng(seed);
    let hits=0;
    for(let i=0;i<20000;i++)hits+=Number(A.express(A.inherit(left,right,random)).rare>0);
    return hits;
  };
  const standard=A.founder({color:6}),rare=A.founder({rare:2});
  const ordinary=simulate(standard,standard,100);
  const inherited=simulate(rare,standard,100);
  console.log({ordinary,inherited,totalPerGroup:20000});
  assert.ok(ordinary>850&&ordinary<1150,ordinary);
  assert.ok(inherited>2100&&inherited<2700,inherited);
});
