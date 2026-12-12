import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import test from 'node:test';

const source = await readFile(new URL('../site/cat-care.js', import.meta.url), 'utf8');
const care = runInNewContext(source+'\nCatCare');

test('individual preferences are repeatable, varied and bounded', () => {
  const first=care.profile('cat-a','curious');
  assert.deepEqual(first,care.profile('cat-a','curious'));
  assert.notDeepEqual(first,care.profile('cat-b','curious'));
  assert.ok(care.profile('cat-a','affectionate').affection>care.profile('cat-a','cautious').affection);
  for(const p of ['curious','calm','affectionate','cautious']){
    for(let i=0;i<100;i++)for(const v of Object.values(care.profile('cat-'+i,p)).filter(Number.isFinite))
      assert.ok(v>=.15&&v<=.85);
  }
});

test('gentle touch stays mild while repeated tail contact can lead to refusal', () => {
  const context={traits:care.profile('cat-main','affectionate'),trust:85,fun:80,energy:88,age:12,temp:1,
    sleepy:0,busy:false,seconds:1,speed:1};
  let load=0;
  for(let i=0;i<12;i++){
    const next=care.response(load,'pet',context);
    assert.ok(next.stage<2&&next.pleasant);
    load=next.load;
  }
  const tail=care.response(0,'tail',context);
  assert.ok(tail.stage>0&&tail.stage<3);
  const stages=[];
  load=0;
  for(let i=0;i<14;i++){
    const next=care.response(load,'tail',context);
    stages.push(next.stage);load=next.load;
  }
  assert.ok(stages.includes(3)&&stages.includes(4)&&stages.includes(5));
  assert.equal(care.recover(load,180,context.traits,context.trust),0);
  assert.equal(care.recover(load,-5,context.traits,context.trust),load);
});

test('brush speed and current needs matter, and snacks lose appeal when full', () => {
  const traits=care.profile('cat-brush','calm');
  const context={traits,trust:80,fun:80,energy:85,age:5,temp:1,sleepy:0,busy:false,seconds:1,speed:1};
  const slow=care.response(0,'brush',context);
  const rough=care.response(0,'brush',{...context,speed:9,seconds:12,busy:true,temp:.4,sleepy:1});
  assert.ok(slow.pleasant && !rough.pleasant);
  assert.ok(rough.load>slow.load&&rough.patience<slow.patience);
  assert.ok(care.snackChance(traits,{sat:30,fun:65},0,0)>care.snackChance(traits,{sat:99,fun:65},1,7));
  assert.ok(care.choice(traits,'affection',8,'ball')<care.choice(traits,'affection',0,'ball'));
});

test('triangle depth rejects misses and back faces and favors visible nearer geometry', () => {
  const triangle=(height,cull=true)=>care.depth(2,2,0,0,height,0,10,height,10,0,height,cull);
  assert.ok(triangle(3).z>triangle(2).z);
  assert.equal(care.depth(11,0,0,0,1,0,10,1,10,0,1,true),null);
  assert.equal(care.depth(2,2,0,0,1,10,0,1,0,10,1,true),null);
});
