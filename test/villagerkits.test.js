const test = require('node:test'), assert = require('node:assert');
require('./helpers');
require('../src/villagerkits.js');
const E = PSE.entities, { ready } = PSE.villagerkits;
// Gives the loadout to a villager, saves, reads it back, and returns its trades.
function sold(trades) {
  const c = { chunks: [], tail: new Uint8Array() };
  const ref = E.add(c, { id: 'minecraft:villager', pos: [1, 2, 3] });
  E.setVillager(ref, { profession: 0, trades });
  return E.villager(E.list(E.read(E.write(c)))[0].ref).trades;
}
// An item in one line: amount, name, "!" when it never breaks, enchantments, then what is in the bottle.
const line = i => [`${i.count} ${i.id.slice(10)}${i.damage ? ':' + i.damage : ''}${i.unbreakable ? '!' : ''}`, ...i.ench.map(e => `${e.id}=${e.lvl}`), ...i.potion.map(p => `fx${p.id}/${p.amp}/${p.ticks}`), ...(i.brew ? [i.brew.slice(10)] : [])].join(' ');
const times = (n, s) => Array(n).fill(s);
const SPEED = '64 splash_potion fx1/1/36000';
const KITS = {
  'Arabic UHC': ['1 diamond_helmet!', '1 diamond_chestplate!', '1 diamond_leggings!', '1 iron_boots!', '1 diamond_sword!', '1 iron_sword! 16=1', '1 bow! 51=1', '1 arrow', SPEED,
    ...times(2, '64 golden_apple'), ...times(2, '64 cobblestone'), ...times(6, '1 lava_bucket'), ...times(8, '1 water_bucket')],
  'Classic PvP': ['1 diamond_helmet', '1 diamond_chestplate', '1 diamond_leggings', '1 diamond_boots', '1 diamond_sword!', '1 bow!', '64 spectral_arrow', '64 golden_apple:1'],
  'Gapple': ['1 diamond_helmet 0=4', '1 diamond_chestplate 0=4', '1 diamond_leggings 0=4', '1 diamond_boots 0=4', '1 diamond_sword! 16=5', ...times(2, '64 golden_apple:1'), '64 splash_potion fx5/0/36000', SPEED],
  'Build UHC': ['1 diamond_helmet! 0=3', '1 diamond_chestplate! 0=3', '1 diamond_leggings! 4=3', '1 diamond_boots! 0=3', '1 diamond_sword! 16=2', '1 bow! 48=1', '64 spectral_arrow', '1 diamond_pickaxe! 32=2', '16 golden_apple',
    ...times(2, '1 cobblestone'), ...times(2, '1 lava_bucket'), ...times(2, '1 water_bucket')],
  'Pot PvP': ['1 diamond_helmet! 0=4', '1 diamond_chestplate! 0=4', '1 diamond_leggings! 0=4', '1 diamond_boots! 0=4', '1 diamond_sword! 16=5', '64 cooked_beef', ...times(2, '16 ender_pearl'), '1 splash_potion fx1/1/36000', ...times(18, '1 splash_potion strong_healing')],
};
test('the ready loadouts are the five PvP kits', () => {
  assert.deepEqual(Object.keys(ready), Object.keys(KITS));
});
for (const [name, items] of Object.entries(KITS)) test(`${name} is one chest for one dirt, with the whole kit inside`, () => {
  const trades = sold(ready[name]);
  assert.equal(trades.length, 1);
  const [{ buy, buy2, sell }] = trades;
  assert.deepEqual([buy.id, buy.count, buy2], ['minecraft:dirt', 1, null]);
  assert.deepEqual([sell.id, sell.count, sell.name], ['minecraft:chest', 1, name]);
  assert.deepEqual(sell.inside.map(line), items);
  for (const i of sell.inside.filter(i => i.potion.length)) assert.equal(i.tint, { 1: 0x7cafc6, 5: 0x932423 }[i.potion[0].id], 'the bottle has its color');
  assert.ok(sell.inside.length <= 27, 'fits in a chest');
  assert.deepEqual(sell.inside.map(i => i.slot), [...items.keys()], 'one item in each slot, in order');
});
