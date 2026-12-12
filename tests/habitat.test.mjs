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
  assert.equal(restored.furniture.heater.on, false);
  assert.equal(restored.furniture.fan.on, true);
  assert.deepEqual(Object.values(habitat.catalogue).map(items => items.length), [10,8,5,5,8,5,4,6,4]);
  assert.equal(Object.keys(habitat.themes).length, 6);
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
});

test('heater raises room temperature gradually, fan only changes local temperature', () => {
  const state = fresh();
  const winter = {season: 3, time: 17, weather: 1};
  const cold = habitat.advance(state, epoch + 20 * hour, winter);
  state.furniture.heater = {installed: true, on: true};
  const warming = habitat.advance(state, epoch + 20.1 * hour, winter);
  const warm = habitat.advance(state, epoch + 25 * hour, winter);
  assert.ok(cold.room < warming.room && warming.room < warm.room);
  state.furniture.heater.on = false;
  state.furniture.fan = {installed: true, on: true};
  const cooler = habitat.advance(state, epoch + 30 * hour, winter);
  assert.ok(cooler.room < warm.room);
  const fan = habitat.devices.fan;
  assert.equal(habitat.feel(state, cooler, fan.x, fan.z).temperature, cooler.room - 4);
  assert.equal(habitat.feel(state, cooler, fan.x, fan.z, {available: () => false}).temperature, cooler.room);
  assert.equal(habitat.advance(state, epoch, winter).room, cooler.room);
  assert.ok(habitat.advance(state, epoch + 99999 * hour, winter).room >= 4);
});

test('mats, kotatsu, floor and sun combine with bounded local effects', () => {
  const state = fresh();
  const env = {room: 20, sun: 1};
  const cat = {rug: [0,0], sun: [0,0], inside: true};
  state.mat = 'warm';
  state.furniture.kotatsu = {installed: true, on: true};
  state.interior.floor = 6;
  assert.equal(habitat.feel(state, env, 0, 0, cat).temperature, 30);
  state.mat = 'cool';
  state.furniture.kotatsu.on = false;
  state.interior.floor = 4;
  assert.equal(habitat.feel(state, env, 0, 0, {rug: [0,0]}).temperature, 13.5);
  assert.ok(habitat.feel(fresh(), env, 0, 0).comfort > habitat.feel(state, env, 0, 0, {rug:[0,0]}).comfort);
});
