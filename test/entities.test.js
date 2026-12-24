const test = require('node:test'), assert = require('node:assert');
const h = require('./helpers');
const load = async (n = 'entities.dat') => PSE.entities.read((await h.open()).get(n));
for (const n of ['entities.dat', 'DIM1/entities.dat', 'DIM-1entities.dat'])
  test(n + ' round-trips byte for byte', async () => {
    const b = (await h.open()).get(n);
    assert.ok(h.same(PSE.entities.write(PSE.entities.read(b)), b));
  });
test('an added mob is listed with its name and size', async () => {
  const c = await load(), before = PSE.entities.list(c).length;
  PSE.entities.add(c, { id: 'minecraft:slime', pos: [5.5, 20, 5.5], name: 'Big Boy', size: 12, health: 500 });
  const l = PSE.entities.list(PSE.entities.read(PSE.entities.write(c)));
  assert.equal(l.length, before + 1);
  const m = l.find(e => e.name === 'Big Boy');
  assert.deepEqual([m.id, m.health, m.pos], ['minecraft:slime', 500, [5.5, 20, 5.5]]);
});
test('remove drops exactly one', async () => {
  const c = await load(), l = PSE.entities.list(c);
  PSE.entities.remove(c, l[0].ref);
  assert.equal(PSE.entities.list(c).length, l.length - 1);
});
test('moving across a chunk border files the mob under the new chunk', async () => {
  const c = await load();
  const e = PSE.entities.add(c, { id: 'minecraft:pig', pos: [8, 20, 8], name: 'walker' });
  PSE.entities.move(c, e, [40, 20, -8]);
  const found = c.chunks.find(k => k.tag.v.Entities.v.some(x => x.v.CustomName?.v === 'walker'));
  assert.deepEqual([found.x, found.z], [2, -1]);
  assert.equal(PSE.entities.list(c).filter(x => x.name === 'walker').length, 1);
});
test('moving into a chunk with no record creates one', async () => {
  const c = await load(), n = c.chunks.length;
  const e = PSE.entities.add(c, { id: 'minecraft:pig', pos: [8, 20, 8] });
  PSE.entities.move(c, e, [16 * 99, 20, 16 * 99]);
  assert.ok(c.chunks.some(k => k.x === 99 && k.z === 99));
  assert.ok(c.chunks.length > n);
});
test('a villager gets its trades with unlimited uses', async () => {
  const c = await load();
  PSE.entities.add(c, { id: 'minecraft:villager', pos: [1, 20, 1], name: 'Shop',
    trades: [{ buy: { id: 'minecraft:dirt', count: 1 }, sell: { id: 'minecraft:diamond_sword', count: 1, ench: [{ id: 16, lvl: 255 }] } }] });
  const v = PSE.entities.list(c).find(e => e.name === 'Shop').raw.v;
  const r = v.Offers.v.Recipes.v[0].v;
  assert.equal(r.maxUses.v, 2147483647);
  assert.equal(r.buy.v.id.v, 'minecraft:dirt');
  assert.equal(r.sell.v.tag.v.ench.v[0].v.lvl.v, 255);
  assert.ok(!('Slot' in r.sell.v));
});
test('gear goes into ArmorItems as feet, legs, chest, head', async () => {
  const c = await load();
  PSE.entities.add(c, { id: 'minecraft:zombie', pos: [1, 20, 1], name: 'guard', gear: { head: { id: 'minecraft:glass', count: 1 } } });
  const v = PSE.entities.list(c).find(e => e.name === 'guard').raw.v;
  assert.equal(v.ArmorItems.v.length, 4);
  assert.equal(v.ArmorItems.v[3].v.id.v, 'minecraft:glass');
});
test('moving an item frame moves the block it hangs on too', async () => {
  const c = await load(), f = PSE.entities.list(c).find(e => e.id === 'minecraft:item_frame');
  const t = f.raw.v, before = [t.TileX.v, t.TileY.v, t.TileZ.v];
  PSE.entities.move(c, f.ref, [f.pos[0] + 5, f.pos[1] + 2, f.pos[2] - 3]);
  assert.deepEqual([t.TileX.v, t.TileY.v, t.TileZ.v], [before[0] + 5, before[1] + 2, before[2] - 3]);
});
test('entity options are read and written, and untouched ones are not added', () => {
  const N = PSE.nbt, E = PSE.entities, ref = N.C({ id: N.Str('minecraft:cow') });
  E.setOptions(ref, { name: 'Bessie', Invulnerable: true, NoAI: false, baby: true });
  assert.deepEqual(Object.keys(ref.v).sort(), ['Age', 'CustomName', 'CustomNameVisible', 'Invulnerable', 'id']);
  const o = E.options(ref);
  assert.deepEqual([o.name, o.Invulnerable, o.NoAI, o.baby], ['Bessie', true, false, true]);
  E.setOptions(ref, { name: '', baby: false });
  assert.deepEqual([E.options(ref).name, E.options(ref).baby], ['', false]);
});
test('a zombie becomes a baby through IsBaby, and health raises its maximum', () => {
  const N = PSE.nbt, E = PSE.entities, ref = N.C({ id: N.Str('minecraft:zombie') });
  E.setOptions(ref, { baby: true, health: 500 });
  assert.equal(ref.v.IsBaby.v, 1);
  assert.equal(ref.v.Health.v, 500);
  assert.equal(ref.v.Attributes.v[0].v.Base.v, 500);
});
test('a duplicate is a separate entity', () => {
  const E = PSE.entities, c = { chunks: [], tail: new Uint8Array() };
  E.add(c, { id: 'minecraft:pig', pos: [1, 2, 3] });
  E.duplicate(c, E.list(c)[0].ref);
  const l = E.list(c);
  assert.equal(l.length, 2);
  assert.notEqual(l[0].ref, l[1].ref);
  assert.deepEqual(l[1].pos, [2, 2, 3]);
});
const villagerWith = trades => { const c = { chunks: [], tail: new Uint8Array() }; return { c, ref: PSE.entities.add(c, { id: 'minecraft:villager', pos: [1, 2, 3], trades }) }; };
test('a villager\'s profession and trades are read, including a second price', () => {
  const { ref } = villagerWith([{ buy: { id: 'minecraft:emerald', count: 5 }, buy2: { id: 'minecraft:book', count: 1 }, sell: { id: 'minecraft:bow', count: 1 } }]);
  const v = PSE.entities.villager(ref);
  assert.equal(v.profession, 0);
  assert.deepEqual(v.trades.map(t => [t.buy.id, t.buy.count, t.buy2.id, t.sell.id]), [['minecraft:emerald', 5, 'minecraft:book', 'minecraft:bow']]);
});
test('a villager with no trades yet reads as an empty list', () => {
  const { ref } = villagerWith();
  assert.deepEqual(PSE.entities.villager(ref), { profession: 0, trades: [] });
});
test('new trades and a profession are written so they survive a save and reload', () => {
  const { c, ref } = villagerWith();
  PSE.entities.setVillager(ref, { profession: 3, trades: [{ buy: { id: 'minecraft:dirt', count: 1 }, sell: { id: 'minecraft:diamond', count: 64 } }] });
  const back = PSE.entities.list(PSE.entities.read(PSE.entities.write(c)))[0].ref, v = PSE.entities.villager(back);
  assert.equal(v.profession, 3);
  assert.deepEqual([v.trades[0].sell.id, v.trades[0].sell.count, v.trades[0].buy2], ['minecraft:diamond', 64, null]);
  assert.ok(back.v.CareerLevel.v >= 1);
});
test('editing a trade keeps fields the editor does not know about', () => {
  const N = PSE.nbt, { ref } = villagerWith([{ buy: { id: 'minecraft:dirt', count: 1 }, buy2: { id: 'minecraft:stone', count: 1 }, sell: { id: 'minecraft:bow', count: 1 } }]);
  ref.v.Offers.v.Recipes.v[0].v.priceMultiplier = N.F(0.5);
  const v = PSE.entities.villager(ref);
  v.trades[0].sell = { ...v.trades[0].sell, id: 'minecraft:arrow', count: 64 };
  v.trades[0].buy2 = null;
  PSE.entities.setVillager(ref, v);
  const r = ref.v.Offers.v.Recipes.v[0].v;
  assert.equal(r.priceMultiplier.v, 0.5);
  assert.equal(r.sell.v.id.v, 'minecraft:arrow');
  assert.ok(!r.buyB);
});
test('saved trades are restocked and never run out', () => {
  const { ref } = villagerWith([{ buy: { id: 'minecraft:dirt', count: 1 }, sell: { id: 'minecraft:bow', count: 1 } }]);
  const r = ref.v.Offers.v.Recipes.v[0].v;
  r.uses.v = 7; r.maxUses.v = 7;
  PSE.entities.setVillager(ref, PSE.entities.villager(ref));
  const n = ref.v.Offers.v.Recipes.v[0].v;
  assert.deepEqual([n.uses.v, n.maxUses.v], [0, 2147483647]);
});
test('gear on an existing mob is read and written, including the off hand', () => {
  const E = PSE.entities, c = { chunks: [], tail: new Uint8Array() };
  const ref = E.add(c, { id: 'minecraft:skeleton', pos: [1, 2, 3], gear: { head: { id: 'minecraft:gold_helmet', count: 1 } } });
  assert.equal(E.gear(ref).head.id, 'minecraft:gold_helmet');
  assert.equal(E.gear(ref).hand, null);
  E.setGear(ref, { feet: { id: 'minecraft:diamond_boots', count: 1 }, offhand: { id: 'minecraft:shield', count: 1 } });
  const g = E.gear(E.list(E.read(E.write(c)))[0].ref);
  assert.deepEqual([g.head, g.feet.id, g.offhand.id], [null, 'minecraft:diamond_boots', 'minecraft:shield']);
});
test('a mob can be added as a baby', () => {
  const E = PSE.entities, c = { chunks: [], tail: new Uint8Array() };
  assert.equal(E.add(c, { id: 'minecraft:husk', pos: [1, 2, 3], baby: true }).v.IsBaby.v, 1);
  assert.ok(E.add(c, { id: 'minecraft:cow', pos: [1, 2, 3], baby: true }).v.Age.v < 0);
});
test('a zombie horse is made a baby through Age, unlike a zombie', () => {
  const N = PSE.nbt, E = PSE.entities, ref = N.C({ id: N.Str('minecraft:zombie_horse') });
  E.setOptions(ref, { baby: true });
  assert.ok(ref.v.Age.v < 0 && !ref.v.IsBaby);
});
test('only mobs with a baby form say they can be babies', () => {
  const E = PSE.entities;
  assert.deepEqual(['zombie', 'pig', 'villager', 'giant', 'creeper', 'villager_golem'].map(x => E.canBaby('minecraft:' + x)), [true, true, true, false, false, false]);
});
test('the giant zombie is in the mob list', () => {
  require('../data/catalog.js');
  assert.ok(PSE.catalog.mobs.includes('minecraft:giant'));
});
test('a hologram is an area effect cloud with no size and no particle, its name always showing', () => {
  const E = PSE.entities, c = { chunks: [] };
  const v = E.add(c, { id: 'minecraft:armor_stand', pos: [1, 70, 2], name: 'Shop', hologram: true }).v;
  assert.equal(v.id.v, 'minecraft:area_effect_cloud');
  assert.equal(v.CustomName.v, 'Shop');
  for (const k of ['CustomNameVisible', 'NoGravity', 'Invulnerable']) assert.equal(v[k].v, 1, k);
  assert.deepEqual([v.Radius.v, v.RadiusPerTick.v, v.Particle.v], [0, 0, ''], 'no size, no growth, no particle');
  assert.ok(v.Duration.v >= 2000000000 && v.Age.v === 0 && v.WaitTime.v === 0, 'lives for years');
  assert.equal(v.ActiveEffects, undefined);
});
test('always show name can be turned off and on for a named mob', () => {
  const E = PSE.entities, c = { chunks: [] }, ref = E.add(c, { id: 'minecraft:pig', pos: [1, 70, 2], name: 'Bob' });
  assert.equal(E.options(ref).CustomNameVisible, true);
  E.setOptions(ref, { CustomNameVisible: false });
  assert.equal(E.options(ref).CustomNameVisible, false);
  assert.equal(ref.v.CustomName.v, 'Bob');
  E.setOptions(ref, { CustomNameVisible: true });
  assert.equal(E.options(ref).CustomNameVisible, true);
});

test('every mob in the catalog has a head icon for the map', () => {
  globalThis.PSE ||= {};
  require('../data/textures.js'); require('../data/catalog.js');
  const alias = { giant: 'mob/zombie', ender_crystal: 'end_crystal' };
  const missing = PSE.catalog.mobs.map(id => id.replace('minecraft:', '')).filter(s => !PSE.textures.icons[alias[s] || 'mob/' + s] && !PSE.textures.icons[s]);
  assert.deepEqual(missing, []);
});

test('the Invisible option reads and writes', () => {
  const ref = { v: { id: { v: 'minecraft:zombie' } } };
  assert.equal(PSE.entities.options(ref).Invisible, false);
  PSE.entities.setOptions(ref, { Invisible: true });
  assert.equal(ref.v.Invisible.v, 1); assert.equal(PSE.entities.options(ref).Invisible, true);
  PSE.entities.setOptions(ref, { Invisible: false });
  assert.equal(PSE.entities.options(ref).Invisible, false);
});
test('the Small option reads and writes for an armor stand', () => {
  const E = PSE.entities, ref = E.add({ chunks: [] }, { id: 'minecraft:armor_stand', pos: [1, 70, 2] });
  assert.equal(E.options(ref).Small, false);
  E.setOptions(ref, { Small: true });
  assert.equal(ref.v.Small.v, 1); assert.equal(E.options(ref).Small, true);
  E.setOptions(ref, { Small: false });
  assert.equal(E.options(ref).Small, false);
});

// Every checkbox in the mob options: it reads off, turns on, writes the tag, and turns off again.
for (const [flag, id] of [['Invulnerable', 'minecraft:pig'], ['NoAI', 'minecraft:pig'], ['Silent', 'minecraft:villager'], ['NoGravity', 'minecraft:chicken'],
  ['CustomNameVisible', 'minecraft:cow'], ['Invisible', 'minecraft:pig'], ['Invisible', 'minecraft:armor_stand'], ['Small', 'minecraft:armor_stand']])
  test(`the ${flag} checkbox reads and writes on ${id.slice(10)}`, () => {
    const E = PSE.entities, ref = E.add({ chunks: [] }, { id, pos: [1, 70, 2] });
    assert.equal(E.options(ref)[flag], false);
    E.setOptions(ref, { [flag]: true });
    assert.equal(ref.v[flag].v, 1);
    assert.equal(E.options(ref)[flag], true);
    const back = E.read(E.write({ chunks: [{ x: 0, z: 0, name: '', tag: PSE.nbt.C({ Entities: PSE.nbt.List(10, [ref]) }) }], tail: new Uint8Array(0) }));
    assert.equal(E.options(back.chunks[0].tag.v.Entities.v[0])[flag], true, 'survives a save');
    E.setOptions(ref, { [flag]: false });
    assert.equal(E.options(ref)[flag], false);
  });
for (const id of ['minecraft:pig', 'minecraft:zombie', 'minecraft:villager', 'minecraft:horse', 'minecraft:wolf']) {
  test(`the Baby checkbox reads and writes on ${id.slice(10)}`, () => {
    const E = PSE.entities, ref = E.add({ chunks: [] }, { id, pos: [1, 70, 2] });
    assert.ok(E.canBaby(id));
    assert.equal(E.options(ref).baby, false);
    E.setOptions(ref, { baby: true });
    assert.equal(E.options(ref).baby, true);
    E.setOptions(ref, { baby: false });
    assert.equal(E.options(ref).baby, false);
  });
}
test('every checkbox the entity code knows has a box on the map page', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'ui', 'map.js'), 'utf8');
  for (const k of ['Invulnerable', 'NoAI', 'Silent', 'NoGravity', 'CustomNameVisible', 'Invisible', 'Small', 'baby']) assert.ok(src.includes(`['${k}', UI.t(`), k);
});
test('a hologram is added, changed and taken away, and nothing else in the save moves', async () => {
  const c = await load(), E = PSE.entities, all = () => E.list(c).length, n = all(), had = E.holograms(c).length;
  const a = { pos: [5.5, 20, 5.5], name: '§6Shop' }, b = { pos: [40.5, 21.5, 5.5], name: '§bClosed' }, mine = () => E.holograms(E.read(E.write(c))).filter(x => /Shop|Closed/.test(x.name)).map(({ pos, name }) => ({ pos, name }));
  E.setHologram(c, null, a);
  assert.deepEqual([mine(), all()], [[a], n + 1]);
  const [cloud] = E.holograms(c).filter(x => x.name === a.name);
  E.setHologram(c, a, b);
  assert.deepEqual([mine(), all()], [[b], n + 1]);
  assert.equal(cloud.ref.v.Duration.v, 2000000000);
  assert.throws(() => E.setHologram(c, a, null), /no longer/);
  E.setHologram(c, b, null);
  assert.deepEqual([mine(), all(), E.holograms(c).length], [[], n, had]);
});
test('health comes with the most a mob can have: saved, normal for its kind, or unknown', async () => {
  const c = await load(), E = PSE.entities, N = PSE.nbt, put = (id, health, extra = {}) => { const r = E.add(c, { id: 'minecraft:' + id, pos: [5.5, 20, 5.5], ...(health && { health }), ...extra }); return r; };
  const hp = r => { const o = E.options(r); return [o.health, o.maxHealth, o.alive]; };
  assert.deepEqual(hp(put('villager')), [null, 20, true]);
  const v = put('villager', 40);
  assert.deepEqual(hp(v), [40, 40, true]);
  v.v.Health = N.F(20);
  assert.deepEqual(hp(v), [20, 40, true]);
  const hurt = put('zombie'); hurt.v.Health = N.F(10);
  assert.deepEqual(hp(hurt), [10, 20, true]);
  hurt.v.Health = N.F(50);
  assert.deepEqual(hp(hurt), [50, null, true]);
  assert.deepEqual([hp(put('slime', null, { size: 3 })), hp(put('horse')), hp(put('item_frame'))], [[null, 16, true], [null, null, true], [null, null, false]]);
  // Every mob that can be added has a number, apart from those that get their own.
  require('../data/catalog');
  assert.deepEqual(PSE.catalog.mobs.filter(m => E.normalHealth(m, 1) == null).map(m => m.slice(10)), ['donkey', 'horse', 'llama', 'mule', 'ender_crystal']);
});
test('the text above something goes along when it is moved, also to another world, with its color', () => {
  const E = PSE.entities, empty = new Uint8Array(4), c = E.read(empty);
  for (const [name, x] of [['§aHome', 5.5], ['§fStays', 9.5]]) E.setHologram(c, null, { pos: [x, 71, 5.5], name });
  const files = new Map([['entities.dat', E.write(c)], ['DIM-1entities.dat', empty]]), a = { get: n => files.get(n), has: n => files.has(n), set: (n, b) => files.set(n, b) };
  const text = n => E.holograms(E.read(a.get(n))).map(h => [h.name, ...h.pos]);
  assert.equal(E.moveHolograms(a, 'entities.dat', 'entities.dat', [[[5.5, 71, 5.5], [300.5, 80, -40.5]]]), 1);
  assert.deepEqual(text('entities.dat').sort(), [['§aHome', 300.5, 80, -40.5], ['§fStays', 9.5, 71, 5.5]]);
  E.moveHolograms(a, 'entities.dat', 'DIM-1entities.dat', [[[300.5, 80, -40.5], [1.5, 60, 2.5]]]);
  assert.deepEqual([text('entities.dat'), text('DIM-1entities.dat')], [[['§fStays', 9.5, 71, 5.5]], [['§aHome', 1.5, 60, 2.5]]]);
  assert.equal(E.moveHolograms(a, 'entities.dat', 'entities.dat', [[[1, 1, 1], [2, 2, 2]]]), 0);
});
