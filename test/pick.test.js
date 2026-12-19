const { test } = require('node:test');
const assert = require('node:assert');
require('../src/mesh.js');
const M = PSE.mesh;
const floor = (x, y, z) => y === 63;

test('looking down at the ground picks that block and its top face', () => {
  const hit = M.pick(floor, [5.5, 80, -3.5], [0, -1, 0], 100);
  assert.deepEqual(hit, { at: [5, 63, -4], face: [0, 1, 0] });
});
test('looking sideways at a wall picks the face turned to the viewer', () => {
  const hit = M.pick((x, y, z) => x === 10, [0.5, 64.5, 0.5], [1, 0, 0], 100);
  assert.deepEqual(hit, { at: [10, 64, 0], face: [-1, 0, 0] });
});
test('a slanted ray stops at the first block it crosses', () => {
  const n = Math.hypot(1, -1, 1);
  const hit = M.pick(floor, [0.5, 70.5, 0.5], [1 / n, -1 / n, 1 / n], 100);
  assert.equal(hit.at[1], 63);
  assert.deepEqual(hit.face, [0, 1, 0]);
});
test('looking at the sky picks nothing', () => {
  assert.equal(M.pick(floor, [0, 80, 0], [0, 1, 0], 500), null);
});
test('the middle of the screen looks where the camera is aimed', () => {
  const r = M.ray({ x: 0, y: 64, z: 0, yaw: 0, pitch: Math.PI / 2, dist: 40 }, 0, 0, 2);
  assert.ok(Math.abs(r.eye[1] - 104) < 1e-9);
  assert.ok(Math.abs(r.dir[1] + 1) < 1e-9);
});
test('the right edge of the screen looks to the right', () => {
  const r = M.ray({ x: 0, y: 64, z: 0, yaw: 0, pitch: 0, dist: 40 }, 1, 0, 2);
  assert.ok(r.dir[0] > 0.5);
});
