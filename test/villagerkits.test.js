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
test('the ready loadouts are the PvP kits', () => {
  assert.deepEqual(Object.keys(ready), ['Arabic UHC']);
});
test('Arabic UHC is one chest for one dirt, with the whole kit inside', () => {
  const trades = sold(ready['Arabic UHC']);
  assert.equal(trades.length, 1);
  const [{ buy, buy2, sell }] = trades;
  assert.deepEqual([buy.id, buy.count, buy2], ['minecraft:dirt', 1, null]);
  assert.deepEqual([sell.id, sell.count, sell.name], ['minecraft:chest', 1, 'Arabic UHC']);
  assert.deepEqual(sell.inside.map(i => i.slot), [...Array(27).keys()], 'one item in each slot');
  const row = i => [i.id.slice(10), i.count, i.damage, i.unbreakable, i.ench.map(e => [e.id, e.lvl])];
  assert.deepEqual(sell.inside.map(row), [
    ['diamond_helmet', 1, 0, true, []],
    ['diamond_chestplate', 1, 0, true, []],
    ['diamond_leggings', 1, 0, true, []],
    ['iron_boots', 1, 0, true, []],
    ['diamond_sword', 1, 0, true, []],
    ['iron_sword', 1, 0, true, [[16, 1]]],
    ['bow', 1, 0, true, [[51, 1]]],
    ['arrow', 1, 0, false, []],
    ...Array(2).fill(['golden_apple', 64, 0, false, []]),
    ...Array(2).fill(['cobblestone', 64, 0, false, []]),
    ...Array(6).fill(['lava_bucket', 1, 0, false, []]),
    ...Array(8).fill(['water_bucket', 1, 0, false, []]),
    ['potion', 64, 0, false, []],
  ]);
  assert.equal(sell.inside[26].name, 'Speed 2');
  assert.deepEqual(sell.inside[26].potion, [{ id: 1, amp: 1, ticks: 36000 }], 'Speed 2 for 30 minutes');
});
