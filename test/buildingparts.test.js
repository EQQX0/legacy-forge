// The small parts of a building from another program: what is in its chests, what is on its signs, and what could not come along.
const { test } = require('node:test'), assert = require('node:assert'), zlib = require('node:zlib');
for (const m of ['nbt', 'items', 'schematic', 'schem', 'javablocks', 'javachunk']) require('../src/' + m + '.js');
const N = PSE.nbt, F = PSE.schematic;
// names: one block after another along x. kept: what the file keeps beside them.
function file(names, kept = [], { version = 2, h = 1 } = {}) {
  const Palette = N.C(Object.fromEntries(names.map((n, i) => [n, N.I(i)]))), Data = { t: 7, v: Uint8Array.from({ length: names.length * h }, (_, i) => i % names.length) };
  const head = { Version: N.I(version), Width: N.S(names.length), Height: N.S(h), Length: N.S(1) }, BlockEntities = N.List(10, kept);
  const root = version === 3 ? N.write('', N.C({ Schematic: N.C({ ...head, Blocks: N.C({ Palette, Data, BlockEntities }) }) })) : N.write('Schematic', N.C({ ...head, Palette, BlockData: Data, BlockEntities }));
  return new Uint8Array(zlib.gzipSync(root));
}
const pos = (x, y = 0, z = 0) => ({ t: 11, v: Int32Array.of(x, y, z) });
const read = (names, kept, more) => F.read(file(names.map(n => 'minecraft:' + n), kept, more));

test('small parts keep their kind and the way they face', async () => {
  const want = { 'oak_button[face=wall,facing=east]': [143, 1], stone_pressure_plate: [70, 0], 'rail[shape=east_west]': [66, 1], 'redstone_wire[power=0]': [55, 0], 'oak_wall_sign[facing=west]': [68, 4],
    'oak_sign[rotation=4]': [63, 4], 'vine[north=true]': [106, 4], 'end_portal_frame[facing=west,eye=true]': [120, 5], 'ender_chest[facing=east]': [130, 5], 'trapped_chest[facing=east]': [146, 5] };
  const s = await read(Object.keys(want));
  assert.deepEqual(Object.keys(want).map((_, i) => [s.blocks[i], s.data[i]]), Object.values(want));
  assert.deepEqual(s.converted, { from: null, unknown: [] });
});
for (const version of [2, 3]) test(`chests keep what is in them and signs what is on them, version ${version}`, async () => {
  const items = N.List(10, [N.C({ Slot: N.B(3), id: N.Str('minecraft:diamond'), Count: N.B(7) })]), text = { Text1: N.Str('{"text":"Hello"}') };
  const kept = version === 3
    ? [N.C({ Id: N.Str('minecraft:chest'), Pos: pos(0), Data: N.C({ Items: items }) }), N.C({ Id: N.Str('minecraft:sign'), Pos: pos(1), Data: N.C(text) })]
    : [N.C({ Id: N.Str('minecraft:chest'), Pos: pos(0), Items: items }), N.C({ Id: N.Str('minecraft:sign'), Pos: pos(1), ...text })];
  const s = await read(['chest[facing=north]', 'oak_sign[rotation=0]', 'barrel', 'white_banner[rotation=2]', 'zombie_head[rotation=5]'], kept, { version });
  const at = x => s.tiles.find(t => t.v.x.v === x).v;
  assert.equal(s.tiles.length, 5);
  assert.deepEqual([at(0).Items.v.length, at(0).Items.v[0].v.Slot.v, at(0).Items.v[0].v.Count.v], [1, 3, 7]);
  assert.equal(at(1).Text1.v, 'Hello');
  // Nothing was kept for this barrel, but the game needs a place to put things in.
  assert.deepEqual([at(2).id.v, at(2).Items.v.length], ['minecraft:barrel', 0]);
  assert.deepEqual([at(3).Base.v, at(4).SkullType.v, at(4).Rot.v], [15, 2, 5]);
});
test('a .litematic keeps what is in its chests, also in a part that was drawn backwards', async () => {
  const xyz = (x, y, z) => N.C({ x: N.I(x), y: N.I(y), z: N.I(z) });
  const part = N.C({ Position: xyz(5, 0, 0), Size: xyz(-2, 1, 1), BlockStatePalette: N.List(10, ['air', 'chest'].map(n => N.C({ Name: N.Str('minecraft:' + n) }))), BlockStates: { t: 12, v: BigInt64Array.of(4n) },
    TileEntities: N.List(10, [N.C({ id: N.Str('minecraft:chest'), ...xyz(1, 0, 0).v, Items: N.List(10, [N.C({ Slot: N.B(0), id: N.Str('minecraft:stone'), Count: N.B(2) })]) })]) });
  const s = await F.read(new Uint8Array(zlib.gzipSync(N.write('', N.C({ Version: N.I(6), MinecraftDataVersion: N.I(3465), Metadata: N.C({}), Regions: N.C({ a: part }) })))));
  assert.deepEqual([[...s.blocks], s.tiles.length, s.tiles[0].v.x.v, s.tiles[0].v.Items.v[0].v.Count.v], [[0, 54], 1, 1, 2]);
});
test('a block in water comes with its water', async () => {
  const s = await read(['oak_fence[waterlogged=true]', 'oak_fence[waterlogged=false]', 'water']);
  assert.deepEqual([[...s.blocks], [...s.wet]], [[85, 85, 9], [1, 0, 0]]);
});
test('names this list has never heard of are named, also those every object answers to', async () => {
  const s = await read(['constructor', 'toString', 'constructor_stairs', 'purple_gizmo_block']);
  assert.ok(s.blocks.every(b => b));
  assert.ok(['constructor', 'tostring', 'purple gizmo block'].every(n => s.converted.unknown.map(u => u.toLowerCase()).includes(n)), String(s.converted.unknown));
});
test('what is left out is named, and air is not', async () => {
  const s = await read(['item_frame', 'structure_void', 'cave_air', 'light', 'air', 'stone', 'glow_lichen']);
  assert.deepEqual([s.converted.gone, s.converted.unknown], [['glow lichen', 'item frame'], []]);
});
test('a building made smaller says how many things lost what was in them', async () => {
  const s = await read(['chest[facing=north]', 'stone'], [], { h: 400 });
  assert.deepEqual([s.tiles.length, s.converted.emptied], [0, 400]);
});
