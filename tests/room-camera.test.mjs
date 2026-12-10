import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const html = await readFile(new URL('../site/index.html', import.meta.url), 'utf8');
const constants = html.match(/^const ROOM=.+\nconst ROOM_FLOOR=.+/m)[0];
const cameraCode = html.match(/^let roomFocusId='';[\s\S]+?(?=^function pointerXY)/m)[0];
const clamp = (x, min, max) => Math.max(min, Math.min(max, x));
function cameraAt(width, height, zoom = 1, focus = {}) {
  return runInNewContext(constants + '\n' + cameraCode +
    '\n({ ROOM, ROOM_FLOOR, OBSERVATION_ZOOM, camera: sceneCamera(canvas.clientWidth,canvas.clientHeight), projectWorld, screenWorld })', {
    canvas: { clientWidth: width, clientHeight: height }, zoom, lifeActive: true,
    posX: 1, posZ: 0, companions: [], clamp, ...focus,
  });
}

test('the extended floor fits the overview and keeps an oblique angle at every size', () => {
  for (const [width, height] of [[320, 435], [390, 633], [390, 794], [880, 486]]) {
    const { ROOM, ROOM_FLOOR, projectWorld, camera } = cameraAt(width, height);
    const top = projectWorld([ROOM_FLOOR.xmin, ROOM_FLOOR.wallHeight, ROOM_FLOOR.zmin-.06]);
    const bottom = projectWorld([ROOM_FLOOR.xmax, -.025, ROOM_FLOOR.zmax]);
    assert.ok(top.every((n, i) => n >= 0 && n < [width, height][i]));
    assert.ok(bottom.every((n, i) => n > 0 && n <= [width, height][i]));
    assert.ok((ROOM.zmax-ROOM.zmin)/(5.30+4.65) > 2);
    assert.ok(Math.abs(Math.asin(camera.sin)*180/Math.PI-30)<3);
  }
});

test('observation enlarges the entire scene by 1.5 and follows cats on the extended floor', () => {
  for (const [width, height] of [[320, 435], [390, 794], [880, 486]]) {
    const normal = cameraAt(width, height);
    for (const [posX, posZ] of [[-5.8, -4], [5.8, 16]]) {
      const focus = cameraAt(width, height, normal.OBSERVATION_ZOOM, {posX, posZ});
      assert.ok(Math.abs(focus.camera.scale/normal.camera.scale-1.5)<1e-8);
      const [screenX, screenY] = focus.projectWorld([posX,.72,posZ]);
      assert.ok(screenX > 0 && screenX < width && screenY > 0 && screenY < height);
    }
  }
});

test('touch coordinates round-trip in both camera modes', () => {
  for (const zoom of [1, 1.5]) {
    const { projectWorld, screenWorld } = cameraAt(390, 633, zoom);
    for (const [x, y, z] of [[0, 0, -3], [2, 0, 15], [-4, 1, 11]]) {
      const [worldX, worldZ] = screenWorld(...projectWorld([x, y, z]), y);
      assert.ok(Math.abs(x-worldX) < 1e-8);
      assert.ok(Math.abs(z-worldZ) < 1e-8);
    }
  }
});
