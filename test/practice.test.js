// The practice world of the tour is a save like any other.
const { test } = require('node:test');
const assert = require('node:assert');
const { readFileSync } = require('node:fs');
for (const [, f] of readFileSync(__dirname + '/../index.html', 'utf8').matchAll(/<script src="((?:src|data)\/[^"]+)"/g)) { try { require('../' + f); } catch { /* it needs a page */ } }
const PSE = globalThis.PSE;
const open = async () => PSE.zip.openSave(await PSE.practice.zip());
test('it opens, with a player who has a few things, a map and land in the overworld', async () => {
  const s = await open(), a = await PSE.archive.open(s.main.bytes), me = a.names().filter(n => /^[PN]_/.test(n));
  assert.equal(me.length, 1);
  const p = PSE.players.read(a.get(me[0]));
  assert.equal(p.items.length, 4);
  assert.equal(PSE.players.guessHost(a.names().map(n => [n, a.time(n)])), PSE.practice.NAME);
  const w = await PSE.terrain.open(s.blocks), [x, y, z] = PSE.practice.SPAWN;
  assert.equal([...w.places(0)].length, 64);
  assert.equal(w.get(0, x, y - 1, z).id, 13, 'stands on the path');
  assert.equal(w.get(0, x, y, z).id, 0); assert.equal(w.get(0, x, y + 1, z).id, 0);
});
test('everything the tour asks for works in it: an item, a new map, the time and a generator', async () => {
  const s = await open(), S = await PSE.save.open(s.main.bytes), w = await PSE.terrain.open(s.blocks), G = PSE.generators, at = [8, 5, 20];
  const f = S.archive.names().find(n => /^P_/.test(n));
  S.edit('item', a => a.set(f, PSE.players.setItems(a.get(f), 'Inventory', [{ id: 'minecraft:diamond', slot: 5, count: 64, damage: 0 }])));
  S.edit('map', a => { PSE.world.newMap(a); });
  S.edit('time', a => a.set('level.dat', PSE.world.setLevel(a.get('level.dat'), { DayTime: '18000' })));
  assert.ok(w.spawner(0, at, G.fields(G.DEFAULTS(), at)));
  const back = await PSE.archive.open(await S.export());
  assert.equal(PSE.players.read(back.get(f)).items[0].count, 64);
  assert.ok(back.has('data/map_1.dat'));
  assert.equal(PSE.world.readLevel(back.get('level.dat')).DayTime, '18000');
  assert.equal((await PSE.terrain.open(await w.export())).get(0, ...at).id, 52);
});
