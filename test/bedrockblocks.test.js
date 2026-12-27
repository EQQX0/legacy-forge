// A block has to be the same block, the same way round, in Bedrock. The table comes from bench/bedrocktable.js.
// What is asked here is what the games themselves do, so a mistake made both ways does not pass.
const test = require('node:test'), assert = require('node:assert');
for (const f of ['nbt', 'archive', 'players', 'world', 'entities', 'terrain', 'schem', 'javablocks', 'gamerules', 'items', 'legacychunk', 'flatworld', 'javaworld', 'javachunk', 'wallmaps', 'mobs', 'javaconvert', 'consolesave', 'consolewrite', 'javawrite', 'bedrockwrite', 'leveldb', 'bedrockworld', 'zip', 'carry', 'sfo', 'thumb', 'ps4save', 'anyworld']) require(`../src/${f}.js`);
require('../data/catalog.js'); require('../data/bedrockblocks.js');
const N = PSE.nbt, W = PSE.bedrockwrite, B = PSE.bedrockworld, L = PSE.legacychunk;
const read = (name, states) => { const e = B.entry({ name: 'minecraft:' + name, states }), r = e.Legacy || PSE.javablocks.lookup(e.Name.replace('minecraft:', ''), e.Properties); return r && [r[0], r[1]]; };

test('blocks Bedrock counts differently get its own value', () => {
  const want = { '44:6': 'stone_slab:7', '44:7': 'stone_slab:6', '168:1': 'prismarine:2', '168:2': 'prismarine:1', '3:2': 'podzol:0', '86:1': 'carved_pumpkin:1', '96:0': 'trapdoor:3', '96:4': 'trapdoor:11', '96:8': 'trapdoor:7',
    '77:1': 'stone_button:5', '77:5': 'stone_button:1', '77:9': 'stone_button:13', '33:2': 'piston:3', '33:12': 'piston:5', '198:4': 'end_rod:5', '118:3': 'cauldron:6', '207:3': 'beetroot:7', '205:0': 'stone_slab2:1', '205:8': 'stone_slab2:9', '204:0': 'double_stone_slab2:1',
    '205:2': 'stone_slab4:1', '205:11': 'stone_slab4:10', '204:3': 'double_stone_slab4:2', '313:9': 'wood:9', '263:8': 'coral:8', '264:3': 'coral_fan:3', '139:3': 'cobblestone_wall:7', '182:3': 'stone_slab3:3', '320:10': 'scaffolding:10',
    '250:0': 'black_glazed_terracotta:3', '64:3': 'wooden_door:3', '53:6': 'oak_stairs:6', '17:4': 'log:4', '1:3': 'stone:3', '35:14': 'wool:14', '69:5': 'lever:5', '66:9': 'rail:9' };
  for (const [k, v] of Object.entries(want)) assert.equal(W.nameOf(...k.split(':').map(Number)).join(':'), v, k);
});
test('every block of this edition has a Bedrock one', () => {
  const none = [];
  for (const n of ['conduit', 'kelp', 'fire_coral_block', 'horn_coral', 'fire_coral_fan', 'dried_kelp_block', 'seagrass', 'sea_pickle', 'blue_ice', 'spruce_trapdoor', 'turtle_egg', 'prismarine_stairs', 'stripped_oak_log', 'birch_button', 'acacia_pressure_plate', 'prismarine_slab', 'oak_wood', 'bamboo', 'scaffolding', 'stone_stairs', 'smooth_quartz_stairs', 'lectern', 'lantern', 'loom', 'composter', 'bell', 'fletching_table', 'smithing_table', 'grindstone', 'stonecutter', 'campfire', 'sweet_berry_bush', 'cartography_table', 'purpur_slab', 'white_glazed_terracotta', 'end_gateway', 'structure_block', 'blast_furnace', 'barrel']) {
    const [id, d] = PSE.javablocks.lookup(n, {});
    if (!W.nameOf(id, d)) none.push(n + ' ' + id);
  }
  assert.deepEqual(none, []);
});
test('what is written comes back as the same block', () => {
  const lost = [];
  for (const id of [1, 3, 5, 17, 23, 33, 34, 43, 44, 50, 53, 64, 65, 66, 69, 77, 96, 99, 106, 118, 125, 126, 143, 145, 155, 168, 171, 188, 192, 197, 198, 202, 203, 139, 181, 182, 204, 205, 263, 264, 265, 266, 270, 313, 320, 207, 218, 235, 250, 259, 274, 291, 301, 306, 312, 323, 349, 361]) for (let d = 0; d < 16; d++) {
    const n = W.nameOf(id, d), e = n && B.entry({ name: 'minecraft:' + n[0], val: n[1] }).Legacy, again = e && W.nameOf(...e);
    if (n && again?.join() !== n.join()) lost.push(`${id}:${d} ${n} ${e}`);
  }
  assert.deepEqual(lost, []);
  // Where several blocks here are one there, the plain one comes back.
  for (const [id, d] of [[7, 0], [33, 1], [29, 1], [85, 0], [188, 0], [179, 3], [313, 1], [202, 0], [202, 4], [202, 8], [168, 1], [205, 2], [205, 0], [250, 0], [3, 2], [96, 4], [155, 2], [155, 3], [155, 4], [118, 2], [118, 3], [207, 2], [207, 3], [234, 1], [352, 3], [355, 4], [353, 3], [356, 4], [50, 1], [54, 3], [139, 3], [44, 6]]) assert.deepEqual(B.entry({ name: 'minecraft:' + W.nameOf(id, d)[0], val: W.nameOf(id, d)[1] }).Legacy, [id, d], id + ':' + d);
});
test('a world Bedrock itself saved keeps the way its blocks face', () => {
  const J = (n, p) => PSE.javablocks.lookup(n, p).slice(0, 2);
  const want = [
    ['oak_stairs', { weirdo_direction: 0, upside_down_bit: 0 }, J('oak_stairs', { facing: 'east', half: 'bottom' })], ['oak_stairs', { weirdo_direction: 2, upside_down_bit: 1 }, J('oak_stairs', { facing: 'south', half: 'top' })],
    ['oak_log', { pillar_axis: 'x' }, [17, 4]], ['log', { old_log_type: 'birch', pillar_axis: 'z' }, [17, 10]], ['golden_rail', { rail_direction: 1, rail_data_bit: 1 }, [27, 9]], ['wheat', { growth: 7 }, [59, 7]], ['ladder', { facing_direction: 3 }, [65, 3]],
    ['redstone_wire', { redstone_signal: 12 }, [55, 12]], ['trapdoor', { direction: 3, open_bit: 0, upside_down_bit: 0 }, [96, 0]], ['stonebrick', { stone_brick_type: 'mossy' }, [98, 1]], ['stone', { stone_type: 'granite' }, [1, 1]], ['granite', {}, [1, 1]],
    ['piston', { facing_direction: 3 }, [33, 2]], ['tallgrass', { tall_grass_type: 'fern' }, [31, 2]], ['red_flower', { flower_type: 'allium' }, [38, 2]], ['wall_banner', { facing_direction: 3 }, [177, 3]], ['skeleton_skull', { facing_direction: 4 }, [144, 4]], ['vine', { vine_direction_bits: 4 }, [106, 4]],
    ['stone_block_slab', { 'minecraft:vertical_half': 'top', stone_slab_type: 'quartz' }, [44, 15]], ['purpur_slab', { 'minecraft:vertical_half': 'bottom' }, [205, 0]], ['snow_layer', { height: 4, covered_bit: 0 }, [78, 4]], ['bed', { direction: 1, head_piece_bit: 1, occupied_bit: 0 }, [26, 9]],
    ['purple_glazed_terracotta', { facing_direction: 3 }, [245, 0]], ['cauldron', { fill_level: 6, cauldron_liquid: 'water' }, [118, 3]], ['cobblestone_wall', { wall_block_type: 'mossy_cobblestone', wall_post_bit: 1 }, [139, 1]],
    ['wooden_door', { direction: 1, open_bit: 1, upper_block_bit: 0, door_hinge_bit: 0 }, [64, 5]], ['wooden_door', { direction: 0, open_bit: 0, upper_block_bit: 1, door_hinge_bit: 1 }, [64, 9]], ['stone_button', { facing_direction: 5, button_pressed_bit: 0 }, [77, 1]], ['lit_pumpkin', { 'minecraft:cardinal_direction': 'north' }, [91, 2]],
  ];
  for (const [n, s, w] of want) assert.deepEqual(read(n, s), w, n + JSON.stringify(s));
});
const chunk = put => { const blocks = new Uint16Array(65536), liquid = new Uint16Array(65536); blocks.fill(16, 0, 256); put(blocks, liquid); const l = L.light(blocks, liquid); return L.encode({ x: 0, z: 0, blocks, liquid, sky: l.sky, light: l.light, heights: L.heights(blocks), biomes: new Uint8Array(256).fill(1), tiles: [] }); };
const through = async (raw, to = 'bedrock') => {
  const src = { kind: 'ps4', files: new Map([['level.dat', PSE.anyworld.level({ name: 'W', spawn: [3, 4, 3], seed: '-81234567890' })]]), times: [['level.dat', 1e6]], raws: async () => [{ dim: 0, x: 0, z: 0, time: 1, raw }], name: 'W', spawn: [3, 4, 3], seed: '-81234567890', size: 54, hell: 3 };
  const w = await PSE.anyworld.open(new Blob([(await PSE.anyworld.convert(src, to)).bytes]));
  return { w, c: L.decode((await PSE.javaconvert.convert(w.world, { size: 320, hellScale: 8, keepRaw: true, stay: true })).raws[0][0].raw) };
};
test('blocks standing in water stay, and so does their water', async () => {
  const at = 5 * 256 + 5 * 16 + 5, { c } = await through(chunk((b, l) => { b[at] = (53 | 0x800) << 4 | 2; l[at] = 8 << 4; b[at + 1] = 53 << 4 | 1; }));
  assert.deepEqual([c.blocks[at], c.liquid[at] >> 4, c.blocks[at + 1], c.liquid[at + 1]], [(53 | 0x800) << 4 | 2, 8, 53 << 4 | 1, 0]);
});
test('the top of a tall plant says which plant it is, and a moving piston leaves no stone', async () => {
  const at = 5 * 256, rec = W.chunkRecords(chunk(b => { b[at] = 175 << 4 | 4; b[at + 256] = 175 << 4 | 8; b[at + 9] = 36 << 4; }), 0), text = Buffer.concat(rec.map(r => Buffer.from(r[1]))).toString('latin1');
  assert.ok(text.includes('double_plant\x02\x03\x00val\x0c\x00'));
  assert.equal(text.split('minecraft:stone').length, 2);
});
test('the seed goes along', async () => {
  for (const to of ['bedrock', 'java']) assert.equal((await through(chunk(() => {}), to)).w.seed, '-81234567890', to);
});
test('Java chunks the game had not finished are left out', () => {
  const tag = s => ({ DataVersion: 3700, xPos: 0, zPos: 0, Status: s, sections: [{ Y: 0, block_states: { palette: [{ Name: 'minecraft:stone' }] } }] });
  assert.equal(PSE.javachunk.decode(tag('minecraft:noise')), null); assert.ok(PSE.javachunk.decode(tag('minecraft:full')).any); assert.ok(PSE.javachunk.decode(tag(undefined)).any);
});
test('items get the names Bedrock has, and come back', () => {
  const it = (n, d = 0) => N.C({ id: N.Str('minecraft:' + n), Count: N.B(1), Damage: N.S(d) }), go = (n, d) => { const v = PSE.items.toBedrock(it(n, d)).v; return [v.Name.v.slice(10), v.Damage.v, v.Block]; };
  const want = [['item_frame', 0, 'frame', 0], ['wooden_door', 0, 'wooden_door', 0], ['sign_acacia', 0, 'acacia_sign', 0], ['nautilus', 0, 'nautilus_shell', 0], ['fish_bucket', 0, 'cod_bucket', 0], ['stone_slab', 6, 'stone_slab', 7], ['prismarine', 2, 'prismarine', 1], ['trapdoor', 0, 'trapdoor', 0], ['black_glazed_terracotta', 0, 'black_glazed_terracotta', 0], ['stone_slab_4', 0, 'stone_slab2', 1], ['dirt', 2, 'podzol', 0], ['wool', 14, 'wool', 14]];
  for (const [n, d, bn, bd] of want) {
    // An item that goes with its block has its kind there, and no value of its own.
    const [name, value, block] = go(n, d);
    assert.deepEqual([name, value], [bn, block ? 0 : bd], n);
    const back = PSE.javachunk.item(PSE.items.fromBedrock({ Name: 'minecraft:' + bn, Count: 1, Damage: bd })).v;
    assert.deepEqual([back.id.v.slice(10), back.Damage.v], [n, d], n + ' back');
  }
});
