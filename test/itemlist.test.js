// The items there are to choose from, in the PS4's creative groups.
const { test } = require('node:test');
const assert = require('node:assert');
for (const f of ['../src/nbt', '../src/gamerules', '../data/catalog', '../data/textures', '../data/blocktex', '../src/variants', '../src/mesh', '../src/items', '../ui/blocks', '../src/itemlist']) require(f + '.js');
const L = PSE.itemList, all = L.all(), named = n => all.find(x => x.name === n);

test('every item has a picture, a name of its own and one of the eight groups', () => {
  assert.deepEqual(all.filter(x => !L.picture(x.id, x.damage)).map(x => x.id + ':' + x.damage), []);
  assert.equal(new Set(all.map(x => x.name)).size, all.length);
  assert.equal(new Set(all.map(x => x.id + ':' + x.damage)).size, all.length);
  assert.deepEqual([...new Set(all.map(x => x.tab))].sort(), [0, 1, 2, 3, 4, 5, 6, 7]);
});
test('nothing from the catalog is left out', () => {
  const ids = new Set(all.map(x => x.id));
  assert.deepEqual(PSE.catalog.items.filter(id => !ids.has(id)), []);
});
test('names say the color or kind, and lead to the right number', () => {
  for (const [name, id, damage] of [['Red wool', 'wool', 14], ['Spruce planks', 'planks', 1], ['Polished granite', 'stone', 2], ['Charcoal', 'coal', 1], ['Dragon head', 'skull', 5], ['White dye (bone meal)', 'dye', 15], ['White banner', 'banner', 15], ['Dark oak leaves', 'leaves2', 1], ['Oak stairs', 'oak_stairs', 0], ['Steak', 'cooked_beef', 0]]) {
    assert.deepEqual([named(name)?.id, named(name)?.damage], ['minecraft:' + id, damage], name);
  }
});
test('items are in the group the game has them in', () => {
  for (const [name, tab] of [['Stone', 0], ['Red wool', 1], ['Rail', 2], ['Redstone torch', 2], ['Diamond', 3], ['Apple', 4], ['Diamond sword', 5], ['Elytra', 5], ['Potion', 6], ['Bucket', 7], ['Music disc (cat)', 7]]) assert.equal(named(name)?.tab, tab, name);
});
test('kinds that look different have different pictures', () => {
  for (const [id, n] of [['stone', 7], ['wool', 16], ['skull', 6], ['fish', 4], ['sapling', 6], ['double_plant', 6], ['stonebrick', 4]]) assert.equal(new Set(Array.from({ length: n }, (_, d) => PSE.textures.icons[L.picture(id, d)])).size, n, id);
});
test('an item is found by its id, with or without the game name in front', () => {
  assert.equal(L.find('wool', 14).name, 'Red wool');
  assert.equal(L.find('minecraft:diamond_sword', 0).name, 'Diamond sword');
  assert.equal(L.find('minecraft:nothing', 0), null);
});
