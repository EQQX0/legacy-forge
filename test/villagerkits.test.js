const test = require('node:test'), assert = require('node:assert');
require('./helpers');
require('../src/villagerkits.js');
const E = PSE.entities, K = PSE.villagerkits;
const named = name => K.list().find(k => k.name === name);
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
  assert.deepEqual(K.list().map(k => k.name), Object.keys(KITS));
});
for (const [name, items] of Object.entries(KITS)) test(`${name} is one chest for one dirt, with the whole kit inside`, () => {
  const trades = sold([K.trade(named(name))]);
  assert.equal(trades.length, 1);
  const [{ buy, buy2, sell }] = trades;
  assert.deepEqual([buy.id, buy.count, buy2], ['minecraft:dirt', 1, null]);
  assert.deepEqual([sell.id, sell.count, sell.name], ['minecraft:chest', 1, name]);
  assert.deepEqual(sell.inside.map(line), items);
  for (const i of sell.inside.filter(i => i.potion.length)) assert.equal(i.tint, { 1: 0x7cafc6, 5: 0x932423 }[i.potion[0].id], 'the bottle has its color');
  assert.ok(sell.inside.length <= 27, 'fits in a chest');
  assert.deepEqual(sell.inside.map(i => i.slot), [...items.keys()], 'one item in each slot, in order');
});
// A browser's storage, for the length of one test.
function withStorage(fn) {
  const mem = {};
  globalThis.localStorage = { getItem: k => mem[k] ?? null, setItem: (k, v) => { mem[k] = v; } };
  try { fn(); } finally { delete globalThis.localStorage; }
}
const apple = { slot: 3, id: 'minecraft:apple', count: 5, damage: 0, name: '', lore: [], ench: [], unbreakable: false, potion: [], attrs: [], inside: [] };
test('a changed ready kit is kept, and can be put back', () => withStorage(() => {
  const { id } = named('Gapple');
  assert.equal(named('Gapple').changed, false);
  assert.ok(K.save(id, { name: 'My gapple', items: [{ ...apple, raw: { big: 1n } }] }));
  const mine = K.list().find(k => k.id === id);
  assert.deepEqual([mine.name, mine.ready, mine.changed, mine.items], ['My gapple', true, true, [apple]]);
  assert.equal(K.list().length, 5, 'still in its own place');
  K.remove(id);
  assert.equal(named('Gapple').items.length, 9);
}));
test('a new kit is added after the ready ones, and can be deleted', () => withStorage(() => {
  const a = K.add('Mine'), b = K.add('Mine');
  assert.notEqual(a, b, 'two kits can share a name');
  K.save(a, { name: 'Mine', items: [apple] });
  const l = K.list();
  assert.deepEqual(l.slice(5).map(k => [k.id, k.ready, k.items.length]), [[a, false, 1], [b, false, 0]]);
  K.remove(a);
  assert.deepEqual(K.list().slice(5).map(k => k.id), [b]);
}));
test('storage that cannot be read or written does no harm', () => {
  globalThis.localStorage = { getItem: () => '{"x":', setItem: () => { throw new Error('full'); } };
  try {
    assert.equal(K.list().length, 5);
    assert.equal(K.save('x', { name: 'x', items: [] }), false);
    assert.equal(K.add('x'), null);
  } finally { delete globalThis.localStorage; }
});
test('a kit goes into a free slot of the inventory, and not into a full one', () => {
  const kit = named('Classic PvP'), some = [{ ...apple, slot: 9 }, { ...apple, slot: 100 }];
  const got = K.give(some, kit);
  assert.deepEqual(got.slice(0, 2), some);
  assert.deepEqual([got[2].slot, got[2].id, got[2].name, got[2].inside.length], [10, 'minecraft:chest', 'Classic PvP', 8]);
  assert.equal(K.give(Array.from({ length: 27 }, (_, i) => ({ ...apple, slot: i + 9 })), kit).at(-1).slot, 0, 'the hotbar comes last');
  assert.equal(K.give(Array.from({ length: 36 }, (_, i) => ({ ...apple, slot: i })), kit), null);
});
test('a kit is sold by one villager, by all of them, or by a new one, after the trades they have', () => {
  const c = { chunks: [], tail: new Uint8Array() }, price = { ...apple, count: 7 }, trade = K.trade(named('Pot PvP'), price);
  const old = { buy: { id: 'minecraft:dirt', count: 1 }, sell: { id: 'minecraft:bow', count: 1 } };
  E.add(c, { id: 'minecraft:villager', pos: [1, 2, 3], trades: [old] });
  E.add(c, { id: 'minecraft:pig', pos: [1, 2, 3] });
  E.add(c, { id: 'minecraft:villager', pos: [4, 5, 6] });
  const sells = c => E.list(c).map(m => (/villager/.test(m.id) ? E.villager(m.ref).trades.map(t => t.sell.name || t.sell.id) : null));
  K.sell(c, trade, 2);
  assert.deepEqual(sells(c), [['minecraft:bow'], null, ['Pot PvP']]);
  assert.equal(E.villager(E.list(c)[2].ref).trades[0].buy.count, 7);
  assert.equal(K.sell(c, trade), 2);
  assert.deepEqual(sells(c), [['minecraft:bow', 'Pot PvP'], null, ['Pot PvP', 'Pot PvP']]);
  const at = K.sellNew(c, trade, [8.5, 64, 8.5]);
  assert.deepEqual([sells(c)[at], E.list(c)[at].pos], [['Pot PvP'], [8.5, 64, 8.5]]);
});
