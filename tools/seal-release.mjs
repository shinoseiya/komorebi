import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';

const root = new URL('../site/', import.meta.url);
const worker = new URL('sw.js', root);
const source = await readFile(worker, 'utf8');
const mark = /\/\* release:start \*\/[\s\S]*?\/\* release:end \*\//;
if (!mark.test(source)) throw Error('Missing release marker in sw.js');

const paths = (await readdir(root, { recursive: true, withFileTypes: true }))
  .filter(entry => entry.isFile() && !['sw.js', '.nojekyll'].includes(entry.name));
const assets = {};
for (const { name, parentPath } of paths) {
  const { relative, sep, join } = await import('node:path');
  const { fileURLToPath } = await import('node:url');
  const file = join(parentPath, name);
  const path = relative(fileURLToPath(root), file).split(sep).join('/');
  assets[path] = 'sha256-' + createHash('sha256').update(await readFile(file)).digest('base64');
}
const files = Object.fromEntries(Object.entries(assets).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0));
const template = source.replace(mark, '').replaceAll('\r\n', '\n');
const revision = createHash('sha256').update(template).update(JSON.stringify(files)).digest('hex').slice(0, 24);
const sealed = source.replace(mark, '/* release:start */ ' + JSON.stringify({ revision, files }, null, 2) + ' /* release:end */');

if (process.argv.includes('--check')) {
  if (source !== sealed) throw Error('Run node tools/seal-release.mjs and commit site/sw.js.');
} else {
  await writeFile(worker, sealed);
}
