const { test } = require('node:test');
const assert = require('node:assert');
globalThis.window = globalThis;
require('../src/nbt.js');
require('../src/mesh.js');
require('../data/blocktex.js');
const N = PSE.nbt, M = PSE.mesh;
const tex = { map: { 1: [99, 99, 99] }, chests: { 130: [40, 41, 42] }, models: PSE.blockTextures.models }, color = () => [1, 2, 3];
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
test('a closed fence gate has posts at both ends and two more in the middle, joined by bars', () => {
  const vs = scene([[3, 3, 3, 107, 0]]);
  assert.deepEqual([...new Set(vs.map(v => v.x))].sort((a, b) => a - b), [0, 2, 6, 8, 10, 14, 16]);
  assert.deepEqual(range(vs, 'z'), [7, 9]);
});
test('a fence gate turned the other way runs north to south', () => {
  assert.deepEqual(range(scene([[3, 3, 3, 107, 1]]), 'x'), [7, 9]);
});
for (const [data, way, axis, span] of [[4, 'south', 'z', [7, 15]], [5, 'west', 'x', [1, 9]], [6, 'north', 'z', [1, 9]], [7, 'east', 'x', [7, 15]]]) {
  test(`a fence gate opened ${way} swings its halves that way`, () => {
    assert.deepEqual(range(scene([[3, 3, 3, 107, data]]), axis), span);
  });
}
test('a fence gate between stone walls sits lower, to line up with them', () => {
  const vs = scene([[2, 3, 3, 139], [3, 3, 3, 107, 0], [4, 3, 3, 139]]).filter(v => v.x > 2 && v.x < 14 && (v.z === 7 || v.z === 9) && v.y >= 0 && v.y <= 16);
  assert.deepEqual(range(vs, 'y'), [3, 12]);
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
  // The handle stands on the cap, as in the game's model.
  assert.deepEqual(range(vs, 'y'), [0, 11]);
  assert.ok(vs.some(v => v.y === 7 && v.x === 5) && vs.some(v => v.y === 9 && v.x === 6));
});
test('a hanging lantern reaches the block above on its chain', () => {
  assert.deepEqual(range(scene([[3, 3, 3, 349, 1]]), 'y'), [1, 16]);
});
const six = from => [0, 1, 2, 3, 4, 5].map(k => from + k);
tex.skulls = { 0: [six(400)], 1: [six(410)], 2: [six(420)], 3: [six(430)], 4: [six(440)], 5: [six(450), six(460), six(470), six(480), six(490)] };
const skull = (type, rot = 0) => [N.C({ id: N.Str('minecraft:skull'), x: N.I(3), y: N.I(3), z: N.I(3), SkullType: N.B(type), Rot: N.B(rot) })];
for (const type of [0, 1, 2, 3, 4]) {
  test(`head type ${type} has its own texture on each of its six sides`, () => {
    assert.deepEqual([...new Set(scene([[3, 3, 3, 144, 1]], skull(type)).map(v => v.tile))].sort(), six(400 + type * 10));
  });
}
for (const [data, way, where] of [[2, 'north', v => v.z === 8], [3, 'south', v => v.z === 8], [4, 'west', v => v.x === 8], [5, 'east', v => v.x === 8]]) {
  test(`a head on a wall faces ${way}`, () => {
    const face = scene([[3, 3, 3, 144, data]], skull(2)).filter(v => v.tile === 423);
    assert.equal(face.length, 6);
    assert.ok(face.every(where));
  });
}
for (const [rot, way, where] of [[0, 'north', v => v.z === 4], [4, 'east', v => v.x === 12], [8, 'south', v => v.z === 12], [12, 'west', v => v.x === 4]]) {
  test(`a head on the floor with rotation ${rot} faces ${way}`, () => {
    assert.ok(scene([[3, 3, 3, 144, 1]], skull(2, rot)).filter(v => v.tile === 423).every(where));
  });
}
test('a dragon head has a skull, snout, jaw, horns and nostrils', () => {
  const tiles = new Set(scene([[3, 3, 3, 144, 1]], skull(5)).map(v => v.tile));
  for (const t of [453, 463, 473, 483, 493]) assert.ok(tiles.has(t), String(t));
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
for (const [data, way, axis, plate] of [[0, 'down', 'y', [15, 16]], [1, 'up', 'y', [0, 1]], [2, 'north', 'z', [15, 16]], [3, 'south', 'z', [0, 1]], [4, 'west', 'x', [15, 16]], [5, 'east', 'x', [0, 1]]]) {
  test(`an end rod pointing ${way} has its plate at the other end`, () => {
    const vs = scene([[3, 3, 3, 198, data]]);
    // The plate is the part four sixteenths wide; the rod is two.
    const across = axis === 'x' ? 'z' : 'x';
    assert.deepEqual(range(vs.filter(v => v[across] === 6 || v[across] === 10), axis), plate);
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
tex.parts = {
  wire: Array.from({ length: 16 }, (_, m) => 600 + m), repeater: [620, 621], comparator: [622, 623], torch: [624, 625], slab: 626,
  piston: { top: 630, sticky: 631, side: 632, bottom: 633, inner: 634 },
  23: { front: 640, up: 641, back: 642, side: 643, top: 644 }, 158: { front: 650, up: 651, back: 652, side: 653, top: 654 }, 218: { front: 660, up: 661, back: 662, side: 663, top: 664 },
};
const wireAt = cells => [...new Set(scene(cells).filter(v => inCell(v) && v.tile >= 600 && v.tile < 616 && v.y === 1).map(v => v.tile - 600))];
test('redstone dust on its own is a dot', () => assert.deepEqual(wireAt([[3, 3, 3, 55]]), [0]));
test('redstone dust between two others runs straight through', () => {
  assert.ok(wireAt([[2, 3, 3, 55], [3, 3, 3, 55], [4, 3, 3, 55]]).includes(10));
});
test('redstone dust turns a corner', () => {
  assert.ok(wireAt([[3, 3, 2, 55], [3, 3, 3, 55], [4, 3, 3, 55]]).includes(3));
});
test('redstone dust joins dust one step down', () => {
  const vs = scene([[3, 3, 3, 55], [4, 2, 3, 55]]).filter(v => inCell(v) && v.y === 1);
  assert.deepEqual([...new Set(vs.map(v => v.tile))], [602]);
});
test('redstone dust climbs the side of a block to dust on top of it', () => {
  const vs = scene([[3, 3, 3, 55], [4, 3, 3, 1], [4, 4, 3, 55]]).filter(v => v.tile === 605 && v.x === 15);
  assert.deepEqual(range(vs, 'y'), [0, 16]);
});
test('a repeater is a low slab with two torches', () => {
  const vs = scene([[3, 3, 3, 93, 0]]);
  assert.deepEqual(range(vs.filter(v => v.tile === 620), 'y'), [2, 2]);
  assert.deepEqual(range(vs.filter(v => v.tile === 624), 'z'), [2, 8]);
});
test('a longer delay moves the second torch back', () => {
  assert.deepEqual(range(scene([[3, 3, 3, 93, 12]]).filter(v => v.tile === 624), 'z'), [2, 14]);
});
test('a repeater turned east has its fixed torch at the east end', () => {
  assert.deepEqual(range(scene([[3, 3, 3, 93, 1]]).filter(v => v.tile === 624), 'x'), [8, 14]);
});
test('a powered repeater has lit torches', () => {
  assert.ok(scene([[3, 3, 3, 94, 0]]).some(v => v.tile === 625));
});
test('a comparator has three torches', () => {
  assert.equal(scene([[3, 3, 3, 149, 0]]).filter(v => v.tile === 624).length, 3 * 30);
});
for (const [data, way, axis, at] of [[0, 'down', 'y', 0], [1, 'up', 'y', 16], [2, 'north', 'z', 0], [3, 'south', 'z', 16], [4, 'west', 'x', 0], [5, 'east', 'x', 16]]) {
  test(`a piston facing ${way} has its wooden face that way`, () => {
    assert.deepEqual(range(scene([[3, 3, 3, 33, data]]).filter(v => v.tile === 630), axis), [at, at]);
  });
  test(`a dispenser facing ${way} has its mouth that way`, () => {
    assert.deepEqual(range(scene([[3, 3, 3, 23, data]]).filter(v => v.tile === (data < 2 ? 641 : 640)), axis), [at, at]);
  });
}
test('a sticky piston has the slime face', () => assert.ok(scene([[3, 3, 3, 29, 1]]).some(v => v.tile === 631)));
test('an extended piston is shorter and shows its inside', () => {
  assert.deepEqual(range(scene([[3, 3, 3, 33, 9]]).filter(v => v.tile === 634), 'y'), [12, 12]);
});
test('a piston head is a plate with an arm reaching back to the piston', () => {
  const vs = scene([[3, 3, 3, 34, 1]]);
  assert.deepEqual(range(vs, 'y'), [-4, 16]);
  assert.deepEqual(range(vs.filter(v => v.y === -4), 'x'), [6, 10]);
});
test('an observer has its face and its output on opposite sides', () => {
  const vs = scene([[3, 3, 3, 218, 3]]);
  assert.deepEqual(range(vs.filter(v => v.tile === 660), 'z'), [16, 16]);
  assert.deepEqual(range(vs.filter(v => v.tile === 662), 'z'), [0, 0]);
});
// 90 is the rings, 91 the bark. The quartz pillar has its own numbers for lying down.
Object.assign(tex.map, { 17: [90, 91, 90], '17:12': [91, 91, 91], 155: [90, 91, 90], 5: [90, 91, 90] });
// For each way a face can point: its texture, and whether the grain (the texture's up and down) runs along x, y or z.
function sides(id, d, n = 1) {
  const W = 7, s = { w: W, h: 7, l: W, blocks: new Uint16Array(343), data: new Uint8Array(343), tiles: [] };
  for (let k = 0; k < n; k++) { const i = (3 * W + 3) * W + 3 + k; s.blocks[i] = id; s.data[i] = d; }
  const { bytes, count } = M.build(s, { origin: [0, 0, 0], tex, color }), p = new Int16Array(bytes.buffer), u = new Uint16Array(bytes.buffer), out = {};
  for (let i = 0; i < count; i += 6) {
    const v = [0, 1, 2, 3, 4, 5].map(k => { const o = (i + k) * 8; return { at: [p[o], p[o + 1], p[o + 2]], tile: u[o + 3], v: bytes[o * 2 + 9] }; });
    const flat = [0, 1, 2].find(a => v.every(q => q.at[a] === v[0].at[a])), high = v[0].at[flat] > 56;
    const grain = [0, 1, 2].find(a => a !== flat && v.every(q => v.every(r => (q.at[a] === r.at[a]) === (q.v === r.v))));
    out['xyz'[flat] + (high ? '+' : '-')] = v[0].tile === 90 ? 'rings' : 'bark along ' + 'xyz'[grain];
  }
  return out;
}
for (const [name, id, data] of [['log', 17, { y: 0, x: 4, z: 8 }], ['quartz pillar', 155, { y: 2, x: 3, z: 4 }]]) for (const way of ['x', 'y', 'z']) {
  test(`a ${name} along ${way} has its rings at those two ends and its grain running that way`, () => {
    const got = sides(id, data[way]);
    for (const a of ['x', 'y', 'z']) for (const e of ['+', '-']) assert.equal(got[a + e], a === way ? 'rings' : 'bark along ' + way, a + e);
  });
}
test('a row of lying logs joined into one face still has its grain along it', () => {
  const got = sides(17, 4, 3);
  assert.equal(got['y+'], 'bark along x'); assert.equal(got['x+'], 'rings');
});
test('a log that is bark all round, and a block that only looks like one, stay as they were', () => {
  assert.equal(sides(17, 12)['y+'], 'bark along z'); assert.equal(sides(17, 12)['x+'], 'bark along y');
  assert.equal(sides(5, 4)['y+'], 'rings');
});
test('from far away a lying log has the color of its bark on top', () => {
  assert.equal(M.lying(17, 6), 0); assert.equal(M.lying(17, 10), 2); assert.equal(M.lying(17, 2), -1); assert.equal(M.lying(1, 4), -1);
});
