const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), path = require('path');
for (const m of ['nbt', 'archive', 'players', 'world', 'save', 'terrain', 'zip']) require('../src/' + m + '.js');
const found = () => PSE.zip.openSave(new Uint8Array(fs.readFileSync(path.join(__dirname, 'fixtures', 'decrypted.zip'))));
// What a refresh does: everything goes through the browser's storage, which keeps a structured clone.
const later = x => structuredClone(x);
test('player and map edits come back after a refresh, and can still be undone', async () => {
  const f = await found(), s = await PSE.save.open(f.main.bytes);
  const before = s.archive.get('level.dat');
  s.edit('Rain', a => a.set('level.dat', PSE.world.setLevel(a.get('level.dat'), { raining: 1 })));
  let id; s.edit('New map', a => { id = PSE.world.newMap(a); });
  const r = await PSE.save.resume(f.main.bytes, later(await s.dump()));
  assert.deepEqual(r.changes().map(c => c.label), ['Rain', 'New map']);
  assert.ok(r.archive.has(`data/map_${id}.dat`));
  assert.deepEqual(r.original, f.main.bytes);
  assert.equal(r.undo(), 'New map');
  assert.ok(!r.archive.has(`data/map_${id}.dat`));
  assert.equal(r.undo(), 'Rain');
  assert.deepEqual(r.archive.get('level.dat'), before);
});
test('block edits come back after a refresh, and can still be undone', async () => {
  const w = await PSE.terrain.open((await found()).blocks);
  w.fill(0, [0, 200, 0], [0, 200, 0], 1, 0);
  w.fill(0, [1, 200, 0], [1, 200, 0], 41, 0);
  const r = await PSE.terrain.open((await found()).blocks);
  r.restore(later(w.dump()));
  assert.equal(r.edits(), 2);
  assert.equal(r.get(0, 0, 200, 0).id, 1);
  assert.equal(r.get(0, 1, 200, 0).id, 41);
  r.undo();
  assert.equal(r.get(0, 1, 200, 0).id, 0);
  assert.equal(r.get(0, 0, 200, 0).id, 1);
  r.undo();
  assert.deepEqual(r.changed(), []);
  assert.deepEqual(await r.export(), []);
});
test('a removed player is gone from the save, and undo brings the same file back, also after a refresh', async () => {
  const f = await found(), s = await PSE.save.open(f.main.bytes);
  const name = s.archive.names().find(n => /^[PN]_.*\.dat$/.test(n)), body = s.archive.get(name), time = s.archive.time(name);
  s.edit('Cleared', a => a.remove(name));
  assert.ok(!s.archive.has(name));
  assert.ok(!(await PSE.archive.open(await s.export())).has(name));
  const r = await PSE.save.resume(f.main.bytes, later(await s.dump()));
  assert.ok(!r.archive.has(name));
  assert.equal(r.undo(), 'Cleared');
  assert.deepEqual(r.archive.get(name), body);
  assert.equal(r.archive.time(name), time);
});
test('block edits and other edits know which came last, also after a refresh', async () => {
  const f = await found(), s = await PSE.save.open(f.main.bytes), w = await PSE.terrain.open(f.blocks), real = Date.now;
  assert.equal(w.lastEdit(), 0); assert.equal(s.lastEdit(), 0);
  try {
    Date.now = () => 1000; s.edit('Rain', a => a.set('level.dat', PSE.world.setLevel(a.get('level.dat'), { raining: 1 })));
    Date.now = () => 2000; w.fill(0, [0, 200, 0], [0, 200, 0], 1, 0);
    Date.now = () => 3000; s.edit('New map', a => { PSE.world.newMap(a); });
  } finally { Date.now = real; }
  const w2 = await PSE.terrain.open((await found()).blocks), s2 = await PSE.save.resume(f.main.bytes, later(await s.dump()));
  w2.restore(later(w.dump()));
  for (const [a, b] of [[s, w], [s2, w2]]) {
    assert.ok(a.lastEdit() > b.lastEdit()); a.undo();
    assert.ok(b.lastEdit() > a.lastEdit()); b.undo();
    assert.equal(b.lastEdit(), 0); assert.equal(a.undo(), 'Rain');
  }
});
