// Every spawn egg has two colors of its own.
const { test } = require('node:test');
const assert = require('node:assert');
globalThis.window = globalThis;
for (const f of ['../src/nbt', '../src/gamerules', '../data/catalog', '../data/textures', '../data/blocktex', '../src/variants', '../src/mesh', '../src/items', '../ui/blocks', '../src/itemlist', '../src/eggs', '../src/players']) require(f + '.js');
test('every egg to choose has its colors, and no two are alike', () => {
  const eggs = PSE.itemList.all().filter(i => i.mob);
  assert.equal(eggs.length, 57);
  assert.deepEqual(eggs.filter(i => !PSE.eggs.colors(i.mob)).map(i => i.mob), []);
  assert.equal(new Set(eggs.map(i => PSE.eggs.colors(i.mob).join())).size, 57);
});
test('the iron golem egg and the dragon spawner keep their mob in the save', () => {
  const pick = name => { const x = PSE.itemList.all().find(i => i.name === name); return PSE.players.itemFromTag(PSE.players.itemToTag({ ...x, count: 1, name: '' })); };
  const egg = pick('Iron golem spawn egg'), cage = pick('Ender dragon spawner');
  assert.equal(egg.mob, 'minecraft:villager_golem');
  assert.equal(cage.spawns, 'minecraft:ender_dragon');
  assert.equal(PSE.itemList.find(cage.id, 0, cage).name, 'Ender dragon spawner');
  assert.equal(PSE.itemList.find('minecraft:mob_spawner').name, PSE.itemList.all().find(i => i.id === 'minecraft:mob_spawner' && !i.spawns).name);
});
