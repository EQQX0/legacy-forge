const { test } = require('node:test');
const assert = require('node:assert');
require('../src/mesh.js');
const M = globalThis.PSE.mesh;
const tex = { map: { 1: [5, 6, 7] } };
// A 7x7x7 pocket of air with blocks dropped in; returns the faces built for it.
function faces(blocks) {
  const n = 7, ids = new Uint16Array(n ** 3), data = new Uint8Array(n ** 3);
  for (const [x, y, z, id, d = 0] of blocks) { ids[(y * n + z) * n + x] = id; data[(y * n + z) * n + x] = d; }
  const out = M.build({ w: n, h: n, l: n, blocks: ids, data }, { origin: [0, 0, 0], tex, color: () => [9, 9, 9] });
  const v = new DataView(out.bytes.buffer, out.bytes.byteOffset), f = [];
  for (let i = 0; i < out.count; i += 6) {
    const vs = Array.from({ length: 6 }, (_, k) => { const p = (i + k) * 16; return { pos: [0, 2, 4].map(o => v.getInt16(p + o, true) / 16), tile: v.getUint16(p + 6, true), light: out.bytes[p + 10], normal: out.bytes[p + 11] }; });
    f.push(vs);
  }
  return f;
}
const top = f => Math.max(...f.flat().map(v => v.pos[1]));
test('a block on its own has six faces', () => assert.equal(faces([[3, 3, 3, 1]]).length, 6));
test('two touching blocks do not draw the faces between them', () => assert.equal(faces([[3, 3, 3, 1], [4, 3, 3, 1]]).length, 10));
test('stone behind glass is still drawn, and glass against glass is not', () => {
  assert.equal(faces([[3, 3, 3, 1], [4, 3, 3, 20]]).length, 6 + 5);
  assert.equal(faces([[3, 3, 3, 20], [4, 3, 3, 20]]).length, 10);
});
test('top, side and bottom get their own texture', () => {
  const t = new Map(faces([[3, 3, 3, 1]]).map(f => [f[0].normal, f[0].tile]));
  assert.deepEqual([t.get(0), t.get(1), t.get(5)], [5, 6, 7]);
});
test('a bottom slab is half a block tall and a top slab reaches the top', () => {
  assert.equal(top(faces([[3, 3, 3, 44, 0]])), 3.5);
  const up = faces([[3, 3, 3, 44, 8]]);
  assert.equal(Math.min(...up.flat().map(v => v.pos[1])), 3.5);
});
test('stairs are two boxes', () => assert.equal(faces([[3, 3, 3, 53, 0]]).length, 12));
test('a flower is two crossed planes', () => assert.equal(faces([[3, 3, 3, 37]]).length, 2));
test('a carpet is a sixteenth of a block', () => assert.equal(top(faces([[3, 3, 3, 171]])), 3 + 1 / 16));
test('a fence on its own is one post, and grows an arm towards a neighbour', () => {
  assert.equal(faces([[3, 3, 3, 85]]).length, 6);
  assert.ok(faces([[3, 3, 3, 85], [4, 3, 3, 85]]).length > 12);
});
test('the corner under a wall is darker than open ground', () => {
  const open = faces([[3, 3, 3, 1]]).find(f => f[0].normal === 0);
  assert.ok(open.every(v => v.light === 255));
  const shaded = faces([[3, 3, 3, 1], [4, 4, 3, 1]]).find(f => f[0].normal === 0 && f.every(v => v.pos[1] === 4 && v.pos[0] <= 4));
  assert.ok(shaded.some(v => v.light < 255));
});
