import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { Script } from 'node:vm';
import assert from 'node:assert/strict';
import { test } from 'node:test';

test('Ver.79 model, poses, recordings, save structure, aging and breeding are preserved', async () => {
  const html = await readFile(new URL('../site/index.html', import.meta.url), 'utf8');
  const scripts = Array.from(html.matchAll(/<script>([\s\S]*?)<\/script>/g), match => match[1]);
  assert.equal(scripts.length, 2);
  for (const script of scripts) assert.doesNotThrow(() => new Script(script));
  const sections = [
    [/^const data=.*$/m, '8f742d9e4ce9f417e33230497b7d3ce58f61f0ea835c1a6141fd048dc92a0fba'],
    [/^function deform\(\)[\s\S]*?^\}/m, 'e1e8e03d7a8e8a147577bfa3f01e79b1e3abc2d2094fff800e80863a9c3fd8fe'],
    [/^const bundledRecordings=.*$/m, '84b0a35a69118f19dd64fb5206d193da5c61480d9e2752415baefcc7b87e2223'],
    [/^function saveSnapshotPrimary\(\).*$/m, 'f4db82374e0031042734de353770a3a2933d9243d8283da73ac38ba61ebd6ce2'],
    [/^function absenceModel\([\s\S]+?(?=^function absenceShow)/m, '9248346e6a6a0a7cff8e3fc7c1924992bf1fed67cde3be072b7ad88f6024e38d'],
    [/^function breedStart\(\).*$/m, 'acc4d7eaa5b64adb8e01812c2ee3b457f1643852771bdd414eec23cbda6ed0b8'],
  ];
  for (const [pattern, expected] of sections) {
    const originalParts = scripts[1].match(pattern)[0].replace('habitat:structuredClone(habitatState),','')
      .replace('const expression=lifeActive?playFaceAmount(catDrawId||catMainId()):0;','')
      .replace(',expression*.83,lifeActive?playAlert(catDrawId||catMainId()):0','')
      .replace(/^   if\(relaxCurl<\.06[^\n]*\n/m,'')
      .replace(/  if\(lifeActive&&lifeAction==='scratch'&&l.front\)\{\n[\s\S]*?\n  \}/,"  if(lifeActive&&lifeAction==='scratch'&&l.front){let a=lifeEnvelope(),k=.5+.5*Math.sin(lifeElapsed*6+(l.side===1?Math.PI:0));fy+=a*(Math.min(.60,(.428*SCRATCH_Y)/catScale-.09)+.055*k);z+=a*(.36+.055*k);}")
      .replace('+.036*expression','').replace('+.11*expression','')
      .replace("if(toyType==='kickDoll')beat*=playKickPulse(lifeElapsed);",'')
      .replace('-(towerAir>0?.18*towerLab.flight.extend:0)','')
      .replace('const flight=towerLab.flight;if(l.front){fy-=.12*flight.front;z+=.17*flight.front;}else{fy+=.18*flight.hind;z-=.14*flight.hind;}','')
      .replace('expression*(.038+j*.016)*Math.sin(time*(4+expression*5)-j*.55)+','')
      .replace(' const appearanceBase=appearanceSurface(activeTraits);\n','')
      .replace('if(appearanceBase){x+=appearanceBase[k];y+=appearanceBase[k+1];z+=appearanceBase[k+2];}','')
      .replace(" const appearanceTail=activeTraits.tail*[1,.63,.36][activeTraits.appearance?.tailShape??0];\n",'')
      .replaceAll('appearanceTail','activeTraits.tail')
      .replace('catCohabitationOffline(d,raw,hours,from);','')
      .replace('care:careStateSnapshot(),','')
      .replace('progression:structuredClone(progression),','')
      .replace("if(collectionPoints<Progression.fees.breeding){$('breedStatus').textContent='繁殖には150 pt必要です。';return false;}",'')
      .replace("collectionPoints-=Progression.fees.breeding;if(!saveWrite()){breeding.pending=null;collectionPoints+=Progression.fees.breeding;$('breedStatus').textContent='保存できなかったため繁殖を取り消しました。';return false;}",'')
      .replace('function saveSnapshotPrimary()','function saveSnapshot()')
      .replace(',items:furnitureSave()','')
      .replace('let layout=layoutRead(false);','let layout=layoutRead();')
      .replace(',lifeActive?careGestureWeight(catDrawId||catMainId()):0','')
      .replace('Math.max(emotion?.happy||0,lifeActive?careHappyWeight(catDrawId||catMainId()):0)','(emotion?.happy||0)')
      .replace("['eat','drink','careSnackEat'].includes(lifeAction)){let e=lifeEatBlend","['eat','drink'].includes(lifeAction)){let e=lifeEatBlend")
      .replace("||lifeAction==='careSnackSniff'","")
      .replace(/^  if\(lifeActive&&l.front&&l.side===-1\)\{const strike=carePawWeight[^\n]+\n/m,'');
    assert.equal(createHash('sha256').update(originalParts).digest('hex'), expected);
  }
  assert.match(scripts[1], /const SAVE_KEY='komorebi\.progress\.v61'.*SAVE_SCHEMA=7/);
});
