import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const source = await readFile(new URL('../site/habitat.js', import.meta.url), 'utf8');
const habitat = runInNewContext(source + '\nHabitat');
const hour = 3600000;
const epoch = Date.UTC(2026, 0, 1);
const fresh = () => habitat.sanitize(undefined, epoch);

test('legacy and malformed environment fields get safe, independent defaults', () => {
  const restored = habitat.sanitize({
    room: 90, last: epoch + hour, interior: {wall: 99, floor: 3},
    furniture: {heater: {on: true}, fan: {installed: true, on: true}},
  }, epoch);
  assert.equal(restored.room, null);
  assert.equal(restored.last, epoch);
  assert.equal(restored.interior.wall, 0);
  assert.equal(restored.interior.floor, 3);
  assert.equal(restored.furniture.heater, null);
  assert.deepEqual(Array.from(restored.furniture.fan), [4.6,12]);
  assert.deepEqual(Object.values(habitat.catalogue).map(items => items.length), [10,8,5,5,8,5,4,6,4]);
  assert.equal(Object.keys(habitat.themes).length, 6);
});

test('version 1 placement migrates once and preserves world data', () => {
  const legacy={version:1,epoch:epoch-hour,last:epoch,room:16,interior:{floor:3},mat:'warm',
    furniture:{heater:{installed:true,on:false},kotatsu:{installed:true,on:true},meter:{installed:true}}};
  const migrated=habitat.sanitize(legacy,epoch,[2,7]);
  assert.equal(migrated.version,3);
  assert.equal(migrated.epoch,legacy.epoch);
  assert.equal(migrated.interior.floor,3);
  assert.deepEqual(Array.from(migrated.furniture.warm),[2,7]);
  assert.deepEqual(Array.from(migrated.furniture.heater),[-4.6,12]);
  assert.equal(Object.hasOwn(migrated.furniture,'kotatsu'),false);
  assert.deepEqual(habitat.sanitize(migrated,epoch),migrated);
  const v2=habitat.sanitize({...legacy,version:2,furniture:{heater:[2,7],fan:null,warm:[3,8]}},epoch);
  assert.deepEqual(Array.from(v2.furniture.heater),[2,7]);
  assert.deepEqual(Array.from(v2.furniture.warm),[3,8]);
  assert.equal(v2.furniture.fan,null);
  assert.equal(v2.furniture.cooler,null);
});

test('seasons follow a 15-day world year and weather survives restart', () => {
  const state = fresh();
  const settings = JSON.parse(JSON.stringify(state));
  for (const [i, season] of [0, 1, 2, 3, 0].entries()) {
    const time = epoch + 90 * i * hour;
    assert.equal(habitat.climate(state, time).season, season);
  }
  for (let i = 0; i < 360; i += 4) {
    const start = epoch + i * hour;
    const first = habitat.climate(state, start);
    const later = habitat.climate(habitat.sanitize(settings, start), start + hour / 2);
    assert.equal(first.weather, later.weather);
    if (first.weather === 3) assert.equal(first.season, 3);
  }
  const winterWeather = Array.from({length: 220}, (_, i) => {
    const time = epoch + (272 + Math.floor(i / 22) * 360 + (i % 22) * 4) * hour;
    return habitat.climate(state, time).weather;
  });
  assert.ok(winterWeather.includes(3));
});

test('local time drives gradual lighting and simulated season drives temperatures', () => {
  const climate = (time, season = 0) => habitat.climate(fresh(), epoch, {time, season, weather: 0});
  for (const [time, phase] of [[7,'朝'],[12,'昼'],[17,'夕方'],[23,'夜']]) assert.equal(climate(time).phase, phase);
  assert.ok(climate(5.5).daylight > 0 && climate(5.5).daylight < climate(12).daylight);
  assert.ok(climate(17.5).sunset > climate(12).sunset);
  assert.ok(climate(12, 1).outside - climate(12, 3).outside >= 20);
  assert.equal(climate(12).lamp,false);
  assert.equal(climate(23).lamp,true);
  assert.ok(climate(23).sleepy > climate(20).sleepy);
  assert.equal(climate(7).sleepy,0);
  assert.deepEqual(habitat.roomTint(0,climate(23)),habitat.roomTint(0,climate(12)));
  const lampColor=env=>{
    const colors=[];
    habitat.lampMeshes(fresh(),env,{box:(...args)=>colors.push(args.at(-1)),quad:(...args)=>colors.push(args.at(-1))},-8,8,-5.55,3.48,'#d5bba9');
    return colors;
  };
  assert.ok(lampColor(climate(23)).length>lampColor(climate(12)).length);
  assert.notEqual(lampColor(climate(23)).at(-1),lampColor(climate(12)).at(-1));
});

test('room starts at the seasonal baseline and promptly follows a season boundary or long absence', () => {
  const day={time:12,weather:0};
  const summer=habitat.advance(fresh(),epoch+90*hour,day);
  const winter=habitat.advance(fresh(),epoch+270*hour,day);
  assert.equal(summer.room,summer.roomTarget);
  assert.equal(winter.room,winter.roomTarget);
  assert.ok(summer.room>=26 && summer.room<=35);
  assert.ok(winter.room>=5 && winter.room<=15);
  assert.ok(summer.room-winter.room>=17);
  const state = fresh();
  const autumn=habitat.advance(state,epoch+269.99*hour,day);
  const cold=habitat.advance(state,epoch+270*hour,day);
  assert.ok(autumn.room-cold.room>=7);
  const night=habitat.advance(state,epoch+270.02*hour,{time:23,weather:3});
  assert.ok(night.room<cold.room && night.room>night.roomTarget);
  const returning=habitat.advance(state,epoch+90090*hour,day);
  assert.equal(returning.room,returning.roomTarget);
});

test('heater alters only nearby temperatures, retreats in hot weather and raises local activity', () => {
  const winter={time:17,weather:1};
  const time=epoch+276*hour;
  const empty=fresh(), furnished=fresh();
  furnished.furniture.heater=[0,0];
  const cold=habitat.advance(empty,time,winter);
  assert.equal(habitat.advance(furnished,time,winter).room,cold.room);
  const close=habitat.feel(furnished,cold,1.7,0), outside=habitat.feel(furnished,cold,5.5,0);
  assert.ok(close.temperature-cold.room>8);
  assert.ok(close.activity>outside.activity);
  assert.equal(outside.temperature,cold.room);
  assert.equal(habitat.feel(furnished,{room:30,sun:0},1.7,0).local,0);
});

test('cooler and fan affect their own surroundings and storage persists across reload', () => {
  const state=fresh(), hot={room:30,sun:0};
  state.furniture.fan=[-3,3];
  state.furniture.cooler=[3,3];
  assert.equal(habitat.feel(state,hot,-3,3).local,-4);
  assert.equal(habitat.feel(state,hot,3,3).local,-8);
  assert.equal(habitat.feel(state,hot,0,12).local,0);
  assert.equal(habitat.feel(state,{room:15,sun:0},3,3).local,0);
  assert.ok(habitat.feel(state,hot,3,4.7).activity>habitat.feel(state,hot,0,12).activity);
  state.furniture.cooler=[3,10];
  assert.equal(habitat.feel(state,hot,3,3).local,0);
  assert.equal(habitat.feel(state,hot,3,10).local,-8);
  state.furniture.cooler=null;
  const restored=habitat.sanitize(JSON.parse(JSON.stringify(state)),epoch);
  assert.equal(restored.furniture.cooler,null);
  assert.equal(habitat.feel(restored,hot,3,10).local,0);
  restored.furniture.cooler=[3,10];
  assert.equal(habitat.feel(restored,hot,3,10).local,-8);
  state.furniture.heater = null;
  assert.equal(habitat.advance(restored,epoch+100*hour).room,habitat.advance(fresh(),epoch+100*hour).room);
});

test('mats require contact and household temperature caps overlapping effects', () => {
  const state = fresh();
  const env = {room: 16, sun: 1};
  const cat = {sun: [0,0]};
  state.furniture.warm = [0,0];
  state.furniture.heater = [0,0];
  state.interior.floor = 6;
  assert.equal(habitat.feel(state, env, 0, 0, cat).local, 13);
  state.furniture.warm = null;
  state.furniture.heater = null;
  state.furniture.cool = [0,0];
  state.interior.floor = 4;
  assert.equal(habitat.feel(state, env, 0, 0).temperature, 14.5);
  assert.equal(habitat.feel(state, {room:30,sun:0}, 0,0).temperature, 23.5);
  assert.equal(habitat.feel(state, {room:30,sun:0}, 0,1).temperature, 28.5);
});

test('thermal activity interpolates and its action weights combine gently with night', () => {
  for(const [temperature,activity] of [[5,.20],[10,.35],[12.5,.50],[15,.65],[20,.95],[24,1],[26,.95],[28,.80],[30,.60],[35,.30],[40,.15]]) {
    assert.ok(Math.abs(habitat.activityAt(temperature)-activity)<1e-9);
  }
  const day={phase:'昼',sleepy:0},night={phase:'夜',sleepy:1};
  const weights=(temperature,env,action)=>habitat.actionWeight(action,habitat.activityAt(temperature),env);
  for(const extreme of [8,35]){
    assert.ok(weights(extreme,day,'walk')<weights(24,day,'walk'));
    assert.ok(weights(extreme,day,'toy')<weights(24,day,'toy'));
    assert.ok(weights(extreme,day,'rest')>weights(24,day,'rest'));
    assert.equal(weights(extreme,night,'walk'),weights(extreme,day,'walk'));
    assert.ok(weights(extreme,night,'doze')<1.73);
    assert.equal(weights(extreme,night,'drink'),1);
  }
});

test('spring canopy, autumn leaf litter and winter snow use different static geometry', () => {
  const draw=season=>{
    const state=fresh(),calls=[];
    const env=habitat.climate(state,epoch,{time:12,weather:0,season});
    habitat.windowMeshes(state,env,Object.fromEntries(['box','quad','ell'].map(method=>
      [method,(...args)=>calls.push([method,args])])), -5.55);
    return calls;
  };
  const [spring,summer,autumn,winter]=[0,1,2,3].map(draw);
  assert.notDeepEqual(spring,summer);
  assert.ok(autumn.length>spring.length);
  assert.ok(winter.length<spring.length);
  assert.deepEqual(draw(3),winter);
});
