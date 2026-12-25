const test = require('node:test'), assert = require('node:assert');
const h = require('./helpers');
require('../src/inflate.js'); require('../src/gamerules.js');
const G = () => PSE.gamerules, SPAWN = [41, 65, 107];
// The game's run-length step after zlib: 255, n under 3 is n + 1 copies of 255, otherwise 255, n, v is n + 1 copies of v.
const unrle = z => { const o = []; for (let i = 0; i < z.length;) { const v = z[i++]; if (v !== 255) { o.push(v); continue; } const n = z[i++]; if (n < 3) for (let k = 0; k <= n; k++) o.push(255); else { const c = z[i++]; for (let k = 0; k <= n; k++) o.push(c); } } return Buffer.from(o); };
const loot = [
  { slot: 10, id: 'minecraft:cooked_beef', count: 3, damage: 0, ench: [] },
  { slot: 0, id: 'minecraft:diamond_sword', count: 1, damage: 0, ench: [{ id: 16, lvl: 5 }] },
  { slot: 103, id: '310', count: 1, damage: 2, ench: [] },
];
test('writes the rule the tutorial world uses to give new players food', () => {
  const { bytes, skipped } = G().write(loot, SPAWN);
  assert.deepEqual([...bytes.subarray(0, 11)], [0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 3], 'version 1, 8 zero bytes, compression 3 as in the tutorial world');
  assert.deepEqual(skipped, []);
  const [level] = G().read(bytes);
  assert.equal(level.name, 'LevelRules');
  const [up] = level.rules;
  assert.equal(up.name, 'UpdatePlayer');
  assert.deepEqual(up.params, { spawnX: '41', spawnY: '65', spawnZ: '107', yRot: '0' });
  assert.deepEqual(up.rules[0], { name: 'AddItem', params: { itemId: '364', quantity: '3', auxValue: '0', dataTag: '0', slot: '10' }, rules: [] });
  assert.deepEqual(up.rules[1].rules, [{ name: 'AddEnchantment', params: { enchantmentId: '16', enchantmentLevel: '5' }, rules: [] }]);
  assert.deepEqual(up.rules[2].params, { itemId: '310', quantity: '1', auxValue: '2', dataTag: '0', slot: '39' });
});
test('says which items it cannot give', () => {
  const { bytes, skipped } = G().write([{ slot: 0, id: 'minecraft:trident', count: 1 }], SPAWN);
  assert.deepEqual(skipped, ['minecraft:trident']);
  assert.equal(G().read(bytes)[0].rules[0].rules.length, 0);
});
test('every item in the list has a number, apart from the newer ones', () => {
  require('../data/catalog.js');
  const { skipped } = G().write(PSE.catalog.items.map((id, i) => ({ slot: i, id, count: 1 })), SPAWN);
  assert.deepEqual(skipped.map(s => s.slice(10)).sort(), ['crossbow', 'purple_shulker_box', 'sweet_berries', 'trident']);
});
test('knows its own rules file from a world\'s own rules', () => {
  assert.equal(G().ours(G().write(loot, SPAWN).bytes), true);
  assert.equal(G().ours(new Uint8Array([0, 1, 4, 9, 9, 9, 9, 0, 0, 0, 1, 5, 5])), false);
});
test('the file goes into the save and comes back out of the packed world', async () => {
  const a = await h.open(), { bytes } = G().write(loot, SPAWN);
  a.add(G().FILE, bytes, 'level.dat');
  const again = await PSE.archive.open(await a.pack());
  assert.ok(h.same(again.get('requiredGameRules.grf'), bytes));
});
test('the file is packed the way the game unpacks it: zlib, with the sizes in the header', () => {
  const zlib = require('node:zlib'), many = Array.from({ length: 3000 }, (_, i) => ({ slot: i % 36, id: 'minecraft:cooked_beef', count: 1, damage: 0, ench: [] }));
  for (const list of [loot, many]) {
    const { bytes } = G().write(list, SPAWN), b = Buffer.from(bytes);
    const packed = b.readUInt32BE(11), unpacked = b.readUInt32BE(15);
    assert.equal(b.length, 19 + packed, 'the packed size is the rest of the file');
    assert.equal(unrle(zlib.inflateSync(b.subarray(19))).length, unpacked, 'it unpacks to the size the header says');
    assert.equal(G().read(bytes)[0].rules[0].rules.length, list.length);
  }
});
test('a string table comes before the rules, as in the tutorial world', () => {
  const zlib = require('node:zlib'), b = Buffer.from(G().write(loot, SPAWN).bytes), c = unrle(zlib.inflateSync(b.subarray(19)));
  const table = c.readUInt32BE(0);
  assert.ok(table > 1000 && table < 5000, 'a real table, not an empty one');
  assert.deepEqual([...c.subarray(4 + table, 4 + table + 3)], [0, 2, 0], 'the rules proper follow: version 2, no compression');
});
test('a rules file written by an older version is still recognised and can be read', () => {
  const zlib = require('node:zlib'), b = Buffer.from(G().write(loot, SPAWN).bytes), c = unrle(zlib.inflateSync(b.subarray(19)));
  const old = Uint8Array.from(c.subarray(4 + c.readUInt32BE(0))); old[1] = 1;
  assert.equal(G().ours(old), true);
  assert.equal(G().read(old)[0].rules[0].name, 'UpdatePlayer');
});
test('the tutorial world\'s own rules are left alone', { skip: !require('node:fs').existsSync(require('node:path').join(__dirname, 'fixtures', 'tutorial.grf')) }, () => {
  const real = new Uint8Array(require('node:fs').readFileSync(require('node:path').join(__dirname, 'fixtures', 'tutorial.grf')));
  assert.equal(G().ours(real), false);
  const b = Buffer.from(real);
  assert.deepEqual([...b.subarray(0, 11)], [0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 3], 'our header is the tutorial world\'s header');
  assert.equal(unrle(require('node:zlib').inflateSync(b.subarray(19))).length, b.readUInt32BE(15));
});
const item = more => ({ slot: 0, id: 'minecraft:diamond_sword', count: 1, damage: 0, ench: [], ...more });
const POTION = { id: 'minecraft:potion', brew: 'minecraft:strong_healing' };
test('an item that is nothing without its extras is not given', () => {
  const useless = [POTION, { id: 'minecraft:potion', potion: [{ id: 1, amp: 0, ticks: 200 }] }, { id: 'minecraft:spawn_egg', mob: 'minecraft:pig' },
    { id: 'minecraft:mob_spawner', spawns: 'minecraft:pig' }, { id: 'minecraft:chest', inside: [item()] }];
  for (const more of useless) {
    const r = G().write([item(more)], SPAWN);
    assert.deepEqual(r.skipped, [more.id], JSON.stringify(more));
    assert.equal(G().read(r.bytes)[0].rules[0].rules.length, 0);
  }
});
test('an item that only loses its name or powers is given, and is reported', () => {
  for (const more of [{ name: 'Excalibur' }, { lore: ['Old'] }, { unbreakable: true }, { attrs: [{ attr: 'generic.maxHealth', amount: 4, op: 0, slot: '' }] }]) {
    const r = G().write([item(more)], SPAWN);
    assert.deepEqual([r.skipped, r.plain], [[], ['minecraft:diamond_sword']], JSON.stringify(more));
    assert.equal(G().read(r.bytes)[0].rules[0].rules.length, 1);
  }
  assert.deepEqual(G().write(loot, SPAWN).plain, [], 'enchantments are kept, so nothing to report');
});
test('an enchantment the game leaves out of an item is reported', () => {
  const lost = (id, e) => G().write([item({ id, ench: [{ id: e, lvl: 1 }] })], SPAWN).plain.length > 0;
  for (const [id, e] of [['minecraft:diamond_sword', 16], ['283', 16], ['minecraft:golden_pickaxe', 32], ['minecraft:bow', 48], ['minecraft:diamond_boots', 2], ['minecraft:fishing_rod', 61], ['minecraft:elytra', 34]]) assert.equal(lost(id, e), false, id);
  for (const [id, e] of [['minecraft:stained_glass', 71], ['minecraft:yellow_flower', 71], ['minecraft:stick', 16], ['minecraft:bow', 16], ['minecraft:diamond_boots', 5]]) assert.equal(lost(id, e), true, id);
});
test('the loot is read back out of the rules file, armor in its own slots', () => {
  const list = G().items(G().write([...loot, item({ slot: 102, id: 'minecraft:elytra' }), item({ slot: -106, id: 'minecraft:shield' })], SPAWN).bytes);
  assert.deepEqual(list.map(i => [i.slot, i.id, i.count, i.damage, i.ench]), [
    [10, 'minecraft:cooked_beef', 3, 0, []],
    [0, 'minecraft:diamond_sword', 1, 0, [{ id: 16, lvl: 5 }]],
    [103, 'minecraft:diamond_helmet', 1, 2, []],
    [102, 'minecraft:elytra', 1, 0, []],
    [-106, 'minecraft:shield', 1, 0, []],
  ]);
});
test('items without a slot never share one', () => {
  const helmet = { id: 'minecraft:iron_helmet' };
  const list = G().items(G().write([item({ slot: 103, ...helmet }), item({ slot: 100, ...helmet }), item({ slot: 0 })], SPAWN).bytes);
  assert.equal(new Set(list.map(i => i.slot)).size, 3);
});
test('moving the spawn moves where new players start, and keeps the loot', () => {
  const { bytes } = G().write(loot, SPAWN), [up] = G().read(G().respawn(bytes, [7, 70, -9]))[0].rules;
  assert.deepEqual(up.params, { spawnX: '7', spawnY: '70', spawnZ: '-9', yRot: '0' });
  assert.deepEqual(up.rules, G().read(bytes)[0].rules[0].rules);
});
test('the grid follows the save: loot already in it, undo and redo', async () => {
  const s = await PSE.save.open(h.raw), a = s.archive, grid = G().grid(a);
  assert.deepEqual(grid.get(), []);
  const change = list => { const { bytes } = G().write(list, SPAWN); s.edit('loot', x => (x.has(G().FILE) ? x.set(G().FILE, bytes) : x.add(G().FILE, bytes, 'level.dat'))); grid.put(list); };
  const one = [item()], two = [item(), item({ slot: 1, ...POTION }), item({ slot: 2, id: 'minecraft:bread' })];
  change(one); change(two);
  assert.deepEqual(grid.get(), two, 'the potion stays in the grid, for players who already joined');
  s.undo(); assert.deepEqual(grid.get(), one);
  s.undo(); assert.deepEqual(grid.get(), []);
  s.redo(); s.redo(); assert.deepEqual(grid.get(), two);
  const again = G().grid(await PSE.archive.open(await a.pack()));
  assert.deepEqual(again.get().map(i => i.id), ['minecraft:diamond_sword', 'minecraft:bread']);
});
test('what is worn or in the off hand goes to its own slot, so it does not end up in the hand', () => {
  const worn = [[103, 39], [102, 38], [101, 37], [100, 36], [-106, 40]], list = worn.map(([slot]) => ({ slot, id: 'minecraft:stained_glass', count: 1, damage: 0, ench: [] }));
  const { bytes } = G().write(list, SPAWN);
  assert.deepEqual(G().read(bytes)[0].rules[0].rules.map(r => +r.params.slot), worn.map(w => w[1]));
  assert.deepEqual(G().items(bytes).map(i => i.slot), worn.map(w => w[0]), 'and comes back to the same place in the grid');
});
test('the loot is still ours after the PS4 wrote the file again in its own way', () => {
  // From a real PS4 save: one white stained glass with an enchantment, given as loot here, then the world was played.
  const bytes = new Uint8Array(Buffer.from(require('node:fs').readFileSync(__dirname + '/rules-from-ps4.txt', 'latin1'), 'base64'));
  assert.equal(G().ours(bytes), true);
  const [glass, ...rest] = G().items(bytes);
  assert.equal(rest.length, 0);
  assert.deepEqual([glass.id, glass.count, glass.ench], ['minecraft:stained_glass', 1, [{ id: 71, lvl: 1 }]]);
  const moved = G().respawn(bytes, [1, 2, 3]);
  assert.equal(G().items(moved).length, 1);
});
