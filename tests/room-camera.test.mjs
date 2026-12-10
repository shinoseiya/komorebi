import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const html = await readFile(new URL('../site/index.html', import.meta.url), 'utf8');
const constants = html.match(/^const ROOM=.+\nconst ROOM_FLOOR=.+/m)[0];
const cameraCode = html.match(/^let roomFocusId='';[\s\S]+?(?=^function pointerXY)/m)[0];
const clamp = (x, min, max) => Math.max(min, Math.min(max, x));
function cameraAt(width, height) {
  return runInNewContext(constants + '\n' + cameraCode +
    '\n({ ROOM, ROOM_FLOOR, projectWorld, screenWorld })', {
    canvas: { clientWidth: width, clientHeight: height }, zoom: 1, lifeActive: true,
    posX: 1, posZ: 0, companions: [], clamp,
    smooth(a, b, x) { const t = clamp((x-a)/(b-a), 0, 1); return t*t*(3-2*t); },
  });
}

test('the entire extended floor is visible and has a portrait composition on narrow screens', () => {
  for (const [width, height] of [[320, 435], [390, 633], [390, 794], [880, 486]]) {
    const { ROOM, ROOM_FLOOR, projectWorld } = cameraAt(width, height);
    const top = projectWorld([ROOM_FLOOR.xmin, ROOM_FLOOR.wallHeight, ROOM_FLOOR.zmin-.06]);
    const bottom = projectWorld([ROOM_FLOOR.xmax, -.025, ROOM_FLOOR.zmax]);
    assert.ok(top.every((n, i) => n >= 0 && n < [width, height][i]));
    assert.ok(bottom.every((n, i) => n > 0 && n <= [width, height][i]));
    assert.ok((ROOM.zmax-ROOM.zmin)/(5.30+4.65) > 2);
    if (width < height) assert.ok(bottom[1]-top[1] > bottom[0]-top[0]);
  }
});

test('touch coordinates round-trip between screen and the expanded room', () => {
  const { projectWorld, screenWorld } = cameraAt(390, 633);
  for (const [x, y, z] of [[0, 0, -3], [2, 0, 15], [-4, 1, 11]]) {
    const [worldX, worldZ] = screenWorld(...projectWorld([x, y, z]), y);
    assert.ok(Math.abs(x-worldX) < 1e-8);
    assert.ok(Math.abs(z-worldZ) < 1e-8);
  }
});
