const { test } = require('node:test');
const assert = require('node:assert');
require('../src/mesh.js'); require('../src/handles.js');
const H = PSE.handles, M = PSE.mesh, near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} is not ${b}`);
const cam = () => ({ x: 5, y: 40, z: -3, yaw: .7, pitch: .65, dist: 80 });
// Where a point shows up on the screen, the way the 3D view draws it, worked out from the ray instead.
const screen = (c, p, aspect = 1.5) => {
  const { eye } = M.ray(c, 0, 0, aspect), cy = Math.cos(c.yaw), sy = Math.sin(c.yaw), cp = Math.cos(c.pitch), sp = Math.sin(c.pitch), f = 1 / Math.tan(.5);
  const v = p.map((n, i) => n - eye[i]), dot = a => a.reduce((t, n, i) => t + n * v[i], 0), deep = -dot([-sy * cp, sp, cy * cp]);
  return [dot([cy, 0, sy]) * f / aspect / deep, dot([sy * sp, cp, -cy * sp]) * f / deep];
};
test('a handle follows the pointer along its line, block for block', () => {
  const c = cam(), p = [8, 45, 2];
  for (const axis of [0, 1, 2]) for (const n of [-6, 0, 9]) {
    const q = p.slice(); q[axis] += n;
    const { eye, dir } = M.ray(c, ...screen(c, q), 1.5);
    near(H.along(eye, dir, p, axis), n);
  }
});
test('a line seen end on, or behind the camera, cannot be dragged', () => {
  assert.equal(H.along([0, 100, 0], [0, -1, 0], [0, 10, 0], 1), null);
  assert.equal(H.along([0, 0, 0], [0, 0, 1], [3, 0, -10], 0), null);
});
test('pulling a side moves only that side, and stops at the opposite one', () => {
  const lo = [0, 60, 0], hi = [9, 64, 9];
  assert.deepEqual(H.resize(lo, hi, 0, 1, 5), [[0, 60, 0], [14, 64, 9]]);
  assert.deepEqual(H.resize(lo, hi, 2, -1, -3), [[0, 60, -3], [9, 64, 9]]);
  assert.deepEqual(H.resize(lo, hi, 0, 1, -50), [[0, 60, 0], [0, 64, 9]]);
  assert.deepEqual(H.resize(lo, hi, 0, -1, 50), [[9, 60, 0], [9, 64, 9]]);
  assert.deepEqual([lo, hi], [[0, 60, 0], [9, 64, 9]]);
});
test('a box stays between the bottom and the top of the world, and keeps its size when moved', () => {
  const lo = [0, 60, 0], hi = [9, 64, 9];
  assert.deepEqual(H.resize(lo, hi, 1, 1, 900)[1][1], 255); assert.deepEqual(H.resize(lo, hi, 1, -1, -900)[0][1], 0);
  assert.deepEqual(H.shift(lo, hi, 1, 900), [[0, 251, 0], [9, 255, 9]]); assert.deepEqual(H.shift(lo, hi, 1, -900), [[0, 0, 0], [9, 4, 9]]);
  assert.deepEqual(H.shift(lo, hi, 0, -900), [[-900, 60, 0], [-891, 64, 9]]);
});
test('zooming keeps what is under the pointer under the pointer', () => {
  const c = cam(), p = [20, 41, 10], before = screen(c, p);
  for (const k of [.8, 1.3]) { H.zoom(c, p, k); const now = screen(c, p); near(now[0], before[0]); near(now[1], before[1]); }
  near(c.dist, 80 * .8 * 1.3);
});
test('zooming stops at both ends without sliding on', () => {
  const c = { ...cam(), dist: 12 }, was = { ...c };
  H.zoom(c, [20, 41, 10], .5); assert.deepEqual(c, was);
});
test('a box has a handle on each side, and an arrow for each way it can move', () => {
  const all = H.list([0, 60, 0], [9, 64, 9], 100, true);
  assert.equal(all.filter(h => h.kind === 'side').length, 6); assert.equal(all.filter(h => h.kind === 'move').length, 3);
  assert.equal(H.list([0, 60, 0], [9, 64, 9], 100, false).length, 3);
  const right = all.find(h => h.kind === 'side' && h.axis === 0 && h.side === 1);
  assert.ok(right.at[0] >= 10); assert.deepEqual([right.at[1], right.at[2]], [62.5, 5]);
});
test('an arrow key moves the way it points on the screen', () => {
  assert.deepEqual(H.heading(0, 1, 0), [0, 1]); assert.deepEqual(H.heading(0, 0, 1), [2, -1]);
  assert.deepEqual(H.heading(Math.PI / 2, 1, 0), [2, 1]); assert.deepEqual(H.heading(Math.PI / 2, 0, 1), [0, 1]);
  assert.deepEqual(H.heading(Math.PI, 1, 0), [0, -1]);
});
test('left click then right click makes the box between the two blocks clicked, wherever the old box was', () => {
  const box = ends => [0, 1].map(k => [0, 1, 2].map(i => (k ? Math.max : Math.min)(ends[0][i], ends[1][i])));
  let ends = H.click(null, [[-6, 68, -6], [5, 76, 5]], [20, 70, -9], false);
  ends = H.click(ends, box(ends), [-3, 90, 1], true);
  assert.deepEqual(ends, [[20, 70, -9], [-3, 90, 1]]);
  // The box was changed some other way, so the clicked blocks no longer count.
  assert.deepEqual(H.click(ends, [[0, 1, 2], [3, 4, 5]], [9, 9, 9], true), [[0, 1, 2], [9, 9, 9]]);
  assert.deepEqual(H.click(null, null, [1, 2, 3], false), [[1, 2, 3], [1, 2, 3]]);
});
