const { test } = require('node:test');
const assert = require('node:assert');
const zlib = require('node:zlib');
for (const m of ['nbt', 'schematic', 'schem']) require('../src/' + m + '.js');
const N = PSE.nbt, F = PSE.schematic;
const xyz = (x, y, z) => N.C({ x: N.I(x), y: N.I(y), z: N.I(z) });
// Litematica packs palette numbers into longs end to end, so one can straddle two longs.
function region({ at = [0, 0, 0], size, names, pick }) {
  const [w, h, l] = size.map(Math.abs), bits = BigInt(Math.max(2, Math.ceil(Math.log2(names.length))));
  let all = 0n, i = 0n;
  for (let y = 0; y < h; y++) for (let z = 0; z < l; z++) for (let x = 0; x < w; x++) all |= BigInt(pick(x, y, z)) << (bits * i++);
  const longs = [];
  for (let j = 0n; j < (bits * i + 63n) / 64n; j++) longs.push(BigInt.asIntN(64, all >> (64n * j)));
  const palette = names.map(key => {
    const [, name, props] = /^([^[]+)(?:\[(.*)\])?$/.exec(key), v = { Name: N.Str(name) };
    if (props) v.Properties = N.C(Object.fromEntries(props.split(',').map(kv => kv.split('=')).map(([k, x]) => [k, N.Str(x)])));
    return N.C(v);
  });
  return N.C({ Position: xyz(...at), Size: xyz(...size), BlockStatePalette: N.List(10, palette), BlockStates: { t: 12, v: longs } });
}
const file = (...regions) => new Uint8Array(zlib.gzipSync(N.write('', N.C({ Version: N.I(7),
  Regions: N.C(Object.fromEntries(regions.map((r, i) => ['r' + i, region(r)]))) }))));
const at = (s, x, y, z) => [s.blocks[(y * s.l + z) * s.w + x], s.data[(y * s.l + z) * s.w + x]];

test('a .litematic opens with its blocks in the right places', async () => {
  // 5 names need 3 bits, so block 21 straddles the first and second long.
  const names = ['minecraft:air', 'minecraft:stone', 'minecraft:gold_block', 'minecraft:red_wool', 'minecraft:oak_stairs[facing=north,half=top]'];
  const s = await F.read(file({ size: [4, 3, 3], names, pick: (x, y, z) => (x + y + z) % 5 }));
  assert.deepEqual([s.w, s.h, s.l], [4, 3, 3]);
  const want = [[0, 0], [1, 0], [41, 0], [35, 14], [53, 7]];
  for (let y = 0; y < 3; y++) for (let z = 0; z < 3; z++) for (let x = 0; x < 4; x++) assert.deepEqual(at(s, x, y, z), want[(x + y + z) % 5], `${x},${y},${z}`);
  assert.deepEqual(s.tiles, []);
});
test('negative sizes and several regions land where Litematica puts them', async () => {
  const s = await F.read(file(
    { at: [1, 0, 0], size: [-2, 1, 1], names: ['minecraft:air', 'minecraft:stone', 'minecraft:gold_block'], pick: x => x + 1 },
    { at: [3, 1, 0], size: [1, 1, 1], names: ['minecraft:air', 'minecraft:glass'], pick: () => 1 }));
  assert.deepEqual([s.w, s.h, s.l], [4, 2, 1]);
  assert.deepEqual([at(s, 0, 0, 0), at(s, 1, 0, 0), at(s, 3, 1, 0), at(s, 3, 0, 0)], [[1, 0], [41, 0], [20, 0], [0, 0]]);
});
test('a cut-short .litematic says it is damaged', async () => {
  const bytes = N.write('', N.C({ Regions: N.C({ a: N.C({ Position: xyz(0, 0, 0), Size: xyz(9, 9, 9),
    BlockStatePalette: N.List(10, [N.C({ Name: N.Str('minecraft:stone') })]), BlockStates: { t: 12, v: [0n] } }) }) }));
  await assert.rejects(F.read(bytes), /litematic is damaged/);
});
for (const [name, want] of Object.entries({
  'minecraft:polished_blackstone_stairs[facing=east]': [114, 0], 'minecraft:blackstone_slab[type=top]': [44, 14],
  'minecraft:polished_blackstone_wall': [113, 0], 'minecraft:blackstone': [251, 15],
})) test(`${name} stays dark as ${want.join(':')}`, async () => {
  assert.deepEqual(at(await F.read(file({ size: [1, 1, 1], names: ['minecraft:air', name], pick: () => 1 })), 0, 0, 0), want);
});
