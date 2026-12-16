const { test } = require('node:test');
const assert = require('node:assert');
require('../src/nbt.js'); require('../src/schematic.js');
const B = globalThis.PSE.schematic, N = globalThis.PSE.nbt;
const make = (w, h, l, blocks, data, tiles = []) => ({ w, h, l, blocks: Uint16Array.from(blocks), data: Uint8Array.from(data), tiles });
test('a building survives being written to a .schematic and read back', async () => {
  const chest = N.C({ id: N.Str('minecraft:chest'), x: N.I(1), y: N.I(0), z: N.I(0), Items: N.List(0, []) });
  const s = make(2, 1, 2, [1, 54, 35, 0], [0, 2, 14, 0], [chest]);
  const file = await B.write(s);
  assert.deepEqual([file[0], file[1]], [0x1f, 0x8b]);
  assert.deepEqual(await B.read(file), s);
});
test('block ids above 255 are read from AddBlocks', async () => {
  const raw = N.write('Schematic', N.C({ Width: N.S(2), Height: N.S(1), Length: N.S(1), Materials: N.Str('Alpha'),
    Blocks: { t: 7, v: Uint8Array.from([44, 1]) }, Data: { t: 7, v: new Uint8Array(2) }, AddBlocks: { t: 7, v: Uint8Array.from([0x10]) } }));
  assert.deepEqual([...(await B.read(raw)).blocks], [300, 1]);
});
test('old Java chest names become the names the PS4 uses', async () => {
  const s = make(1, 1, 1, [54], [2], [N.C({ id: N.Str('Chest'), x: N.I(0), y: N.I(0), z: N.I(0) })]);
  assert.equal((await B.read(await B.write(s))).tiles[0].v.id.v, 'minecraft:chest');
});
test('files that are not a schematic are refused in plain words', async () => {
  await assert.rejects(B.read(new TextEncoder().encode('hello there')), /not a \.schematic/);
  await assert.rejects(B.read(N.write('', N.C({ Regions: N.C({}) }))), /not a \.schematic/);
});
test('a schematic whose size does not match its blocks is refused', async () => {
  const raw = N.write('Schematic', N.C({ Width: N.S(9), Height: N.S(9), Length: N.S(9), Blocks: { t: 7, v: new Uint8Array(3) }, Data: { t: 7, v: new Uint8Array(3) } }));
  await assert.rejects(B.read(raw), /damaged/);
});
test('turning right moves north to east, and moves chests with their blocks', () => {
  // 3 wide (x), 2 long (z). A stone in the north-west corner, a chest in the north-east.
  const s = make(3, 1, 2, [1, 0, 54, 0, 0, 0], [0, 0, 2, 0, 0, 0], [N.C({ x: N.I(2), y: N.I(0), z: N.I(0) })]);
  const r = B.rotate(s);
  assert.deepEqual([r.w, r.l], [2, 3]);
  assert.equal(r.blocks[1], 1);
  assert.equal(r.blocks[5], 54);
  assert.equal(r.data[5], 5);
  assert.deepEqual([r.tiles[0].v.x.v, r.tiles[0].v.z.v], [1, 2]);
  assert.equal(s.tiles[0].v.x.v, 2);
});
for (const [name, id, before, after] of [['stairs', 53, 4, 6], ['torch', 50, 4, 1], ['log', 17, 5, 9], ['door', 64, 0, 1], ['door top half', 64, 9, 9], ['bed', 26, 11, 8], ['trapdoor', 96, 0, 3], ['vine', 106, 8, 1], ['standing sign', 63, 14, 2], ['rail', 66, 0, 1], ['stone', 1, 3, 3]])
  test(`turning right turns a ${name}`, () => assert.equal(B.rotate(make(1, 1, 1, [id], [before])).data[0], after));
test('four turns give back the same building', () => {
  const s = make(2, 1, 3, [53, 50, 65, 33, 69, 106], [1, 2, 4, 3, 11, 5]);
  assert.deepEqual(B.rotate(B.rotate(B.rotate(B.rotate(s)))), s);
});
