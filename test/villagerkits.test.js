const test = require('node:test'), assert = require('node:assert');
require('./helpers');
require('../src/generators.js');
require('../src/modded.js');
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
const READY = [...Object.keys(KITS), 'Modded', 'Generators'];
test('the ready loadouts are the five PvP kits, the modded one and the generators', () => {
  assert.deepEqual(K.list().map(k => k.name), READY);
});
for (const [name, items] of Object.entries(KITS)) test(`${name} is one shulker box for one dirt, with the whole kit inside`, () => {
  const trades = sold([{ buy: { id: 'minecraft:dirt', count: 1 }, sell: K.chest(named(name)) }]);
  assert.equal(trades.length, 1);
  const [{ buy, buy2, sell }] = trades;
  assert.deepEqual([buy.id, buy.count, buy2], ['minecraft:dirt', 1, null]);
  assert.deepEqual([sell.id, sell.count, sell.name], [`minecraft:${named(name).color}_shulker_box`, 1, name]);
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
  assert.equal(K.list().length, 7, 'still in its own place');
  K.remove(id);
  assert.equal(named('Gapple').items.length, 9);
}));
test('a new kit is added after the ready ones, and can be deleted', () => withStorage(() => {
  const a = K.add('Mine'), b = K.add('Mine');
  assert.notEqual(a, b, 'two kits can share a name');
  K.save(a, { name: 'Mine', items: [apple] });
  const l = K.list();
  assert.deepEqual(l.slice(7).map(k => [k.id, k.ready, k.items.length]), [[a, false, 1], [b, false, 0]]);
  K.remove(a);
  assert.deepEqual(K.list().slice(7).map(k => k.id), [b]);
}));
test('storage that cannot be read or written does no harm', () => {
  globalThis.localStorage = { getItem: () => '{"x":', setItem: () => { throw new Error('full'); } };
  try {
    assert.equal(K.list().length, 7);
    assert.equal(K.save('x', { name: 'x', items: [] }), false);
    assert.equal(K.add('x'), null);
  } finally { delete globalThis.localStorage; }
});
test('the item picker offers each kit that has something in it, as a full chest', () => withStorage(() => {
  const id = K.add('Mine');
  assert.deepEqual(K.picks().map(x => x.name), READY, 'an empty kit is not offered');
  K.save(id, { name: 'Mine', items: [apple] });
  const x = K.picks().at(-1), chest = K.chest(x.kit);
  assert.deepEqual([x.id, x.damage, x.name, x.kit.icon.id], ['minecraft:chest', 0, 'Mine', 'minecraft:chest']);
  assert.deepEqual([chest.id, chest.name, chest.inside], ['minecraft:chest', 'Mine', [apple]]);
}));
test('new players cannot start with a kit: the game rules do not keep what is in a chest', () => {
  require('../src/gamerules.js');
  const { skipped } = PSE.gamerules.write([{ ...apple, slot: 0 }, { ...K.chest(named('Gapple')), slot: 1 }], [0, 64, 0]);
  assert.deepEqual(skipped, ['minecraft:yellow_shulker_box']);
});
test('a loadout comes in a shulker box when that is chosen, and in a chest again after', () => withStorage(() => {
  const { id } = named('Gapple');
  K.setBox(id, false);
  assert.deepEqual([named('Gapple').box, named('Gapple').canBox], [false, true]);
  assert.ok(K.setBox(id, true));
  const kit = named('Gapple'), back = PSE.players.itemFromTag(PSE.players.itemToTag(K.chest(kit)));
  assert.deepEqual([back.id, back.count, back.name, back.inside.length], ['minecraft:yellow_shulker_box', 1, 'Gapple', 9]);
  assert.equal(kit.changed, false, 'the kit itself is as it came');
  assert.deepEqual(K.picks().map(p => p.id.slice(10)), K.list().map(k => (k.box ? k.color + '_shulker_box' : 'chest')));
  K.save(id, { name: 'Mine', items: [apple] });
  assert.equal(K.list().find(k => k.id === id).box, true, 'kept when the kit changes');
  K.setBox(id, false);
  assert.equal(K.chest(K.list().find(k => k.id === id)).id, 'minecraft:chest');
}));
test('a loadout with a shulker box in it stays a chest, like the modded one', () => withStorage(() => {
  assert.deepEqual(K.list().filter(k => !k.canBox).map(k => k.name), ['Modded']);
  K.setBox('Modded', true);
  assert.equal(named('Modded').box, false);
  assert.equal(K.chest(named('Modded')).id, 'minecraft:chest');
  const id = K.add('Boxes');
  K.setBox(id, true);
  K.save(id, { name: 'Boxes', items: [{ ...apple, id: 'minecraft:red_shulker_box' }] });
  assert.deepEqual([named('Boxes').box, named('Boxes').canBox], [false, false]);
}));
test('a new loadout does not take over the box of a deleted one', () => withStorage(() => {
  const id = K.add('One');
  K.setBox(id, true); K.remove(id);
  assert.equal(K.add('Two'), id);
  assert.equal(named('Two').box, false);
  K.setBox('Gapple', true); K.remove('Gapple');
  assert.equal(named('Gapple').box, true, 'putting a ready kit back is about what is in it');
}));
test('what the browser kept is checked before it is used', () => withStorage(() => {
  for (const bad of ['{', '5', 'null', '{"a":1}', '{"Gapple":7}', '{"Gapple":{"on":true,"color":"plaid"}}', '{"Gapple":{"on":true,"color":"toString"}}']) { localStorage.setItem('legacy-forge-kit-boxes', bad); assert.deepEqual([named('Gapple').box, named('Gapple').color], [true, 'yellow'], bad); }
}));
test('the five PvP kits come in a shulker box of their own color, the rest in a chest', () => withStorage(() => {
  assert.deepEqual(K.list().map(k => [k.name, K.chest(k).id.slice(10)]), [
    ['Arabic UHC', 'red_shulker_box'], ['Classic PvP', 'purple_shulker_box'], ['Gapple', 'yellow_shulker_box'], ['Build UHC', 'green_shulker_box'], ['Pot PvP', 'blue_shulker_box'],
    ['Modded', 'chest'], ['Generators', 'chest'],
  ]);
  K.save(K.add('Own'), { name: 'Own', items: [apple] });
  assert.equal(K.chest(named('Own')).id, 'minecraft:chest');
}));
test('the color of a loadout can be changed, and is kept while it is a chest', () => withStorage(() => {
  const { id } = named('Gapple');
  assert.ok(K.setColor(id, 'black'));
  assert.equal(K.chest(named('Gapple')).id, 'minecraft:black_shulker_box');
  K.setBox(id, false);
  assert.equal(K.chest(named('Gapple')).id, 'minecraft:chest');
  K.setBox(id, true);
  assert.equal(K.chest(named('Gapple')).id, 'minecraft:black_shulker_box');
}));
test('every color is a shulker box the game has', () => {
  for (const f of ['../data/catalog', '../data/textures', '../data/blocktex', '../src/variants', '../src/mesh', '../src/items', '../ui/blocks', '../src/itemlist']) require(f + '.js');
  assert.equal(K.COLORS.length, 17);
  for (const c of K.COLORS) assert.ok(PSE.itemList.find(`minecraft:${c}_shulker_box`, 0), c);
});
test('what was chosen before there were colors still counts', () => withStorage(() => {
  const own = K.add('Own');
  localStorage.setItem('legacy-forge-kit-boxes', JSON.stringify(['Gapple', own]));
  assert.deepEqual([named('Gapple').color, named('Gapple').box], ['yellow', true]);
  assert.deepEqual([named('Own').color, named('Own').box], ['undyed', true]);
}));
