// What is in chests, signs and the like has to come through every version and back.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs');
for (const f of ['nbt', 'archive', 'players', 'world', 'terrain', 'schem', 'javablocks', 'gamerules', 'items', 'legacychunk', 'flatworld', 'javaworld', 'javachunk', 'javaconvert', 'consolesave', 'consolewrite', 'javawrite', 'bedrockwrite', 'leveldb', 'bedrockworld', 'zip', 'entities', 'wallmaps', 'mobs', 'carry', 'sfo', 'thumb', 'ps4save', 'anyworld']) require(`../src/${f}.js`);
require('../data/bedrockblocks.js');
require('../data/catalog.js');
const N = PSE.nbt, L = PSE.legacychunk, C = PSE.javachunk, A = PSE.anyworld;
const plain = t => (t.t === 10 ? Object.fromEntries(Object.entries(t.v).map(([k, v]) => [k, plain(v)])) : t.t === 9 ? t.v.map(plain) : typeof t.v === 'bigint' ? Number(t.v) : t.v);
const item = (Slot, id, Damage = 0, Count = 1, tag) => N.C({ Slot: N.B(Slot), id: typeof id === 'number' ? N.S(id) : N.Str('minecraft:' + id), Damage: N.S(Damage), Count: N.B(Count), ...(tag ? { tag: N.C(tag) } : {}) });
const ench = (...l) => N.List(10, l.map(([id, lvl]) => N.C({ id: N.S(id), lvl: N.S(lvl) })));
const goods = [
  item(0, 'diamond_sword', 100, 1, { ench: ench([16, 5], [34, 3]), display: N.C({ Name: N.Str('Big Sword'), Lore: N.List(8, [N.Str('First'), N.Str('Second')]) }), RepairCost: N.I(3) }),
  item(1, 'dye', 4, 64), item(2, 'dye', 1, 3), item(3, 'potion', 0, 1, { Potion: N.Str('minecraft:strong_healing') }), item(4, 'splash_potion', 0, 1, { Potion: N.Str('minecraft:long_strength') }),
  item(5, 'planks', 2, 32), item(6, 'golden_apple', 1, 8), item(7, 'coal', 1, 9), item(8, 'fish', 1, 5), item(9, 'record_cat'), item(10, 'enchanted_book', 0, 1, { ench: ench([35, 3]) }),
  item(11, 'leather_helmet', 5, 1, { display: N.C({ color: N.I(0x3366cc) }) }), item(12, 'reeds', 0, 7), item(13, 'cake'), item(14, 'bed', 14), item(15, 'skull', 4), item(16, 'repeater', 0, 2),
  item(17, 'red_shulker_box', 0, 1, { BlockEntityTag: N.C({ Items: N.List(10, [item(0, 'emerald', 0, 12), item(5, 'arrow', 0, 64)]) }) }),
  item(18, 'spawn_egg', 0, 4, { EntityTag: N.C({ id: N.Str('minecraft:zombie') }) }), item(19, 'written_book', 0, 1, { title: N.Str('Diary'), author: N.Str('Me'), pages: N.List(8, [N.Str('Page one'), N.Str('Page "two"')]) }),
  item(23, 'fence', 0, 5), item(27, 'dark_oak_fence', 0, 2), item(24, 'stone_slab', 7), item(25, 'wood', 10, 3), item(26, 'stripped_log_birch', 0, 2),
  item(20, 'wool', 14, 64), item(21, 'stone', 3, 64), item(22, 'iron_ingot', 0, 64),
];
const tile = (id, x, y, z, more) => N.C({ id: N.Str('minecraft:' + id), x: N.I(x), y: N.I(y), z: N.I(z), ...more });
const holds = (...l) => ({ Items: N.List(l.length ? 10 : 0, l) });
const says = (...l) => Object.fromEntries([0, 1, 2, 3].map(i => ['Text' + (i + 1), N.Str(l[i] || '')]));
// A floor with everything that holds something standing on it. The double chest lies over the edge of two chunks.
const SET = [
  [15, 1, 2, 54, 2, 'chest', holds(...goods)], [16, 1, 2, 54, 2, 'chest', holds(item(3, 'apple', 0, 2))], [2, 1, 2, 146, 3, 'chest', holds(item(0, 'bread', 0, 5))],
  [2, 1, 4, 362, 1, 'barrel', holds(item(1, 'carrot', 0, 6))], [3, 1, 4, 362, 1, 'barrel', holds(item(1, 'potato', 0, 6))], [4, 1, 4, 219 + 14, 1, 'shulker_box', holds(item(2, 'gold_ingot', 0, 7))], [5, 1, 4, 260, 1, 'shulker_box', holds(item(2, 'iron_ingot', 0, 8))],
  [6, 1, 6, 63, 8, 'sign', says('Hello "you"', '', 'Third line', 'é ok')], [7, 1, 6, 337, 4, 'sign', says('Spruce')], [8, 1, 6, 68, 3, 'sign', says('', 'On a wall')],
  [2, 1, 8, 61, 4, 'furnace', { ...holds(item(0, 'beef', 0, 3), item(1, 'coal', 0, 4)), BurnTime: N.S(0), CookTime: N.S(0) }], [3, 1, 8, 355, 4, 'furnace', holds(item(2, 'cooked_beef', 0, 9))], [4, 1, 8, 154, 0, 'hopper', holds(item(4, 'slime_ball', 0, 2))],
  [5, 1, 8, 23, 3, 'dispenser', holds(item(8, 'arrow', 0, 20))], [6, 1, 8, 158, 3, 'dropper', holds(item(7, 'egg', 0, 16))], [7, 1, 8, 117, 0, 'brewing_stand', holds(item(0, 'potion', 0, 1, { Potion: N.Str('minecraft:swiftness') }), item(3, 'nether_wart', 0, 5), item(4, 'blaze_powder', 0, 6))],
  [2, 1, 10, 84, 1, 'jukebox', { RecordItem: item(0, 'record_13') }], [3, 1, 10, 144, 1, 'skull', { SkullType: N.B(4), Rot: N.B(6), ExtraType: N.Str('') }], [4, 1, 10, 140, 0, 'flower_pot', { Item: N.I(38), Data: N.I(3) }], [5, 1, 10, 25, 0, 'noteblock', { note: N.B(12), powered: N.B(0) }],
];
const chunks = [0, 1].map(cx => {
  const blocks = new Uint16Array(65536), liquid = new Uint16Array(65536);
  blocks.fill(7 << 4, 0, 256);
  const here = SET.filter(s => s[0] >> 4 === cx);
  for (const [x, y, z, id, d] of here) blocks[y * 256 + z * 16 + (x & 15)] = (id << 4) | d;
  const lit = L.light(blocks, liquid);
  return { x: cx, z: 0, raw: L.encode({ x: cx, z: 0, blocks, liquid, sky: lit.sky, light: lit.light, heights: L.heights(blocks), biomes: new Uint8Array(256).fill(1), tiles: here.map(([x, y, z, , , id, more]) => tile(id, x, y, z, more)) }) };
});
const pack = async (to, list = chunks) => {
  const world = { chunks: { 0: list, '-1': [], 1: [] }, spawn: [8, 2, 8], name: 'Box' };
  return PSE.zip.make(await (to === 'bedrock' ? PSE.bedrockwrite.build(world) : PSE.javawrite.build({ ...world, version: A.JAVA[to] })));
};
// Reads a file back into PS4 chunks: place -> [block number, data, block entity].
async function back(bytes) {
  const { world } = await A.open(new Blob([bytes])), r = await PSE.javaconvert.convert(world, { size: 320, hellScale: 8, keepRaw: true, stay: true }), out = {};
  for (const c of r.raws[0]) { const d = L.decode(c.raw); for (const t of PSE.items.tiles(d)) { const p = plain(t), w = d.blocks[p.y * 256 + (p.z & 15) * 16 + (p.x & 15)]; out[[p.x, p.y, p.z]] = [w >> 4, w & 15, p]; } }
  return out;
}
const numbered = i => ({ ...i, id: typeof i.id === 'number' ? PSE.items.nameOf(i.id) : i.id.replace('minecraft:', '') });
const tidy = list => list.map(numbered).map(({ tag, ...i }) => ({ ...i, ...(tag ? { tag: { ...tag, ...(tag.BlockEntityTag ? { BlockEntityTag: { Items: tidy(tag.BlockEntityTag.Items) } } : {}) } } : {}) }));
const want = tidy(goods.map(plain));

for (const to of ['java', 'bedrock']) test(`chests, signs and the rest come through ${to} whole`, async () => {
  const got = await back(await pack(to));
  assert.deepEqual(tidy(got['15,1,2'][2].Items), want);
  for (const [x, y, z, id, d, name, more] of SET) {
    const g = got[[x, y, z]], m = `${name} at ${x},${y},${z}`;
    assert.ok(g, m);
    if (more.Items) assert.deepEqual(tidy(g[2].Items), tidy(plain(more.Items)), m);
    if (more.Text1) for (const k of ['Text1', 'Text2', 'Text3', 'Text4']) assert.equal(g[2][k], more[k].v, m);
    if (to === 'bedrock') assert.deepEqual(g.slice(0, 2), [id, d === 0 && id === 260 ? 1 : d], m);
    else if (id < 256 && id !== 260) assert.deepEqual(g.slice(0, 2), [id, d], m);
  }
  assert.equal(numbered(got['2,1,10'][2].RecordItem).id, 'record_13');
  assert.deepEqual([got['3,1,10'][2].SkullType, got['3,1,10'][2].Rot], [4, 6]);
  assert.deepEqual([got['4,1,10'][2].Item, got['4,1,10'][2].Data], [38, 3]);
  assert.equal(got['5,1,10'][2].note, 12);
});
test('a chest with a block the older version lacks stands in for a barrel or shulker box, and no two join', async () => {
  for (const to of ['java', 'java8', 'java7']) {
    const got = await back(await pack(to)), a = got['2,1,4'], b = got['3,1,4'];
    assert.deepEqual([a[0], b[0]].sort(), [146, 54], to);
    assert.equal(numbered(a[2].Items[0]).id, 'carrot'); assert.equal(numbered(b[2].Items[0]).id, 'potato');
    assert.equal(numbered(got['4,1,4'][2].Items[0]).id, 'gold_ingot');
    assert.equal(got['7,1,6'][0], 63); assert.equal(got['7,1,6'][2].Text1, 'Spruce');
  }
});
test('potions, dyes and enchantments survive 1.8 and 1.7, which keep them as numbers', async () => {
  for (const to of ['java8', 'java7']) {
    const list = tidy((await back(await pack(to)))['15,1,2'][2].Items), at = n => list.find(i => i.Slot === n);
    assert.equal(at(3).tag.Potion, 'minecraft:strong_healing'); assert.equal(at(4).id, 'splash_potion'); assert.equal(at(4).tag.Potion, 'minecraft:long_strength');
    assert.deepEqual([at(1).id, at(1).Damage, at(1).Count], ['dye', 4, 64]); assert.deepEqual(at(0).tag.ench, want[0].tag.ench);
    assert.equal(at(17).id, 'chest'); assert.equal(at(17).tag.BlockEntityTag.Items.length, 2);
  }
});
test('block items are written by name, as real PS4 saves have them', () => {
  for (const [id, old, damage] of [['oak_planks', 'planks', 0], ['red_wool', 'wool', 14], ['oak_fence', 'fence', 0], ['stripped_spruce_log', 'stripped_log_spruce', 0], ['dark_oak_wood', 'wood', 5], ['lantern', 'lantern', 0], ['grass_block', 'grass', 0]]) {
    const i = C.item({ id: 'minecraft:' + id, Count: 1, Slot: 0 });
    assert.deepEqual([i.v.id.v, i.v.Damage.v], ['minecraft:' + old, damage]);
  }
  assert.equal(C.item({ id: 5, Damage: 2, Count: 1 }).v.id.v, 'minecraft:planks');
});
test('items a version does not have are counted', async () => {
  const lost = new Map(), one = N.C({ ...item(0, 'trident').v });
  assert.equal(PSE.items.toJava(one, '1.9', lost), null); assert.deepEqual([...lost], [['trident', 1]]);
  assert.equal(PSE.items.toJava(one, '1.12', lost).v.id.v, 'minecraft:trident');
});
test('Bedrock is told which two chests make a double one, over the edge of a chunk too', async () => {
  const { world } = await A.open(new Blob([await pack('bedrock')])), seen = [];
  const real = PSE.items.fromBedrockTile; PSE.items.fromBedrockTile = t => { seen.push(t); return real(t); };
  try { for (const e of world.list(0)) await world.chunks(e); } finally { PSE.items.fromBedrockTile = real; }
  const at = x => seen.find(t => t.id === 'Chest' && t.x === x && t.z === 2);
  assert.deepEqual([at(15).pairx, at(15).pairz, at(16).pairx], [16, 2, 15]); assert.equal(at(15).pairlead + at(16).pairlead, 1);
  assert.equal(at(2).pairx, undefined);
  const sword = at(15).Items[0];
  assert.deepEqual([sword.Name, sword.Damage, sword.tag.Damage, sword.tag.ench[0].id], ['minecraft:diamond_sword', 0, 100, 9]);
});
test('items from newer Java worlds take the names the PS4 knows', () => {
  const g = j => { const i = C.item(j); return i && numbered(plain(i)); }, pick = i => i && [i.id, i.Damage];
  for (const [name, ...old] of [['red_dye', 'dye', 1], ['cooked_cod', 'cooked_fish', 0], ['wheat', 'wheat', 0], ['sugar_cane', 'reeds', 0], ['oak_sign', 'sign', 0], ['repeater', 'repeater', 0], ['melon_slice', 'melon', 0], ['charcoal', 'coal', 1], ['iron_door', 'iron_door', 0], ['oak_planks', 'planks', 0], ['barrel', 'barrel', 0], ['white_bed', 'bed', 0]])
    assert.deepEqual(pick(g({ id: 'minecraft:' + name, Count: 1, Slot: 0 })), old, name);
  assert.equal(g({ id: 'minecraft:netherite_sword', Count: 1 }), null);
  assert.equal(g({ id: 'minecraft:diamond_pickaxe', Count: 1, tag: { Damage: 40 } }).Damage, 40);
  const n = g({ id: 'minecraft:diamond_sword', count: 1, components: { 'minecraft:enchantments': { 'minecraft:sharpness': 4 }, 'minecraft:custom_name': '{"text":"New"}', 'minecraft:damage': 7 } });
  assert.deepEqual([n.Damage, n.tag.display.Name, n.tag.ench], [7, 'New', [{ id: 16, lvl: 4 }]]);
  const box = g({ id: 'minecraft:blue_shulker_box', count: 1, components: { 'minecraft:container': [{ slot: 3, item: { id: 'minecraft:emerald', count: 2 } }] } });
  assert.deepEqual([box.tag.BlockEntityTag.Items[0].Slot, box.tag.BlockEntityTag.Items[0].Count], [3, 2]);
});
test('the contents of a real PS4 save come back from Java and Bedrock', async () => {
  const dir = 'test/fixtures/regions/', w = await PSE.terrain.open(fs.readdirSync(dir).filter(n => /^GAMEDATA_0000/.test(n)).map(name => ({ name, bytes: new Uint8Array(fs.readFileSync(dir + name)) })));
  const list = w.rawChunks().filter(c => c.dim === 0 && PSE.items.tiles(L.decode(c.raw)).some(t => t.v.Items?.v.length || t.v.Text1)).slice(0, 12), orig = {};
  assert.ok(list.length > 3);
  for (const c of list) for (const t of PSE.items.tiles(L.decode(c.raw))) { const p = plain(t); orig[[p.x, p.y, p.z]] = p; }
  const brief = l => l.map(numbered).map(i => [i.Slot, i.id, i.Count, i.Damage, i.tag?.Potion, i.tag?.ench, i.tag?.BlockEntityTag && brief(i.tag.BlockEntityTag.Items)]);
  for (const to of ['java', 'bedrock']) {
    const got = await back(await pack(to, list));
    let n = 0;
    for (const [k, p] of Object.entries(orig)) {
      if (p.Items) { assert.deepEqual(brief(got[k][2].Items), brief(p.Items), `${to} ${p.id} ${k}`); n++; }
      if (p.Text1 !== undefined) { for (const i of [1, 2, 3, 4]) assert.equal(got[k][2]['Text' + i].trimEnd(), p['Text' + i].slice(0, 15).trimEnd(), `${to} sign ${k}`); n++; }
    }
    assert.ok(n > 10, to + ' ' + n);
  }
});
