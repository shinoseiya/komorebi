import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const html = await readFile(new URL('../site/index.html', import.meta.url), 'utf8');
const wavCode = html.match(/^function bundledPcmBuffer[\s\S]+?(?=^function recordMessage)/m)[0];
const embedded = JSON.parse(html.match(/^const bundledRecordings=(\[.*\]);$/m)[1]);

test('all 81 shipped samples load without a browser WAV decoder', () => {
  const calls = [];
  const ctx = {
    createBuffer(channels, length, sampleRate) {
      assert.equal(channels, 1);
      const values = new Float32Array(length);
      calls.push({ sampleRate, values });
      return { getChannelData: () => values };
    },
    decodeAudioData: () => { throw new Error('The browser decoder is unavailable'); },
  };
  const source = runInNewContext(wavCode + '\nloadBundledRecordings(); loadBundledRecordings();',
    { atob, catAudio: { ctx }, bundledRecordings: embedded,
      recordBank: Object.fromEntries(embedded.map(clip => [clip.category, []])),
      bundledLoad: false, replaceRecordingLoop() {}, recordRefresh() {},
      recordMessage(message) { assert.fail(message); },
    });
  assert.equal(source, undefined);
  assert.equal(calls.length, 81);
  assert.ok(calls.every(({ sampleRate, values }) => sampleRate === 24000 && values.some(value => value !== 0)));
  const wav = Buffer.from(embedded[0].wav, 'base64');
  assert.equal(calls[0].values[42], wav.readInt16LE(44 + 42*2) / 32768);
});

test('one invalid bundled recording does not block the remaining sounds', () => {
  const bank = { meow: [] };
  const good = embedded.find(clip => clip.category === 'meow');
  const messages = [];
  runInNewContext(wavCode + '\nloadBundledRecordings();', {
    atob, catAudio: { ctx: { createBuffer: (_, length) => ({ getChannelData: () => new Float32Array(length) }) } },
    recordBank: bank, bundledLoad: false,
    bundledRecordings: [{ category: 'meow', name: 'broken.wav', wav: 'AAA=' }, good],
    replaceRecordingLoop() {}, recordRefresh() {}, recordMessage: message => messages.push(message),
  });
  assert.equal(bank.meow.length, 1);
  assert.equal(bank.meow[0].name, good.name);
  assert.match(messages[0], /1 件/);
});

test('audio keeps the enabled preference while parked and can resume after an interruption', async () => {
  const resumeCode = html.match(/^async function resumeCatAudioContext[\s\S]+?(?=^function enableCatAudio)/m)[0];
  const lifecycle = html.match(/^let audioParked79[\s\S]+?(?=^function parkPage79)/m)[0];
  const gainChanges = [];
  const gain = {
    cancelScheduledValues() {}, setValueAtTime: value => gainChanges.push(value),
    setTargetAtTime: value => gainChanges.push(value),
  };
  const ctx = {
    state: 'running', currentTime: 0,
    async suspend() { this.state = 'suspended'; },
    async resume() { this.state = 'running'; },
  };
  const state = { ctx, master: { gain }, enabled: true };
  const document = { hidden: true };
  const api = runInNewContext(resumeCode + lifecycle +
    '\n({ parkAudio79, wakeAudio79, wait: () => audioWake79, needsContext: () => audioNeedsContext79 })',
  { catAudio: state, document, hiddenSince: null, setTimeout, clearTimeout,
    audioStart79: null, audioWake79: null, audioNeedsContext79: false,
    audioGain: () => .4, showAudioControl() {}, audioStatus() {},
  });
  api.parkAudio79();
  assert.equal(ctx.state, 'suspended');
  assert.equal(state.enabled, true);
  document.hidden = false;
  ctx.state = 'interrupted';
  api.wakeAudio79();
  await api.wait();
  assert.equal(ctx.state, 'running');
  assert.deepEqual(gainChanges, [0, .4]);
  ctx.state = 'interrupted';
  ctx.resume = async () => {};
  api.wakeAudio79();
  await api.wait();
  assert.equal(api.needsContext(), true);
  assert.equal(state.enabled, true);
});
