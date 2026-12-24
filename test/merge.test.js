const { test } = require('node:test');
const assert = require('node:assert');
globalThis.window = globalThis;
const files = new Map();
globalThis.PSE ||= {};
PSE.archive = { open: async () => ({
  get: n => files.get(n), set: (n, b) => { files.set(n, b); }, has: n => files.has(n), names: () => [...files.keys()], order: () => {}, remove: n => { files.delete(n); },
}) };
require('../src/save.js');
const open = () => { files.clear(); files.set('map', 'start'); files.set('me', 'start'); return PSE.save.open(new Uint8Array()); };
const set = (s, label, file, v, key) => s.edit(label, a => a.set(file, v), key);
test('lock then unlock shows only the unlock', async () => {
  const s = await open();
  set(s, 'Locked map 0', 'map', 'locked', 'lock:map');
  set(s, 'Unlocked map 0', 'map', 'unlocked', 'lock:map');
  assert.deepEqual(s.changes().map(c => c.label), ['Unlocked map 0']);
});
test('undo of a merged change goes back to before the first one', async () => {
  const s = await open();
  set(s, 'a', 'map', 'one', 'k'); set(s, 'b', 'map', 'two', 'k');
  s.undo();
  assert.equal(files.get('map'), 'start');
  assert.equal(s.changes().length, 0);
});
test('a different change in between keeps both', async () => {
  const s = await open();
  set(s, 'Locked map 0', 'map', 'locked', 'lock:map');
  set(s, 'New picture', 'map', 'picture');
  set(s, 'Unlocked map 0', 'map', 'unlocked', 'lock:map');
  assert.equal(s.changes().length, 3);
});
test('changes with no key never merge', async () => {
  const s = await open();
  set(s, 'a', 'me', 'one'); set(s, 'b', 'me', 'two');
  assert.equal(s.changes().length, 2);
});
test('a merged change still counts as an edit', async () => {
  const s = await open();
  set(s, 'a', 'map', 'one', 'k'); const n = s.edits();
  set(s, 'b', 'map', 'two', 'k');
  assert.equal(s.edits(), n + 1);
});
test('putting something back how it was is not a change', async () => {
  const s = await open();
  set(s, 'Locked map 0', 'map', 'locked', 'lock:map');
  set(s, 'Unlocked map 0', 'map', 'start', 'lock:map');
  assert.deepEqual(s.changes(), []);
  assert.equal(files.get('map'), 'start');
});
test('it still cancels with a change to something else in between', async () => {
  const s = await open();
  set(s, 'Locked map 0', 'map', 'locked', 'lock:map');
  set(s, 'Moved me', 'me', 'moved');
  set(s, 'Unlocked map 0', 'map', 'start', 'lock:map');
  assert.deepEqual(s.changes().map(c => c.label), ['Moved me']);
});
test('the caller can say what counts as the same, and the original bytes come back', async () => {
  const s = await open(), same = (a, b) => a.toLowerCase() === b.toLowerCase();
  s.edit('Locked', a => a.set('map', 'locked'), 'k', same);
  s.edit('Unlocked', a => a.set('map', 'START'), 'k', same);
  assert.deepEqual(s.changes(), []);
  assert.equal(files.get('map'), 'start');
});
test('an edit that changes nothing is not listed', async () => {
  const s = await open();
  set(s, 'Saved', 'me', 'start');
  assert.deepEqual(s.changes(), []);
});
