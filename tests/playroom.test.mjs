import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import test from 'node:test';

const load=async(file,expression)=>runInNewContext(await readFile(new URL('../site/'+file,import.meta.url),'utf8')+'\n'+expression);

test('outer and inner upper lids differ during anger while sleep remains a separate override',async()=>{
  const face=await load('playroom.js','({playLidTop,playBlink,playFacePreview})');
  assert.equal(face.playLidTop(.09,0),face.playLidTop(.27,0));
  assert.ok(face.playLidTop(.09,1)<face.playLidTop(.27,1)-.07);
  assert.ok(face.playLidTop(.09,.35)>face.playLidTop(.09,1));
  face.playFacePreview.id='one';face.playFacePreview.type='sleep';face.playFacePreview.value=.8;
  assert.equal(face.playBlink('one',.15),.8);
  assert.equal(face.playBlink('other',.15),.15);
});

test('tower segments start and finish at the two deck elevations and have separate takeoff and contact',async()=>{
  const tower=await load('tower-lab.js','TowerLab');
  const [floor,lower,upper]=tower.decks;
  const a=tower.point(0,0,lower[0],0),b=tower.point(0,0,upper[0],0);
  const angle=Math.atan2(Math.abs(b[0]-a[0]),Math.abs(b[1]-a[1]))*180/Math.PI;
  assert.ok(angle>=20&&angle<=30);
  assert.ok(floor[0]<lower[0]&&lower[0]<upper[0]);
  assert.ok(Math.abs(Math.hypot(b[0]-a[0],b[1]-a[1])-(upper[0]-lower[0]))<1e-9);
  const ground=tower.point(0,0,floor[0],0);
  assert.ok(tower.blockers(0,0,.55).every(([x,z,r])=>Math.hypot(x-ground[0],z-ground[1])>r));
  for(const [from,to] of [[0,1],[1,2],[2,1],[1,0]]){
    const output={};
    assert.equal(tower.sample(from,to,0,output),output);
    assert.equal(output.y,tower.decks[from][1]);
    assert.equal(output.progress,0);
    assert.ok(Math.abs(tower.sample(from,to,1).y-tower.decks[to][1])<1e-9);
    assert.ok(tower.sample(from,to,.83).front>tower.sample(from,to,.22).front);
    assert.ok(tower.sample(from,to,.22).hind>tower.sample(from,to,.83).hind);
    assert.ok(tower.sample(from,to,.5).extend>0);
  }
  assert.ok(tower.sample(0,1,.4).pitch<0&&tower.sample(1,0,.4).pitch>0);
});
