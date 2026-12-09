import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import { test } from 'node:test';

const pwa = await readFile(new URL('../site/pwa.js', import.meta.url), 'utf8');

function events(fields) {
  const listeners = {};
  return Object.assign(fields, {
    addEventListener: (event, callback) => { listeners[event] = callback; },
    emit: type => listeners[type]?.(),
  });
}

test('offline readiness follows this registration and a waiting update saves without reloading', async () => {
  const note = { textContent: '' };
  const prepare = events({ hidden: true });
  const worker = events({ state: 'installing' });
  const registration = events({ active: null, waiting: null, installing: worker });
  let saveAttempts = 0;
  runInNewContext(pwa, {
    document: { getElementById: id => id === 'komorebiPwaNote' ? note : prepare },
    window: { isSecureContext: true },
    navigator: { serviceWorker: { ready: Promise.resolve(), register: async () => registration } },
    saveWrite: () => ++saveAttempts === 2,
  });
  await Promise.resolve();
  assert.equal(note.textContent, '');
  registration.active = worker;
  registration.installing = null;
  worker.state = 'activated';
  worker.emit('statechange');
  assert.match(note.textContent, /オフラインで遊べます/);
  const next = events({ state: 'installing' });
  registration.installing = next;
  registration.emit('updatefound');
  registration.waiting = next;
  registration.installing = null;
  next.state = 'installed';
  next.emit('statechange');
  assert.equal(prepare.hidden, false);
  prepare.emit('click');
  assert.match(note.textContent, /保存できません/);
  prepare.emit('click');
  assert.match(note.textContent, /端末に保存しました/);
  assert.equal(saveAttempts, 2);
});
