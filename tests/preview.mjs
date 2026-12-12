import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const root = new URL('../site/', import.meta.url);
const scope = '/preview/komorebi/';
const types = { html: 'text/html; charset=utf-8', js: 'text/javascript',
  png: 'image/png', webmanifest: 'application/manifest+json' };
const marker = /\/\* release:start \*\/ ([\s\S]*?) \/\* release:end \*\//;

export async function startPreview(port = 0, baselineFile) {
  const baselineBytes = baselineFile ? await readFile(baselineFile) : execFileSync('git',
    ['show', 'ver79-baseline:site/index.html'],
    { cwd: new URL('..', import.meta.url), maxBuffer: 16_000_000 });
  const baseline = baselineBytes.toString('utf8').replace('<body>', () => `<body><script>
    {
      const store = window.localStorage;
      const prefix = 'komorebi.qa.baseline.' + crypto.randomUUID() + ':';
      Object.defineProperty(window, 'localStorage', { value: {
        getItem: key => store.getItem(prefix + key),
        setItem: (key, value) => store.setItem(prefix + key, value),
      } });
    }
  </script>`);
  const original = await readFile(new URL('sw.js', root), 'utf8');
  const publishedFiles = new Set(['sw.js', ...Object.keys(JSON.parse(original.match(marker)[1]).files)]);
  const index = await readFile(new URL('index.html', root), 'utf8');
  const revisedIndex = index.replace('</head>', '<meta name="qa-release" content="updated"/></head>');
  function revision(worker, name, document) {
    const shell = JSON.parse(worker.match(marker)[1]);
    shell.revision += '-' + name;
    shell.files['index.html'] = 'sha256-' + createHash('sha256').update(document).digest('base64');
    return worker.replace(marker, '/* release:start */ ' + JSON.stringify(shell) + ' /* release:end */');
  }
  let state = 'base';
  const results = [];
  const server = createServer(async (request, response) => {
    const path = new URL(request.url, 'http://127.0.0.1').pathname;
    const send = (body, type = 'text/plain; charset=utf-8', code = 200) => response.writeHead(code,
      { 'Content-Type': type, 'Cache-Control': 'no-store' }).end(body);
    try {
      if (path === '/') return send(await readFile(new URL('preview.html', import.meta.url)), types.html);
      if (path === '/baseline.html') return send(baseline, types.html);
      if (path === '/qa-config' && request.method === 'POST') {
        if (request.headers.origin !== 'http://127.0.0.1:' + server.address().port) return send('', undefined, 403);
        for await (const payload of request) {
          const change = String(payload);
          if (['base', 'blocked', 'broken', 'updated'].includes(change)) state = change;
          else if (change.startsWith('test:')) results.push(change.slice(5));
        }
        return send('OK');
      }
      if (!path.startsWith(scope)) return send('Not found', undefined, 404);
      if (state === 'blocked') return send('Test server unavailable', undefined, 503);
      const file = path.slice(scope.length) || 'index.html';
      if (!publishedFiles.has(file)) return send('Not found', undefined, 404);
      if (state === 'broken' && file === 'manifest.webmanifest') return send('Test file unavailable', undefined, 503);
      if (state === 'broken' || state === 'updated') {
        if (file === 'sw.js') return send(revision(original, state, revisedIndex), types.js);
        if (file === 'index.html') return send(revisedIndex, types.html);
      }
      return send(await readFile(new URL(file, root)), types[file.split('.').pop()]);
    } catch {
      return send('Not found', undefined, 404);
    }
  });
  await new Promise((resolve, reject) => server.once('error', reject).listen(port, '127.0.0.1', resolve));
  return { server, url: 'http://127.0.0.1:' + server.address().port, results };
}

if (globalThis.process?.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { url } = await startPreview(Number(process.argv[2] || 0), process.argv[3]);
  console.log(url);
}
