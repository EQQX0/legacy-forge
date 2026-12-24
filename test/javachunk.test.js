const test = require('node:test'), assert = require('node:assert'), zlib = require('zlib');
for (const f of ['nbt', 'schem', 'javablocks', 'gamerules', 'items', 'legacychunk', 'javaworld', 'javachunk', 'mobs']) require(`../src/${f}.js`);
require('../data/catalog.js');
const N = PSE.nbt, W = PSE.javaworld, C = PSE.javachunk, L = PSE.legacychunk;
const at = (b, x, y, z) => b[y * 256 + z * 16 + x];
const word = (id, data = 0) => (id << 4) | data;
// A chunk in NBT bytes, read back the way a region file would give it.
const roundtrip = (name, v) => W.nbt(new Uint8Array(N.write(name, N.C(v))));
const longs = (values, bits, spanning) => {
  const per = Math.floor(64 / bits), n = spanning ? Math.ceil(values.length * bits / 64) : Math.ceil(values.length / per), out = Array(n).fill(0n);
  values.forEach((v, i) => {
    if (spanning) { const p = i * bits, a = Math.floor(p / 64), o = BigInt(p % 64); out[a] |= BigInt(v) << o; if (Number(o) + bits > 64) out[a + 1] |= BigInt(v) >> (64n - o); }
    else out[Math.floor(i / per)] |= BigInt(v) << BigInt((i % per) * bits);
  });
  return { t: 12, v: out.map(x => BigInt.asIntN(64, x)) };
};
const pal = list => N.List(10, list.map(([n, p]) => N.C({ Name: N.Str('minecraft:' + n), ...(p ? { Properties: N.C(Object.fromEntries(Object.entries(p).map(([k, x]) => [k, N.Str(x)]))) } : {}) })));
function section(Y, list, cells, spanning) {
  const idx = Array(4096).fill(0);
  for (const [x, y, z, k] of cells) idx[y * 256 + z * 16 + x] = k;
  const bits = Math.max(4, Math.ceil(Math.log2(list.length)));
  return N.C({ Y: N.B(Y), Palette: pal(list), BlockStates: longs(idx, bits, spanning) });
}
test('1.13 style sections, packed across longs, become the old numbers', () => {
  const list = [['air'], ['stone'], ['oak_stairs', { facing: 'east', half: 'top' }], ['water', { level: '0' }], ['white_wool']];
  const tag = roundtrip('', { Level: N.C({ xPos: N.I(3), zPos: N.I(-2), Sections: N.List(10, [section(0, list, [[1, 1, 1, 1], [2, 5, 3, 2], [3, 15, 9, 4]], true), section(4, list, [[0, 0, 0, 3]], true)]) }) });
  const c = C.decode(tag);
  assert.equal(c.x, 3); assert.equal(c.z, -2);
  assert.equal(at(c.blocks, 1, 1, 1), word(1)); assert.equal(at(c.blocks, 2, 5, 3), word(53, 4));
  assert.equal(at(c.blocks, 3, 15, 9), word(35, 0)); assert.equal(at(c.blocks, 0, 64, 0), word(9));
  assert.equal(at(c.blocks, 4, 4, 4), 0);
});
test('1.16 style sections, a long holding whole values only', () => {
  const list = [['air'], ['stone'], ['glass'], ['dirt'], ['sand'], ['gravel'], ['gold_ore'], ['iron_ore'], ['coal_ore'], ['sponge'], ['lapis_ore'], ['bricks'], ['tnt'], ['bookshelf'], ['obsidian'], ['cobblestone'], ['netherrack'], ['clay']];
  const cells = list.map((_, k) => [k % 16, 2, k >> 4, k]);
  const c = C.decode(roundtrip('', { Level: N.C({ xPos: N.I(0), zPos: N.I(0), Sections: N.List(10, [section(0, list, cells, false)]) }) }));
  list.forEach((_, k) => { if (k) assert.equal(at(c.blocks, k % 16, 2, k >> 4), word(PSE.javablocks.lookup(list[k][0])[0]), list[k][0]); });
});
test('1.18 style chunks: no Level, lower case, biomes, a world that goes below 0', () => {
  const sec = (Y, list, cells) => N.C({ Y: N.B(Y), block_states: N.C({ palette: pal(list), data: longs(Array.from({ length: 4096 }, (_, i) => (cells.find(c => c[0] === i) || [0, 0])[1]), 4, false) }),
    biomes: N.C({ palette: N.List(8, ['minecraft:desert', 'minecraft:ocean'].map(N.Str)), data: longs(Array.from({ length: 64 }, (_, i) => (i % 4 < 2 ? 0 : 1)), 1, false) }) });
  const tag = roundtrip('', { xPos: N.I(1), zPos: N.I(1), yPos: N.I(-4), sections: N.List(10, [sec(-4, [['bedrock'], ['stone']], [[5, 1]]), sec(4, [['air'], ['granite']], [[0, 1]])]) });
  const c = C.decode(tag, { minY: -64 });
  assert.equal(at(c.blocks, 0, 64, 0), word(1, 1));
  assert.equal(at(c.blocks, 7, 0, 7), word(7), 'bedrock floor at 0');
  assert.equal(c.biomes[0], 2); assert.equal(c.biomes[3], 2); assert.equal(c.biomes[8], 0);
});
test('1.12 style and McRegion chunks keep their old ids', () => {
  const blocks = new Uint8Array(4096); blocks[0] = 98; blocks[17] = 35;
  const data = new Uint8Array(2048); data[8] = 0x30; // block 17 is odd: high half
  const c = C.decode(roundtrip('', { Level: N.C({ xPos: N.I(0), zPos: N.I(0), Sections: N.List(10, [N.C({ Y: N.B(2), Blocks: { t: 7, v: blocks }, Data: { t: 7, v: data } })]) }) }));
  assert.equal(at(c.blocks, 0, 32, 0), word(98)); assert.equal(at(c.blocks, 1, 32, 1), word(35, 3));
  const mc = new Uint8Array(32768); mc[(2 * 16 + 3) * 128 + 10] = 4;
  const d = C.decode(roundtrip('', { Level: N.C({ xPos: N.I(5), zPos: N.I(6), Blocks: { t: 7, v: mc }, Data: { t: 7, v: new Uint8Array(16384) } }) }));
  assert.equal(at(d.blocks, 2, 10, 3), word(4));
});
test('a converted chunk becomes a PS4 chunk that reads back the same', () => {
  const list = [['air'], ['stone'], ['oak_slab', { type: 'bottom', waterlogged: 'true' }]];
  const c = C.decode(roundtrip('', { Level: N.C({ xPos: N.I(2), zPos: N.I(2), Sections: N.List(10, [section(3, list, [[1, 2, 3, 1], [4, 4, 4, 2]], false)]) }) }));
  const lit = L.light(c.blocks, c.liquid), raw = L.encode({ x: 2, z: 2, blocks: c.blocks, liquid: c.liquid, sky: lit.sky, light: lit.light, heights: L.heights(c.blocks), biomes: c.biomes, tiles: [] });
  const back = L.decode(raw);
  assert.deepStrictEqual([...back.blocks], [...c.blocks]); assert.deepStrictEqual([...back.liquid], [...c.liquid]);
  assert.ok(c.liquid[(3 * 16 + 4) * 256 + 4 * 16 + 4] > 0, 'the slab in water has water around it');
});
test('signs, chests and beds become the block entities the PS4 keeps', () => {
  const t = C.tile({ id: 'minecraft:sign', x: 1, y: 2, z: 3, Text1: '{"text":"Hello"}', Text2: '"There"', Text3: '', Text4: '' }, [1, 2, 3]);
  assert.equal(t.v.Text1.v, 'Hello'); assert.equal(t.v.Text2.v, 'There');
  const chest = C.tile({ id: 'minecraft:chest', x: 1, y: 2, z: 3, Items: [{ Slot: 0, id: 'minecraft:oak_planks', Count: 5 }, { Slot: 1, id: 'minecraft:diamond_sword', Count: 1, tag: { Enchantments: [{ id: 'minecraft:sharpness', lvl: 3 }] } }] }, [1, 2, 3]);
  assert.equal(chest.v.Items.v.length, 2);
  assert.equal(chest.v.Items.v[0].v.id.v, 'minecraft:planks'); assert.equal(chest.v.Items.v[0].v.Damage.v, 0);
  assert.equal(chest.v.Items.v[1].v.tag.v.ench.v[0].v.id.v, 16);
  assert.equal(C.tileFor('red_bed', {}, [0, 0, 0]).v.color.v, 14);
});
test('a block this edition has no match for becomes stone, and is reported', () => {
  const list = [['air'], ['sculk_vein'], ['cave_air']];
  const c = C.decode(roundtrip('', { Level: N.C({ xPos: N.I(0), zPos: N.I(0), Sections: N.List(10, [section(0, list, [[1, 1, 1, 1], [2, 2, 2, 2]], false)]) }) }));
  assert.equal(at(c.blocks, 1, 1, 1), word(1)); assert.equal(at(c.blocks, 2, 2, 2), 0);
  assert.ok(c.unknown.has('sculk_vein'));
});
// A section with one block of each entry after the air, at x = its place in the list.
const row = (Y, ...list) => section(Y, [['air'], ...list], list.map((_, i) => [i + 1, 0, 0, i + 1]), false);
const chunkOf = (sections, more = {}) => roundtrip('', { Level: N.C({ xPos: N.I(0), zPos: N.I(0), Sections: N.List(10, sections), ...more }) });
test('what became stone or went away is counted in blocks, whether its name was known or not', () => {
  const c = C.decode(chunkOf([section(0, [['air'], ['sculk_vein'], ['frobnicated_stone'], ['hanging_roots'], ['cave_air']], [[1, 1, 1, 1], [2, 1, 1, 1], [3, 1, 1, 1], [1, 2, 1, 2], [1, 3, 1, 3], [2, 3, 1, 3], [1, 4, 1, 4]], false), row(-1, ['sculk_vein'])]));
  assert.deepEqual([...c.unknown], [['sculk_vein', 3], ['frobnicated_stone', 1], ['hanging_roots', 2]]);
});
test('copper chests are chests, and other copper keeps its shape', () => {
  const B = PSE.javablocks.lookup;
  assert.deepEqual(B('minecraft:waxed_oxidized_copper_chest', { facing: 'west' }).slice(0, 2), [54, 4]);
  assert.deepEqual(B('minecraft:copper_torch', {}).slice(0, 2), [50, 5]); assert.deepEqual(B('minecraft:exposed_copper_bulb', { lit: 'true' }).slice(0, 2), [124, 0]);
  assert.deepEqual(B('minecraft:cut_copper', {}).slice(0, 2), [159, 1]); assert.deepEqual(B('minecraft:infested_deepslate', {}).slice(0, 2), [97, 0]);
});
test('only blocks stand in water: where nothing is left there is plain water', () => {
  const c = C.decode(chunkOf([row(0, ['glow_lichen', { waterlogged: 'true' }], ['bubble_column'], ['oak_slab', { type: 'bottom', waterlogged: 'true' }])]));
  assert.deepEqual([1, 2, 3].map(x => [at(c.blocks, x, 0, 0), c.liquid[x]]), [[word(9), 0], [word(9), 0], [word(126 | 0x800), 128]]);
});
test('a Nether chunk without a biome is Nether, and one of the End is End', () => {
  const none = { Biomes: { t: 7, v: new Uint8Array(256).fill(255) } };
  for (const [dim, want] of [[-1, 8], [1, 9], [0, 1]]) assert.equal(C.decode(chunkOf([row(0, ['stone'])], none), { dim }).biomes[0], want);
});
test('chunks 1.13 had not finished are left out too', () => {
  for (const [s, left] of [['base', true], ['carved', true], ['liquid_carved', true], ['postprocessed', false]]) assert.equal(!C.decode(chunkOf([row(0, ['stone'])], { Status: N.Str(s) })), left, s);
});
test('land out of the height is told, with the chests in it', () => {
  const box = (id, y) => N.C({ id: N.Str('minecraft:' + id), x: N.I(1), y: N.I(y), z: N.I(1) });
  const c = C.decode(chunkOf([row(0, ['stone']), row(-3, ['stone']), row(17, ['stone'])], { TileEntities: N.List(10, [box('chest', -40), box('barrel', 280), box('sign', -41), box('chest', 5)]) }));
  assert.deepEqual([c.below, c.above, c.boxes, c.tiles.length], [true, true, 2, 1]);
  const d = C.decode(chunkOf([row(0, ['stone']), row(-3, ['cave_air'])]));
  assert.deepEqual([d.below, d.above, d.boxes], [false, false, 0]);
});
test('items without a match are told by name, with what is in them, and never become a block', () => {
  const lost = new Map(), it = (id, count = 1, components) => ({ id: 'minecraft:' + id, count, ...(components ? { components } : {}) });
  const made = j => { const i = C.losing(lost, () => C.item(j)); return i && [i.v.id.v.slice(10), i.v.Damage.v]; };
  for (const n of ['copper_ingot', 'raw_copper', 'copper_nugget', 'copper_horse_armor', 'copper_spear', 'spyglass', 'resin_brick', 'netherite_ingot']) assert.equal(made(it(n)), null, n);
  assert.deepEqual([...lost.keys()], ['copper_ingot', 'raw_copper', 'copper_nugget', 'copper_horse_armor', 'copper_spear', 'spyglass', 'resin_brick', 'netherite_ingot']);
  lost.clear();
  assert.equal(made(it('bundle', 1, { 'minecraft:bundle_contents': [it('diamond', 8)] })), null);
  assert.deepEqual(made(it('white_shulker_box', 1, { 'minecraft:container': [{ slot: 0, item: it('goat_horn') }, { slot: 1, item: it('apple', 2) }] })), ['white_shulker_box', 0]);
  assert.equal(made(it('air')), null);
  assert.deepEqual([...lost], [['bundle', 1], ['diamond', 8], ['goat_horn', 1]]);
  assert.deepEqual(['copper_chest', 'cut_copper', 'lectern', 'blast_furnace', 'scaffolding', 'spruce_trapdoor', 'horn_coral_fan', 'polished_andesite_stairs'].map(n => made(it(n))),
    [['chest', 0], ['stained_hardened_clay', 1], ['lectern', 0], ['blastfurnace', 0], ['scaffolding', 0], ['spruce_trapdoor', 0], ['coral_fan', 4], ['smooth_andesite_stairs', 0]]);
  // Blocks that hold something the PS4 has nothing like.
  lost.clear();
  C.losing(lost, () => { for (const t of [{ id: 'minecraft:shelf', Items: [it('diamond', 3)] }, { id: 'minecraft:lectern', Book: it('written_book') }, { id: 'minecraft:decorated_pot', item: it('emerald', 9) }]) assert.equal(C.tile(t, [0, 0, 0]), null); });
  assert.deepEqual([...lost], [['diamond', 3], ['written_book', 1], ['emerald', 9]]);
});
test('unopened chests keep their loot, and spawners their mob', () => {
  const t = (id, more) => C.tile({ id: 'minecraft:' + id, ...more }, [1, 2, 3]).v, table = (id, LootTable) => t(id, { LootTable: 'minecraft:' + LootTable, LootTableSeed: 5n });
  const c = table('chest', 'chests/village/village_plains_house');
  assert.deepEqual(Object.keys(c), ['id', 'x', 'y', 'z', 'LootTable']); assert.equal(c.LootTable.v, 'minecraft:chests/village/village_plains_house');
  for (const [id, from, to] of [['chest', 'chests/ruined_portal', 'nether_bridge'], ['barrel', 'chests/trial_chambers/corridor', 'simple_dungeon'], ['dispenser', 'dispensers/trial_chambers/chamber', 'jungle_temple_dispenser'], ['chest', 'chests/ancient_city_ice_box', 'igloo_chest']]) assert.equal(table(id, from).LootTable.v, 'minecraft:chests/' + to);
  assert.ok(!t('chest', { Items: [] }).LootTable);
  const s = t('mob_spawner', { SpawnData: { entity: { id: 'minecraft:skeleton' } }, Delay: 5, MinSpawnDelay: 100 });
  assert.deepEqual([s.id.v, s.SpawnData.v.id.v, s.EntityId.v, s.Delay.v, s.MinSpawnDelay.v, s.MaxSpawnDelay.v, s.RequiredPlayerRange.v], ['minecraft:mob_spawner', 'minecraft:skeleton', 'minecraft:skeleton', 5, 100, 800, 16]);
  for (const id of ['mob_spawner', 'trial_spawner']) assert.equal(t(id, { SpawnData: {} }).RequiredPlayerRange.v, 0);
  assert.equal(t('blast_furnace', {}).id.v, 'minecraft:blastfurnace');
  assert.deepEqual(Object.values(t('end_gateway', { Age: 9n, exit_portal: [7, 8, 9], ExactTeleport: 1 }).ExitPortal.v).map(n => n.v), [7, 8, 9]);
  // And back to Java, with what is in it.
  const f = C.tile({ id: 'minecraft:blast_furnace', Items: [{ Slot: 0, id: 'minecraft:coal', Count: 3 }] }, [1, 2, 3]);
  assert.deepEqual([PSE.items.javaTile(f, '1.12', new Uint16Array(65536)).v.id.v, PSE.items.javaTile(f, '1.12', new Uint16Array(65536)).v.Items.v.length], ['minecraft:furnace', 1]);
});
test('banners and heads of a newer Java world keep their color, their patterns and whose head it is', () => {
  const C = PSE.javachunk, data = [0n, 0n]; // four bits a block
  const pal = [{ Name: 'minecraft:air' }, { Name: 'minecraft:red_banner', Properties: { rotation: '4' } }, { Name: 'minecraft:creeper_head', Properties: { rotation: '4' } }, { Name: 'minecraft:light_blue_banner', Properties: { rotation: '0' } }];
  const words = new Int32Array(512); words[0] = 0x321 << 4;
  const tag = { DataVersion: 3955, xPos: 0, zPos: 0, yPos: 0, Status: 'minecraft:full', sections: [{ Y: 4, block_states: { palette: pal, data: words } }], block_entities: [
    { id: 'minecraft:banner', x: 1, y: 64, z: 0, patterns: [{ pattern: 'minecraft:stripe_bottom', color: 'white' }] },
    { id: 'minecraft:skull', x: 2, y: 64, z: 0 },
    { id: 'minecraft:banner', x: 3, y: 64, z: 0, Patterns: [{ Pattern: 'cr', Color: 15 }] }] };
  const c = C.decode(tag, {}), at = x => c.tiles.find(t => t.v.x.v === x).v, pats = t => t.Patterns.v.map(p => [p.v.Pattern.v, p.v.Color.v]);
  assert.deepEqual([at(1).Base.v, pats(at(1))], [1, [['bs', 15]]]);
  assert.deepEqual([at(2).SkullType.v, at(2).Rot.v], [4, 4]);
  assert.deepEqual([at(3).Base.v, pats(at(3))], [12, [['cr', 0]]]);
});
test('an ender chest keeps the way it faces, and names like constructor are no block', () => {
  const B = PSE.javablocks;
  assert.deepEqual(B.lookup('minecraft:ender_chest', { facing: 'east' }).slice(0, 2), [130, B.lookup('minecraft:chest', { facing: 'east' })[1]]);
  for (const n of ['constructor', 'toString', '__proto__']) assert.ok(!Array.isArray(B.lookup('minecraft:' + n, {})) && !B.lookup('minecraft:' + n, {}));
});
test('banners on a wall of a newer Java world keep their color', () => {
  const C = PSE.javachunk, words = new Int32Array(512); words[0] = 0x21 << 4;
  const pal = [{ Name: 'minecraft:air' }, { Name: 'minecraft:white_wall_banner', Properties: { facing: 'north' } }, { Name: 'minecraft:light_blue_wall_banner', Properties: { facing: 'north' } }];
  const c = C.decode({ DataVersion: 3955, xPos: 0, zPos: 0, yPos: 0, Status: 'minecraft:full', sections: [{ Y: 4, block_states: { palette: pal, data: words } }], block_entities: [1, 2].map(x => ({ id: 'minecraft:banner', x, y: 64, z: 0, patterns: [] })) }, {});
  assert.deepEqual([1, 2].map(x => c.tiles.find(t => t.v.x.v === x).v.Base.v), [15, 12]);
});
test('a spawner keeps its mob in every Java version that has the mob', () => {
  const spawner = mob => N.C({ id: N.Str('minecraft:mob_spawner'), x: N.I(0), y: N.I(1), z: N.I(0), EntityId: N.Str('minecraft:' + mob), SpawnData: N.C({ id: N.Str('minecraft:' + mob) }), Delay: N.S(20) });
  const java = (mob, v) => PSE.items.javaTile(spawner(mob), v, new Uint16Array(65536))?.v;
  for (const v of ['1.7', '1.8']) { const t = java('zombie_pigman', v); assert.deepEqual([t.id.v, t.EntityId.v, t.Delay.v, t.SpawnData], ['MobSpawner', 'PigZombie', 20, undefined], v); }
  for (const v of ['1.9', '1.10']) assert.equal(java('cave_spider', v).SpawnData.v.id.v, 'CaveSpider', v);
  assert.equal(java('cave_spider', '1.12').SpawnData.v.id.v, 'minecraft:cave_spider');
  assert.equal(java('shulker', '1.8'), undefined);
  const w = java('wither_skeleton', '1.8'); assert.deepEqual([w.EntityId.v, w.SpawnData.v.SkeletonType.v], ['Skeleton', 1]);
  const husk = java('husk', '1.10').SpawnData.v; assert.deepEqual([husk.id.v, husk.ZombieType.v], ['Zombie', 6]);
});
