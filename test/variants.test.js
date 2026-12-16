const { test } = require('node:test');
const assert = require('node:assert');
try { require('../src/variants.js'); } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; }
const of = id => PSE.variants.of(id);
test('tools and armor know how many uses they have', () => {
  assert.equal(of('minecraft:diamond_sword').max, 1561);
  assert.equal(of('golden_pickaxe').max, 32);
  assert.equal(of('minecraft:iron_chestplate').max, 240);
  assert.equal(of('minecraft:leather_boots').max, 65);
  assert.equal(of('minecraft:elytra').max, 432);
  assert.equal(of('minecraft:bow').max, 384);
});
test('something that only sounds like a tool is not one', () => {
  assert.equal(of('minecraft:blaze_rod'), null);
  assert.equal(of('minecraft:bowl'), null);
  assert.equal(of('minecraft:diamond'), null);
});
test('colored blocks offer the sixteen colors with the numbers the game uses', () => {
  for (const id of ['wool', 'carpet', 'stained_glass', 'stained_glass_pane', 'concrete', 'concrete_powder', 'stained_hardened_clay', 'bed']) {
    const v = of('minecraft:' + id).list;
    assert.equal(v.length, 16, id);
    assert.deepEqual(v[14], [14, 'Red'], id);
  }
});
test('dye and banners count the colors backwards', () => {
  assert.deepEqual(of('dye').list.find(v => v[1] === 'Black'), [0, 'Black']);
  assert.deepEqual(of('banner').list.find(v => v[1] === 'Red'), [1, 'Red']);
});
test('wood and stone offer their types by name', () => {
  assert.deepEqual(of('planks').list[2], [2, 'Birch']);
  assert.deepEqual(of('log2').list, [[0, 'Acacia'], [1, 'Dark oak']]);
  assert.deepEqual(of('stone').list[1], [1, 'Granite']);
  assert.deepEqual(of('skull').list[4], [4, 'Creeper']);
});
const wear = it => PSE.variants.wear(it);
test('a worn tool has a bar for the part that is left', () => {
  assert.deepEqual(wear({ id: 'minecraft:diamond_sword', damage: 1461 }), { left: 100, max: 1561 });
  assert.deepEqual(wear({ id: 'iron_boots', damage: 9999 }), { left: 0, max: 195 });
});
test('no bar on a brand new or unbreakable tool, or on a colored block', () => {
  assert.equal(wear({ id: 'minecraft:diamond_sword', damage: 0 }), null);
  assert.equal(wear({ id: 'minecraft:diamond_sword', damage: 500, unbreakable: true }), null);
  assert.equal(wear({ id: 'minecraft:wool', damage: 14 }), null);
});
