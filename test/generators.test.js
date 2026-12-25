const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), path = require('path');
require('../src/nbt.js'); require('../src/players.js'); require('../src/terrain.js'); require('../src/generators.js');
const G = globalThis.PSE.generators, T = globalThis.PSE.terrain, N = globalThis.PSE.nbt, dir = path.join(__dirname, 'fixtures', 'regions');
const files = () => fs.readdirSync(dir).map(name => ({ name, bytes: new Uint8Array(fs.readFileSync(path.join(dir, name))) }));
const diamonds = (n = 1) => ({ id: 'minecraft:diamond', count: n, damage: 0 });

test('a generator is a spawner of villagers that hold the item, cannot move or be heard, and die at once', () => {
  const f = G.fields({ ...G.DEFAULTS(), items: [diamonds(3)] }, [4, 14, 9]), c = f.SpawnData.v;
  assert.equal(f.EntityId.v, 'minecraft:villager');
  assert.deepEqual([c.id.v, c.NoAI.v, c.Silent.v, c.Age], ['minecraft:villager', 1, 1, undefined]);
  const hand = c.HandItems.v[0].v;
  assert.deepEqual([hand.id.v, hand.Count.v, hand.Damage.v], ['minecraft:diamond', 3, 0]);
  assert.ok(c.HandDropChances.v[0].v > 1);
  assert.equal(c.ActiveEffects.v[0].v.Id.v, 7);
  assert.equal(c.DeathTime.v, 19);
  assert.equal(c.Pos, undefined);
  assert.equal(f.SpawnRange.v, 0);
});
test('drops per second become game ticks, and the player distance is the spawner range', () => {
  for (const [perSecond, t] of [[1, 20], [2, 10], [0.5, 40], [0.1, 200], [20, 1]]) assert.equal(G.fields({ ...G.DEFAULTS(), perSecond }, [0, 14, 0]).MinSpawnDelay.v, t);
  const f = G.fields({ ...G.DEFAULTS(), perSecond: 4, range: 12 }, [0, 14, 0]);
  assert.deepEqual([f.MinSpawnDelay.v, f.MaxSpawnDelay.v, f.RequiredPlayerRange.v, f.Delay.v], [5, 5, 12, 5]);
});
test('a drop spot away from the spawner is written as the chicken\'s own position', () => {
  const p = G.fields({ ...G.DEFAULTS(), drop: [2, 3, -1] }, [10, 14, 20]).SpawnData.v.Pos.v.map(n => n.v);
  assert.deepEqual(p, [12.5, 17, 19.5]);
});
test('numbers outside what the game accepts are brought inside', () => {
  const s = G.clean({ items: [diamonds(500)], perSecond: 99, range: 0, drop: [50, -50, 50] });
  assert.deepEqual([s.items[0].count, s.perSecond, s.range, s.drop], [64, 20, 1, [8, -8, 8]]);
  assert.deepEqual(G.clean({ perSecond: 'x', range: NaN }).range, G.DEFAULTS().range);
});
test('a generator reads back to the settings that made it, and other spawners are not generators', () => {
  const s = { items: [diamonds(5)], perSecond: 2, range: 20, drop: [-3, 2, 4] }, pos = [7, 14, 11];
  const back = G.read(G.fields(s, pos), pos);
  assert.deepEqual([back.items[0].id, back.items[0].count, back.perSecond, back.range, back.drop], ['minecraft:diamond', 5, 2, 20, [-3, 2, 4]]);
  const plain = { SpawnData: N.C({ id: N.Str('minecraft:villager') }), MinSpawnDelay: N.S(100) };
  assert.equal(G.read(plain, pos), null);
});
test('placing a generator keeps its settings through export and reopen, and placing again leaves one', async () => {
  const src = files(), w = await T.open(src), pos = [5, 14, 9];
  assert.equal(w.spawner(0, pos, G.fields({ ...G.DEFAULTS(), perSecond: 4 }, pos)), true);
  assert.equal(w.spawner(0, pos, G.fields({ ...G.DEFAULTS(), perSecond: 2, items: [diamonds(7)] }, pos)), true);
  const out = await w.export(), again = await T.open(src.map(f => out.find(o => o.name === f.name) || f));
  const here = again.spawners(0).filter(s => s.pos.join() === pos.join());
  assert.equal(here.length, 1);
  const s = G.read(here[0].tile, pos);
  assert.deepEqual([s.perSecond, s.items[0].count], [2, 7]);
});
test('a generator can be held as a spawner item that carries it without a drop spot', () => {
  const t = G.held({ ...G.DEFAULTS(), items: [diamonds(2)], perSecond: 2, range: 12, drop: [3, 4, 5] }, 7).v;
  assert.deepEqual([t.id.v, t.Count.v, t.Slot.v], ['minecraft:mob_spawner', 1, 7]);
  const block = t.tag.v.BlockEntityTag.v;
  assert.deepEqual([block.EntityId.v, block.RequiredPlayerRange.v, block.MinSpawnDelay.v, block.SpawnData.v.Pos], ['minecraft:villager', 12, 10, undefined]);
  assert.match(t.tag.v.display.v.Name.v, /Generator: 2 diamond/);
  assert.equal(G.read(block, [0, 0, 0]).items[0].count, 2);
});
test('one generator gives up to six different items, each with its own stack, in the hands and armor slots', () => {
  const items = [['iron_ingot', 15], ['gold_ingot', 3], ['diamond', 1], ['emerald', 64]].map(([n, c]) => ({ id: 'minecraft:' + n, count: c, damage: 0 }));
  const s = G.clean({ ...G.DEFAULTS(), items });
  assert.deepEqual(s.items.map(i => i.slot), [0, 1, 2, 3]);
  const d = G.fields(s, [0, 14, 0]).SpawnData.v, name = t => t.v.id?.v;
  assert.deepEqual(d.HandItems.v.map(name), ['minecraft:iron_ingot', 'minecraft:gold_ingot']);
  assert.deepEqual(d.ArmorItems.v.map(name), ['minecraft:diamond', 'minecraft:emerald', undefined, undefined]);
  assert.equal(d.HandItems.v[0].v.Count.v, 15);
  assert.deepEqual(d.ArmorDropChances.v.map(c => c.v > 1), [true, true, false, false]);
  assert.deepEqual(G.read(G.fields(s, [0, 14, 0]), [0, 14, 0]).items.map(i => [i.id, i.count, i.slot]), s.items.map(i => [i.id, i.count, i.slot]));
});
test('more than six items are cut to six, and two items asked for the same slot both get one', () => {
  const many = Array.from({ length: 9 }, (_, k) => ({ id: 'minecraft:stone', count: 1, damage: k }));
  assert.equal(G.clean({ items: many }).items.length, 6);
  const same = G.clean({ items: [{ ...diamonds(), slot: 0 }, { id: 'minecraft:coal', count: 1, damage: 0, slot: 0 }] });
  assert.deepEqual(same.items.map(i => i.slot), [0, 1]);
});
test('the ready-made generators give one item each and drop it on top of the spawner', () => {
  assert.ok(G.READY.length > 20);
  assert.equal(new Set(G.READY.map(g => g.items[0].id + ':' + g.items[0].damage)).size, G.READY.length);
  for (const g of G.READY) { assert.deepEqual(G.clean(g), g); assert.deepEqual([g.items.length, g.drop], [1, [0, 1, 0]]); }
});
test('the green block is where the item appears and the red ball is the spawner\'s own range', () => {
  const s = { ...G.DEFAULTS(), range: 12, drop: [2, 3, -1] }, r = G.reach(s, [10, 14, 20]), f = G.fields(s, [10, 14, 20]);
  assert.deepEqual(r.drop, f.SpawnData.v.Pos.v.map(n => Math.floor(n.v)));
  assert.deepEqual([r.center, r.range], [[10.5, 14.5, 20.5], f.RequiredPlayerRange.v]);
});

test('a moved generator keeps its settings, and one undo puts it back', async () => {
  const w = await T.open(files()), from = [5, 14, 7], to = [40, 60, 9], s = { ...G.DEFAULTS(), items: [diamonds(3)], drop: [1, 0, 2] };
  w.spawner(0, from, G.fields(s, from));
  const old = w.spawnerAt(0, ...from);
  assert.equal(w.moveSpawner(0, from, to, G.fields(s, to)), true);
  assert.deepEqual([w.get(0, ...from).id, w.spawnerAt(0, ...from), w.get(0, ...to).id], [0, null, 52]);
  assert.deepEqual(G.read(w.spawnerAt(0, ...to), to).drop, [1, 0, 2]);
  w.undo();
  assert.deepEqual([w.get(0, ...from).id, w.get(0, ...to).id, w.spawnerAt(0, ...to)], [52, 0, null]);
  assert.deepEqual(w.spawnerAt(0, ...from), old);
  // Not into another block, and then nothing at all changes.
  const n = w.edits();
  w.fill(0, to, to, 1, 0);
  assert.equal(w.moveSpawner(0, from, to, G.fields(s, to)), false);
  assert.deepEqual([w.get(0, ...from).id, w.edits()], [52, n + 1]);
});
