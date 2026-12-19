const test = require('node:test'), assert = require('node:assert');
const h = require('./helpers');
require('../src/gamerules.js');
const G = () => PSE.gamerules, SPAWN = [41, 65, 107];
const loot = [
  { slot: 10, id: 'minecraft:cooked_beef', count: 3, damage: 0, ench: [] },
  { slot: 0, id: 'minecraft:diamond_sword', count: 1, damage: 0, ench: [{ id: 16, lvl: 5 }] },
  { slot: 103, id: '310', count: 1, damage: 2, ench: [] },
];
test('writes the rule the tutorial world uses to give new players food', () => {
  const { bytes, skipped } = G().write(loot, SPAWN);
  assert.deepEqual([...bytes.subarray(0, 11)], [0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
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
