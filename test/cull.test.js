const { test } = require('node:test');
const assert = require('node:assert');
globalThis.window = globalThis;
require('../src/mesh.js');
const M = PSE.mesh;
const tex = { map: {} }, color = () => [1, 2, 3];
function build(cells) {
  const s = { w: 5, h: 48, l: 5, blocks: new Uint16Array(5 * 48 * 5), data: new Uint8Array(5 * 48 * 5) };
  for (const [x, y, z, id] of cells) s.blocks[(y * 5 + z) * 5 + x] = id;
  return M.split(M.build(s, { origin: [0, 0, 0], tex, color }).bytes);
}
// A camera matrix that sees everything, with depth measured along -z from z = 0.
const all = [1e-9, 0, 0, 0, 0, 1e-9, 0, 0, 0, 0, 1e-9, -1, 0, 0, 0, 1e6];
const drawn = (parts, eye, view = all, far = Infinity) => M.draws(parts, view, eye, far).reduce((n, r) => n + r[1], 0);
const cube = build([[2, 5, 2, 1]]);
test('a block is split into one part for each way its faces point', () => {
  assert.deepEqual(cube.parts.map(p => p.dir).sort(), [0, 1, 2, 3, 4, 5]);
  assert.equal(cube.parts.reduce((n, p) => n + p.count, 0), 36);
  assert.equal(cube.bytes.length, 36 * 16);
});
test('from above, east and south of a block only those three sides are drawn', () => assert.equal(drawn(cube.parts, [50, 50, 50]), 18));
test('from straight above only the top is drawn', () => assert.equal(drawn(cube.parts, [2.5, 50, 2.5]), 6));
test('from below, west and north the other three are drawn', () => assert.equal(drawn(cube.parts, [-50, -50, -50]), 18));
test('flowers are never dropped for the way they face', () => {
  const f = build([[2, 5, 2, 37]]);
  assert.deepEqual(f.parts.map(p => p.dir), [6]);
  assert.equal(drawn(f.parts, [-50, -50, -50]), f.parts[0].count);
});
test('blocks far apart in height get their own boxes', () => {
  const two = build([[2, 5, 2, 1], [2, 40, 2, 1]]);
  const tops = two.parts.filter(p => p.dir === 0).map(p => [p.box[1], p.box[4]]);
  assert.deepEqual(tops, [[6, 6], [41, 41]]);
});
test('a part outside the camera is not drawn', () => {
  const none = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 1000, 0, 0, 1];
  assert.equal(drawn(cube.parts, [50, 50, 50], none), 0);
});
test('a part completely inside the fog is not drawn', () => {
  const view = [1e-9, 0, 0, 0, 0, 1e-9, 0, 0, 0, 0, 1e-9, -1, 0, 0, 0, 500];
  assert.equal(drawn(cube.parts, [50, 50, 50], view, 100), 0);
  assert.equal(drawn(cube.parts, [50, 50, 50], view, 600), 18);
});
test('parts that sit next to each other in the buffer are drawn in one call', () => {
  const parts = [{ dir: 6, box: [0, 0, 0, 1, 1, 1], first: 0, count: 6 }, { dir: 6, box: [0, 0, 0, 1, 1, 1], first: 6, count: 9 }];
  assert.deepEqual(M.draws(parts, all, [0, 0, 0], Infinity), [[0, 15]]);
});
const flags = id => { const b = build([[2, 5, 2, id]]).bytes; return [...new Set(Array.from({ length: b.length / 16 }, (_, i) => b[i * 16 + 15]))]; };
test('stone is solid', () => assert.deepEqual(flags(1), [0]));
test('clear glass and glass panes are marked as clear glass', () => { assert.deepEqual(flags(20), [1]); assert.deepEqual(flags(102), [1]); });
test('stained glass and stained panes are marked as see-through', () => { assert.deepEqual(flags(95), [140]); assert.deepEqual(flags(160), [140]); });
test('glass is drawn in its own pass, after everything solid', () => {
  const m = build([[2, 5, 2, 95], [2, 40, 2, 1]]), count = glass => M.draws(m.parts, all, [2.5, 500, 2.5], Infinity, glass).reduce((n, r) => n + r[1], 0);
  assert.deepEqual(m.parts.map(p => p.glass), [...m.parts].map(p => p.glass).sort());
  assert.equal(count(false), 6);
  assert.equal(count(true), 6);
});
