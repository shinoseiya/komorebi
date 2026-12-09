import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { Script } from 'node:vm';
import assert from 'node:assert/strict';
import { test } from 'node:test';

test('the complete original inline game scripts remain byte-identical to Ver.79', async () => {
  const html = await readFile(new URL('../site/index.html', import.meta.url), 'utf8');
  const scripts = Array.from(html.matchAll(/<script>([\s\S]*?)<\/script>/g), match => match[1]);
  assert.deepEqual(scripts.map(script => createHash('sha256').update(script).digest('hex')), [
    '41719af9d3881240bdfce417be392ff15636d8d05dd38469db32a9b8224f93a5',
    'bf02fea87beac42ba5b3bd9b91fed2db2eeedb902577176c2f77ea9cedd591fb',
  ]);
  for (const script of scripts) assert.doesNotThrow(() => new Script(script));
});
