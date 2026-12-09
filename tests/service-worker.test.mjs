import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import { test } from 'node:test';

const root = new URL('../site/', import.meta.url);
const source = await readFile(new URL('sw.js', root), 'utf8');
const workerRelease = JSON.parse(source.match(/\/\* release:start \*\/ ([\s\S]*?) \/\* release:end \*\//)[1]);
const scope = 'https://example.test/projects/komorebi/';
const prefix = 'komorebi:app-shell:' + scope + ':';
const currentName = prefix + workerRelease.revision;

function harness(initial = []) {
  const entries = new Map(initial.map(name => [name, new Map()]));
  const handlers = new Map();
  let unavailable = '';
  async function network(request) {
    const key = request.url.slice(scope.length);
    if (key === unavailable) throw Error('Offline');
    const bytes = await readFile(new URL(key, root));
    const integrity = 'sha256-' + createHash('sha256').update(bytes).digest('base64');
    if (request.integrity !== integrity) throw Error('Integrity mismatch');
    return new Response(bytes);
  }
  const caches = {
    async open(name) {
      if (!entries.has(name)) entries.set(name, new Map());
      const cache = entries.get(name);
      return {
        match: key => cache.get(key)?.clone(),
        async addAll(requests) {
          const responses = await Promise.all(requests.map(network));
          requests.forEach((request, i) => cache.set(request.url, responses[i]));
        },
      };
    },
    keys: async () => [...entries.keys()],
    delete: async name => entries.delete(name),
  };
  runInNewContext(source, {
    self: { registration: { scope }, addEventListener: (name, fn) => handlers.set(name, fn) },
    URL, Request, caches, fetch: network,
  });
  return {
    caches, unavailable: key => { unavailable = key; },
    event(type, request) {
      let result;
      const capture = promise => { result = promise; };
      handlers.get(type)({ request, waitUntil: capture, respondWith: capture });
      return result;
    },
  };
}

test('serves the complete release under the project path from cache without network', async () => {
  const h = harness();
  await h.event('install');
  await h.event('activate');
  h.unavailable('index.html');
  const response = await h.event('fetch', { method: 'GET', mode: 'navigate', url: scope + '?launch=1' });
  assert.match(await response.text(), /こもれびの庭/);
  for (const path of Object.keys(workerRelease.files).filter(name => name !== 'index.html')) {
    h.unavailable(path);
    assert.equal((await h.event('fetch', { method: 'GET', url: scope + path })).ok, true);
  }
  assert.equal(h.event('fetch', { method: 'POST', url: scope }), undefined);
  assert.equal(h.event('fetch', { method: 'GET', url: scope + 'api/v1/game/start' }), undefined);
  assert.equal(h.event('fetch', { method: 'GET', url: 'https://bbs.example.test/' }), undefined);
});

test('failed update retains the old and unrelated caches. Activation cleans only its own scope', async () => {
  const old = prefix + 'last-version';
  const unrelated = ['other-game', 'komorebi:app-shell:https://example.test/other/:release'];
  const h = harness([old, ...unrelated]);
  h.unavailable('manifest.webmanifest');
  await assert.rejects(h.event('install'), /Offline/);
  assert.deepEqual(await h.caches.keys(), [old, ...unrelated]);
  h.unavailable('');
  await h.event('install');
  assert.deepEqual(await h.caches.keys(), [old, ...unrelated, currentName]);
  await h.event('activate');
  assert.deepEqual(await h.caches.keys(), [...unrelated, currentName]);
});

test('manifest resolves relative to the deployment path and has valid icon dimensions', async () => {
  const manifest = JSON.parse(await readFile(new URL('manifest.webmanifest', root), 'utf8'));
  for (const path of [manifest.scope, manifest.start_url, manifest.id]) assert.equal(new URL(path, scope).href, scope);
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.lang, 'ja');
  assert.deepEqual(manifest.icons.map(icon => icon.purpose), ['any', 'any', 'maskable']);
  for (const { src, sizes } of manifest.icons) {
    const png = await readFile(new URL(src, root));
    assert.equal(png.toString('hex', 0, 8), '89504e470d0a1a0a');
    assert.equal(png.readUInt32BE(16) + 'x' + png.readUInt32BE(20), sizes);
  }
});
