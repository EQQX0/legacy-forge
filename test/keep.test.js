const { test } = require('node:test'), assert = require('node:assert');
globalThis.PSE = { ...globalThis.PSE, ui: globalThis.PSE?.ui || {} };
require('../ui/keep.js');
// One browser: storage and locks all tabs share. Each tab has a memory of its own, which a refresh keeps and a copy of the tab takes along.
function browser() {
  const data = new Map(), held = new Set(), clock = { now: 1e12 };
  let n = 0;
  const db = {
    get: async k => structuredClone(data.get(k)), set: async (k, v) => { data.set(k, structuredClone(v)); },
    remove: async k => { data.delete(k); }, keys: async () => [...data.keys()],
  };
  function tab(memory = {}) {
    const mine = new Set();
    const hold = async id => { if (held.has(id)) return false; held.add(id); mine.add(id); return true; };
    const free = async id => !held.has(id);
    const keep = PSE.ui.keeper({ db, hold, free, memory: { get: () => memory.id, set: v => { memory.id = v; } }, newId: () => 'w' + ++n, now: () => clock.now });
    const close = () => mine.forEach(id => held.delete(id));
    return { keep, close, refresh: () => { close(); return tab(memory); }, copy: () => tab({ ...memory }) };
  }
  return { tab, data, clock };
}
const work = (t, w) => t.keep.work(t.keep.id(), w);
test('two worlds in two tabs stay apart when a tab is refreshed', async () => {
  const b = browser(), one = b.tab(), two = b.tab();
  await one.keep.open('zip A'); await two.keep.open('zip B');
  await work(two, 'edits of B'); await work(one, 'edits of A');
  assert.deepEqual(await two.refresh().keep.start(), { zip: 'zip B', work: 'edits of B' });
  assert.deepEqual(await one.refresh().keep.start(), { zip: 'zip A', work: 'edits of A' });
});
test('closing a world in one tab leaves the other tab its own', async () => {
  const b = browser(), one = b.tab(), two = b.tab();
  await one.keep.open('zip A'); await two.keep.open('zip B');
  await two.keep.close();
  assert.equal(await two.refresh().keep.start(), null, 'a closed world does not come back, and no other takes its place');
  assert.deepEqual(await one.refresh().keep.start(), { zip: 'zip A', work: undefined });
});
test('a world comes back in a new tab after the browser was closed', async () => {
  const b = browser(), one = b.tab();
  await one.keep.open('zip A'); await work(one, 'edits'); one.close();
  assert.deepEqual(await b.tab().keep.start(), { zip: 'zip A', work: 'edits' });
});
test('a second tab on the same world, new or copied, gets a copy of its own', async () => {
  for (const make of [(b, one) => b.tab(), (b, one) => one.copy()]) {
    const b = browser(), one = b.tab();
    await one.keep.open('zip A'); await work(one, 'first');
    const two = make(b, one);
    assert.deepEqual(await two.keep.start(), { zip: 'zip A', work: 'first' });
    await work(two, 'second'); await work(one, 'third');
    assert.deepEqual(await two.refresh().keep.start(), { zip: 'zip A', work: 'second' });
    await two.keep.close();
    assert.deepEqual(await one.refresh().keep.start(), { zip: 'zip A', work: 'third' });
  }
});
test('work that is still being written when another zip is opened does not land on it', async () => {
  const b = browser(), one = b.tab();
  await one.keep.open('zip A');
  const old = one.keep.id();
  await one.keep.open('zip B'); await one.keep.work(old, 'edits of A');
  assert.deepEqual(await one.refresh().keep.start(), { zip: 'zip B', work: undefined });
});
test('what the older version kept is taken over once, and marked so that it can be checked', async () => {
  const b = browser();
  b.data.set('zip', 'zip A'); b.data.set('work', 'edits');
  const one = b.tab();
  assert.deepEqual(await one.keep.start(), { zip: 'zip A', work: 'edits', old: true });
  assert.ok(!b.data.has('zip') && !b.data.has('work'));
  assert.deepEqual(await one.refresh().keep.start(), { zip: 'zip A', work: 'edits' });
});
test('worlds left behind are cleared after a week, but not one that is open or was last', async () => {
  const b = browser(), open = b.tab(), left = b.tab(), last = b.tab();
  await open.keep.open('open'); await left.keep.open('left'); await last.keep.open('last'); left.close(); last.close();
  b.clock.now += 6 * 864e5; await b.tab({ id: '' }).keep.start();
  assert.equal([...b.data.keys()].filter(k => /^zip:/.test(k)).length, 3);
  b.clock.now += 2 * 864e5; await b.tab({ id: '' }).keep.start();
  assert.deepEqual([...b.data].filter(([k]) => /^zip:/.test(k)).map(([, v]) => v.value).sort(), ['last', 'open']);
});
test('a zip opened while the last world is still being looked up stays the one of this tab', async () => {
  const b = browser(), one = b.tab();
  await one.keep.open('zip A'); one.close();
  const two = b.tab(), looking = two.keep.start();
  await two.keep.open('zip B');
  assert.equal(await looking, null);
  assert.deepEqual(await two.refresh().keep.start(), { zip: 'zip B', work: undefined });
});
test('a converted world is kept beside the work, written once, and goes when it is not used any more', async () => {
  const b = browser(), one = b.tab(), bases = () => [...b.data.keys()].filter(k => /^base/.test(k));
  await one.keep.open('zip A');
  await one.keep.work(one.keep.id(), 'edits', [{ n: 'x', files: 'big' }]);
  const at = b.data.get(bases()[0]).at; b.clock.now += 1000;
  await one.keep.work(one.keep.id(), 'more', [{ n: 'x', files: 'big' }]);
  assert.equal(b.data.get(bases()[0]).at, at, 'not written again');
  assert.deepEqual(await one.refresh().keep.start(), { zip: 'zip A', work: 'more', bases: [{ n: 'x', files: 'big' }] });
  const two = b.tab();
  assert.deepEqual(await two.keep.start(), { zip: 'zip A', work: 'more', bases: [{ n: 'x', files: 'big' }] }, 'a copy has it too');
  await two.keep.work(two.keep.id(), 'undone', []);
  assert.equal(bases().length, 1);
  await two.keep.close();
  const again = b.tab({ id: one.keep.id() });
  await again.keep.close();
  assert.equal(bases().length, 0);
});
test('trying again in the same tab goes on with its own world, not with a copy', async () => {
  const b = browser(), one = b.tab();
  await one.keep.open('zip A');
  await one.keep.work(one.keep.id(), 'edits');
  const back = one.refresh();
  await back.keep.start();
  const id = back.keep.id(), kept = b.data.size;
  assert.deepEqual(await back.keep.start(), { zip: 'zip A', work: 'edits' });
  assert.deepEqual([back.keep.id(), b.data.size], [id, kept]);
});
