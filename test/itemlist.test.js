// The items there are to choose from, in the PS4's creative groups.
const { test } = require('node:test');
const assert = require('node:assert');
for (const f of ['../src/nbt', '../src/gamerules', '../data/catalog', '../data/textures', '../data/blocktex', '../src/variants', '../src/mesh', '../src/items', '../ui/blocks', '../src/itemlist']) require(f + '.js');
const L = PSE.itemList, all = L.all(), named = n => all.find(x => x.name === n);

test('every item has a picture, a name of its own and one of the nine tabs', () => {
  const T = PSE.blockTextures.map, drawn = b => b && (T[b.id + ':' + b.data] || T[b.id]);
  assert.deepEqual(all.filter(x => !L.picture(x.id, x.damage) && !drawn(L.block(x.id, x.damage))).map(x => x.id + ':' + x.damage), []);
  assert.equal(new Set(all.map(x => x.name)).size, all.length);
  assert.equal(new Set(all.map(x => x.id + ':' + x.damage + ':' + (x.brew || x.mob || x.spawns))).size, all.length);
  assert.deepEqual([...new Set(all.map(x => x.tab))].sort(), [0, 1, 2, 3, 4, 5, 6, 7, 8]);
});
test('the tabs are the PS4 program\'s own, in its order', () => {
  assert.deepEqual(L.TABS.map(t => t[0]), ['Building Blocks', 'Decorations', 'Redstone & Transportation', 'Materials', 'Food', 'Tools, Weapons & Armor', 'Brewing', 'Miscellaneous', 'Other']);
  const starts = [['stone', 'grass', 'grass_path', 'dirt', 'cobblestone'], ['skull', 'skull', 'skull', 'skull', 'skull', 'skull', 'sponge'], ['rail', 'golden_rail', 'detector_rail'], ['coal', 'coal', 'diamond', 'emerald'],
    ['apple', 'golden_apple', 'golden_apple', 'melon'], ['compass', 'leather_helmet'], ['experience_bottle', 'dragon_breath'], ['chest', 'ender_chest', 'crafting_table']];
  starts.forEach((ids, tab) => assert.deepEqual(all.filter(x => x.tab === tab).slice(0, ids.length).map(x => x.id.slice(10)), ids));
  assert.deepEqual([221, 52, 60, 38], [0, 2, 3, 4].map(t => all.filter(x => x.tab === t).length));
});
test('what the game leaves out of its menu has a tab of its own', () => {
  for (const n of ['Command block', 'Barrier', 'Structure block', 'Dragon egg', 'Iron golem spawn egg', 'Ender dragon spawner', 'Potion']) assert.equal(named(n)?.tab, L.OTHER, n);
  assert.equal(L.TABS[L.OTHER][1], 'command_block');
});
test('spawn eggs and potions say what they are and keep it in the save', () => {
  const P = require('../src/players') && PSE.players;
  for (const [n, id, k, v, t] of [['Creeper spawn egg', 'spawn_egg', 'mob', 'minecraft:creeper', 'EntityTag'], ['Splash potion of leaping II', 'splash_potion', 'brew', 'minecraft:strong_leaping', 'Potion']]) {
    const x = named(n), tag = P.itemToTag({ ...x, name: '', count: 1, slot: 0 }), back = P.itemFromTag(tag);
    assert.deepEqual([x.id, x[k], !!tag.v.tag.v[t], back[k]], ['minecraft:' + id, v, true, v]);
    assert.equal(L.find(back.id, back.damage, back).name, n);
    assert.deepEqual(P.itemToTag({ ...back, id: 'minecraft:stone' }).v.tag.v, {});
  }
});
test('nothing from the catalog is left out', () => {
  const ids = new Set(all.map(x => x.id));
  // Two slabs are in it under names the PS4 does not have.
  assert.deepEqual(PSE.catalog.items.filter(id => !ids.has(id)), []);
  assert.deepEqual([named('Red sandstone slab').id, named('Purpur slab').id], ['minecraft:stone_slab_3', 'minecraft:stone_slab_4']);
});
test('names say the color or kind, and lead to the right number', () => {
  for (const [name, id, damage] of [['Red wool', 'wool', 14], ['Spruce planks', 'planks', 1], ['Polished granite', 'stone', 2], ['Charcoal', 'coal', 1], ['Dragon head', 'skull', 5], ['Bone meal', 'dye', 15], ['White banner', 'banner', 15], ['Dark oak leaves', 'leaves2', 1], ['Oak stairs', 'oak_stairs', 0], ['Steak', 'cooked_beef', 0]]) {
    assert.deepEqual([named(name)?.id, named(name)?.damage], ['minecraft:' + id, damage], name);
  }
});
test('items are in the group the game has them in', () => {
  for (const [name, tab] of [['Stone', 0], ['Red wool', 1], ['Rail', 2], ['Redstone torch', 2], ['Diamond', 3], ['Apple', 4], ['Diamond sword', 5], ['Elytra', 2], ['Potion of healing', 6], ['Bucket', 7], ['Music disc (cat)', 7]]) assert.equal(named(name)?.tab, tab, name);
});
test('kinds that look different have different pictures', () => {
  for (const [id, n] of [['stone', 7], ['wool', 16], ['skull', 6], ['fish', 4], ['sapling', 6], ['double_plant', 6], ['stonebrick', 4]]) assert.equal(new Set(Array.from({ length: n }, (_, d) => PSE.textures.icons[L.picture(id, d)])).size, n, id);
});
test('an item is found by its id, with or without the game name in front', () => {
  assert.equal(L.find('wool', 14).name, 'Red wool');
  assert.equal(L.find('minecraft:diamond_sword', 0).name, 'Diamond sword');
  assert.equal(L.find('minecraft:nothing', 0), null);
});

test('every item that is a block can be placed, each as another block, and the rest cannot', () => {
  const B = PSE.blockInfo, key = p => [p.id, p.data, p.kind].join(':'), at = n => L.placed(named(n)), got = all.map(x => [x, L.placed(x)]).filter(([, p]) => p);
  assert.deepEqual(got.filter(([, p]) => !B.list.some(v => v.id === p.id && v.data === p.data)).map(([x]) => x.name), []);
  const twice = got.filter(([, p], i) => got.findIndex(([, q]) => key(q) === key(p)) !== i).map(([x]) => x.name);
  assert.deepEqual(twice, []);
  assert.ok(got.length > 540, String(got.length));
  for (const n of ['Iron sword', 'Stick', 'Diamond', 'Elytra', 'Raw beef', 'Painting', 'Oak boat', 'Wheat', 'Milk bucket', 'Creeper spawn egg', 'Smooth quartz block'].filter(named)) assert.equal(at(n), null, n);
  assert.deepEqual([at('Smooth stone'), at('Stripped oak wood'), at('Zombie head')], [{ id: 322, data: 0 }, { id: 313, data: 8 }, { id: 144, data: 1, kind: 2 }]);
  // What was a block with a picture in the item window is only left out here when that is said.
  const lost = all.filter(x => !x.brew && !x.mob && !x.spawns && L.block(x.id, x.damage) && !L.placed(x)).map(x => x.id.slice(10) + ':' + x.damage);
  assert.deepEqual(lost.sort(), ['quartz_block:3', 'wheat:0']);
});
