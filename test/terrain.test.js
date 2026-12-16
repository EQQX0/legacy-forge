const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), path = require('path');
require('../src/terrain.js');
const T = globalThis.PSE.terrain, dir = path.join(__dirname, 'fixtures', 'regions');
const files = () => fs.readdirSync(dir).map(name => ({ name, bytes: new Uint8Array(fs.readFileSync(path.join(dir, name))) }));

test('the whole overworld is read, with grass as the ground', async () => {
  const w = await T.open(files());
  assert.ok(w.count(0) > 2700);
  let grass = 0, n = 0;
  for (const c of w.surfaces(0)) for (const id of c.ids) { n++; grass += id === 2; }
  assert.ok(grass / n > 0.9);
});
test('an unedited world exports nothing', async () => {
  assert.deepEqual(await (await T.open(files())).export(), []);
});
test('every grid of every chunk survives being re-encoded', async () => {
  const w = await T.open(files());
  assert.deepEqual(w.selfCheck(), { bad: 0, chunks: w.count(0) + w.count(-1) + w.count(1) });
});
test('placing one block changes that block and nothing else, after export and reopen', async () => {
  const src = files(), w = await T.open(src);
  assert.equal(w.get(0, 3, 40, -5).id, 0);
  assert.equal(w.fill(0, [3, 40, -5], [3, 40, -5], 57, 0), 1);
  const out = await w.export();
  assert.equal(out.length, 1);
  const again = await T.open(src.map(f => out.find(o => o.name === f.name) || f)), before = await T.open(src);
  assert.deepEqual(again.get(0, 3, 40, -5), { id: 57, data: 0 });
  let differences = 0;
  for (let x = -16; x < 16; x++) for (let z = -16; z < 16; z++) for (let y = 0; y < 64; y++) {
    const a = again.get(0, x, y, z), b = before.get(0, x, y, z);
    differences += a.id !== b.id || a.data !== b.data;
  }
  assert.equal(differences, 1);
  assert.equal(again.count(0), before.count(0));
});
test('filling a box places every block in it, and undo puts them all back', async () => {
  const w = await T.open(files());
  assert.equal(w.fill(0, [-2, 30, -2], [2, 32, 2], 35, 14), 75);
  assert.deepEqual(w.get(0, 0, 31, 0), { id: 35, data: 14 });
  w.undo();
  assert.deepEqual(w.get(0, 0, 31, 0), { id: 0, data: 0 });
  assert.deepEqual(await w.export(), []);
});
test('blocks outside the saved world are refused', async () => {
  const w = await T.open(files());
  assert.equal(w.fill(0, [99999, 30, 0], [99999, 30, 0], 1, 0), 0);
});
require('../src/nbt.js');
test('a teleport block is saved with its destination and survives export and reopen', async () => {
  const src = files(), w = await T.open(src);
  assert.equal(w.teleport(0, [5, 14, 7], [100, 20, -60]), true);
  const out = await w.export();
  const again = await T.open(src.map(f => out.find(o => o.name === f.name) || f));
  assert.equal(again.get(0, 5, 14, 7).id, 209);
  assert.deepEqual(again.destination(0, 5, 14, 7), [100, 20, -60]);
});
test('removing a teleport block removes its destination too', async () => {
  const w = await T.open(files());
  w.teleport(0, [5, 14, 7], [1, 2, 3]);
  w.fill(0, [5, 14, 7], [5, 14, 7], 0, 0);
  assert.equal(w.destination(0, 5, 14, 7), null);
});
test('one undo removes a teleport block and its destination', async () => {
  const w = await T.open(files());
  w.teleport(0, [5, 14, 7], [1, 2, 3]);
  w.undo();
  assert.equal(w.get(0, 5, 14, 7).id, 0);
  assert.deepEqual(await w.export(), []);
});
