const { test } = require('node:test');
const assert = require('node:assert');
const zlib = require('node:zlib');
for (const m of ['nbt', 'schematic']) require('../src/' + m + '.js');
try { require('../src/schem.js'); } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; }
const N = PSE.nbt, F = PSE.schematic;
function file(w, h, l, names, at, version = 2) {
  const Palette = N.C(Object.fromEntries(names.map((n, i) => [n, N.I(i)]))), out = [];
  for (let y = 0; y < h; y++) for (let z = 0; z < l; z++) for (let x = 0; x < w; x++) {
    let v = at(x, y, z);
    while (v > 127) { out.push((v & 127) | 128); v >>>= 7; }
    out.push(v);
  }
  const data = { t: 7, v: Uint8Array.from(out) };
  const head = { Version: N.I(version), Width: N.S(w), Height: N.S(h), Length: N.S(l) };
  const root = version === 3
    ? N.write('', N.C({ Schematic: N.C({ ...head, Blocks: N.C({ Palette, Data: data }) }) }))
    : N.write('Schematic', N.C({ ...head, Palette, BlockData: data }));
  return new Uint8Array(zlib.gzipSync(root));
}
const one = async (name, version) => {
  const s = await F.read(file(1, 1, 1, [name], () => 0, version));
  return [s.blocks[0], s.data[0]];
};
for (const version of [2, 3]) test(`a version ${version} .schem opens with its blocks in the right places`, async () => {
  const s = await F.read(file(3, 2, 2, ['minecraft:air', 'minecraft:red_wool', 'minecraft:stone'], (x, y, z) => (x === 2 && y === 1 && z === 0 ? 1 : x === 0 && y === 0 && z === 1 ? 2 : 0), version));
  assert.deepEqual([s.w, s.h, s.l], [3, 2, 2]);
  assert.equal(s.blocks[(1 * 2 + 0) * 3 + 2], 35);
  assert.equal(s.data[(1 * 2 + 0) * 3 + 2], 14);
  assert.equal(s.blocks[(0 * 2 + 1) * 3 + 0], 1);
  assert.equal(s.blocks.reduce((a, b) => a + (b > 0), 0), 2);
});
const cases = {
  'minecraft:cyan_terracotta': [159, 9], 'minecraft:black_concrete': [251, 15], 'minecraft:lime_stained_glass': [95, 5],
  'minecraft:spruce_planks': [5, 1], 'minecraft:oak_log[axis=x]': [17, 4], 'minecraft:dark_oak_log[axis=z]': [162, 9],
  'minecraft:oak_stairs[facing=north,half=top,shape=straight,waterlogged=false]': [53, 7],
  'minecraft:stone_brick_slab[type=top,waterlogged=false]': [44, 13], 'minecraft:birch_slab[type=double]': [125, 2],
  'minecraft:wall_torch[facing=west]': [50, 2], 'minecraft:ladder[facing=east]': [65, 5],
  'minecraft:deepslate': [251, 7], 'minecraft:oak_button[face=wall]': [0, 0], 'minecraft:barrier': [0, 0],
};
for (const [name, want] of Object.entries(cases)) test(`${name} becomes ${want.join(':')}`, async () => {
  assert.deepEqual(await one(name), want);
});
test('a block nobody has heard of becomes stone and is named in the report', async () => {
  const s = await F.read(file(1, 1, 1, ['somemod:flux_core'], () => 0));
  assert.equal(s.blocks[0], 1);
  assert.deepEqual(s.converted.unknown, ['flux core']);
});
test('a build taller than the world is scaled down to fit, keeping its shape', async () => {
  const s = await F.read(file(20, 512, 10, ['minecraft:air', 'minecraft:gold_block'], x => (x < 10 ? 1 : 0)));
  assert.ok(s.h <= 240 && s.h > 200);
  assert.deepEqual(s.converted.from, [20, 512, 10]);
  assert.equal(s.blocks[0], 41);
  assert.equal(s.blocks[s.w - 1], 0);
});
test('a build that already fits is not scaled', async () => {
  const s = await F.read(file(4, 4, 4, ['minecraft:stone'], () => 0));
  assert.deepEqual([s.w, s.h, s.l, s.converted.from], [4, 4, 4, null]);
});
test('a .schem whose block data is cut short is refused', async () => {
  const b = N.write('Schematic', N.C({ Version: N.I(2), Width: N.S(4), Height: N.S(4), Length: N.S(4), Palette: N.C({ 'minecraft:stone': N.I(0) }), BlockData: { t: 7, v: new Uint8Array(5) } }));
  await assert.rejects(F.read(b), /damaged/);
});
test('plants and other blocks the converter knows do not become stone', async () => {
  for (const f of ['javablocks', 'items', 'javachunk']) require('../src/' + f + '.js');
  for (const [name, want] of Object.entries({ poppy: 38, oxeye_daisy: 38, 'tall_grass[half=lower]': 175, sugar_cane: 83, leaf_litter: 0, wildflowers: 38, 'hopper[facing=down]': 154, red_mushroom_block: 100, tuff_bricks: 98,
    seagrass: 9, kelp_plant: 9, bubble_column: 9, 'oak_sign[waterlogged=true]': 9, 'oak_sign[waterlogged=false]': 0, muddy_mangrove_roots: 159, iron_chain: 101 })) assert.equal((await one('minecraft:' + name))[0], want, name);
  const s = await F.read(file(2, 2, 2, ['minecraft:air', 'minecraft:orange_bed[facing=north,part=head]'], (x, y, z) => (x && y && z ? 1 : 0)));
  assert.equal(s.blocks[7], 26);
  assert.deepEqual([s.tiles.length, s.tiles[0].v.color.v, s.tiles[0].v.x.v, s.tiles[0].v.y.v, s.tiles[0].v.z.v], [1, 1, 1, 1, 1]);
});
test('plants do not grow into whole blocks when a build is scaled down', async () => {
  const s = await F.read(file(2, 512, 2, ['minecraft:air', 'minecraft:poppy'], () => 1));
  assert.ok(s.converted.from && s.blocks.every(b => !b));
});
test('a map of almost a hundred million blocks comes in at its own size, and one over that is made smaller', async () => {
  // One layer of stone with air above it, made in one go: file() is too slow for this many.
  const flat = (w, h, l) => {
    const v = new Uint8Array(w * h * l).fill(1, 0, w * l), Palette = N.C({ 'minecraft:air': N.I(0), 'minecraft:stone': N.I(1) });
    return N.write('Schematic', N.C({ Version: N.I(2), Width: N.S(w), Height: N.S(h), Length: N.S(l), Palette, BlockData: { t: 7, v } }));
  };
  const s = await F.read(flat(640, 240, 640));
  assert.deepEqual([s.w, s.h, s.l, s.converted.from], [640, 240, 640, null]);
  assert.deepEqual([s.blocks[0], s.blocks[640 * 640 - 1], s.blocks[640 * 640]], [1, 1, 0]);
  const t = await F.read(flat(660, 240, 660));
  assert.ok(t.converted.from && t.w * t.h * t.l <= F.MAX && t.w > 640);
});
