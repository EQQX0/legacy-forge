const { test } = require('node:test'), assert = require('node:assert');
const { raw, same } = require('./helpers.js');
const N = PSE.nbt, open = () => PSE.save.open(raw), LEVEL = 'level.dat';
const other = s => s.archive.names().filter(n => /^[PN]_/.test(n));
test('a failed edit leaves nothing behind, whatever it did before it failed', async () => {
  const s = await open(), before = s.archive.inflated(), [a, b, c] = other(s);
  const stop = () => { throw new Error('stop'); };
  for (const steps of [
    t => { t.set(a, new Uint8Array(3)); t.remove(a); },
    t => { t.add('new.dat', new Uint8Array(3), LEVEL); t.remove('new.dat'); },
    t => { t.remove(a); t.add(a, new Uint8Array(3), LEVEL); t.set(a, new Uint8Array(4)); t.remove(a); },
    t => { t.remove(b); t.remove(a); t.set(c, new Uint8Array(1)); t.remove(c); t.add('new.dat', new Uint8Array(3), LEVEL); },
  ]) {
    assert.throws(() => s.edit('x', t => { steps(t); stop(); }), /stop/);
    assert.ok(same(s.archive.inflated(), before));
    s.edit('x', steps); s.undo();
    assert.ok(same(s.archive.inflated(), before));
  }
});
test('a file changed and then removed under one key comes back as it first was', async () => {
  const s = await open(), before = s.archive.inflated(), [a] = other(s);
  s.edit('one', t => t.set(a, new Uint8Array(3)), 'k');
  s.edit('two', t => t.remove(a), 'k');
  s.undo();
  assert.ok(same(s.archive.inflated(), before));
  s.edit('one', t => t.add('new.dat', new Uint8Array(3), LEVEL), 'k');
  s.edit('two', t => t.remove('new.dat'), 'k');
  assert.equal(s.changes().length, 0);
});
test('a file that does not read back to its end stops the export by name', async () => {
  const s = await open(), good = s.archive.get(LEVEL), r = N.read(good), short = N.write(r.name, r.tag);
  // The game's own file has old bytes after its end, which an edit keeps.
  assert.ok(r.end < good.length);
  s.edit('broken', t => t.set(LEVEL, Uint8Array.from([...short, 1, 2, 3])));
  await assert.rejects(s.export(), /level\.dat did not come out right/);
  s.undo();
  s.edit('cut', t => t.set(LEVEL, short.slice(0, -4)));
  await assert.rejects(s.export(), /level\.dat did not come out right/);
  s.undo();
  s.edit('fine', t => t.set(LEVEL, PSE.world.setLevel(good, { SpawnX: 5 })));
  assert.ok((await s.export()).length);
});
test('a file of the game with old bytes after its end can be passed on under another name', async () => {
  const s = await open(), old = other(s).find(n => { const b = s.archive.get(n); return N.read(b).end < b.length; });
  assert.ok(old);
  s.edit('renamed', t => { const b = t.get(old); t.remove(old); t.add('N_1_2_someone.dat', b, LEVEL); });
  assert.ok((await s.export()).length);
});
test('mobs that no longer line up stop the export too', async () => {
  const s = await open(), F = 'entities.dat', b = s.archive.get(F);
  s.edit('mobs', t => t.set(F, PSE.entities.write(PSE.entities.read(b))));
  assert.ok((await s.export()).length);
  s.edit('mobs', t => t.set(F, Uint8Array.from([...b, 0])));
  await assert.rejects(s.export(), /entities\.dat did not come out right/);
});
