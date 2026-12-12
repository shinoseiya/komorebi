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
  assert.equal(restored.room, 40);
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
  assert.equal(migrated.version,2);
  assert.equal(migrated.epoch,legacy.epoch);
  assert.equal(migrated.interior.floor,3);
  assert.deepEqual(Array.from(migrated.furniture.warm),[2,7]);
  assert.deepEqual(Array.from(migrated.furniture.heater),[-4.6,12]);
  assert.equal(Object.hasOwn(migrated.furniture,'kotatsu'),false);
  assert.deepEqual(habitat.sanitize(migrated,epoch),migrated);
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

test('heater raises room temperature gradually, fan only changes local temperature', () => {
  const state = fresh();
  const winter = {season: 3, time: 17, weather: 1};
  const cold = habitat.advance(state, epoch + 20 * hour, winter);
  state.furniture.heater = [-4.6,12];
  const warming = habitat.advance(state, epoch + 20.1 * hour, winter);
  const warm = habitat.advance(state, epoch + 25 * hour, winter);
  assert.ok(cold.room < warming.room && warming.room < warm.room);
  state.furniture.heater = null;
  state.furniture.fan = [0,3];
  const cooler = habitat.advance(state, epoch + 30 * hour, winter);
  assert.ok(cooler.room < warm.room);
  assert.equal(habitat.feel(state, cooler, 0,3).temperature, cooler.room);
  assert.equal(habitat.feel(state, {room:30,sun:0}, 0,3).temperature, 26);
  state.furniture.fan = [6,3];
  assert.equal(habitat.feel(state, {room:30,sun:0}, 0,3).temperature, 30);
  assert.equal(habitat.output('heater',30),0);
  assert.equal(habitat.advance(state, epoch, winter).room, cooler.room);
  assert.ok(habitat.advance(state, epoch + 99999 * hour, winter).room >= 4);
});

test('mats require contact and household temperature caps overlapping effects', () => {
  const state = fresh();
  const env = {room: 16, sun: 1};
  const cat = {sun: [0,0]};
  state.furniture.warm = [0,0];
  state.furniture.heater = [0,0];
  state.interior.floor = 6;
  assert.equal(habitat.feel(state, env, 0, 0, cat).temperature, 26);
  state.furniture.warm = null;
  state.furniture.heater = null;
  state.furniture.cool = [0,0];
  state.interior.floor = 4;
  assert.equal(habitat.feel(state, env, 0, 0).temperature, 14.5);
  assert.equal(habitat.feel(state, {room:30,sun:0}, 0,0).temperature, 23.5);
  assert.equal(habitat.feel(state, {room:30,sun:0}, 0,1).temperature, 28.5);
});
