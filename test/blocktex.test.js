const { test } = require('node:test'), assert = require('node:assert');
require('../src/mesh.js'); require('../data/blocktex.js'); require('../data/tileavg.js'); require('../ui/blocks.js');
const P = globalThis.PSE, tex = P.blockTextures, B = P.blockInfo;
const look = (id, d = 0) => (tex.map[`${id}:${d}`] || tex.map[id])?.join() ?? null;
const UNUSED_TILES = [0, 233, 234, 461];
// Nothing to draw: the insides of a piston, barrier, structure void. There are only the flowers 38:0 to 38:10.
const bare = (id, d) => [36, 166, 217].includes(id) || (id === 38 && d > 10);
const named = id => B.name(id) !== `Block ${id}`;

test('every block and data value has a tile on every face', () => {
  const bad = [];
  for (let id = 1; id <= 364; id++) if (named(id)) for (let d = 0; d < 16; d++) {
    if (bare(id, d)) continue;
    const t = tex.map[`${id}:${d}`] || tex.map[id];
    if (!t || t.length !== 3 || t.some(n => !(n >= 0 && n < tex.count) || UNUSED_TILES.includes(n))) bad.push(`${id}:${d}`);
  }
  assert.deepStrictEqual(bad, []);
});

test('data values show their own kind, not the first one', () => {
  for (let k = 0; k < 6; k++) assert.strictEqual(look(6, 8 + k), look(6, k), `sapling ${k} about to grow`);
  assert.deepStrictEqual([1, 2, 3, 4, 5].map(d => look(97, d)), [look(4), look(98), look(98, 1), look(98, 2), look(98, 3)], 'infested blocks look like their stone');
  assert.strictEqual(look(43, 8), '202,202,202', 'smooth stone double slab');
  assert.strictEqual(look(43, 9), '60,60,60', 'smooth sandstone double slab');
  assert.strictEqual(look(43, 15), '207,207,207', 'smooth quartz double slab');
  assert.strictEqual(look(181, 0), look(179, 0), 'double red sandstone slab');
  assert.strictEqual(look(182, 0), look(179, 0), 'red sandstone slab');
  assert.strictEqual(look(182, 8), look(179, 0), 'red sandstone slab, upper half');
  assert.notStrictEqual(look(179, 2), look(179, 0), 'cut red sandstone');
  assert.strictEqual(look(60), '224,10,10', 'dirt under farmland');
  assert.strictEqual(look(260), look(229), 'the plain shulker box is purple');
  assert.strictEqual(look(272), look(9), 'a bubble column is water');
  // Lit (353, 356) the front burns and the rest is as before.
  for (const [lit, off] of [[353, 352], [356, 355]]) {
    const [a, b] = [lit, off].map(id => tex.map[id]);
    assert.deepStrictEqual([a[0], a[2], a[1] !== b[1]], [b[0], b[2], true]);
  }
  // Coral wall fans, two kinds to an id: data 1 is the second kind, 2 is dead.
  assert.deepStrictEqual([[266, 0], [266, 1], [266, 2], [266, 3], [267, 0], [267, 1], [268, 0], [268, 2]].map(([id, d]) => look(id, d)),
    [[264, 0], [264, 1], [265, 0], [265, 1], [264, 2], [264, 3], [264, 4], [265, 4]].map(([id, d]) => look(id, d)));
});

// The tile each side of one block wears, up, east, west, south, north, down, as the 3D view builds it.
function faces(id, d) {
  const blocks = new Uint16Array(27), data = new Uint8Array(27);
  blocks[13] = id; data[13] = d;
  const m = P.mesh.build({ w: 3, h: 3, l: 3, blocks, data }, { origin: [-1, -1, -1], tex, color: P.blockColor, join: false }), out = [];
  const u16 = new Uint16Array(m.bytes.buffer);
  for (let v = 0; v < m.count; v += 6) out[m.bytes[v * 16 + 11]] = u16[v * 8 + 3];
  return out;
}

test('a furnace has one front, the way it was placed', () => {
  for (const [id, front] of [[61, 225], [62, 226]]) for (const [d, side] of [[2, 4], [3, 3], [4, 2], [5, 1]]) {
    const f = faces(id, d);
    assert.strictEqual(f[side], front, `${id}:${d} front`);
    assert.strictEqual(f.filter(t => t === front).length, 1, `${id}:${d} has one front`);
    assert.deepStrictEqual([f[0], f[5]], [772, 772], 'top and bottom');
  }
});

// Blocks that are cut from another block and wear its picture.
const SHAPE = / (stairs|slab|wall|fence gate|fence|pressure plate|button|wall sign|sign|pane|carpet)$/;
// The real cases of two things with one picture.
const SAME = [['Shulker box', 'Purple shulker box'], 
  ['Flowing water', 'Water', 'Bubble column'], ['Flowing lava', 'Lava'], ['End portal', 'Teleport block'],
  ['Snow block', 'Snow layer'], ['Dead shrub', 'Dead bush'], ['Redstone ore', 'Lit redstone ore'],
  // Banners and beds are drawn from their own pictures; these are only what stands in for them far away.
  ['White wool', 'Standing banner', 'Wall banner'], ['Red wool', 'Bed'],
  // The same picture in the game's own art: seedlings, young stems, and a mushroom block with pores all round (data 0).
  ['Carrots', 'Potatoes', 'Beetroot'], ['Pumpkin stem', 'Melon stem'], ['Brown mushroom block', 'Red mushroom block'],
  // A coral fan on a wall wears the same picture as one on the floor.
  ...['Tube', 'Brain', 'Bubble', 'Fire', 'Horn'].flatMap(n => [[`${n} coral fan`, `${n} coral wall fan`], [`Dead ${n.toLowerCase()} coral fan`, `Dead ${n.toLowerCase()} coral wall fan`]]),
];
test('no two blocks share a picture by accident', () => {
  const by = new Map();
  for (const v of B.list) {
    if (SHAPE.test(v.name) || /^Infested /.test(v.name) || bare(v.id, v.data) || [23, 158, 218].includes(v.id)) continue;
    const k = look(v.id, v.data);
    by.set(k, (by.get(k) || new Set()).add(v.name));
  }
  const clashes = [...by.values()].filter(s => s.size > 1).map(s => [...s]).filter(s => !SAME.some(ok => s.every(n => ok.includes(n))));
  assert.deepStrictEqual(clashes, KNOWN);
});
// Nothing is left that shares for want of a picture.
const KNOWN = [];

const ages = (id, datas) => new Set(datas.map(d => look(id, d))).size;
test('crops, stems, rails and doors look like their data says', () => {
  for (const [id, datas] of [[59, [0, 1, 2, 3, 4, 5, 6, 7]], [141, [0, 2, 4, 7]], [142, [0, 2, 4, 7]], [207, [0, 1, 2, 3]], [115, [0, 1, 3]], [127, [0, 4, 8]], [363, [0, 1, 2, 3]],
    [104, [0, 1, 2, 3, 4, 5, 6, 7]], [105, [0, 1, 2, 3, 4, 5, 6, 7]]]) assert.strictEqual(ages(id, datas), datas.length, `ages of ${id}`);
  for (const id of [27, 28, 157]) assert.notStrictEqual(look(id, 8), look(id, 0), `powered ${id}`);
  assert.notStrictEqual(look(66, 6), look(66, 0), 'curved rail');
  for (const id of [64, 71, 193, 194, 195, 196, 197]) assert.notStrictEqual(look(id, 0), look(id, 8), `two halves of door ${id}`);
  for (const [id, a, b] of [[60, 7, 0], [145, 4, 0], [145, 8, 4], [200, 5, 0], [120, 4, 0], [361, 4, 0], [353, 0, 352], [99, 0, 14], [99, 10, 15], [100, 0, 14]]) {
    assert.notStrictEqual(look(id, a), b > 16 ? look(b) : look(id, b), `${id}:${a}`);
  }
});

test('pictures that turn with the block are on the right face', () => {
  const only = (id, d, at) => { const f = faces(id, d), t = f[at]; assert.strictEqual(f.filter(n => n === t).length, 1, `${id}:${d}`); return t; };
  // Data 0 to 3 is south, west, north, east: faces 3, 2, 4, 1.
  for (const id of [86, 91]) [3, 2, 4, 1].forEach((at, d) => assert.strictEqual(only(id, d, at), tex.map[id][1]));
  for (const id of [350]) [3, 2, 4, 1].forEach((at, d) => only(id, d, at));
  for (const id of [352, 353, 355, 356]) [[2, 4], [3, 3], [4, 2], [5, 1]].forEach(([d, at]) => only(id, d, at));
  // A barrel's lid and a shulker box's lid look where the box does: down, up, north, south, west, east.
  [5, 0, 4, 3, 2, 1].forEach((at, d) => { only(362, d, at); only(219, d, at); only(260, d, at); });
  assert.notStrictEqual(faces(362, 9)[0], faces(362, 1)[0], 'open barrel');
  // Mushroom data 1 is the north west corner of a cap, 5 its middle.
  const cap = tex.map['99'][0], shown = d => faces(99, d).map(t => +(t === cap));
  assert.deepStrictEqual([shown(1), shown(5), shown(14)], [[1, 0, 1, 0, 1, 0], [1, 0, 0, 0, 0, 0], [1, 1, 1, 1, 1, 1]]);
  assert.notStrictEqual(faces(92, 2)[2], faces(92, 0)[2], 'the cut side of a cake');
});

test('a curved rail and a rail along x are turned', () => {
  const corners = d => { const b = new Uint16Array(27), data = new Uint8Array(27); b[13] = 66; data[13] = d;
    const m = P.mesh.build({ w: 3, h: 3, l: 3, blocks: b, data }, { origin: [-1, -1, -1], tex, color: P.blockColor, join: false }), out = {};
    for (let v = 0; v < m.count; v++) if ((m.bytes[v * 16 + 11] & 7) === 6) { const q = new Int16Array(m.bytes.buffer, v * 16, 3); out[`${q[0]},${q[2]}`] = [m.bytes[v * 16 + 8], m.bytes[v * 16 + 9]]; }
    return out; };
  // Where on the picture the middle of the west and south edges come from.
  const at = (c, x, z) => { const p = c[`${x},${z}`]; return p.join(); };
  assert.strictEqual(at(corners(0), 0, 0), '0,0');
  assert.strictEqual(at(corners(1), 16, 0), '0,16', 'along x: a quarter turn');
  assert.strictEqual(at(corners(7), 0, 16), '16,16', 'south west: the south east picture turned once');
  assert.strictEqual(at(corners(8), 0, 0), '16,16');
  assert.strictEqual(at(corners(9), 16, 0), '16,16');
});

test('an eaten cake is shorter from the west', () => {
  const w = d => { const b = new Uint16Array(27), data = new Uint8Array(27); b[13] = 92; data[13] = d;
    const m = P.mesh.build({ w: 3, h: 3, l: 3, blocks: b, data }, { origin: [-1, -1, -1], tex, color: P.blockColor, join: false });
    return Math.min(...Array.from({ length: m.count }, (_, v) => new Int16Array(m.bytes.buffer, v * 16, 1)[0])); };
  assert.deepStrictEqual([0, 1, 6].map(w), [1, 3, 13]);
});

test('the upper half of a tall plant wears the kind below it', () => {
  const b = new Uint16Array(36), data = new Uint8Array(36);
  b[13] = 175; data[13] = 4; b[22] = 175; data[22] = 10; // rose bush, saved above as facing
  const m = P.mesh.build({ w: 3, h: 4, l: 3, blocks: b, data }, { origin: [-1, -1, -1], tex, color: P.blockColor, join: false }), u16 = new Uint16Array(m.bytes.buffer);
  const tiles = new Set(Array.from({ length: m.count }, (_, v) => u16[v * 8 + 3]));
  assert.deepStrictEqual([...tiles].sort((a, c) => a - c), [tex.six['175'][4][1], tex.map['175:4'][1]].sort((a, c) => a - c));
});

test('flat map colours are near the top of the picture', () => {
  const avg = Buffer.from(P.tileAvg, 'base64'), far = [];
  // Named by what stands out, not by the average: plants, flames, wires, ores and water.
  const marked = new Set([2, 8, 9, 14, 15, 16, 31, 37, 38, 50, 51, 55, 56, 73, 74, 75, 76, 101, 104, 105, 106, 111, 129, 153, 209]);
  for (const v of B.list) {
    const t = look(v.id, v.data)?.split(',').map(Number);
    // Grey-brown, see-through or tinted: stained glass and concrete are close enough to their dye.
    if (!t || marked.has(v.id) || [95, 160, 251, 349].includes(v.id)) continue;
    // A crop's one colour is the grown plant's, a mushroom block's is its cap's.
    const grown = { 59: 7, 99: 14, 100: 14, 127: 8, 207: 3 }[v.id];
    const top = tex.parts?.[v.id]?.top ?? (grown ? Number(look(v.id, grown).split(',')[0]) : t[0]), c = P.blockColor(v.id, v.data);
    // One colour a block number on the flat map: variants of a number are only checked where they have their own.
    if (v.data && B.mask(v.id) !== undefined && v.id !== 159) continue;
    if (Math.hypot(...c.map((x, i) => x - avg[top * 3 + i])) > 60) far.push(`${v.id} ${v.name}`);
  }
  assert.deepStrictEqual(far, []);
});
