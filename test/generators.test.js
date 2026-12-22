const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), path = require('path');
require('../src/nbt.js'); require('../src/players.js'); require('../src/terrain.js'); require('../src/generators.js');
const G = globalThis.PSE.generators, T = globalThis.PSE.terrain, N = globalThis.PSE.nbt, dir = path.join(__dirname, 'fixtures', 'regions');
const files = () => fs.readdirSync(dir).map(name => ({ name, bytes: new Uint8Array(fs.readFileSync(path.join(dir, name))) }));
const diamonds = (n = 1) => ({ id: 'minecraft:diamond', count: n, damage: 0 });

test('a generator is a spawner of baby chickens that hold the item, cannot move or be heard, and die at once', () => {
  const f = G.fields({ ...G.DEFAULTS(), item: diamonds(3) }, [4, 14, 9]), c = f.SpawnData.v;
  assert.equal(f.EntityId.v, 'minecraft:chicken');
  assert.deepEqual([c.id.v, c.NoAI.v, c.Silent.v, c.Age.v], ['minecraft:chicken', 1, 1, -2000000]);
  const hand = c.HandItems.v[0].v;
  assert.deepEqual([hand.id.v, hand.Count.v, hand.Damage.v], ['minecraft:diamond', 3, 0]);
  assert.ok(c.HandDropChances.v[0].v > 1);
  assert.equal(c.ActiveEffects.v[0].v.Id.v, 7);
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
  const s = G.clean({ item: diamonds(500), perSecond: 99, range: 0, drop: [50, -50, 50] });
  assert.deepEqual([s.item.count, s.perSecond, s.range, s.drop], [64, 20, 1, [8, -8, 8]]);
  assert.deepEqual(G.clean({ perSecond: 'x', range: NaN }).range, G.DEFAULTS().range);
});
test('a generator reads back to the settings that made it, and other spawners are not generators', () => {
  const s = { item: diamonds(5), perSecond: 2, range: 20, drop: [-3, 2, 4] }, pos = [7, 14, 11];
  const back = G.read(G.fields(s, pos), pos);
  assert.deepEqual([back.item.id, back.item.count, back.perSecond, back.range, back.drop], ['minecraft:diamond', 5, 2, 20, [-3, 2, 4]]);
  const plain = { SpawnData: N.C({ id: N.Str('minecraft:chicken') }), MinSpawnDelay: N.S(100) };
  assert.equal(G.read(plain, pos), null);
});
test('placing a generator keeps its settings through export and reopen, and placing again leaves one', async () => {
  const src = files(), w = await T.open(src), pos = [5, 14, 9];
  assert.equal(w.spawner(0, pos, G.fields({ ...G.DEFAULTS(), perSecond: 4 }, pos)), true);
  assert.equal(w.spawner(0, pos, G.fields({ ...G.DEFAULTS(), perSecond: 2, item: diamonds(7) }, pos)), true);
  const out = await w.export(), again = await T.open(src.map(f => out.find(o => o.name === f.name) || f));
  const here = again.spawners(0).filter(s => s.pos.join() === pos.join());
  assert.equal(here.length, 1);
  const s = G.read(here[0].tile, pos);
  assert.deepEqual([s.perSecond, s.item.count], [2, 7]);
});
