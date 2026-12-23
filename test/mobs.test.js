// Mobs, villagers and paintings between versions. The values each version keeps are written out here, so a mistake made both ways does not pass.
const test = require('node:test'), assert = require('node:assert');
for (const f of ['nbt', 'archive', 'players', 'world', 'entities', 'terrain', 'schem', 'javablocks', 'gamerules', 'items', 'legacychunk', 'flatworld', 'javaworld', 'javachunk', 'wallmaps', 'mobs', 'javaconvert', 'consolesave', 'consolewrite', 'javawrite', 'bedrockwrite', 'leveldb', 'bedrockworld', 'zip', 'carry', 'sfo', 'thumb', 'ps4save', 'anyworld']) require(`../src/${f}.js`);
require('../data/catalog.js'); require('../data/bedrockblocks.js');
const N = PSE.nbt, M = PSE.mobs, L = PSE.legacychunk, A = PSE.anyworld;
const val = t => (t?.t === 10 ? Object.fromEntries(Object.entries(t.v).map(([k, x]) => [k, val(x)])) : t?.t === 9 ? t.v.map(val) : typeof t?.v === 'bigint' ? Number(t.v) : t?.v);
const item = (id, n = 1, d = 0) => N.C({ id: N.Str('minecraft:' + id), Count: N.B(n), Damage: N.S(d) });
const ps4 = (id, more = {}, pos = [5.5, 4, 6.5]) => N.C({ id: N.Str('minecraft:' + id), Pos: N.List(6, pos.map(N.D)), Motion: N.List(6, [0, 0, 0].map(N.D)), Rotation: N.List(5, [90, 0].map(N.F)), Health: N.F(7), ...more });
const TRADE = N.C({ Recipes: N.List(10, [N.C({ buy: item('emerald', 5), buyB: item('book'), sell: item('diamond_sword'), uses: N.I(2), maxUses: N.I(2147483647), rewardExp: N.B(0) }), N.C({ buy: item('wheat', 20), sell: item('emerald'), uses: N.I(0), maxUses: N.I(7), rewardExp: N.B(1) })]) });
const LIST = () => [
  ps4('villager', { Profession: N.I(3), Career: N.I(2), CareerLevel: N.I(4), Offers: TRADE, CustomName: N.Str('Smith'), CustomNameVisible: N.B(1) }), ps4('sheep', { Color: N.B(14), Sheared: N.B(1) }), ps4('cow', { Age: N.I(-1200) }), ps4('zombie', { IsBaby: N.B(1), ArmorItems: N.List(10, [N.C({}), N.C({}), item('iron_chestplate'), item('golden_helmet')]), HandItems: N.List(10, [item('iron_sword'), N.C({})]) }),
  ps4('horse', { Variant: N.I(3 | 2 << 8), Tame: N.B(1), SaddleItem: item('saddle'), ArmorItem: item('diamond_horse_armor'), Attributes: N.List(10, [N.C({ ID: N.I(0), Base: N.D(28) }), N.C({ ID: N.I(3), Base: N.D(.25) })]) }), ps4('creeper', { powered: N.B(1) }), ps4('dolphin'), ps4('chest_minecart', { Items: N.List(10, [N.C({ ...item('apple', 9).v, Slot: N.B(4) })]) }),
  ps4('wither_skeleton'), ps4('villager_golem', { PlayerCreated: N.B(1) }), ps4('area_effect_cloud', { CustomName: N.Str('Shop'), CustomNameVisible: N.B(1), Duration: N.I(2000000000) }), ps4('item', { Item: item('apple') }),
  N.C({ id: N.Str('minecraft:painting'), Pos: N.List(6, [6, 6, 7.03125].map(N.D)), Rotation: N.List(5, [0, 0].map(N.F)), Motive: N.Str('SkullAndRoses'), Facing: N.B(0), TileX: N.I(5), TileY: N.I(5), TileZ: N.I(7) }),
];
const save = (list = LIST()) => {
  const blocks = new Uint16Array(65536).fill(1 << 4, 0, 1024), liquid = new Uint16Array(65536), l = L.light(blocks, liquid);
  const raw = L.encode({ x: 0, z: 0, blocks, liquid, sky: l.sky, light: l.light, heights: L.heights(blocks), biomes: new Uint8Array(256).fill(1), tiles: [] });
  const files = new Map([['level.dat', A.level({ name: 'W', spawn: [3, 4, 3] })], ['entities.dat', PSE.entities.write({ chunks: [{ x: 0, z: 0, name: '', tag: N.C({ Entities: N.List(10, list) }) }], tail: new Uint8Array(0) })]]);
  return { kind: 'ps4', files, times: [['level.dat', 1e6]], raws: async () => [{ dim: 0, x: 0, z: 0, time: 1, raw }], name: 'W', spawn: [3, 4, 3], seed: '1', size: 54, hell: 3 };
};
const reopen = async out => A.open(new Blob([out.bytes]));
// What a converted world holds, as plain values.
async function inside(out) {
  const s = await reopen(out);
  if (!s.world) return PSE.entities.read(s.files.get('entities.dat')).chunks.flatMap(c => c.tag.v.Entities.v.map(val));
  const all = [];
  for (const e of s.world.list(0)) for (const { tag } of await s.world.chunks(e)) all.push(...(tag.mobs || (tag.Level || tag).Entities || []));
  return all;
}
const by = (l, id) => l.find(e => (e.id || e.identifier) === id);

test('a PS4 villager keeps job, level, name and trades in Java', async () => {
  const out = await A.convert(save(), 'java'), v = by(await inside(out), 'minecraft:villager');
  assert.deepEqual([v.Profession, v.Career, v.CareerLevel, v.CustomName, v.Health, v.Rotation[0]], [3, 2, 4, 'Smith', 7, 90]);
  const [a, b] = v.Offers.Recipes;
  assert.deepEqual([a.buy.id, a.buy.Count, a.buyB.id, a.sell.id, a.uses, a.maxUses, a.rewardExp], ['minecraft:emerald', 5, 'minecraft:book', 'minecraft:diamond_sword', 2, 2147483647, 0]);
  assert.deepEqual([b.buy.Count, b.buyB, b.maxUses], [20, undefined, 7]);
});
test('Java 1.12 mobs keep what makes them theirs, and the rest is counted', async () => {
  const out = await A.convert(save(), 'java'), l = await inside(out), z = by(l, 'minecraft:zombie'), h = by(l, 'minecraft:horse');
  assert.deepEqual([by(l, 'minecraft:sheep').Color, by(l, 'minecraft:sheep').Sheared, by(l, 'minecraft:cow').Age, by(l, 'minecraft:creeper').powered, by(l, 'minecraft:villager_golem').PlayerCreated], [14, 1, -1200, 1, 1]);
  assert.equal(z.IsBaby, 1); assert.deepEqual(z.ArmorItems.map(i => i.id), [undefined, undefined, 'minecraft:iron_chestplate', 'minecraft:golden_helmet']); assert.equal(z.HandItems[0].id, 'minecraft:iron_sword');
  assert.deepEqual([h.Variant, h.Tame, h.SaddleItem.id, h.ArmorItem.id], [515, 1, 'minecraft:saddle', 'minecraft:diamond_horse_armor']);
  assert.deepEqual(h.Attributes.map(a => [a.Name, a.Base]), [['generic.maxHealth', 28], ['generic.movementSpeed', .25]]);
  assert.deepEqual(by(l, 'minecraft:chest_minecart').Items.map(i => [i.Slot, i.id, i.Count]), [[4, 'minecraft:apple', 9]]);
  assert.ok(by(l, 'minecraft:area_effect_cloud')); assert.equal(by(l, 'minecraft:item'), undefined);
  assert.equal(out.mobs, 8); assert.deepEqual([...out.strays], [['dolphin', 1]]);
});
test('older Java versions get their own names', async () => {
  const l10 = await inside(await A.convert(save(), 'java10')), l8 = await inside(await A.convert(save(), 'java8')), l7 = await inside(await A.convert(save(), 'java7'));
  assert.deepEqual([by(l10, 'Skeleton').SkeletonType, by(l10, 'EntityHorse').Type, !!by(l10, 'VillagerGolem'), !!by(l10, 'MinecartChest')], [1, 0, true, true]);
  const z = by(l8, 'Zombie');
  assert.deepEqual([z.Health, z.HealF, z.ArmorItems, z.Equipment.map(i => i.id)], [7, 7, undefined, ['minecraft:iron_sword', undefined, undefined, 'minecraft:iron_chestplate', 'minecraft:golden_helmet']]);
  const p8 = by(l8, 'Painting'), p7 = by(l7, 'Painting');
  assert.deepEqual([p8.Facing, p8.TileX, p8.TileY, p8.TileZ, p8.Motive], [0, 5, 5, 7, 'SkullAndRoses']); assert.deepEqual([p7.Direction, p7.TileX, p7.TileY, p7.TileZ], [0, 5, 5, 6]);
});
test('Bedrock mobs get the groups and values that make them work there', async () => {
  const out = await A.convert(save(), 'bedrock'), l = await inside(out), g = id => by(l, 'minecraft:' + id).definitions;
  const v = by(l, 'minecraft:villager_v2');
  assert.deepEqual(v.definitions, ['+minecraft:villager_v2', '+adult', '+weaponsmith', '+villager_skin_0', '+make_and_receive_love', '+behavior_non_peasant', '+basic_schedule', '+trade_components']);
  assert.deepEqual([v.Variant, v.TradeTier, v.TradeExperience, v.TradeTablePath, v.CustomName], [9, 3, 150, 'trading/economy_trades/weapon_smith_trades.json', 'Smith']);
  const [a] = v.Offers.Recipes; assert.deepEqual([a.buyA.Name, a.buyCountA, a.buyB.Name, a.buyCountB, a.sell.Name, a.maxUses], ['minecraft:emerald', 5, 'minecraft:book', 1, 'minecraft:diamond_sword', 2147483647]);
  assert.deepEqual(g('cow'), ['+minecraft:cow', '+minecraft:cow_baby']); assert.deepEqual(g('zombie'), ['+minecraft:zombie', '+minecraft:zombie_baby']);
  assert.deepEqual(g('horse'), ['+minecraft:horse', '+minecraft:horse_adult', '+minecraft:base_brown', '+minecraft:markings_white_fields', '+minecraft:horse_tamed', '+minecraft:horse_saddled']);
  assert.ok(g('creeper').includes('+minecraft:charged_creeper')); assert.ok(g('iron_golem').includes('+minecraft:player_created'));
  const z = by(l, 'minecraft:zombie'); assert.deepEqual(z.Armor.map(i => i.Name), ['minecraft:golden_helmet', 'minecraft:iron_chestplate', '', '']);
  const p = by(l, 'minecraft:painting'); assert.deepEqual([p.Pos, p.Direction, p.Motive], [[6, 6, 7.03125], 0, 'SkullAndRoses']);
  assert.equal(new Set(l.map(e => e.UniqueID)).size, l.length); assert.equal(out.mobs, 9); assert.deepEqual([...out.strays], [['floating name', 1]]);
});
for (const mid of ['java', 'java8', 'bedrock']) test(`mobs come back to the PS4 from ${mid}`, async () => {
  const l = await inside(await A.convert(await reopen(await A.convert(save(), mid)), 'ps4')), v = by(l, 'minecraft:villager'), h = by(l, 'minecraft:horse'), z = by(l, 'minecraft:zombie'), p = by(l, 'minecraft:painting');
  assert.deepEqual([v.Profession, v.Career, v.CareerLevel, v.CustomName, v.Offers.Recipes[0].sell.id, v.Offers.Recipes[0].uses], [3, 2, 4, 'Smith', 'minecraft:diamond_sword', 2]);
  assert.deepEqual([by(l, 'minecraft:sheep').Color, by(l, 'minecraft:sheep').Sheared, by(l, 'minecraft:creeper').powered], [14, 1, 1]);
  assert.deepEqual([h.Variant, h.Tame, h.SaddleItem.id, h.ArmorItem.id, h.Attributes.find(a => a.ID === 0).Base], [515, 1, 'minecraft:saddle', 'minecraft:diamond_horse_armor', 28]);
  assert.equal(z.IsBaby, 1); assert.equal(z.ArmorItems[3].id, 'minecraft:golden_helmet'); assert.ok(by(l, 'minecraft:cow').Age < 0); assert.ok(by(l, 'minecraft:wither_skeleton')); assert.match(v.UUID, /^ent[0-9a-f]{32}$/);
  assert.deepEqual([p.Motive, p.Facing], ['SkullAndRoses', 0]);
  // The world moved so its spawn is in the middle: everything by the same whole chunks.
  const by16 = [p.TileX - 5, p.TileZ - 7]; assert.deepEqual([v.Pos[0] - 5.5, v.Pos[2] - 6.5], by16); assert.ok(by16.every(n => n % 16 === 0)); assert.equal(p.TileY, 5);
});
test('a mob of today’s Java is read', () => {
  const lost = new Map(), [v, h, c, p, w, b] = M.fromJava([
    { id: 'minecraft:villager', Pos: [1, 70, 1], VillagerData: { profession: 'minecraft:librarian', level: 3, type: 'minecraft:plains' }, CustomName: '{"text":"Bo"}', Health: 20, Offers: { Recipes: [{ buy: { id: 'minecraft:paper', count: 24 }, sell: { id: 'minecraft:emerald', count: 1 }, uses: 1, maxUses: 16, rewardExp: 1 }] } },
    { id: 'minecraft:horse', Pos: [1, 70, 1], Variant: 1, Tame: 1, equipment: { saddle: { id: 'minecraft:saddle', count: 1 } }, attributes: [{ id: 'minecraft:max_health', base: 25 }] },
    { id: 'minecraft:cat', Pos: [1, 70, 1], variant: 'minecraft:siamese' }, { id: 'minecraft:painting', Pos: [1, 70, 1.03], variant: 'minecraft:donkey_kong', facing: 0, block_pos: [1, 70, 1] },
    { id: 'minecraft:wolf', Pos: [1, 70, 1], CollarColor: 14 }, { id: 'minecraft:birch_boat', Pos: [1, 70, 1], Passengers: [{ id: 'minecraft:bee', Pos: [1, 70, 1] }] }, { id: 'minecraft:warden', Pos: [1, -40, 1] },
  ], 4325, lost);
  assert.deepEqual([v.job, v.level, v.name, v.trades[0].buy.v.Count.v, v.trades[0].max], ['librarian', 3, 'Bo', 24, 16]);
  assert.deepEqual([h.data.Variant, h.saddle.v.id.v, h.attrs.max_health], [1, 'minecraft:saddle', 25]);
  assert.deepEqual([c.id, c.data.CatType], ['ocelot', 3]); assert.deepEqual([p.art, p.at], ['DonkeyKong', [1, 70, 1]]); assert.equal(w.data.CollarColor, 1); assert.equal(b.wood, 2);
  // Below the bottom of a console world there is nothing to stand on, so that one is not missed.
  assert.deepEqual([...lost], [['bee', 1]]);
});
test('every painting keeps its place through Bedrock', () => {
  for (const art of Object.keys(M.ART)) for (let face = 0; face < 4; face++) for (const at of [[5, 70, 9], [-3, 64, -17]]) assert.deepEqual(M.hung(M.middle(at, art, face).map(Math.fround), art, face), at, `${art} ${face}`);
});
test('pets keep their owner between Java worlds only', () => {
  const [w] = M.fromJava([{ id: 'minecraft:wolf', Pos: [1, 70, 1], Owner: [1, 2, 3, 4], Sitting: 1 }], 3700), up = M.toJava(w, 0, '1.12', null, () => {}, true).v, away = M.toConsoleTag(w, 0, true, () => {}).v;
  assert.equal(up.OwnerUUID.v, '00000001-0000-0002-0000-000300000004'); assert.equal(up.Sitting.v, 1); assert.equal(away.OwnerUUID, undefined); assert.equal(away.Sitting, undefined);
});
test('mobs in the records newer Bedrock worlds keep them in are read', async () => {
  const enc = s => new TextEncoder().encode(s), files = await A.convert(save(), 'bedrock').then(o => PSE.javaworld.fromZip(o.bytes)), root = files.files.find(f => /level\.dat$/.test(f.path)).path.replace('level.dat', '');
  const cow = Uint8Array.from(PSE.bedrockwrite.tagBytes(M.toBedrock(M.fromJava([{ id: 'minecraft:cow', Pos: [2, 4, 2] }], 3700)[0], 0, () => {}))), id = Uint8Array.of(0, 0, 0, 1, 0, 0, 0, 9), key = (a, b) => Uint8Array.from([...enc(a), ...b]);
  const real = PSE.leveldb.read, hex = k => [...k].map(c => c.toString(16).padStart(2, '0')).join('');
  PSE.leveldb.read = async (...a) => { const db = await real(...a); for (const [k, v] of [[key('digp', new Uint8Array(8)), id], [key('actorprefix', id), cow]]) db.set(hex(k), { key: k, value: v }); return db; };
  try { const w = await PSE.bedrockworld.open(files), [{ tag }] = await w.chunks(w.list(0)[0]); assert.deepEqual(tag.mobs.map(m => m.identifier), ['minecraft:cow'], root); } finally { PSE.leveldb.read = real; }
});
