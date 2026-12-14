import assert from 'node:assert/strict';
import test from 'node:test';
import '../site/progression.js';

const P=globalThis.Progression;
const start=new Date(2026,0,1,12).getTime();
const after=days=>start+days*P.DAY;

test('shared daily ledger caps at eight, survives reload and rejects clock rollback',()=>{
  const state=P.sanitize(null,start);
  let gained=0;
  for(let cat=0;cat<3;cat++)for(const key of Object.keys(P.rewards))gained+=P.grant(state,key,start);
  assert.equal(gained,8);
  const restored=P.sanitize(JSON.parse(JSON.stringify(state)),after(2));
  assert.equal(P.grant(restored,'visit',start),0);
  assert.equal(P.grant(restored,'visit',after(2)),1);
  assert.equal(P.grant(restored,'food',after(1)),0);
  assert.deepEqual(restored.earned,['visit']);
});

test('real time milestones, all three years, and the 1450-point early catalogue',()=>{
  const state=P.sanitize(null,start);
  assert.equal(P.initialPoints,30);
  const unlocks=new Set(P.normalPlan.map(item=>item.day));
  for(const day of [3,7,14,21,30,60,90,120,150,180,270,360,450,540,630,720,810,900,990,1080]){
    assert.ok(unlocks.has(day),String(day));
    const item=P.normalPlan.find(item=>item.day===day);
    assert.ok(P.availability(item,state,after(day-1),'spring'));
    assert.equal(P.availability(item,state,after(day),'spring'),'');
  }
  assert.equal(P.normalPlan.filter(item=>item.day<=180).reduce((s,v)=>s+v.cost,0),1450);
  assert.deepEqual(P.expansions,[1,1.2,1.4,1.6,1.8,2,2.2]);
  for(const rate of [8,4])assert.ok(P.initialPoints+rate*(rate===8?180:365)>=1450);
});

test('special arrivals remain stable across loads, end on time, and return',()=>{
  let state=P.sanitize(null,start);
  const item=P.catalog([]).find(item=>item.id===state.arrival.id);
  assert.ok(P.availability(item,state,start,'spring'));
  state=P.sanitize(state,after(2));
  assert.equal(P.availability(item,state,after(2),'spring'),'');
  assert.ok(P.availability(item,state,after(6),'spring'));
  assert.equal(P.sanitize(state,after(62)).arrival.id,item.id);
  state.pantry.treat=2;
  assert.equal(P.sanitize(JSON.parse(JSON.stringify(state)),after(720)).pantry.treat,2);
  assert.equal(P.sanitize(null,after(720),start).startedAt,start);
});
