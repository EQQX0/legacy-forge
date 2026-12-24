const { test } = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
for (const m of ['nbt', 'terrain']) require('../src/' + m + '.js');
try { require('../src/layers.js'); } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; }
const T = PSE.terrain, dir = path.join(__dirname, 'fixtures', 'regions');
const files = keep => fs.readdirSync(dir).filter(keep).map(name => ({ name, bytes: new Uint8Array(fs.readFileSync(path.join(dir, name))) }));
// The world that was opened, and a smaller one that takes its place.
const OLD = files(() => true), NEW = files(n => n.endsWith('00000000'));
// Chunks come in in any order, so the same one is picked by its place.
const spot = w => [...w.places(0)].sort((a, b) => a[0] - b[0] || a[1] - b[1])[0];
const later = x => structuredClone(x), gold = (w, y) => { const [x, z] = spot(w); w.fill(0, [x * 16, y, z * 16], [x * 16, y, z * 16], 41, 0); };
const isGold = (w, y) => { const [x, z] = spot(w); return w.copy(0, [x * 16, y, z * 16], [x * 16, y, z * 16]).blocks[0] === 41; };
const size = w => [...w.places(0)].length;
const converted = async () => {
  const first = { world: await T.open(OLD), pictures: {} };
  gold(first.world, 200);
  const top = await PSE.layers.over(first, NEW);
  gold(top.world, 210);
  return { first, top };
};
test('a converted world and the edits to it come back after a refresh, with the old world under it', async () => {
  const { first, top } = await converted();
  assert.notEqual(size(top.world), size(first.world));
  const work = later(PSE.layers.dump(top)), bases = later(PSE.layers.bases(top));
  const back = await PSE.layers.open(OLD, work, bases);
  assert.deepEqual([size(back.world), isGold(back.world, 210), isGold(back.world, 200)], [size(top.world), true, false]);
  assert.deepEqual([size(back.before.world), isGold(back.before.world, 200)], [size(first.world), true]);
  const names = async w => (await w.export()).map(f => f.name + ':' + Buffer.from(f.bytes).toString('base64').length).sort();
  assert.deepEqual(await names(back.world), await names(top.world), 'it exports the same files, the emptied ones included');
  assert.ok(back.world.undo() && !isGold(back.world, 210), 'the edit can still be undone');
  assert.equal(back.world.undo(), false);
});
test('without a conversion the work is as it was', async () => {
  const only = { world: await T.open(OLD), pictures: {} };
  gold(only.world, 200);
  assert.deepEqual(PSE.layers.bases(only), []);
  const back = await PSE.layers.open(OLD, later(PSE.layers.dump(only)), []);
  assert.ok(isGold(back.world, 200) && !back.before);
  assert.equal(await PSE.layers.open([], undefined, []), null, 'a save without block files has no map');
});
test('undo and redo of a conversion change the blocks along with the settings', async () => {
  const { first, top } = await converted(), L = PSE.layers;
  assert.equal(L.undone(top, L.LABEL), first);
  assert.equal(L.redone(first, L.LABEL), top);
  assert.equal(L.undone(top, 'Rain'), top); assert.equal(L.redone(first, 'Rain'), first);
});
test('work whose converted world is gone is not used', async () => {
  const { top } = await converted();
  await assert.rejects(PSE.layers.open(OLD, later(PSE.layers.dump(top)), []), /another world/);
});
test('what an older version kept of a conversion is known to be half a world', () => {
  const L = PSE.layers, work = (label, blocks) => ({ session: { history: [{ label }] }, blocks });
  assert.equal(L.half(work(L.LABEL, { added: [], now: [], history: [] })), true);
  assert.equal(L.half(work('Rain', { added: [], now: [], history: [] })), false);
  assert.equal(L.half(work(L.LABEL, { over: [{ n: 'a' }], now: [], history: [] })), false);
});
