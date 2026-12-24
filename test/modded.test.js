const test = require('node:test'), assert = require('node:assert');
require('./helpers');
for (const f of ['../src/gamerules', '../data/catalog', '../data/textures', '../data/blocktex', '../src/variants', '../src/mesh', '../src/items', '../ui/blocks', '../src/itemlist', '../src/generators', '../src/modded', '../src/villagerkits']) require(f + '.js');
const P = PSE.players, K = PSE.villagerkits;
const kit = () => K.list().find(k => k.id === 'Modded');
const reread = i => P.itemFromTag(P.itemToTag(i));
// The sections by name, as they come out of a save.
const sections = () => Object.fromEntries(reread(K.chest(kit())).inside.map(c => [c.name, c]));
test('the Modded loadout is one chest with a named chest for each section', () => {
  const all = reread(K.chest(kit())).inside;
  assert.deepEqual(all.map(c => [c.slot, c.id, c.name, c.inside.length]), [
    [0, 'minecraft:chest', 'Gear', 21], [1, 'minecraft:chest', 'Potions', 7], [2, 'minecraft:chest', 'Items with powers', 12],
    [3, 'minecraft:chest', 'Command blocks', 19], [4, 'minecraft:chest', 'Generators', 24]]);
  for (const c of all) assert.deepEqual(c.inside.map(i => i.slot), [...c.inside.keys()], c.name + ': one item in each slot, in order');
});
test('the gear is as strong as the game takes and does not break', () => {
  const { inside } = sections().Gear, by = n => inside.filter(i => i.id === 'minecraft:' + n);
  assert.deepEqual(by('diamond_sword').slice(0, 3).map(s => s.ench.map(e => [e.id, e.lvl])), [[[16, 5], [34, 3]], [[16, 255]], [[19, 255]]]);
  assert.equal(by('diamond_sword')[3].ench.length, 5, 'the ultimate sword');
  assert.ok(inside.filter(i => i.ench.length).every(i => i.unbreakable));
  assert.deepEqual(by('bow')[0].ench, [{ id: 48, lvl: 255 }]);
  assert.ok(by('bow')[1].ench.some(e => e.id === 51), 'infinity on the ultimate bow');
  for (const a of ['helmet', 'chestplate', 'leggings', 'boots']) assert.deepEqual(by('diamond_' + a)[0].ench[0], { id: 0, lvl: 255 }, a);
  assert.deepEqual([by('golden_apple')[0].damage, by('golden_apple')[0].count], [1, 64], 'enchanted golden apples');
});
test('the potions have their effects', () => {
  const [speed, strength, every, ...pranks] = sections().Potions.inside;
  assert.deepEqual([speed.count, speed.potion], [64, [{ id: 1, amp: 1, ticks: 36000 }]]);
  assert.deepEqual([strength.potion[0].id, strength.potion[0].amp], [5, 254]);
  assert.equal(every.potion.length, 10);
  assert.ok(every.potion.every(f => f.amp <= 254 && f.ticks > 0));
  assert.deepEqual(pranks.map(i => i.potion.map(f => f.id)), [[9, 15], [9, 15], [25], [25]]);
});
test('every item with powers has some, inside what the game takes', () => {
  const { inside } = sections()['Items with powers'];
  assert.deepEqual(inside[0].attrs.map(a => [a.attr, a.amount, a.op]), [['generic.maxHealth', 40, 0], ['generic.movementSpeed', .5, 1], ['generic.attackDamage', 10, 0]]);
  for (const i of inside) { assert.ok(i.attrs.length, i.name); for (const a of i.attrs) { const [lo, hi] = PSE.limits.amounts[a.attr]; assert.ok(a.amount >= lo && a.amount <= hi, `${i.name} ${a.attr}`); } }
});
test('the command blocks section has everything in the command block tab', () => {
  const key = i => [i.id, i.damage, i.mob || '', i.spawns || ''].join(' ');
  assert.deepEqual(sections()['Command blocks'].inside.map(key).sort(), PSE.itemList.all().filter(x => x.tab === PSE.itemList.OTHER).map(key).sort());
});
// What a generator gives, how often and from how near.
const gives = i => [i.name, i.gen.items.map(x => [x.id, x.count, x.damage]), i.gen.perSecond, i.gen.range];
test('the generators work as the ready ones of the Generators page', () => {
  const { inside } = sections().Generators, want = PSE.generators.READY;
  assert.deepEqual(inside.map(i => i.gen.items[0].id), want.map(s => s.items[0].id));
  inside.forEach((it, k) => {
    const be = P.itemToTag(it).v.tag.v.BlockEntityTag, held = PSE.generators.held(want[k], 0).v.tag.v.BlockEntityTag;
    assert.deepEqual(be, held);
    assert.deepEqual([be.v.SpawnData.v.NoAI.v, be.v.SpawnData.v.HandDropChances.v[0].v], [1, 2]);
  });
});
test('generators still work after the kit is changed and kept in the browser', () => {
  const mem = {}, before = sections().Generators.inside.map(gives);
  globalThis.localStorage = { getItem: k => mem[k] ?? null, setItem: (k, v) => { mem[k] = v; } };
  try {
    assert.ok(K.save('Modded', { name: 'Mine', items: reread(K.chest(kit())).inside }));
    const gen = sections().Generators.inside;
    assert.deepEqual(gen.map(gives), before);
    assert.deepEqual(P.itemToTag(gen[0]).v.tag.v.BlockEntityTag, PSE.generators.held(PSE.generators.READY[0], 0).v.tag.v.BlockEntityTag);
  } finally { delete globalThis.localStorage; }
});
test('a generator given another mob is a plain spawner of that mob', () => {
  const [it] = sections().Generators.inside, { raw, ...bare } = it;
  for (const i of [it, bare]) { const back = reread({ ...i, spawns: 'minecraft:pig' }); assert.deepEqual([back.spawns, back.gen], ['minecraft:pig', undefined]); }
});
