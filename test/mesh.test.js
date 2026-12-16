const { test } = require('node:test');
const assert = require('node:assert');
require('../src/mesh.js');
const M = globalThis.PSE.mesh;
const tex = { map: { 1: [5, 6, 7] } };
// A 7x7x7 pocket of air with blocks dropped in; returns the faces built for it.
function faces(blocks) {
  const n = 7, ids = new Uint16Array(n ** 3), data = new Uint8Array(n ** 3);
  for (const [x, y, z, id, d = 0] of blocks) { ids[(y * n + z) * n + x] = id; data[(y * n + z) * n + x] = d; }
  const out = M.build({ w: n, h: n, l: n, blocks: ids, data }, { origin: [0, 0, 0], tex, color: () => [9, 9, 9], join: false });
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
test('a flower is two crossed planes, each with a front and a back so culling keeps both', () => assert.equal(faces([[3, 3, 3, 37]]).length, 4));
test('every block face winds towards the outside, so faces pointing away can be culled', () => {
  const out = [[0, 1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, -1, 0]];
  for (const set of [[[3, 3, 3, 1]], [[3, 3, 3, 1], [4, 4, 3, 1]], [[3, 3, 3, 53, 5]], [[3, 3, 3, 85], [4, 3, 3, 85]]]) for (const f of faces(set)) for (const t of [f.slice(0, 3), f.slice(3)]) {
    const [a, b, c] = t.map(v => v.pos), e = b.map((v, i) => v - a[i]), g = c.map((v, i) => v - a[i]);
    const n = [e[1] * g[2] - e[2] * g[1], e[2] * g[0] - e[0] * g[2], e[0] * g[1] - e[1] * g[0]], o = out[f[0].normal];
    assert.ok(n[0] * o[0] + n[1] * o[1] + n[2] * o[2] > 0);
  }
});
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
// A camera at the origin looking down -z: the same kind of matrix the 3D view builds.
const cam = (() => { const f = 1 / Math.tan(.5), n = 1, F = 6000; return [f, 0, 0, 0, 0, f, 0, 0, 0, 0, (F + n) / (n - F), -1, 0, 0, 2 * F * n / (n - F), 0]; })();
test('a box in front of the camera is drawn', () => assert.ok(M.visible(cam, [-8, -8, -100, 8, 8, -84])));
test('a box behind the camera is not drawn', () => assert.ok(!M.visible(cam, [-8, -8, 84, 8, 8, 100])));
test('a box far off to one side is not drawn', () => {
  assert.ok(!M.visible(cam, [500, -8, -100, 516, 8, -84]));
  assert.ok(!M.visible(cam, [-516, -8, -100, -500, 8, -84]));
});
test('a box that only partly pokes into view is still drawn', () => assert.ok(M.visible(cam, [-8, -8, -20, 8, 8, 20])));
// Every block variant in a real PS4 world that had no texture at first.
const PS4 = '312:1 313:1 312:0 343:3 343:2 338:12 312:9 292:3 313:10 292:2 349:1 312:5 312:8 320:8 312:13 338:0 338:8 331:4 349:0 333:2 331:1 312:3 292:7 342:5 292:6 320:10 320:9 333:7 291:4 323:1 275:11 331:2 331:3 328:2 328:0 328:3 331:5 312:2 328:1 323:3 292:4 331:7 331:6 292:5 338:4 323:0 331:0 311:0 362:4 312:10 323:2 335:2 335:6 291:1 333:5 292:1 350:2 292:0 291:7 311:1 291:0 291:6 338:13 333:0 311:5';
require('../data/blocktex.js');
const real = globalThis.PSE.blockTextures.map, look = k => (real[k] || real[k.split(':')[0]] || []).join();
test('every newer PS4 block has a texture', () => assert.deepEqual(PS4.split(' ').filter(k => !look(k)), []));
test('PS4 variants that reuse an older id do not borrow its texture', () => {
  for (const [variant, old] of [['205:2', '205:0'], ['205:3', '205:0'], ['204:2', '204:0'], ['182:3', '182:0'], ['139:6', '139:0'], ['179:3', '179:0'], ['312:5', '312:0'], ['313:10', '313:1']]) assert.notEqual(look(variant), look(old), variant);
});
test('chests are not drawn as planks', () => assert.notEqual(look('54:2'), look('5:0')));
test('newer stairs and slabs have stair and slab shapes', () => {
  assert.equal(faces([[3, 3, 3, 323, 0]]).length, 12);
  assert.equal(top(faces([[3, 3, 3, 312, 1]])), 3.5);
});
test('buttons, lanterns and wall signs are small, not whole blocks', () => {
  const size = f => { const ps = f.flat().map(v => v.pos); return [0, 1, 2].reduce((s, a) => s * (Math.max(...ps.map(p => p[a])) - Math.min(...ps.map(p => p[a]))), 1); };
  for (const [id, d] of [[77, 5], [143, 1], [349, 0], [343, 2], [68, 3], [65, 4]]) assert.ok(size(faces([[3, 3, 3, id, d]])) < .5, String(id));
});
