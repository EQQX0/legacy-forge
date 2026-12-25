const test = require('node:test'), assert = require('node:assert'), h = require('./helpers');
require('../src/inflate.js'); require('../src/gamerules.js');
const load = () => { if (!PSE.tickets) require('../src/tickets.js'); return PSE.tickets; };
const it = (slot, id, more = {}) => ({ slot, id: 'minecraft:' + id, count: 1, damage: 0, name: '', lore: [], ench: [], unbreakable: false, potion: [], attrs: [], inside: [], ...more });
const SWORD = it(0, 'diamond_sword', { ench: [{ id: 16, lvl: 5 }] }), GLASS = it(1, 'glass', { name: '§bGlass', ench: [{ id: 71, lvl: 1 }], attrs: [{ attr: 'generic.maxHealth', amount: 20, op: 0, slot: '' }] }), STICK = it(2, 'stick', { name: 'Stick' });
const SPAWN = [7, 64, 1], G = () => PSE.gamerules, E = () => PSE.entities;
const start = async () => { const s = await PSE.save.open(h.raw), before = E().list(E().read(s.archive.get('entities.dat'))).length; return { s, a: s.archive, before }; };
const people = a => E().list(E().read(a.get('entities.dat'))).filter(e => e.id === 'minecraft:villager' && e.ref.v.NoAI?.v && e.ref.v.Invulnerable?.v);
const give = (s, list, on = true) => { let r; s.edit('loot', a => { r = load().write(a, list, SPAWN, { on, name: 'Kit' }); }); return r; };
const seen = list => list.map(i => [i.id, i.name, i.ench.map(e => [e.id, e.lvl]), i.attrs.map(x => [x.attr, x.amount])]);

test('what the rules cannot hold is sold by a villager at spawn for a ticket every new player starts with', async () => {
  const { s, a, before } = await start(), r = give(s, [SWORD, GLASS, STICK]);
  assert.deepEqual([r.boxed.map(i => i.id), r.skipped, r.plain], [['minecraft:glass', 'minecraft:stick'], [], []]);
  assert.deepEqual(G().items(a.get(G().FILE)).map(i => [i.id, i.count]), [['minecraft:diamond_sword', 1], ['minecraft:barrier', 1]]);
  const [v, ...more] = people(a), { trades } = E().villager(v.ref);
  assert.equal(more.length, 0); assert.equal(trades.length, 1);
  assert.deepEqual([trades[0].buy.id, trades[0].buy.count, trades[0].sell.id, trades[0].sell.name], ['minecraft:barrier', 1, 'minecraft:red_shulker_box', 'Kit']);
  assert.deepEqual(seen(trades[0].sell.inside), seen([GLASS, STICK]));
  assert.ok(Math.hypot(v.pos[0] - 7.5, v.pos[2] - 1.5) < 6);
  assert.equal(E().list(E().read(a.get('entities.dat'))).length, before + 1);
});
test('the whole loot is read back out of the save, without the ticket', async () => {
  const { s, a } = await start(); give(s, [SWORD, GLASS, STICK]);
  const again = G().grid(await PSE.archive.open(await a.pack())).get();
  assert.deepEqual(seen(again), seen([SWORD, GLASS, STICK]));
  assert.equal(new Set(again.map(i => i.slot)).size, 3);
});
test('changing the loot keeps one villager where it stands, and taking the special items out takes it away again', async () => {
  const { s, a, before } = await start(); give(s, [GLASS]);
  s.edit('move', x => { const c = E().read(x.get('entities.dat')), v = E().list(c).find(e => e.id === 'minecraft:villager' && e.ref.v.NoAI?.v); E().move(c, v.ref, [30.5, 70, 8.5]); x.set('entities.dat', E().write(c)); });
  give(s, [GLASS, STICK]);
  assert.deepEqual(people(a).map(v => v.pos), [[30.5, 70, 8.5]]);
  give(s, [SWORD]);
  assert.equal(people(a).length, 0); assert.equal(E().list(E().read(a.get('entities.dat'))).length, before);
  assert.deepEqual(G().items(a.get(G().FILE)).map(i => i.id), ['minecraft:diamond_sword']);
  give(s, []); assert.ok(!a.has(G().FILE));
});
test('undo brings back the exact bytes', async () => {
  const { s, a } = await start(), was = a.get('entities.dat').slice(); give(s, [GLASS]); s.undo();
  assert.ok(h.same(a.get('entities.dat'), was)); assert.ok(!a.has(G().FILE)); assert.deepEqual(G().grid(a).get(), []);
});
test('one item is sold as it is, and more than a box holds goes into two for two tickets', async () => {
  const { s, a } = await start(); give(s, [GLASS]);
  assert.equal(E().villager(people(a)[0].ref).trades[0].sell.id, 'minecraft:glass');
  give(s, Array.from({ length: 30 }, (_, i) => ({ ...STICK, slot: i })));
  assert.deepEqual(E().villager(people(a)[0].ref).trades.map(t => t.sell.inside.length), [27, 3]);
  assert.equal(G().items(a.get(G().FILE)).find(i => i.id === 'minecraft:barrier').count, 2);
});
test('with every place full, one item makes room for the ticket and none is lost', async () => {
  const { s, a } = await start(), full = Array.from({ length: 36 }, (_, i) => it(i, 'bread', { count: 5 })); full.push({ ...GLASS, slot: 103 }); give(s, full);
  const list = G().grid(a).get(); assert.equal(list.length, 37); assert.equal(list.filter(i => i.id === 'minecraft:bread').length, 36);
});
test('a shulker box in the loot goes into a chest, as the game lets no shulker box into another one', async () => {
  const { s, a } = await start(); give(s, [it(0, 'red_shulker_box', { name: 'A', inside: [it(0, 'stone')] }), STICK]);
  assert.equal(E().villager(people(a)[0].ref).trades[0].sell.id, 'minecraft:chest');
});
test('an enchantment the game leaves out of an item counts as something new players would miss', () => {
  const fits = (id, e) => G().whole(it(0, id, { ench: [{ id: e, lvl: 1 }] }));
  assert.deepEqual([fits('diamond_sword', 16), fits('golden_pickaxe', 32), fits('bow', 48), fits('diamond_boots', 2), fits('fishing_rod', 61), fits('elytra', 34)], Array(6).fill(true));
  assert.deepEqual([fits('stained_glass', 71), fits('yellow_flower', 71), fits('stick', 16), fits('bow', 16), fits('diamond_boots', 5)], Array(5).fill(false));
  assert.deepEqual(G().write([it(0, 'glass', { ench: [{ id: 71, lvl: 1 }] })], SPAWN).plain, ['minecraft:glass']);
});
test('without the villager it is as before', async () => {
  const { s, a } = await start(), r = give(s, [SWORD, GLASS], false);
  assert.deepEqual([r.plain, r.boxed, people(a).length], [['minecraft:glass'], [], 0]);
});
test('the villager stands on solid ground near spawn, not in a wall or in water', () => {
  const at = (x, y, z) => ({ id: y < 60 ? 1 : x > 7 && y < 70 ? 1 : z > 1 && y === 60 ? 9 : 0, data: 0 }), [x, y, z] = load().spot({ get: (d, ...p) => at(...p) }, [7, 64, 1]).map(Math.floor);
  assert.ok(x <= 7 && z <= 1 && y === 60, [x, y, z].join());
});
test('a new spawn takes the villager along', async () => {
  const { s, a } = await start(); give(s, [GLASS]);
  s.edit('spawn', x => load().move(x, [100, 64, 50]));
  const [v] = people(a); assert.ok(Math.hypot(v.pos[0] - 100, v.pos[2] - 50) < 6);
  assert.deepEqual(G().read(a.get(G().FILE))[0].rules[0].params.spawnX, '100');
});
test('bringing another world into the save keeps the villager, at the new spawn', async () => {
  const { s, a } = await start(); give(s, [GLASS, STICK]);
  s.edit('into', x => { const put = load().hold(x); x.set('entities.dat', new Uint8Array(4)); put([50, 80, 60]); });
  const [v] = people(a); assert.deepEqual([v.pos, v.name], [[52.5, 80, 60.5], 'Kit']);
  assert.deepEqual(seen(E().villager(v.ref).trades[0].sell.inside), seen([GLASS, STICK]));
});
