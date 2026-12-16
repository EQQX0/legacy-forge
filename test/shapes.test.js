const { test } = require('node:test');
const assert = require('node:assert');
for (const m of ['nbt', 'mesh']) require('../src/' + m + '.js');
const N = PSE.nbt;
const tex = { map: { 26: [66, 66, 66], 35: [90, 90, 90], '35:14': [104, 104, 104], 55: [218, 218, 218], 119: [214, 214, 214], 176: [77, 77, 77] }, portal: 700 };
function build(cells, tiles) {
  const s = { w: 3, h: 4, l: 3, blocks: new Uint16Array(36), data: new Uint8Array(36), tiles };
  for (const [y, id, data] of cells) { s.blocks[(y * 3 + 1) * 3 + 1] = id; s.data[(y * 3 + 1) * 3 + 1] = data; }
  const m = PSE.mesh.build(s, { origin: [0, 0, 0], tex, color: () => [1, 1, 1] });
  const v = new DataView(m.bytes.buffer), out = [];
  for (let i = 0; i < m.count; i++) out.push({ p: [0, 2, 4].map(o => v.getInt16(i * 16 + o, true)), tile: v.getUint16(i * 16 + 6, true), rgb: [...m.bytes.subarray(i * 16 + 12, i * 16 + 15)] });
  return out;
}
// The space the block at height y takes up, inside its own cell.
const size = (vs, y = 1) => [0, 1, 2].map(a => { const base = [16, y * 16, 16][a], n = vs.map(v => v.p[a] - base); return [Math.min(...n), Math.max(...n)]; });
const one = (id, data = 0) => size(build([[1, id, data]]));
test('a bed is low', () => assert.deepEqual(one(26, 3), [[0, 16], [0, 9], [0, 16]]));
test('chests and ender chests are a little smaller than a block', () => {
  for (const id of [54, 130, 146]) assert.deepEqual(one(id), [[1, 15], [0, 14], [1, 15]], id);
});
test('a flower pot is small', () => assert.deepEqual(one(140), [[5, 11], [0, 6], [5, 11]]));
test('daylight sensors, portal frames, enchanting tables, paths and cake have their real heights', () => {
  for (const [id, h] of [[151, 6], [178, 6], [120, 13], [116, 12], [208, 15], [60, 15], [92, 8]]) assert.equal(one(id)[1][1], h, id);
});
test('a closed door is a thin panel on the side it was placed', () => {
  assert.deepEqual(one(193, 0), [[0, 3], [0, 16], [0, 16]]);
  assert.deepEqual(one(193, 1), [[0, 16], [0, 16], [0, 3]]);
  assert.deepEqual(one(193, 2), [[13, 16], [0, 16], [0, 16]]);
  assert.deepEqual(one(193, 3), [[0, 16], [0, 16], [13, 16]]);
});
test('an open door swings to the side', () => {
  assert.deepEqual(one(64, 4), [[0, 16], [0, 16], [0, 3]]);
});
test('the top half of a door lines up with its bottom half', () => {
  assert.deepEqual(size(build([[1, 64, 2], [2, 64, 8]]), 2)[0], [13, 16]);
  assert.deepEqual(size(build([[1, 64, 4], [2, 64, 9]]), 2)[2], [13, 16]);
});
test('a fence gate is a thin gate across the way it faces', () => {
  assert.deepEqual(one(184, 0), [[0, 16], [5, 16], [7, 9]]);
  assert.deepEqual(one(184, 1), [[7, 9], [5, 16], [0, 16]]);
});
test('fire is flames, not a cube', () => {
  assert.equal(build([[1, 51, 0]]).length, 24);
});
test('redstone dust is red', () => {
  const [r, g, b] = build([[1, 55, 15]])[0].rgb;
  assert.ok(r > 150 && g < 60 && b < 60);
});
test('the End portal is a dark sheet, not obsidian', () => {
  const vs = build([[1, 119, 0]]);
  assert.deepEqual(size(vs)[1], [6, 12]);
  assert.deepEqual([...new Set(vs.map(v => v.tile))], [700]);
  assert.deepEqual([...new Set(build([[1, 209, 0]]).map(v => v.tile))], [700]);
});
test('a wall banner is flat against its wall', () => {
  assert.deepEqual(one(177, 3), [[1, 15], [0, 16], [0, 2]]);
  assert.deepEqual(one(177, 4), [[14, 16], [0, 16], [1, 15]]);
});
test('a standing banner is a pole with a thin flag, turned like a sign', () => {
  assert.deepEqual(one(176, 0)[2], [7, 10]);
  assert.deepEqual(one(176, 4)[0], [6, 9]);
});
test('a banner is the color it was dyed', () => {
  const red = N.C({ id: N.Str('minecraft:banner'), x: N.I(1), y: N.I(1), z: N.I(1), Base: N.I(1) });
  assert.deepEqual([...new Set(build([[1, 177, 3]], [red]).map(v => v.tile))], [104]);
  assert.deepEqual([...new Set(build([[1, 177, 3]], []).map(v => v.tile))], [90]);
});
