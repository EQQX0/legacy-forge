const test = require('node:test'), assert = require('node:assert');
const h = require('./helpers');
require('../src/gamerules.js');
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
  // Armor has no slot a rule can name, so it goes to the first free one.
  assert.deepEqual(up.rules[2].params, { itemId: '310', quantity: '1', auxValue: '2', dataTag: '0' });
});
test('says which items it cannot give', () => {
  const { bytes, skipped } = G().write([{ slot: 0, id: 'minecraft:trident', count: 1 }], SPAWN);
  assert.deepEqual(skipped, ['minecraft:trident']);
  assert.equal(G().read(bytes)[0].rules[0].rules.length, 0);
});
test('every item in the list has a number, apart from the newer ones', () => {
  require('../data/catalog.js');
  const { skipped } = G().write(PSE.catalog.items.map((id, i) => ({ slot: i, id, count: 1 })), SPAWN);
  assert.deepEqual(skipped.map(s => s.slice(10)).sort(), ['crossbow', 'sweet_berries', 'trident', 'undyed_shulker_box']);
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
