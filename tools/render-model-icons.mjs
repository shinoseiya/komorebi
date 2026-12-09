import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import { deflateSync, crc32 } from 'node:zlib';

// Use the Ver.79 mesh, face texture and triangle rasterizer in a neutral pose.
const html = await readFile(new URL('../site/index.html', import.meta.url), 'utf8');
const data = JSON.parse(/^const data=(\{.*\})\s*;?$/m.exec(html)[1]);
const renderer = /^function softwareCat\([\s\S]*?^\}/m.exec(html)[0];
const decode = (key, type) =>
  new type(Uint8Array.from(Buffer.from(data[key], 'base64')).buffer);
const V = decode('v', Float32Array);
// Bring the icon camera closer to eye level while preserving the face texture coordinates.
function tiltModel(values, center) {
  const angle = Math.PI / 9;
  const cosine = Math.cos(angle);
  const sine = Math.sin(angle);
  const tilted = values.slice();
  for (let i = 0; i < tilted.length; i += 3) {
    const y = values[i + 1] - center;
    const z = values[i + 2];
    tilted[i + 1] = center + cosine * y + sine * z;
    tilted[i + 2] = cosine * z - sine * y;
  }
  return tilted;
}
const P = tiltModel(V, 0.89);
const nv = data.count;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const size = 1024;
const background = 0xffd9f0e8;
const pixels = new Uint32Array(size * size).fill(background);
const scratch = Object.fromEntries(['sx','sy','sz','vl','rr','gg','bb']
  .map(name => [name, new Float32Array(nv)]));
const render = runInNewContext(renderer + '\nsoftwareCat', {
  P, V, nv, clamp, smooth, DN: tiltModel(decode('n', Float32Array), 0), F: decode('f', Uint16Array),
  COL: Float32Array.from(decode('c', Uint8Array), value => value / 255),
  TEX: decode('tex', Uint8Array), TD: data.texSize, blinkAmount: 0,
  yaw: 0.10, posX: -0.09, posZ: 0, ...scratch,
  db: new Float32Array(size * size).fill(-Infinity),
});
render(size, size, 450, pixels, false, false);

function chunk(type, payload) {
  const result = Buffer.alloc(12 + payload.length);
  result.writeUInt32BE(payload.length);
  result.write(type, 4);
  payload.copy(result, 8);
  result.writeUInt32BE(crc32(result.subarray(4, -4)), result.length - 4);
  return result;
}

function png(width, scale) {
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width);
  head.writeUInt32BE(width, 4);
  head.set([8, 2], 8);
  const stride = 1 + 3 * width;
  const scan = Buffer.alloc(width * stride);
  const inset = width * (1 - scale) / 2;
  for (let y = 0; y < width; y++) {
    for (let x = 0; x < width; x++) {
      const rgb = [0, 0, 0];
      for (const dy of [0.25, 0.75]) {
        for (const dx of [0.25, 0.75]) {
          const sx = Math.floor((x + dx - inset) * size / (width * scale));
          const sy = Math.floor((y + dy - inset) * size / (width * scale));
          const sample = sx >= 0 && sx < size && sy >= 0 && sy < size
            ? pixels[sy * size + sx] : background;
          rgb[0] += sample & 255;
          rgb[1] += (sample >>> 8) & 255;
          rgb[2] += (sample >>> 16) & 255;
        }
      }
      scan.set(rgb.map(value => Math.round(value / 4)), y * stride + 1 + x * 3);
    }
  }
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', head),
    chunk('IDAT', deflateSync(scan)), chunk('IEND', Buffer.alloc(0))]);
}

const folder = new URL('../site/assets/icons/', import.meta.url);
await mkdir(folder, { recursive: true });
for (const [name, width, scale] of [['icon-192', 192, 1], ['icon-512', 512, 1],
  ['apple-touch', 180, 1], ['maskable-512', 512, 0.78]]) {
  await writeFile(new URL(name + '.png', folder), png(width, scale));
}
