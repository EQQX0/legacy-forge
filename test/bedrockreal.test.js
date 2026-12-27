// What real Bedrock worlds hold that the ones written here do not: found by comparing with Chunker, December 2026.
const test = require('node:test'), assert = require('node:assert');
for (const f of ['nbt', 'archive', 'players', 'world', 'entities', 'terrain', 'schem', 'javablocks', 'gamerules', 'items', 'legacychunk', 'flatworld', 'javaworld', 'javachunk', 'wallmaps', 'mobs', 'javaconvert', 'consolesave', 'consolewrite', 'javawrite', 'bedrockwrite', 'leveldb', 'bedrockworld', 'zip', 'carry', 'sfo', 'thumb', 'ps4save', 'anyworld']) require(`../src/${f}.js`);
require('../data/catalog.js'); require('../data/bedrockblocks.js');
const N = PSE.nbt, W = PSE.bedrockwrite, B = PSE.bedrockworld, L = PSE.legacychunk, plain = x => JSON.parse(JSON.stringify(x, (k, v) => (typeof v === 'bigint' ? String(v) : ArrayBuffer.isView(v) ? [...v] : v)));
// An item as Bedrock has it, all the way to the PS4: "name:value", or null.
const item = (Name, Damage = 0, Block, tag) => PSE.javachunk.item(PSE.items.fromBedrock({ Name: 'minecraft:' + Name, Damage, Count: 1, tag, ...(Block && { Block }) }));
const short = i => i && i.v.id.v.slice(10) + ':' + i.v.Damage.v;
const values = t => (t.t === 10 ? Object.fromEntries(Object.entries(t.v).map(([k, v]) => [k, values(v)])) : t.t === 9 ? t.v.map(v => values(v)) : ArrayBuffer.isView(t.v) ? [...t.v] : t.v);
const block = (name, states = {}) => ({ name: 'minecraft:' + name, states });

test('an item takes its kind from the block beside it', () => {
  const want = [['wool', block('wool', { color: 'red' }), 'wool:14'], ['planks', block('planks', { wood_type: 'spruce' }), 'planks:1'], ['fence', block('fence', { wood_type: 'birch' }), 'birch_fence:0'],
    ['double_stone_slab', block('stone_slab', { stone_slab_type: 'cobblestone', top_slot_bit: 0 }), 'stone_slab:3'], ['shulker_box', block('shulker_box', { color: 'lime' }), 'lime_shulker_box:0'], ['cobblestone_wall', block('cobblestone_wall', { wall_block_type: 'andesite' }), 'cobblestone_wall:5'],
    ['wood', block('wood', { wood_type: 'birch', stripped_bit: 1, pillar_axis: 'y' }), 'wood:10'], ['ladder', block('ladder', { facing_direction: 0 }), 'ladder:0'], ['chest', block('chest', { facing_direction: 3 }), 'chest:0']];
  for (const [n, b, to] of want) assert.equal(short(item(n, 0, b)), to, n);
});
test('a block goes with its states, as the game keeps it, and comes back the same', () => {
  const plainOf = t => (t.t === 10 ? Object.fromEntries(Object.entries(t.v).map(([k, v]) => [k, plainOf(v)])) : t.v);
  const go = (n, d) => PSE.items.toBedrock(N.C({ id: N.Str('minecraft:' + n), Count: N.B(1), Damage: N.S(d) }));
  assert.deepEqual(plainOf(go('wool', 14)).Block, { name: 'minecraft:wool', states: { color: 'red' }, version: 17563649 });
  for (const [n, d] of [['wood', 9], ['wood', 2], ['stone_slab', 3], ['stone_slab_3', 2], ['stone_slab_4', 3], ['coral_block', 9], ['cobblestone_wall', 5], ['birch_fence', 0], ['anvil', 2], ['leaves', 3], ['log2', 1], ['red_shulker_box', 0], ['stripped_log_birch', 0]])
    assert.equal(short(PSE.javachunk.item(PSE.items.fromBedrock(plainOf(go(n, d))))), n + ':' + d);
  assert.equal(go('spawn_egg', 0).v.Block, undefined);
});
test('the older item names and numbers are known', () => {
  const want = [['bucket', 1, 'milk_bucket:0'], ['bucket', 8, 'water_bucket:0'], ['bucket', 10, 'lava_bucket:0'], ['bucket', 0, 'bucket:0'], ['boat', 1, 'spruce_boat:0'], ['totem', 0, 'totem_of_undying:0'], ['netherstar', 0, 'nether_star:0'], ['horsearmordiamond', 0, 'diamond_horse_armor:0'],
    ['appleenchanted', 0, 'golden_apple:1'], ['muttonraw', 0, 'mutton:0'], ['dye', 19, 'dye:19'], ['dye', 17, 'dye:18'], ['dye', 15, 'dye:15'], ['stone_stairs', 0, 'cobblestone_stairs:0'], ['normal_stone_stairs', 0, 'stone_stairs:0'], ['pumpkin', 0, 'pumpkin:0'], ['carved_pumpkin', 0, 'carved_pumpkin:0'], ['barrel', 0, 'barrel:0'], ['bordure_indented_banner_pattern', 0, 'banner_pattern:5'], ['fireball', 0, 'fire_charge:0']];
  for (const [n, d, to] of want) assert.equal(short(item(n, d)), to, n + ':' + d);
  assert.equal(item('spawn_egg', 33).v.tag.v.EntityTag.v.id.v, 'minecraft:creeper');
  // One the PS4 has no mob for is left out, and told.
  const lost = new Map();
  assert.equal(PSE.javachunk.losing(lost, () => item('allay_spawn_egg')), null); assert.deepEqual([...lost.keys()], ['allay_spawn_egg']);
});
test('fireworks and banner patterns go both ways', () => {
  const star = { FireworkColor: Uint8Array.of(1, 4), FireworkFade: Uint8Array.of(15), FireworkFlicker: 1, FireworkTrail: 0, FireworkType: 3 };
  const i = item('firework_rocket', 0, null, { Fireworks: { Flight: 2, Explosions: [star] } });
  assert.deepEqual(values(i.v.tag.v.Fireworks), { Flight: 2, Explosions: [{ Type: 3, Trail: 0, Flicker: 1, Colors: [11743532, 2437522], FadeColors: [15790320] }] });
  assert.deepEqual(values(PSE.items.toBedrock(i).v.tag.v.Fireworks), { Flight: 2, Explosions: [plain(star)] });
  const charge = item('fireworkscharge', 1, null, { FireworksItem: star, customColor: -5 });
  assert.equal(short(charge), 'firework_charge:0'); assert.equal(charge.v.tag.v.display, undefined);
  assert.deepEqual(values(PSE.items.toBedrock(charge).v.tag.v.FireworksItem), plain(star));
  const banner = item('banner', 9, null, { Patterns: [{ Pattern: 'bri', Color: 2 }, { Pattern: 'pig', Color: 0 }] });
  assert.deepEqual(values(banner.v.tag.v.BlockEntityTag.v.Patterns), [{ Pattern: 'bri', Color: 2 }]);
  assert.deepEqual(values(PSE.items.toBedrock(banner).v.tag.v.Patterns), [{ Pattern: 'bri', Color: 2 }]);
});
test('spawners keep their mob, unopened chests their loot and gateways their way out', () => {
  const at = [1, 5, 1], tile = t => PSE.javachunk.tile(PSE.items.fromBedrockTile({ x: 1, y: 5, z: 1, ...t }), at);
  const there = [tile({ id: 'MobSpawner', EntityIdentifier: 'minecraft:zombie_pigman', MinSpawnDelay: 100, RequiredPlayerRange: 9 }), tile({ id: 'MobSpawner', EntityIdentifier: '' }),
    tile({ id: 'Chest', LootTable: 'loot_tables/chests/village/village_plains_house.json', Items: [] }), tile({ id: 'EndGateway', Age: 3, ExitPortal: [7, 60, -9] })];
  assert.deepEqual([there[0].v.SpawnData.v.id.v, there[0].v.MinSpawnDelay.v, there[1].v.RequiredPlayerRange.v, there[2].v.LootTable.v], ['minecraft:zombie_pigman', 100, 0, 'minecraft:chests/village/village_plains_house']);
  const raw = L.encode({ x: 0, z: 0, blocks: new Uint16Array(65536).fill(16, 0, 256), liquid: new Uint16Array(65536), sky: new Uint8Array(32768), light: new Uint8Array(32768), heights: new Uint8Array(256), biomes: new Uint8Array(256), tiles: there });
  const back = PSE.items.bedrockTiles(L.decode(raw), () => 0).map(values);
  assert.deepEqual([back[0].EntityIdentifier, back[0].MinSpawnDelay, back[1].EntityIdentifier, back[2].LootTable, back[3].ExitPortal], ['minecraft:zombie_pigman', 100, '', 'loot_tables/chests/village/village_plains_house.json', [7, 60, -9]]);
});
test('leaves someone put down stay for good on both sides', () => {
  assert.deepEqual([W.nameOf(18, 4), W.nameOf(18, 9), W.nameOf(161, 5)], [['leaves', 8], ['leaves', 5], ['leaves2', 9]]);
  for (const w of [18 << 4 | 4, 18 << 4 | 9, 161 << 4 | 5]) { const [n, d] = W.nameOf(w >> 4, w & 15); assert.deepEqual(B.entry({ name: 'minecraft:' + n, val: d }).Legacy, [w >> 4, w & 15]); }
});
test('blocks the table leaves out are not stone', () => {
  const e = (n, s) => { const r = B.entry(block(n, s)); return r.Legacy || PSE.javablocks.lookup(r.Name, r.Properties).slice(0, 2); };
  assert.deepEqual(e('wood', { wood_type: 'spruce', stripped_bit: 0, pillar_axis: 'y' }), PSE.javablocks.lookup('minecraft:spruce_wood', { axis: 'y' }).slice(0, 2));
  assert.deepEqual(e('coral_block', { coral_color: 'blue', dead_bit: 1 }), PSE.javablocks.lookup('minecraft:dead_tube_coral_block', {}).slice(0, 2));
  assert.notDeepEqual(e('ender_chest', { 'minecraft:cardinal_direction': 'east' }), e('ender_chest', { 'minecraft:cardinal_direction': 'north' }));
});
test('a part of one block all through is read, and a length that cannot be ends the reading', () => {
  const stone = W.tagBytes(N.C({ name: N.Str('minecraft:stone'), states: N.C({}), version: N.I(18090528) }));
  const s = B.section(Uint8Array.from([9, 1, 0, 0, ...stone]), 0);
  assert.equal(s.block_states.palette[0].Name, 'minecraft:stone'); assert.ok(s.block_states.indices.every(k => k === 0));
  for (const t of [7, 11, 12]) assert.throws(() => B.lenbt(Uint8Array.from([10, 0, 0, t, 1, 0, 97, 255, 255, 255, 255, 0])));
  assert.throws(() => B.lenbt(Uint8Array.from([10, 0, 0, 9, 1, 0, 97, 1, 255, 255, 255, 127, 0])));
});

// A world with one chunk, as files, with its level.dat changed by hand.
const chunk = (put = () => {}) => { const blocks = new Uint16Array(65536).fill(7 << 4, 0, 256).fill(1 << 4, 256, 512), liquid = new Uint16Array(65536), biomes = new Uint8Array(256).fill(255); put(blocks); const l = L.light(blocks, liquid); return L.encode({ x: 0, z: 0, blocks, liquid, sky: l.sky, light: l.light, heights: L.heights(blocks), biomes, tiles: [] }); };
const files = made => ({ files: made.map(f => ({ path: f.name, name: f.name, size: f.bytes.length, read: async () => f.bytes })) });
test('the name, the way it is played and a long seed go along', async () => {
  const made = await W.build({ chunks: { 0: [{ x: 0, z: 0, raw: chunk() }] }, name: 'Home', seed: '-8123456789012345678', play: { mode: 0, difficulty: 3, day: 18000 } });
  const w = await B.open(files(made));
  assert.deepEqual([w.name, w.seed, w.play.mode, w.play.difficulty, w.play.day], ['Home', '-8123456789012345678', 0, 3, 18000n]);
  // The End's unset biome is the End's, not a number the game does not know.
  const two = W.chunkRecords(chunk(), 1).find(([k]) => k[12] === 0x2d)[1];
  assert.equal(two[512], 9);
});
test('a flat world of today comes up whole, with what hangs in it', async () => {
  const made = await W.build({ chunks: { 0: [{ x: 0, z: 0, raw: chunk() }] } }), w = await B.open(files(made));
  // The same land, 64 lower.
  const own = w.chunks.bind(w);
  w.flat = PSE.flatworld.ofBedrock({ Generator: 2, FlatWorldLayers: '{"biome_id":1,"block_layers":[{"block_name":"minecraft:bedrock","count":1},{"block_name":"minecraft:grass_block","count":1}]}' });
  assert.deepEqual(w.flat, { layers: [[7, 1], [2, 1]], biome: 1 }); assert.equal(PSE.flatworld.ofBedrock({ Generator: 1 }), null);
  w.chunks = async e => (await own(e)).map(c => ({ ...c, tag: { ...c.tag, yPos: -4, sections: c.tag.sections.map(s => ({ ...s, Y: s.Y - 4 })) } }));
  const r = await PSE.javaconvert.convert(w, { keepRaw: true });
  assert.equal(r.lift, 64); assert.equal(L.decode(r.raws[0][0].raw).blocks[0] >> 4, 7);
});
test('a part that cannot be read is told, and a cut level.dat is refused in words', async () => {
  const made = await W.build({ chunks: { 0: [{ x: 0, z: 0, raw: chunk() }] } }), w = await B.open(files(made)), [e] = w.list(0);
  e.c.subs.set(0, Uint8Array.of(8, 1, 14)); await w.chunks(e);
  assert.equal(w.damaged.size, 1);
  await assert.rejects(B.open(files(made.map(f => (f.name === 'level.dat' ? { ...f, bytes: f.bytes.slice(0, 5) } : f)))), /level\.dat is damaged/);
});
test('old kelp stays kelp, and blue coral stays coral', () => {
  assert.deepEqual(PSE.javablocks.lookup('minecraft:kelp', { age: '16' }).slice(0, 2), [258, 15]);
  for (const d of [0, 1, 4, 8, 12]) assert.deepEqual(W.nameOf(259, d), ['coral_block', d]);
});
test('no block this edition has is given a data value over 15', () => {
  for (const [name, p] of [['kelp', { age: 25 }], ['kelp', { age: 15 }], ['bamboo', { age: 1, stage: 1 }], ['cactus', { age: 15 }], ['sugar_cane', { age: 15 }], ['redstone_wire', { power: 15 }], ['note_block', { note: 24 }]]) assert.ok(PSE.javablocks.lookup('minecraft:' + name, p)[1] < 16, name);
});
test('a coral fan turned the other way is still that coral fan', () => {
  for (const [name, id] of [['coral_fan', 264], ['coral_fan_dead', 265]]) for (const v of [0, 3, 8, 11, 12]) assert.deepEqual(PSE.bedrockworld.entry({ name: 'minecraft:' + name, val: v }).Legacy, [id, v & 7], name + v);
  assert.deepEqual(PSE.bedrockworld.entry({ name: 'minecraft:double_stone_slab3', val: 9 }), PSE.bedrockworld.entry({ name: 'minecraft:double_stone_slab3', val: 1 }));
});
test('stairs, pumpkins, barrels and dyes keep their PS4 names through Bedrock and Java', () => {
  const plainOf = t => (t.t === 10 ? Object.fromEntries(Object.entries(t.v).map(([k, v]) => [k, plainOf(v)])) : t.v);
  const go = (n, d) => PSE.items.toBedrock(N.C({ id: N.Str('minecraft:' + n), Count: N.B(1), Damage: N.S(d) }));
  const back = b => short(PSE.javachunk.item(PSE.items.fromBedrock(plainOf(b)))), from = j => short(PSE.javachunk.item(j));
  for (const k of ['cobblestone_stairs:0', 'stone_stairs:0', 'pumpkin:0', 'carved_pumpkin:0', 'barrel:0', 'dye:16', 'dye:17', 'dye:18', 'dye:19', 'dye:4', 'banner_pattern:5']) { const [n, d] = k.split(':'); assert.equal(back(go(n, +d)), k); }
  assert.equal(go('stone_stairs', 0).v.Name.v, 'minecraft:normal_stone_stairs'); assert.equal(go('cobblestone_stairs', 0).v.Name.v, 'minecraft:stone_stairs');
  for (const [id, want] of [['stone_stairs', 'cobblestone_stairs:0'], ['pumpkin', 'carved_pumpkin:0'], [67, 'cobblestone_stairs:0']]) assert.equal(from({ id: typeof id === 'string' ? 'minecraft:' + id : id, Damage: 0, Count: 1 }), want);
  for (const [id, want] of [['stone_stairs', 'stone_stairs:0'], ['cobblestone_stairs', 'cobblestone_stairs:0'], ['pumpkin', 'pumpkin:0'], ['carved_pumpkin', 'carved_pumpkin:0'], ['barrel', 'barrel:0'], ['white_dye', 'dye:19'], ['ink_sac', 'dye:0'], ['blue_dye', 'dye:17']]) assert.equal(from({ id: 'minecraft:' + id, count: 1 }), want);
  const old = (n, d) => short(PSE.items.toJava(N.C({ id: N.Str('minecraft:' + n), Count: N.B(1), Damage: N.S(d) }), '1.12', new Map()));
  assert.deepEqual([old('cobblestone_stairs', 0), old('carved_pumpkin', 0), old('dye', 17), old('dye', 19)], ['stone_stairs:0', 'pumpkin:0', 'dye:4', 'dye:15']);
});
