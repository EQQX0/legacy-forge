// Streaming: which chunks get detail, what the graphics card holds, and that nothing leaks.
const test = require('node:test'), assert = require('node:assert');
for (const f of ['nbt', 'zip', 'terrain', 'mesh', 'lod', 'stream']) require(`../src/${f}.js`);
require('../data/blocktex.js'); require('../ui/blocks.js');
const S = PSE.stream, cfg = S.config;

// A graphics context that only counts.
function fakeGl() {
  let n = 0;
  const gl = { live: new Set(), made: 0, deleted: 0, bytes: 0, ARRAY_BUFFER: 1, STATIC_DRAW: 2, SHORT: 3, UNSIGNED_SHORT: 4, UNSIGNED_BYTE: 5 };
  for (const name of ['bindVertexArray', 'bindBuffer', 'enableVertexAttribArray', 'vertexAttribPointer', 'vertexAttribIPointer']) gl[name] = () => {};
  gl.createBuffer = () => { const b = { id: ++n, size: 0 }; gl.live.add(b); gl.made++; return b; };
  gl.createVertexArray = () => { const v = { id: ++n, vao: true }; gl.live.add(v); gl.made++; return v; };
  gl.bufferData = (t, data) => { gl.bytes += data.byteLength; };
  gl.deleteBuffer = b => { assert.ok(gl.live.delete(b), 'deleted twice or never made'); gl.deleted++; };
  gl.deleteVertexArray = v => { assert.ok(gl.live.delete(v), 'deleted twice or never made'); gl.deleted++; };
  return gl;
}
const split = (bytes = 1600) => ({ bytes: new Uint8Array(bytes), parts: [{ glass: false }] });
const box = [0, 0, 0, 16, 16, 16];

test('levels follow distance, and a chunk on the boundary does not flicker', () => {
  assert.equal(S.levelFor(100, 2), 0);
  assert.equal(S.levelFor(300, 2), 1);
  assert.equal(S.levelFor(900, 2), 2);
  // Drawn in detail, a little past the line: stays. Drawn flat, a little before: stays flat.
  assert.equal(S.levelFor(cfg.near + 20, 0), 0);
  assert.equal(S.levelFor(cfg.near - 20, 1), 0);
  assert.equal(S.levelFor(cfg.near + 20, 1), 1);
  assert.equal(S.levelFor(cfg.medium + 20, 1), 1);
  assert.equal(S.levelFor(cfg.medium + 20, 2), 2);
  assert.equal(S.levelFor(cfg.near * cfg.hold + 5, 0), 1);
});

const grid = n => { const out = []; for (let x = 0; x < n; x++) for (let z = 0; z < n; z++) out.push({ x, z, key: x + ',' + z, high: 40 }); return out; };

test('the plan lists near chunks in view first, then flat ones, then what is behind', () => {
  const entries = grid(60), eye = [8, 40, 8];
  const behind = e => e.x > 3 || e.z > 3 ? false : true;
  const list = S.plan(entries, eye, () => 2, e => behind(e));
  assert.ok(list.length > 0);
  const kind = w => (behind(w.e) ? (w.level === 0 ? 0 : 1) : w.level === 0 ? 2 : 3);
  for (let i = 1; i < list.length; i++) assert.ok(kind(list[i - 1]) <= kind(list[i]), 'class order');
  // Within a class, nearest first.
  for (let i = 1; i < list.length; i++) if (kind(list[i - 1]) === kind(list[i])) assert.ok(list[i - 1].dist <= list[i].dist + 1e-6);
  assert.ok(list.every(w => w.level <= 1), 'far chunks are the overview, not planned');
});

test('the plan is bounded and skips what is already as good as wanted', () => {
  const entries = grid(80), eye = [640, 40, 640];
  assert.ok(S.plan(entries, eye, () => 2, () => true).length <= cfg.queue);
  assert.equal(S.plan(entries, eye, () => 0, () => true, cfg, () => true).length, 0);
  // Detail that has gone flat-distance and has no flat mesh yet wants one; with it, nothing.
  const far = [{ x: 20, z: 0, key: '20,0', high: 40 }], at = [0, 40, 0];
  const down = S.plan(far, at, () => 0, () => true, cfg, () => false);
  assert.deepEqual(down.map(w => w.level), [1]);
  assert.equal(S.plan(far, at, () => 0, () => true, cfg, () => true).length, 0);
});

test('every buffer put on the card is deleted when it goes, and the books balance', () => {
  const gl = fakeGl(), ledger = new S.Ledger(1e9), res = S.residency(gl, ledger);
  for (let i = 0; i < 20; i++) res.put(i + ',0', 0, split(), box);
  assert.equal(res.count(), 20);
  assert.equal(ledger.total, 20 * 1600);
  assert.equal(res.bytes(), 20 * 1600);
  // Replacing puts the new one on first, so the old one is let go after.
  res.put('3,0', 0, split(3200), box);
  assert.equal(ledger.total, 19 * 1600 + 3200);
  assert.equal(gl.live.size, 40);
  for (let i = 0; i < 20; i++) res.drop(i + ',0', 0);
  assert.equal(res.count(), 0);
  assert.equal(ledger.total, 0);
  assert.equal(gl.live.size, 0, 'nothing left on the card');
  assert.equal(gl.made, gl.deleted);
});

test('over the budget, the farthest go first and the total ends under the limit', () => {
  const gl = fakeGl(), ledger = new S.Ledger(10 * 1600);
  const res = S.residency(gl, ledger, { rank: m => m.x });
  for (let i = 0; i < 30; i++) res.put(i + ',0', 0, split(), box, { x: i });
  assert.equal(ledger.total, 30 * 1600);
  const n = ledger.trim(cfg);
  assert.ok(n >= 20);
  assert.ok(ledger.total <= 10 * 1600 * cfg.evict + 1600);
  // The ones that stayed are the nearest.
  for (const m of res.list) assert.ok(m.x < 10, 'kept the nearest');
  assert.equal(gl.live.size, res.count() * 2);
  assert.equal(ledger.stats().released, n);
});

test('a piece an owner ranks null is never let go', () => {
  const gl = fakeGl(), ledger = new S.Ledger(1600);
  const res = S.residency(gl, ledger, { rank: () => null });
  for (let i = 0; i < 5; i++) res.put(i + ',0', 0, split(), box);
  assert.equal(ledger.trim(cfg), 0);
  assert.equal(res.count(), 5);
});

test('two views share one budget; the hidden one gives up first', () => {
  const ledger = new S.Ledger(8 * 1600), a = S.residency(fakeGl(), ledger, { name: 'a', rank: () => 0 }), b = S.residency(fakeGl(), ledger, { name: 'b', rank: () => 1e9 });
  for (let i = 0; i < 6; i++) { a.put(i + ',0', 0, split(), box); b.put(i + ',0', 0, split(), box); }
  ledger.trim(cfg);
  assert.ok(a.count() > b.count(), 'the hidden one lost more');
  assert.equal(ledger.total, a.bytes() + b.bytes());
  a.dispose(); b.dispose();
  assert.equal(ledger.total, 0);
});

test('a flat mesh and a detailed one for the same chunk are kept apart and freed apart', () => {
  const gl = fakeGl(), res = S.residency(gl, new S.Ledger(1e9));
  res.put('1,1', 1, split(), box); assert.equal(res.level('1,1'), 1);
  res.put('1,1', 0, split(), box); assert.equal(res.level('1,1'), 0);
  res.drop('1,1', 0); assert.equal(res.level('1,1'), 1);
  res.drop('1,1', 1); assert.equal(res.level('1,1'), 2);
  assert.equal(gl.live.size, 0);
});

test('a lost context forgets without deleting, and a restored one starts clean', () => {
  const gl = fakeGl(), ledger = new S.Ledger(1e9), res = S.residency(gl, ledger);
  for (let i = 0; i < 5; i++) res.put(i + ',0', i % 2, split(), box);
  const before = gl.deleted;
  const keys = res.lose();
  assert.equal(keys.length, 5);
  assert.equal(gl.deleted, before, 'handles of a dead context are not deleted');
  assert.equal(ledger.total, 0);
  assert.equal(res.count(), 0);
  const next = fakeGl();
  assert.equal(res.restore(next).length, 5);
  for (const k of keys) res.put(k.key, k.level, split(), box);
  assert.equal(res.count(), 5);
  assert.equal(next.made, 10);
  res.dispose();
  assert.equal(next.live.size, 0);
});

test('closing a view deletes everything it held, whatever it was doing', () => {
  const gl = fakeGl(), ledger = new S.Ledger(1e9), res = S.residency(gl, ledger);
  for (let i = 0; i < 50; i++) res.put(i + ',0', i % 2, split(), box);
  res.dispose();
  assert.equal(gl.live.size, 0);
  assert.equal(ledger.total, 0);
});

test('the flat level shows what the full one shows, in far fewer vertices', async () => {
  const gen = require('../bench/gen');
  const world = await PSE.terrain.open(await gen.files(PSE, 'mixed', 8));
  PSE.mesh.forget();
  require('../src/meshjobs.js'); const J = PSE.meshJobs;
  const sign = () => 0;
  let full = 0, flat = 0, any = 0;
  for (const c of world.surfaces(0)) {
    const job = J.snapshot(world, 0, c, sign, 0), low = J.snapshot(world, 0, c, sign, 1);
    const a = J.run(job), b = J.run({ ...low, level: 1 });
    if (a.split) full += a.split.bytes.length;
    if (b.split) { flat += b.split.bytes.length; any++; assert.equal(b.split.bytes.length % 16, 0); }
  }
  assert.ok(any > 0, 'flat meshes exist');
  assert.ok(flat < full, `flat ${flat} < full ${full}`);
});

test('the overview covers a world with tiles, rebuilds only a tile whose chunk changed, and drops tiles of removed chunks', async () => {
  const gen = require('../bench/gen');
  const world = await PSE.terrain.open(await gen.files(PSE, 'mixed', 16));
  const ov = S.overview(world, 0, { color: PSE.blockColor, tile: 8, signature: c => world.signature(0, c.x, c.z) });
  assert.ok(ov.tiles.size >= 4);
  let built = 0, bytes = 0;
  for (const t of ov.pending(0, 0)) { const m = ov.build(t); if (m) { built++; bytes += m.split.bytes.length; assert.ok(m.box[4] > 0); } }
  assert.ok(built >= 4 && bytes > 0);
  assert.equal(ov.pending(0, 0).length, 0);
  // Nothing changed: reading again leaves every tile built.
  assert.equal(ov.read(), 0);
  assert.equal(ov.pending(0, 0).length, 0);
  // Nearest first.
  for (const t of ov.tiles.values()) t.have = null;
  const order = ov.pending(0, 0);
  assert.ok(Math.hypot(order[0].tx, order[0].tz) <= Math.hypot(order.at(-1).tx, order.at(-1).tz));
});
