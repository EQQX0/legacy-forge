const { test } = require('node:test');
const assert = require('node:assert');
globalThis.window = globalThis;
require('../src/nbt.js');
require('../src/mesh.js');
const N = PSE.nbt, M = PSE.mesh;
const tex = { map: { 1: [99, 99, 99] }, heads: [[10, 11, 12], [13, 14, 15]], dragon: [30, 31, 32, 33, 34, 35], chests: { 130: [40, 41, 42] } }, color = () => [1, 2, 3];
// Vertices of a small scene, as {x, y, z, tile}, in sixteenths of a block from the middle block's corner.
function scene(cells, tiles = []) {
  const W = 7, s = { w: W, h: 7, l: W, blocks: new Uint16Array(W * 7 * W), data: new Uint8Array(W * 7 * W), tiles };
  for (const [x, y, z, id, d = 0] of cells) { s.blocks[(y * W + z) * W + x] = id; s.data[(y * W + z) * W + x] = d; }
  const { bytes, count } = M.build(s, { origin: [0, 0, 0], tex, color }), p = new Int16Array(bytes.buffer), u = new Uint16Array(bytes.buffer);
  return Array.from({ length: count }, (_, i) => ({ x: p[i * 8] - 48, y: p[i * 8 + 1] - 48, z: p[i * 8 + 2] - 48, tile: u[i * 8 + 3] }));
}
const inCell = v => v.x >= 0 && v.x <= 16 && v.z >= 0 && v.z <= 16 && v.y >= 0 && v.y <= 16;
const range = (vs, k) => [Math.min(...vs.map(v => v[k])), Math.max(...vs.map(v => v[k]))];
test('a stone wall on its own is a post half a block wide', () => {
  assert.deepEqual(range(scene([[3, 3, 3, 139]]), 'x'), [4, 12]);
});
test('two stone walls each way make a low straight wall with no post', () => {
  const vs = scene([[2, 3, 3, 139], [3, 3, 3, 139], [4, 3, 3, 139]]).filter(v => v.x > 0 && v.x < 16);
  assert.equal(vs.length, 0);
  const all = scene([[2, 3, 3, 139], [3, 3, 3, 139], [4, 3, 3, 139]]).filter(inCell);
  assert.ok(all.some(v => v.x === 0 && v.y === 14 && v.z === 5));
});
test('a fence joins with two thin rails and a gap between them', () => {
  const ys = new Set(scene([[3, 3, 3, 85], [4, 3, 3, 85]]).filter(v => v.x === 10 && (v.z === 7 || v.z === 9)).map(v => v.y));
  for (const y of [6, 9, 12, 15]) assert.ok(ys.has(y), String(y));
});
test('a cauldron is hollow', () => {
  const vs = scene([[3, 3, 3, 118]]);
  assert.ok(vs.some(v => v.x === 2 && v.y === 16));
  assert.ok(vs.some(v => v.y === 4));
});
test('a block next to a cauldron keeps the face that touches it', () => {
  assert.equal(scene([[4, 3, 3, 1], [3, 3, 3, 118]]).filter(v => v.tile === 99).length, 36);
});
test('a wall banner hangs down into the block below', () => {
  assert.deepEqual(range(scene([[3, 3, 3, 177, 2]]), 'y'), [-14, 15]);
});
test('a stair turns an outside corner when the stair in front of it is sideways', () => {
  // Rising east, with a south-rising stair to its east: only the south-east quarter stays high.
  const top = scene([[3, 3, 3, 53, 0], [4, 3, 3, 53, 2]]).filter(v => inCell(v) && v.y === 16 && v.x < 16);
  assert.deepEqual([range(top, 'x')[0], range(top, 'z')[0]], [8, 8]);
});
test('a stair turns an inside corner when the stair behind it is sideways', () => {
  const low = scene([[3, 3, 3, 53, 0], [2, 3, 3, 53, 2]]).filter(v => v.y === 16 && v.x === 0 && v.z >= 0 && v.z <= 16);
  assert.ok(low.some(v => v.z === 8));
  assert.ok(low.some(v => v.z === 16));
});
test('a stair with no neighbours stays straight', () => {
  const top = scene([[3, 3, 3, 53, 0]]).filter(v => v.y === 16);
  assert.deepEqual([range(top, 'x'), range(top, 'z')], [[8, 16], [0, 16]]);
});
test('a fence gate is two posts and two bars with gaps between them', () => {
  const vs = scene([[3, 3, 3, 107, 0]]);
  assert.deepEqual([...new Set(vs.map(v => v.y))].sort((a, b) => a - b), [5, 6, 9, 12, 15, 16]);
  assert.deepEqual(range(vs, 'z'), [7, 9]);
});
test('a fence gate turned the other way runs north to south', () => {
  assert.deepEqual(range(scene([[3, 3, 3, 107, 1]]), 'x'), [7, 9]);
});
for (const [data, face, where] of [[2, 'north', v => v.z === 1], [3, 'south', v => v.z === 15], [4, 'west', v => v.x === 1], [5, 'east', v => v.x === 15]]) {
  test(`a chest shows its latch side only to the ${face}`, () => {
    const front = scene([[3, 3, 3, 130, data]]).filter(v => v.tile === 41);
    assert.equal(front.length, 6);
    assert.ok(front.every(where));
  });
}
test('a lantern on the floor is a body with a smaller cap', () => {
  const vs = scene([[3, 3, 3, 349, 0]]);
  assert.deepEqual(range(vs, 'y'), [0, 9]);
  assert.ok(vs.some(v => v.y === 7 && v.x === 5) && vs.some(v => v.y === 9 && v.x === 6));
});
test('a hanging lantern reaches the block above on its chain', () => {
  assert.deepEqual(range(scene([[3, 3, 3, 349, 1]]), 'y'), [1, 16]);
});
const skull = type => [N.C({ id: N.Str('minecraft:skull'), x: N.I(3), y: N.I(3), z: N.I(3), SkullType: N.B(type), Rot: N.B(0) })];
test('a dragon head uses the dragon textures and has a snout', () => {
  const vs = scene([[3, 3, 3, 144, 1]], skull(5));
  assert.deepEqual([...new Set(vs.map(v => v.tile))].sort(), [30, 31, 32, 33, 34, 35]);
  const [a, b] = range(vs, 'z');
  assert.ok(b - a >= 22);
});
test('a wither skull is still a wither skull', () => {
  assert.deepEqual([...new Set(scene([[3, 3, 3, 144, 1]], skull(1)).map(v => v.tile))].sort(), [13, 14, 15]);
});
test('a hopper is a bowl on a funnel', () => {
  const vs = scene([[3, 3, 3, 154]]);
  assert.deepEqual(range(vs.filter(v => v.y === 0), 'x'), [6, 10]);
  assert.ok(vs.some(v => v.y === 4 && v.x === 4) && vs.some(v => v.y === 16 && v.x === 2));
});
test('a block next to a hopper keeps the face that touches it', () => {
  assert.equal(scene([[4, 3, 3, 1], [3, 3, 3, 154]]).filter(v => v.tile === 99).length, 36);
});
tex.beds = { leg: 60, colors: Array.from({ length: 16 }, (_, c) => Array.from({ length: 8 }, (_, k) => 200 + c * 8 + k)) };
const bed = (d, color) => scene([[3, 3, 3, 26, d]], color == null ? [] : [N.C({ id: N.Str('minecraft:bed'), x: N.I(3), y: N.I(3), z: N.I(3), color: N.I(color) })]);
test('half a bed is a mattress on two legs', () => {
  const legs = bed(10).filter(v => v.tile === 60);
  assert.deepEqual(range(bed(10), 'y'), [0, 9]);
  assert.deepEqual(range(legs.filter(v => v.y === 0), 'z'), [0, 3]);
});
test('the legs are at the foot end on the foot half', () => {
  assert.deepEqual(range(bed(2).filter(v => v.tile === 60 && v.y === 0), 'z'), [13, 16]);
});
test('a bed with no saved color is red, and a saved color is used', () => {
  assert.ok(bed(10).some(v => v.tile === 200 + 14 * 8));
  assert.ok(bed(10, 3).some(v => v.tile === 200 + 3 * 8));
});
test('head and foot halves use their own tops', () => {
  assert.ok(bed(2).some(v => v.tile === 200 + 14 * 8 + 1));
  assert.ok(!bed(2).some(v => v.tile === 200 + 14 * 8));
});
tex.rod = { rod: 70, base: 71 };
for (const [data, way, axis, plate] of [[0, 'down', 'y', [15, 16]], [1, 'up', 'y', [0, 1]], [2, 'north', 'z', [15, 16]], [3, 'south', 'z', [0, 1]], [4, 'west', 'x', [15, 16]], [5, 'east', 'x', [0, 1]]]) {
  test(`an end rod pointing ${way} has its plate at the other end`, () => {
    const vs = scene([[3, 3, 3, 198, data]]);
    assert.deepEqual(range(vs.filter(v => v.tile === 71), axis), plate);
    assert.deepEqual(range(vs, axis), [0, 16]);
  });
}
tex.banners = { wood: 80, cloth: Array.from({ length: 16 }, (_, c) => 300 + c) };
const banner = (id, d, base) => scene([[3, 3, 3, id, d]], [N.C({ id: N.Str('minecraft:banner'), x: N.I(3), y: N.I(3), z: N.I(3), Base: N.I(base) })]);
test('a standing banner is cloth on a wooden pole, two blocks tall', () => {
  const vs = banner(176, 0, 15);
  assert.deepEqual([...new Set(vs.map(v => v.tile))].sort(), [300, 80].sort());
  assert.deepEqual(range(vs, 'y'), [0, 30]);
});
test('a wall banner is cloth under a wooden bar, in its saved color', () => {
  const vs = banner(177, 3, 1);
  assert.deepEqual([...new Set(vs.map(v => v.tile))].sort(), [314, 80].sort());
  assert.deepEqual(range(vs.filter(v => v.tile === 80), 'y'), [13, 15]);
});
for (const [data, side, axis, at] of [[4, 'south', 'z', [13, 16]], [5, 'north', 'z', [0, 3]], [6, 'east', 'x', [13, 16]], [7, 'west', 'x', [0, 3]], [14, 'east, top half', 'x', [13, 16]]]) {
  test(`an open trapdoor stands flat against the ${side}`, () => {
    const vs = scene([[3, 3, 3, 96, data]]);
    assert.deepEqual(range(vs, axis), at);
    assert.deepEqual(range(vs, 'y'), [0, 16]);
  });
}
test('a torch on the floor stands straight in the middle', () => {
  const vs = scene([[3, 3, 3, 50, 5]]);
  assert.deepEqual([range(vs, 'x'), range(vs, 'y'), range(vs, 'z')], [[7, 9], [0, 10], [7, 9]]);
});
for (const [data, wall, axis, foot, head] of [[1, 'west', 'x', [0, 2], [4, 6]], [2, 'east', 'x', [14, 16], [10, 12]], [3, 'north', 'z', [0, 2], [4, 6]], [4, 'south', 'z', [14, 16], [10, 12]]]) {
  test(`a torch on the ${wall} wall leans out from it`, () => {
    const vs = scene([[3, 3, 3, 50, data]]);
    assert.deepEqual(range(vs, 'y'), [3, 13]);
    assert.deepEqual(range(vs.filter(v => v.y === 3), axis), foot);
    assert.deepEqual(range(vs.filter(v => v.y === 13), axis), head);
  });
}
