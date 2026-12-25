// Big block jobs give the page a turn while they run, and come out the same as when they are done in one go.
const { test } = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
for (const f of [...fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8').matchAll(/src="((?:src|data)\/[^"?]+)/g)]) require(path.join(__dirname, '..', f[1]));
const T = globalThis.PSE.terrain, dir = path.join(__dirname, 'fixtures', 'regions');
const open = () => T.open(fs.readdirSync(dir).map(name => ({ name, bytes: new Uint8Array(fs.readFileSync(path.join(dir, name))) })));
const same = (a, b) => { const all = w => w.rawChunks().map(k => [k.dim, k.x, k.z, Buffer.from(k.raw)]), x = all(a), y = all(b); assert.equal(x.length, y.length); x.forEach((k, i) => { assert.deepEqual(k.slice(0, 3), y[i].slice(0, 3)); assert.ok(k[3].equals(y[i][3]), k.slice(0, 3).join()); }); };
// How often the page gets a turn while a job runs, the longest it waits for one, and what the world was like meanwhile.
async function watch(world, job) {
  let turns = 0, longest = 0, last = performance.now(), on = true;
  const was = world.stamp(), early = [];
  const tick = () => { if (!on) return; const now = performance.now(); longest = Math.max(longest, now - last); last = now; turns++; if (world.stamp() !== was) early.push(turns); setTimeout(tick, 0); };
  setTimeout(tick, 0);
  try { return { out: await job(), turns, longest, early }; } finally { on = false; }
}
const A = [-200, 20, -200], B = [199, 99, 199], SIZE = [400, 80, 400];
const shape = () => PSE.shapes.build(PSE.shapes.mask('sphere', SIZE, { hollow: true, thick: 3 }), SIZE, [{ id: 1, data: 0, pct: 60 }, { id: 5, data: 2, pct: 40 }], { seed: 4 });

test('a big fill gives the page a turn, changes nothing until it is done, and gives the same bytes', async () => {
  const [one, two] = [await open(), await open()], s = shape(), args = [0, A, B, null, 0, undefined, s];
  const r = await watch(two, () => two.gently('fill', ...args));
  assert.equal(r.out, one.fill(...args));
  assert.ok(r.turns > 5, r.turns + ' turns'); assert.ok(r.longest < 700, r.longest + ' ms');
  assert.deepEqual(r.early, []);
  same(one, two);
  assert.equal(two.edits(), 1); two.undo(); same(two, await open());
});
test('a plain box and a replace come out the same too', async () => {
  const [one, two] = [await open(), await open()];
  for (const args of [[0, A, B, 1, 0], [0, A, B, 5, 1, { id: 1 }], [0, A, B, 0, 0]]) assert.equal(await two.gently('fill', ...args), one.fill(...args));
  same(one, two);
});
test('a big building is placed and moved the same way', async () => {
  const [one, two] = [await open(), await open()], s = shape();
  const r = await watch(two, () => two.gently('paste', 0, A, s, { air: false }));
  assert.equal(r.out, one.paste(0, A, s, { air: false })); assert.ok(r.turns > 3, r.turns + ' turns'); same(one, two);
  const lo = [-20, 60, -20], hi = [40, 99, 40], house = one.copy(0, lo, hi);
  assert.equal(await two.gently('move', 0, lo, hi, 0, [60, 120, 60], house, {}), one.move(0, lo, hi, 0, [60, 120, 60], house, {}));
  same(one, two); assert.equal(two.edits(), one.edits());
});
test('a job that does not fit changes nothing', async () => {
  const w = await open(), s = shape(), was = w.stamp();
  assert.equal(await w.gently('paste', 0, [100000, 20, 0], s, {}), false);
  assert.equal(await w.gently('move', 0, A, B, 0, [100000, 20, 0], s, {}), false);
  assert.equal(w.stamp(), was);
});
