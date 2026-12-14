import { createRequire } from 'node:module';
import { test } from 'node:test';
import assert from 'node:assert/strict';
const require=createRequire(import.meta.url);
const {towerWeight,accrue,seed}=require('../site/cat-cohabitation.js');
const {calicoColor}=require('../site/cat-appearance.js');

test('tower age bands switch at their exact month boundaries',()=>{
  const months=[0,2.99,3,5.99,6,11.99,12,83.99,84,120,144,179.99,180,240];
  assert.deepEqual(months.map(towerWeight),[0,0,.30,.30,.80,.80,1,1,.70,.40,.15,.15,0,0]);
});
test('old pair backfills once and increases equally online and offline',()=>{
  const pair={bond:20};
  seed(pair,'2026-12-01','2026-12-02',Date.parse('2026-12-05'));
  assert.deepEqual(pair,{bond:44,livedTogether:259200});
  const restored=JSON.parse(JSON.stringify(pair));
  seed(restored,'2026-12-01','2026-12-02',Date.parse('2026-12-06'));
  assert.deepEqual(restored,pair);
  accrue(restored,86400);
  for(let i=0;i<24;i++)accrue(pair,3600);
  assert.ok(Math.abs(restored.bond-pair.bond)<1e-9);
  assert.equal(restored.livedTogether,pair.livedTogether);
});
test('calico has seed-stable asymmetric regions and a white underside',()=>{
  const a={white:2,rare:0};
  const left=calicoColor(a,-.23,1.63,.85,46);
  const right=calicoColor(a,.23,1.63,.85,46);
  assert.deepEqual(left,calicoColor(a,-.23,1.63,.85,46));
  assert.notDeepEqual(left,right);
  assert.notDeepEqual(left,calicoColor(a,-.23,1.63,.85,47));
  assert.deepEqual(calicoColor(a,0,.14,.3,46),[244,239,229]);
  assert.ok(calicoColor({...a,rare:4},-.23,1.63,.85,46)[0]>left[0]);
});
