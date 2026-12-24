const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), path = require('path');
for (const f of ['zip', 'archive', 'save', 'terrain']) if (fs.existsSync(path.join(__dirname, '..', 'src', f + '.js'))) require('../src/' + f + '.js');
const PSE = globalThis.PSE, dir = path.join(__dirname, 'fixtures', 'regions');
const world = () => PSE.terrain.open(fs.readdirSync(dir).map(name => ({ name, bytes: new Uint8Array(fs.readFileSync(path.join(dir, name))) })));
const P = [3, 40, -5], Q = [4, 40, -5];

test('redo puts back what undo took away, step by step, and counts as an edit', async () => {
  const w = await world();
  w.fill(0, P, P, 57, 0); w.fill(0, Q, Q, 41, 0);
  const full = w.stamp();
  w.undo(); w.undo();
  assert.deepEqual([w.get(0, ...P).id, w.get(0, ...Q).id, w.edits(), w.redos()], [0, 0, 0, 2]);
  assert.equal(w.redo(), true);
  assert.deepEqual([w.get(0, ...P).id, w.get(0, ...Q).id, w.edits(), w.redos()], [57, 0, 1, 1]);
  w.redo();
  assert.deepEqual([w.get(0, ...P).id, w.get(0, ...Q).id, w.edits(), w.redos()], [57, 41, 2, 0]);
  assert.notEqual(w.stamp(), full);
  assert.equal(w.redo(), false);
  w.undo(); w.undo();
  assert.equal(w.get(0, ...P).id, 0);
  assert.deepEqual(await w.export(), []);
});
test('a new change ends redo', async () => {
  const w = await world();
  w.fill(0, P, P, 57, 0); w.undo();
  w.fill(0, Q, Q, 41, 0);
  assert.equal(w.redos(), 0);
  assert.equal(w.redo(), false);
  assert.equal(w.get(0, ...P).id, 0);
});
test('chunks that were made come back with redo', async () => {
  const w = await world(), before = w.count(0), [spot] = w.missing(400);
  if (!spot || !w.superflat()) return;
  await w.generate([spot]);
  const at = [spot[0] * 16 + 1, 1, spot[1] * 16 + 1], id = w.get(0, ...at).id;
  w.fill(0, at, at, 57, 0);
  w.undo(); w.undo();
  assert.equal(w.count(0), before);
  w.redo();
  assert.deepEqual([w.count(0), w.get(0, ...at).id], [before + 1, id]);
  w.redo();
  assert.equal(w.get(0, ...at).id, 57);
  assert.ok((await w.export()).length);
});
test('the save itself redoes changed, added and removed files', async () => {
  const bytes = new Uint8Array(fs.readFileSync(path.join(__dirname, 'fixtures', 'decrypted.zip')));
  const main = PSE.zip.openSave ? (await PSE.zip.openSave(bytes)).main.bytes : bytes, s = await PSE.save.open(main), n = s.archive.names?.()[0] || 'level.dat';
  const was = [...s.archive.get('level.dat')], next = new Uint8Array(was); next[next.length - 1] ^= 1;
  s.edit('Change', a => a.set('level.dat', next));
  s.edit('Add', a => a.add('redo-test.dat', new Uint8Array([1, 2, 3]), 'level.dat'));
  s.edit('Take out', a => a.remove('redo-test.dat'));
  assert.deepEqual([s.undo(), s.undo(), s.undo()], ['Take out', 'Add', 'Change']);
  assert.deepEqual([[...s.archive.get('level.dat')], s.archive.has('redo-test.dat')], [was, false]);
  assert.equal(s.redo(), 'Change'); assert.deepEqual([...s.archive.get('level.dat')], [...next]);
  assert.equal(s.redo(), 'Add'); assert.deepEqual([...s.archive.get('redo-test.dat')], [1, 2, 3]);
  assert.equal(s.redo(), 'Take out'); assert.equal(s.archive.has('redo-test.dat'), false);
  assert.equal(s.redo(), undefined);
  s.undo(); s.edit('Other', a => a.set('level.dat', new Uint8Array(was)));
  assert.equal(s.redos(), 0);
});
test('redo brings files that were added back in the same order', async () => {
  const h = require('./helpers'), S = await PSE.save.open(h.raw), a = S.archive, like = a.names().find(n => /^N_/.test(n));
  S.edit('Added three', x => { x.remove(a.names().filter(n => /^N_/.test(n))[3]); for (const c of 'ABC') x.add(`N_1_1_${c}.dat`, a.get(like), like); });
  const names = a.names(), all = a.inflated();
  S.undo(); S.redo();
  assert.deepEqual(a.names(), names);
  assert.ok(h.same(a.inflated(), all));
});
test('a new edit is told, so that the other half can forget its redo', async () => {
  const h = require('./helpers'), S = await PSE.save.open(h.raw), n = S.archive.names().find(x => /^N_/.test(x));
  let told = 0; S.onEdit(() => { told++; });
  S.edit('One', a => a.set(n, new Uint8Array([...a.get(n), 0])));
  assert.equal(told, 1);
  S.undo(); assert.equal(told, 1); assert.equal(S.redos(), 1);
  S.noRedo(); assert.equal(S.redos(), 0); assert.equal(S.redo(), undefined);
});
