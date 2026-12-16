const { test } = require('node:test');
const assert = require('node:assert');
globalThis.window = globalThis;
require('../src/nbt.js');
require('../src/mesh.js');
const tex = { map: { 1: [99, 99, 99], 4: [98, 98, 98] } }, color = () => [1, 2, 3];
function top(cells, y = 3) {
  const W = 24, H = 40, s = { w: W, h: H, l: W, blocks: new Uint16Array(W * H * W), data: new Uint8Array(W * H * W) };
  for (const [x, yy, z, id] of cells) s.blocks[(yy * W + z) * W + x] = id;
  const { bytes, count } = PSE.mesh.build(s, { origin: [0, 0, 0], tex, color });
  const p = new Int16Array(bytes.buffer);
  return Array.from({ length: count }, (_, i) => ({ x: p[i * 8], y: p[i * 8 + 1], z: p[i * 8 + 2], u: bytes[i * 16 + 8], v: bytes[i * 16 + 9], face: bytes[i * 16 + 11] })).filter(q => q.face === 0 && q.y === (y + 1) * 16);
}
const floor = (w, l, id = () => 1) => Array.from({ length: w * l }, (_, i) => [2 + i % w, 3, 2 + Math.floor(i / w), id(i % w)]);
test('a flat floor of one block is one rectangle', () => {
  const vs = top(floor(10, 6));
  assert.equal(vs.length, 6);
  assert.deepEqual([Math.min(...vs.map(q => q.x)), Math.max(...vs.map(q => q.x)), Math.min(...vs.map(q => q.z)), Math.max(...vs.map(q => q.z))], [32, 192, 32, 128]);
});
test('the texture repeats once per block across a merged rectangle', () => {
  const vs = top(floor(10, 6));
  assert.equal(Math.max(...vs.map(q => q.u)), 160);
  assert.equal(Math.max(...vs.map(q => q.v)), 96);
});
test('different blocks are not merged together', () => {
  assert.equal(top(floor(10, 6, x => (x < 5 ? 1 : 4))).length, 12);
});
test('a rectangle stops at 15 blocks, the most one can repeat a texture', () => {
  assert.equal(top(floor(20, 1)).length, 12);
});
test('a hole stays a hole', () => {
  const vs = top(floor(5, 5).filter(([x, , z]) => x !== 4 || z !== 4));
  let area = 0;
  for (let i = 0; i < vs.length; i += 3) { const [a, b, c] = vs.slice(i, i + 3); area += Math.abs((b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x)) / 2; }
  assert.equal(area, 24 * 256);
});
test('faces with shaded corners keep their own shading', () => {
  assert.ok(top([...floor(5, 5), [4, 4, 4, 1]]).length > 24);
});
