// The colours of the flat map: textures and block states, slopes, water depth and biomes.
const { test } = require('node:test');
const assert = require('node:assert'), fs = require('fs'), path = require('path');
for (const f of ['../src/nbt', '../src/terrain', '../src/biomes', '../src/mesh', '../data/blocktex', '../ui/blocks', '../src/mappaint']) require(f + '.js');
const P = PSE.mappaint, dir = path.join(__dirname, 'fixtures', 'regions');

// A made-up texture strip: every tile is one grey, apart from a red top row that shows which way it lies.
const atlas = new Uint8ClampedArray(PSE.blockTextures.count * 256 * 4);
for (let i = 0; i < atlas.length; i += 4) { const red = Math.floor(i / 64) % 16 === 0; atlas.set(red ? [200, 0, 0, 255] : [100, 100, 100, 255], i); }
P.textures(atlas);
// One chunk at x, z from a function giving [id, height, {water, bed height, biome}] for each column.
function chunk(x, z, fn) {
  const c = { x, z, ids: new Uint16Array(256), datas: new Uint8Array(256), tops: new Int16Array(256), beds: new Uint16Array(256), water: new Int16Array(256).fill(-1), at: new Int16Array(256).fill(-1), biomes: new Uint8Array(256).fill(1), made: false };
  for (let i = 0; i < 256; i++) {
    const [id, y, more = {}] = fn(x * 16 + (i & 15), z * 16 + (i >> 4));
    c.ids[i] = id; c.tops[i] = y; c.biomes[i] = more.biome ?? 1;
    if (more.bed != null) { c.beds[i] = 48; c.at[i] = more.bed; c.water[i] = y; }
  }
  return c;
}
const pixel = (m, x, z) => [...m.pixels.subarray(((z - m.z) * m.w + x - m.x) * 4, ((z - m.z) * m.w + x - m.x) * 4 + 3)];
const bright = p => p[0] + p[1] + p[2];

test('a slope is shaded the same right across a chunk edge', () => {
  // Ground rising by one block to the south, and to the east.
  for (const [dx, dz] of [[0, 1], [1, 0]]) {
    const m = P.paint([0, 1].map(n => chunk(n * dx, n * dz, (x, z) => [1, 40 + x * dx + z * dz])));
    for (const v of [15, 16, 17]) assert.deepEqual(pixel(m, v * dx, v * dz), pixel(m, 8 * dx, 8 * dz));
    assert.ok(bright(pixel(m, 8 * dx, 8 * dz)) > bright(pixel(m, 0, 0)), 'rising ground is lit');
  }
});
test('deeper water is darker, and shallow water shows the ground', () => {
  const m = P.paint([chunk(0, 0, x => [9, 50, { bed: 49 - x }])]);
  for (let x = 1; x < 12; x++) assert.ok(bright(pixel(m, x, 3)) <= bright(pixel(m, x - 1, 3)));
  assert.ok(bright(pixel(m, 0, 3)) - bright(pixel(m, 12, 3)) > 20);
});
test('a biome colours grass, and the border between two is soft, also across chunks', () => {
  const m = P.paint([0, 1].map(n => chunk(n, 0, x => [2, 40, { biome: x < 16 ? 1 : 2 }])));
  const red = x => pixel(m, x, 8)[0];
  assert.equal(red(2), red(10));
  assert.ok(red(29) > red(2), 'desert grass is redder');
  for (let x = 14; x < 18; x++) assert.ok(red(x) < red(x + 1), 'at ' + x);
});
test('a log that lies down is drawn turned the way it lies', () => {
  // Where the red row of the picture ends up: along one side of the square.
  const side = data => {
    const { px } = P.sprite(17 * 16 + data), red = (x, z) => px[(z * 16 + x) * 4] === 200 && px[(z * 16 + x) * 4 + 1] === 0;
    return [red(8, 0) || red(8, 15), red(0, 8) || red(15, 8)];
  };
  assert.deepEqual(side(4), [false, true]); // lying east to west
  assert.deepEqual(side(8), [true, false]); // lying north to south
});
test('the picture close up is as bright as the one from afar', () => {
  const m = P.paint([chunk(0, 0, x => (x < 8 ? [2, 40 + (x & 1), { biome: 6 }] : [9, 40, { bed: 30 }]))]);
  const px = P.detail(m, 0, 0);
  for (const [x, z] of [[2, 2], [3, 9], [12, 5]]) {
    const sum = [0, 0, 0];
    for (let v = 0; v < 16; v++) for (let u = 0; u < 16; u++) for (let c = 0; c < 3; c++) sum[c] += px[((z * 16 + v) * 256 + x * 16 + u) * 4 + c] / 256;
    pixel(m, x, z).forEach((v, c) => assert.ok(Math.abs(v - sum[c]) < 3, `${x},${z}: ${v} and ${sum[c]}`));
  }
});
test('a real world is drawn with every column that has a block', async () => {
  const w = await PSE.terrain.open(fs.readdirSync(dir).map(name => ({ name, bytes: new Uint8Array(fs.readFileSync(path.join(dir, name))) })));
  const m = P.paint([...w.columns(0, P.hides)]);
  for (const c of w.surfaces(0)) for (let i = 0; i < 256; i += 17) if (c.tops[i] >= 0) assert.equal(m.pixels[(((c.z * 16 - m.z) + (i >> 4)) * m.w + c.x * 16 - m.x + (i & 15)) * 4 + 3], 255);
});
test('water has the same base blue as in the 3D view', () => {
  const tile = PSE.blockTextures.map['9'][0];
  // A water tile of one blue value, so the color that comes out is the base one times it.
  const flat = atlas.slice();
  for (let i = tile * 1024; i < (tile + 1) * 1024; i += 4) flat.set([11, 31, 218, 255], i);
  P.textures(flat);
  const [r, g, b] = P.sprite(9 * 16).rgb;
  P.textures(atlas);
  assert.deepEqual([r, g, b].map(Math.round), [63, 118, 228]);
});
// A strip where each tile has a colour of its own, so what is drawn says which tile it came from.
const marked = () => { const a = new Uint8ClampedArray(PSE.blockTextures.count * 1024); for (let i = 0; i < a.length; i += 4) { const t = i >> 10; a.set([t & 255, t >> 8, (i >> 6) % 16 * 16, 255], i); } return a; };
const tileAt = (px, x, z, w = 16) => px[(z * w + x) * 4] + px[(z * w + x) * 4 + 1] * 256;
test('each kind of head has its own picture, turned the way it was placed', () => {
  P.textures(marked());
  try {
    for (let type = 0; type < 6; type++) assert.equal(tileAt(P.sprite(144 * 16 + 1, null, { type, rot: 0 }).px, 8, 8), PSE.blockTextures.skulls[type][0][0], 'kind ' + type);
    const looks = [0, 4, 8, 12].map(rot => P.sprite(144 * 16 + 1, null, { type: 3, rot }).px.join());
    assert.equal(new Set(looks).size, 4);
  } finally { P.textures(atlas); }
});
test('a dragon head reaches over the block it looks at, across a chunk edge, but not over something as high', () => {
  P.textures(marked());
  try {
    // rot: the way it looks. 0 is north, 4 east, 8 south and 12 west, as in the 3D view.
    const land = (rot, wall) => { const a = chunk(0, 0, (x, z) => (x === 15 && z === 8 ? [144, 41] : wall && x === 14 && z === 8 ? [1, 41] : [1, 40])), b = chunk(1, 0, () => [1, 40]); a.datas[8 * 16 + 15] = 1; a.heads = new Map([[8 * 16 + 15, { type: 5, rot }]]); return P.paint([a, b]); };
    const dragon = new Set(PSE.blockTextures.skulls[5].flat()), on = (m, cx, x, z) => { const px = P.detail(m, cx, 0); for (let i = 0; i < 256; i++) if (dragon.has(tileAt(px, x * 16 + (i & 15), z * 16 + (i >> 4), 256))) return true; return false; };
    const seen = rot => { const m = land(rot); return [on(m, 0, 14, 8), on(m, 1, 0, 8), on(m, 0, 15, 7), on(m, 0, 15, 9)]; };
    assert.deepEqual([0, 4, 8, 12].map(seen), [[false, false, true, false], [false, true, false, false], [false, false, false, true], [true, false, false, false]]);
    assert.equal(on(land(12, true), 0, 14, 8), false);
  } finally { P.textures(atlas); }
});
test('the kind and turn of a head come from the save', async () => {
  const w = await PSE.terrain.open(fs.readdirSync(dir).map(name => ({ name, bytes: new Uint8Array(fs.readFileSync(path.join(dir, name))) }))), [cx, cz] = w.places(0).next().value, at = [cx * 16 + 3, 200, cz * 16 + 5];
  const N = PSE.nbt, tile = N.C({ id: N.Str('minecraft:skull'), x: N.I(0), y: N.I(0), z: N.I(0), SkullType: N.B(5), Rot: N.B(12) });
  w.paste(0, at, { w: 1, h: 1, l: 1, blocks: new Uint16Array([144]), data: new Uint8Array([1]), tiles: [tile] });
  const c = [...w.columns(0, () => true)].find(k => k.x === cx && k.z === cz);
  assert.deepEqual([...c.heads], [[5 * 16 + 3, { type: 5, rot: 12 }]]);
});
