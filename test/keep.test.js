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
    const letGo = async id => { held.delete(id); mine.delete(id); };
    const keep = PSE.ui.keeper({ db, hold, free, letGo, memory: { get: () => memory.id, set: v => { memory.id = v; } }, newId: () => 'w' + ++n, now: () => clock.now });
    const close = () => mine.forEach(id => held.delete(id));
    return { keep, close, refresh: () => { close(); return tab(memory); }, copy: () => tab({ ...memory }) };
  }
  return { tab, data, clock, db };
}
// What start() brought back, without the number it is kept under.
const back = async t => { const f = await t.keep.start(...t.fits || []); if (!f) return f; const { id, ...rest } = f; assert.equal(id, t.keep.id()); return rest; };
const work = (t, w) => t.keep.work(t.keep.id(), w);
test('two worlds in two tabs stay apart when a tab is refreshed', async () => {
  const b = browser(), one = b.tab(), two = b.tab();
  await one.keep.open('zip A'); await two.keep.open('zip B');
  await work(two, 'edits of B'); await work(one, 'edits of A');
  assert.deepEqual(await back(two.refresh()), { zip: 'zip B', work: 'edits of B' });
  assert.deepEqual(await back(one.refresh()), { zip: 'zip A', work: 'edits of A' });
});
test('closing a world in one tab leaves the other tab its own', async () => {
  const b = browser(), one = b.tab(), two = b.tab();
  await one.keep.open('zip A'); await two.keep.open('zip B');
  await two.keep.close();
  assert.equal(await back(two.refresh()), null, 'a closed world does not come back, and no other takes its place');
  assert.deepEqual(await back(one.refresh()), { zip: 'zip A', work: undefined });
});
test('a world comes back in a new tab after the browser was closed', async () => {
  const b = browser(), one = b.tab();
  await one.keep.open('zip A'); await work(one, 'edits'); one.close();
  assert.deepEqual(await back(b.tab()), { zip: 'zip A', work: 'edits' });
});
test('a copied tab gets a copy of the world of its own', async () => {
  {
    const b = browser(), one = b.tab();
    await one.keep.open('zip A'); await work(one, 'first');
    const two = one.copy();
    assert.deepEqual(await back(two), { zip: 'zip A', work: 'first' });
    await work(two, 'second'); await work(one, 'third');
    assert.deepEqual(await back(two.refresh()), { zip: 'zip A', work: 'second' });
    await two.keep.close();
    assert.deepEqual(await back(one.refresh()), { zip: 'zip A', work: 'third' });
  }
});
test('work that is still being written when another zip is opened does not land on it', async () => {
  const b = browser(), one = b.tab();
  await one.keep.open('zip A');
  const old = one.keep.id();
  await one.keep.open('zip B'); await one.keep.work(old, 'edits of A');
  assert.deepEqual(await back(one.refresh()), { zip: 'zip B', work: undefined });
});
test('what the older version kept is taken over once', async () => {
  const b = browser();
  b.data.set('zip', 'zip A'); b.data.set('work', 'edits');
  const one = b.tab();
  assert.deepEqual(await back(one), { zip: 'zip A', work: 'edits' });
  assert.ok(!b.data.has('zip') && !b.data.has('work'));
  assert.deepEqual(await back(one.refresh()), { zip: 'zip A', work: 'edits' });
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
  assert.deepEqual(await back(two.refresh()), { zip: 'zip B', work: undefined });
});
test('a converted world is kept beside the work, written once, and goes when it is not used any more', async () => {
  const b = browser(), one = b.tab(), bases = () => [...b.data.keys()].filter(k => /^base/.test(k));
  await one.keep.open('zip A');
  await one.keep.work(one.keep.id(), 'edits', [{ n: 'x', files: 'big' }]);
  const at = b.data.get(bases()[0]).at; b.clock.now += 1000;
  await one.keep.work(one.keep.id(), 'more', [{ n: 'x', files: 'big' }]);
  assert.equal(b.data.get(bases()[0]).at, at, 'not written again');
  assert.deepEqual(await back(one.refresh()), { zip: 'zip A', work: 'more', bases: [{ n: 'x', files: 'big' }] });
  const two = one.copy();
  assert.deepEqual(await back(two), { zip: 'zip A', work: 'more', bases: [{ n: 'x', files: 'big' }] }, 'a copy has it too');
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
  const same = one.refresh();
  await same.keep.start();
  const id = same.keep.id(), kept = b.data.size;
  assert.deepEqual(await back(same), { zip: 'zip A', work: 'edits' });
  assert.deepEqual([same.keep.id(), b.data.size], [id, kept]);
});
test('work of an older version is checked before anything is written under a new number', async () => {
  const b = browser(), one = b.tab();
  b.data.set('zip', 'zip B'); b.data.set('work', 'edits of A');
  const fits = async (zip, work) => { assert.deepEqual([...b.data.keys()], ['zip', 'work']); return zip.at(-1) === work.at(-1); };
  const found = await one.keep.start(fits);
  assert.deepEqual([found.zip, found.work, found.left], ['zip B', undefined, true]);
  assert.ok(![...b.data.values()].some(v => v.value === 'edits of A'));
  assert.deepEqual(await back(one.refresh()), { zip: 'zip B', work: undefined });
});
test('closing the copy of a world leaves the first one within reach', async () => {
  const b = browser(), one = b.tab();
  await one.keep.open('zip A'); await work(one, 'edits');
  const two = one.copy(); await two.keep.start(); await two.keep.close(); two.close(); one.close();
  assert.deepEqual(await back(b.tab()), { zip: 'zip A', work: 'edits' });
});
test('worlds of closed tabs all stay within reach: new tabs open them one by one, and the rest are listed', async () => {
  const b = browser(), one = b.tab(), two = b.tab();
  await one.keep.open('zip A', 'Castle'); await work(one, 'edits of A'); b.clock.now += 1000;
  await two.keep.open('zip B', 'Arena'); await work(two, 'edits of B'); one.close(); two.close();
  const three = b.tab();
  assert.deepEqual(await back(three), { zip: 'zip B', work: 'edits of B' });
  assert.deepEqual((await three.keep.list(three.keep.id())).map(w => w.name), ['Castle']);
  const four = b.tab();
  assert.deepEqual(await back(four), { zip: 'zip A', work: 'edits of A' });
  assert.deepEqual(await four.keep.list(four.keep.id()), []);
  assert.equal(await back(b.tab()), null, 'a world another tab has is not opened twice');
});
test('another kept world can be opened or deleted, unless a tab has it', async () => {
  const b = browser(), one = b.tab(), two = b.tab({ id: '' });
  await one.keep.open('zip A', 'Castle');
  const id = one.keep.id();
  assert.equal(await two.keep.take(id), null);
  assert.equal(await two.keep.remove(id), false);
  one.close();
  const found = await two.keep.take(id);
  assert.equal(two.keep.id(), '', 'not the world of this tab before it is open');
  await two.keep.use(found);
  assert.equal(two.keep.id(), id);
  await two.keep.close();
  assert.equal([...b.data.keys()].filter(k => k !== 'last').length, 0);
});
test('a zip opened over a kept world, or in a copied tab, does not delete that world', async () => {
  const b = browser(), one = b.tab();
  await one.keep.open('zip A'); await work(one, 'edits');
  const two = one.copy(), looking = two.keep.start();
  await two.keep.open('zip B'); await looking;
  assert.deepEqual(await back(one.refresh()), { zip: 'zip A', work: 'edits' });
  await two.keep.open('zip C');
  assert.ok((await two.keep.list(two.keep.id())).length === 1);
});
test('a write that was on its way when the world was closed does not bring it back', async () => {
  const b = browser(), one = b.tab();
  await one.keep.open('zip A');
  const id = one.keep.id(), writing = one.keep.work(id, 'edits', [{ n: 'x', files: 'big' }]);
  await one.keep.close(); await writing;
  assert.deepEqual([...b.data.keys()], []);
});
test('a tab of the older version clears everything, and the open world is written again', async () => {
  const b = browser(), one = b.tab();
  await one.keep.open('zip A', 'Castle'); await work(one, 'edits');
  b.data.clear(); b.data.set('zip', 'zip B');
  assert.equal(await one.keep.there(one.keep.id()), false);
  await work(one, 'edits');
  assert.equal(await one.keep.there(one.keep.id()), true);
  assert.deepEqual(await back(one.refresh()), { zip: 'zip A', work: 'edits' });
});
test('work an old tab went on writing after its zip was taken over is put on that zip', async () => {
  const b = browser(), fits = (zip, work) => zip.at(-1) === work.at(-1);
  b.data.set('zip', 'zip A'); b.data.set('work', 'edits of A');
  const one = b.tab(); await one.keep.start(fits);
  b.data.set('work', 'more edits of A');
  const old = b.tab(), found = await old.keep.start(fits);
  assert.deepEqual([found.zip, found.work, found.left], ['zip A', 'more edits of A', undefined]);
  assert.deepEqual(await back(one.refresh()), { zip: 'zip A', work: 'edits of A' });
  b.data.set('work', 'edits of Z');
  assert.deepEqual(await b.tab().keep.start(fits), { zip: undefined, work: 'edits of Z', left: true });
});
test('a full disk does not stop a kept world from opening', async () => {
  const b = browser(), one = b.tab();
  await one.keep.open('zip A'); await work(one, 'edits');
  b.data.delete('info:' + one.keep.id());
  b.db.set = async () => { throw new Error('full'); };
  assert.deepEqual(await back(one.refresh()), { zip: 'zip A', work: 'edits' });
});
test('a world that a tab switched away from can be opened in another tab', async () => {
  const b = browser(), one = b.tab();
  await one.keep.open('zip A', 'A'); await work(one, 'edits'); const a = one.keep.id();
  await one.keep.open('zip B', 'B');
  const two = b.tab();
  assert.deepEqual((await two.keep.list()).map(w => w.id), [a]);
  assert.equal((await two.keep.take(a)).work, 'edits');
});
