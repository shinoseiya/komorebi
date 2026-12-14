import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const [output, mode] = process.argv.slice(2);
if (!output) throw Error('node tests/game-browser.mjs <既存のゲームと別の試験HTMLパス>');
const source = new URL('../site/index.html', import.meta.url);
const html = await readFile(source, 'utf8');
const test = await readFile(new URL('game-checks.js', import.meta.url), 'utf8');
const localScripts = await Promise.all(['cat-cohabitation.js','progression.js','cat-appearance.js','habitat.js','habitat-game.js','cat-care.js','care-game.js','playroom.js','tower-lab.js','room-trial.js','room-furniture.js'].map(name=>readFile(new URL(name, source),'utf8')));
const target = resolve(output);
const storage = `<script>
{
  const realStorage = window.localStorage;
  const prefix = 'komorebi.qa.' + crypto.randomUUID() + ':';
  Object.defineProperty(window, 'localStorage', { value: {
    getItem: key => realStorage.getItem(prefix + key),
    setItem: (key, value) => realStorage.setItem(prefix + key, value),
  } });
}
</script>`;
const fallback = mode === '--fallback' ? `<script>
{
  const getContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...options) {
    return type === 'webgl' ? null : getContext.call(this, type, ...options);
  };
}
</script>` : '';
await writeFile(target, html
  .replace(/<script src="\.\/(?:cat-cohabitation|progression|cat-appearance|habitat(?:-game)?|cat-care|care-game|playroom|tower-lab|room-trial|room-furniture)\.js"><\/script>/g, () => '<script>\n'+localScripts.shift()+'\n</script>')
  .replace(/<link rel="(?:manifest|apple-touch-icon|icon)"[^>]*\/>/g, '')
  .replace('<body>', () => '<body>' + storage + fallback)
  .replace('<script src="./pwa.js" defer></script><script type="module" src="./integration/nakama-link.js"></script>', '')
  .replace('</body>', () => '<script>\n' + test + '\n</script></body>'), { flag: 'wx' });
console.log(target);
