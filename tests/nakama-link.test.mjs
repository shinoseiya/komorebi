import assert from 'node:assert/strict';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { runInNewContext } from 'node:vm';
import { test } from 'node:test';
import { bbsOrigin, gameCode, gameVersion } from '../site/integration/game-info.js';

const base = 'https://game.example.test/komorebi/';
const sdkFile = new URL('../site/integration/nakama-sdk.js', import.meta.url);
const sdk = await readFile(sdkFile, 'utf8');
const link = (await readFile(new URL('../site/integration/nakama-link.js', import.meta.url), 'utf8'))
  .replace(/^import .*;$/gm, '');
const launch = new URLSearchParams({
  bbs: bbsOrigin, session_id: 'a'.repeat(48), ticket: 'b'.repeat(64), game_id: '10',
  game_version: gameVersion, game_code: gameCode, protocol_version: '1',
}).toString();

function setup(hash = '', { saved = true, onLine = true } = {}) {
  const events = [];
  const elements = new Map(['Note', 'Reopen', 'Return'].map(id => ['komorebiBbs' + id, {
    hidden: true, addEventListener: (_, handler) => { elements.get('komorebiBbs' + id).click = handler; },
  }]));
  const location = { href: base + hash, assign: url => events.push(['navigate', url]) };
  runInNewContext(sdk.replace(/^export /gm, '').replace(/^default NakamaGame;$/m, '') + '\n' + link, {
    URL, URLSearchParams, location, navigator: { onLine }, gameCode, gameVersion, bbsOrigin,
    document: { getElementById: id => elements.get(id) },
    history: { state: null, replaceState: (_, title, path) => events.push(['strip', path]) },
    saveWrite: () => { events.push(['save']); return saved; },
    fetch: () => { events.push(['fetch']); throw Error('Unexpected API call'); },
  });
  return { events, elements, button: elements.get('komorebiBbsReturn') };
}

test('SDK remains byte-identical to the supplied checksum', () => {
  assert.equal(createHash('sha256').update(sdk).digest('hex'),
    '269eeab64de490bc802639a7f17fd6e1cde3bc4308e52b287ac5690e0362b358');
});

test('standalone starts without any BBS actions', () => {
  const { events, button } = setup();
  assert.equal(button.hidden, true);
  assert.deepEqual(events, []);
});

test('valid launch removes credentials from the location and saves before returning', () => {
  const { events, button } = setup('#' + launch);
  assert.equal(button.hidden, false);
  button.click();
  assert.deepEqual(events, [['strip', '/komorebi/'], ['save'], ['navigate', bbsOrigin + '/']]);
});

test('invalid launch allows local play and can reopen only the configured BBS', () => {
  for (const hash of ['#' + launch + '&game_id=11', '#ticket=bad', '#' + launch.replace('komorebi', 'other'),
    '#' + launch.replace(encodeURIComponent(bbsOrigin), 'https%3A%2F%2Fother.test')]) {
    const { events, button, elements } = setup(hash);
    assert.equal(button.hidden, true);
    assert.equal(elements.get('komorebiBbsReopen').href, bbsOrigin + '/');
    assert.equal(elements.get('komorebiBbsNote').hidden, false);
    assert.deepEqual(events, [['strip', '/komorebi/']]);
  }
});

test('return stays in the game on failed storage or while offline', () => {
  for (const options of [{ saved: false }, { onLine: false }]) {
    const { events, button, elements } = setup('#' + launch, options);
    button.click();
    assert.deepEqual(events, [['strip', '/komorebi/'], ['save']]);
    assert.equal(elements.get('komorebiBbsNote').hidden, false);
  }
});

test('registration generator uses the shared identity and schema, with no assumed launch URL', async () => {
  const path = await mkdtemp(join(tmpdir(), 'komorebi-registration-'));
  try {
    const output = join(path, 'game.json');
    const cwd = new URL('..', import.meta.url);
    const run = launchUrl => execFileSync(process.execPath, ['tools/generate-game-json.mjs', launchUrl, output],
      { cwd, stdio: 'pipe' });
    assert.throws(() => run('https://example.com/komorebi/'));
    assert.throws(() => run('https://qa.github.io/komorebi/#'));
    run('https://qa.github.io/komorebi/');
    const json = JSON.parse(await readFile(output, 'utf8'));
    assert.equal(json.code, gameCode);
    assert.equal(json.game_version, gameVersion);
    assert.equal(json.sdk_version, '1.0.0');
    assert.equal(json.recognized, false);
    assert.equal(json.criteria.min_seconds, 1);
    assert.deepEqual(Object.keys(json), [
      'schema_version', 'code', 'name', 'description', 'icon', 'subject', 'grade', 'difficulty', 'launch_url',
      'game_version', 'sdk_version', 'recognized', 'criteria', 'sort_order',
    ]);
    assert.throws(() => run('https://qa.github.io/komorebi/'));
  } finally {
    await rm(path, { recursive: true, force: true });
  }
});
