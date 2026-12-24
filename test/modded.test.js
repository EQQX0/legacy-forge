const test = require('node:test'), assert = require('node:assert');
require('./helpers');
for (const f of ['../src/gamerules', '../data/catalog', '../data/textures', '../data/blocktex', '../src/variants', '../src/mesh', '../src/items', '../ui/blocks', '../src/itemlist', '../src/generators', '../src/modded', '../src/villagerkits']) require(f + '.js');
const P = PSE.players, K = PSE.villagerkits;
const kit = (id = 'Modded') => K.list().find(k => k.id === id);
const reread = i => P.itemFromTag(P.itemToTag(i));
// The sections by name, as they come out of a save.
const sections = () => ({ ...Object.fromEntries(reread(K.chest(kit())).inside.map(c => [c.name, c])), Generators: reread(K.chest(kit('Generators'))) });
test('the Modded loadout is one chest with a named shulker box for each section, and the generators are apart', () => {
  const all = reread(K.chest(kit())).inside;
  assert.deepEqual(all.map(c => [c.slot, c.id, c.name, c.inside.length]), [
    [0, 'minecraft:red_shulker_box', 'Gear', 25], [1, 'minecraft:purple_shulker_box', 'Potions and arrows', 15], [2, 'minecraft:yellow_shulker_box', 'Items with powers', 14],
    [3, 'minecraft:orange_shulker_box', 'Command blocks', 11], [4, 'minecraft:black_shulker_box', 'Spawners', 18]]);
  assert.equal(sections().Generators.inside.length, 22);
  for (const c of [...all, sections().Generators]) assert.deepEqual(c.inside.map(i => i.slot), [...c.inside.keys()], c.name + ': one item in each slot, in order');
});
test('the gear is as strong as the game takes and does not break', () => {
  const { inside } = sections().Gear, by = n => inside.filter(i => i.id === 'minecraft:' + n);
  assert.deepEqual(by('diamond_sword').slice(0, 3).map(s => s.ench.map(e => [e.id, e.lvl])), [[[16, 255]], [[19, 255]], [[20, 255]]]);
  assert.equal(by('diamond_sword')[3].ench.length, 5, 'the ultimate sword');
  assert.ok(inside.every(i => i.unbreakable || i.id === 'minecraft:spectral_arrow'));
  assert.deepEqual(by('bow')[0].ench, [{ id: 48, lvl: 255 }]);
  assert.ok(by('bow')[1].ench.some(e => e.id === 51), 'infinity on the ultimate bow');
  for (const a of ['helmet', 'chestplate', 'leggings', 'boots']) assert.deepEqual(by('diamond_' + a)[0].ench[0], { id: 0, lvl: 255 }, a);
});
test('the potions have their effects', () => {
  const [speed, strength, every, ...pranks] = sections()['Potions and arrows'].inside;
  assert.deepEqual([speed.count, speed.potion], [64, [{ id: 1, amp: 1, ticks: 36000 }]]);
  assert.deepEqual([strength.potion[0].id, strength.potion[0].amp], [5, 254]);
  assert.equal(every.potion.length, 10);
  assert.ok(every.potion.every(f => f.amp <= 254 && f.ticks > 0));
  assert.deepEqual(pranks.slice(0, 8).map(i => i.potion.map(f => f.id)), [[9, 15], [9, 15], [25], [25], [7], [25], [9, 15], [20]]);
  assert.deepEqual(pranks.slice(4, 8).map(i => [i.id, i.count]), Array(4).fill(['minecraft:tipped_arrow', 64]));
});
test('every item with powers has some, inside what the game takes', () => {
  const { inside } = sections()['Items with powers'];
  assert.deepEqual(inside[0].attrs.map(a => [a.attr, a.amount, a.op]), [['generic.maxHealth', 40, 0], ['generic.movementSpeed', .5, 1], ['generic.attackDamage', 10, 0]]);
  for (const i of inside) { assert.ok(i.attrs.length, i.name); for (const a of i.attrs) { const [lo, hi] = PSE.limits.amounts[a.attr]; assert.ok(a.amount >= lo && a.amount <= hi, `${i.name} ${a.attr}`); } }
});
// What the game's own menu leaves out and nobody can make, mine or trade for.
const ONLY_MODDED = /:(command_block|repeating_command_block|chain_command_block|structure_block|barrier|command_block_minecart|water|lava|bedrock|end_portal_frame)$/;
test('nothing in it but the spectral arrows can be had in the normal game', () => {
  for (const c of Object.values(sections())) for (const i of c.inside) {
    assert.ok(i.unbreakable || i.attrs.length || i.potion.length || i.gen || i.spawns || i.mob === 'minecraft:villager_golem' || i.id === 'minecraft:spectral_arrow' || ONLY_MODDED.test(i.id), `${c.name}: ${i.name || i.id}`);
  }
});
test('there are blocks of water and lava, 64 of each', () => {
  const { inside } = sections()['Command blocks'];
  for (const id of ['water', 'lava']) assert.equal(inside.find(i => i.id === 'minecraft:' + id)?.count, 64, id);
});
test('every item but a spawner of a mob says what it does, in lines that fit on the screen', () => {
  for (const c of Object.values(sections())) for (const i of c.inside) {
    assert.ok(i.lore.length || i.spawns, `${c.name}: ${i.name || i.id}`);
    assert.ok(i.lore.every(l => l.length <= 40), i.lore.join());
  }
});
test('no chest is heavier than 20 KB, so it does not slow the game down as one of 32 KB did', () => {
  for (const id of ['Modded', 'Generators']) {
    const size = PSE.nbt.write('', P.itemToTag(K.chest(kit(id))).v.tag).length;
    assert.ok(size < 20000, `${id}: ${size}`);
  }
});
test('every spawner makes a mob the PS4 has, each once', () => {
  const mobs = sections().Spawners.inside.map(i => i.spawns);
  assert.ok(mobs.every(m => PSE.catalog.mobs.includes(m)), mobs.filter(m => !PSE.catalog.mobs.includes(m)).join());
  assert.equal(new Set(mobs).size, mobs.length);
  for (const m of ['ender_dragon', 'wither', 'giant', 'villager_golem']) assert.ok(mobs.includes('minecraft:' + m), m);
});
// What a generator gives, how often and from how near.
const gives = i => [i.name, i.gen.items.map(x => [x.id, x.count, x.damage]), i.gen.perSecond, i.gen.range];
test('the generators work as the ready ones of the Generators page', () => {
  const { inside } = sections().Generators, want = PSE.generators.READY.filter(s => !/:(bread|leather)$/.test(s.items[0].id));
  assert.deepEqual(inside.map(i => i.gen.items[0].id), want.map(s => s.items[0].id));
  assert.equal(inside[6].name, 'Generator: lapis lazuli');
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
    assert.ok(K.save('Generators', { name: 'Mine', items: reread(K.chest(kit('Generators'))).inside }));
    const gen = sections().Generators.inside;
    assert.deepEqual(gen.map(gives), before);
    assert.deepEqual(P.itemToTag(gen[0]).v.tag.v.BlockEntityTag, PSE.generators.held(PSE.generators.READY[0], 0).v.tag.v.BlockEntityTag);
  } finally { delete globalThis.localStorage; }
});
test('a generator given another mob is a plain spawner of that mob', () => {
  const [it] = sections().Generators.inside, { raw, ...bare } = it;
  for (const i of [it, bare]) { const back = reread({ ...i, spawns: 'minecraft:pig' }); assert.deepEqual([back.spawns, back.gen], ['minecraft:pig', undefined]); }
});
