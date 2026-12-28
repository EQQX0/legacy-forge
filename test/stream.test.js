// Streaming: which chunks get detail, what the graphics card holds, and that nothing leaks.
const test = require('node:test'), assert = require('node:assert');
for (const f of ['nbt', 'zip', 'terrain', 'mesh', 'lod', 'stream']) require(`../src/${f}.js`);
require('../data/blocktex.js'); require('../data/tileavg.js'); require('../ui/blocks.js');
const S = PSE.stream, cfg = S.config;

// A graphics context that only counts.
function fakeGl() {
  let n = 0;
  const gl = { live: new Set(), made: 0, deleted: 0, bytes: 0, ARRAY_BUFFER: 1, STATIC_DRAW: 2, SHORT: 3, UNSIGNED_SHORT: 4, UNSIGNED_BYTE: 5 };
  // The one list of corner order every mesh shares goes with the context, not with a mesh, so it is counted apart.
  gl.ELEMENT_ARRAY_BUFFER = 6; gl.shared = new Set();
  gl.bindBuffer = (t, b) => { if (t === 6 && gl.live.delete(b)) { gl.made--; gl.shared.add(b); assert.equal(gl.shared.size, 1, 'one list for all'); } };
  for (const name of ['bindVertexArray', 'enableVertexAttribArray', 'vertexAttribPointer', 'vertexAttribIPointer']) gl[name] = () => {};
  gl.createBuffer = () => { const b = { id: ++n, size: 0 }; gl.live.add(b); gl.made++; return b; };
  gl.createVertexArray = () => { const v = { id: ++n, vao: true }; gl.live.add(v); gl.made++; return v; };
  gl.bufferData = (t, data) => { if (t === 1) gl.bytes += data.byteLength ?? data; };
  gl.bufferSubData = (t, at, data) => { assert.ok(data.byteLength % 64 === 0); };
  gl.copyBufferSubData = () => { gl.copies = (gl.copies || 0) + 1; };
  gl.deleteBuffer = b => { assert.ok(gl.live.delete(b), 'deleted twice or never made'); gl.deleted++; };
  gl.deleteVertexArray = v => { assert.ok(gl.live.delete(v), 'deleted twice or never made'); gl.deleted++; };
  return gl;
}
const split = (bytes = 1600) => ({ bytes: new Uint8Array(bytes), parts: [{ glass: false }] });
const box = [0, 0, 0, 16, 16, 16];

const grid = n => { const out = []; for (let x = 0; x < n; x++) for (let z = 0; z < n; z++) out.push({ x, z, key: x + ',' + z, high: 40 }); return out; };
const tight = { ...cfg, budget: 20 * 100e3 / .75 / cfg.evict + 1, share: .75, queue: 1e9 };

test('with room in the budget every chunk in reach gets the full mesh, however far', () => {
  const entries = grid(40), eye = [8, 40, 8], big = { ...cfg, budget: 1e12, queue: 1e9 };
  const list = S.plan(entries, eye, () => 2, () => true, big, () => false, { reach: 2000 });
  assert.ok(list.length > 0 && list.every(w => w.level === 0), 'no flat meshes while the budget has room');
  assert.equal(list.length, entries.filter(e => Math.hypot(e.x * 16 + 8 - 8, e.high / 2 - 40, e.z * 16 + 8 - 8) <= 2000).length);
  assert.ok([...list.levels.values()].every(l => l === 0));
});

test('past the reach nothing is built; the overview covers it', () => {
  const list = S.plan(grid(60), [8, 40, 8], () => 2, () => true, { ...cfg, queue: 1e9, budget: 1e12 }, () => false, { reach: 300 });
  assert.ok(list.every(w => w.dist <= 300 * cfg.hold));
  assert.ok(![...list.levels.values()].includes(undefined));
  assert.ok(list.levels.size < 60 * 60);
});

test('over the budget the nearest chunks keep detail, the next get flat meshes, the rest the overview', () => {
  const entries = grid(30), eye = [8, 40, 8];
  const list = S.plan(entries, eye, () => 2, () => true, tight, () => false, { reach: 3000, avg0: 100e3, avg1: 25e3 });
  const by = l => entries.filter(e => (list.levels.get(e.key) ?? 2) === l);
  assert.equal(by(0).length, 20, 'as many full meshes as the budget holds');
  assert.ok(by(1).length > 0 && by(2).length > 0);
  const d = e => Math.hypot(e.x * 16 + 8 - 8, e.z * 16 + 8 - 8);
  assert.ok(Math.max(...by(0).map(d)) <= Math.min(...by(1).map(d)) + 1e-6, 'full meshes are the nearest');
  assert.ok(list.every(w => w.level <= 1));
});

test('the plan lists near chunks in view first, then those out of view, nearest first within a class', () => {
  const entries = grid(40), eye = [8, 40, 8], seen = e => e.x <= 3 && e.z <= 3;
  const list = S.plan(entries, eye, () => 2, seen, { ...cfg, queue: 1e9, budget: 1e12 }, () => false, { reach: 2000 });
  const near = w => w.dist < 2000 * .4, kind = w => (seen(w.e) ? (near(w) ? 0 : 1) : near(w) ? 2 : 3);
  for (let i = 1; i < list.length; i++) assert.ok(kind(list[i - 1]) <= kind(list[i]), 'class order');
  for (let i = 1; i < list.length; i++) if (kind(list[i - 1]) === kind(list[i])) assert.ok(list[i - 1].dist <= list[i].dist + 1e-6);
});

test('the plan is bounded and skips what is already as good as wanted', () => {
  const entries = grid(80), eye = [640, 40, 640];
  assert.ok(S.plan(entries, eye, () => 2, () => true, cfg, () => false, { reach: 3000 }).length <= cfg.queue);
  assert.equal(S.plan(entries, eye, () => 0, () => true, { ...cfg, budget: 1e12 }, () => true, { reach: 3000 }).length, 0);
});

test('detail pushed out by the budget asks for a flat mesh once, and a chunk on the edge does not swap places', () => {
  const entries = grid(30), eye = [8, 40, 8], opts = { reach: 3000, avg0: 100e3, avg1: 25e3 };
  const first = S.plan(entries, eye, () => 2, () => true, tight, () => false, opts);
  // Everything planned is now drawn at its level. A second plan from the same eye changes nothing.
  const have = e => first.levels.get(e.key) ?? 2;
  assert.equal(S.plan(entries, eye, have, () => true, tight, () => true, opts).length, 0);
  // The camera moves a little: the full meshes stay full, because drawn detail ranks nearer than it is.
  const nudged = S.plan(entries, [8 + 20, 40, 8], have, () => true, tight, () => true, opts);
  const flipped = entries.filter(e => have(e) === 0 && nudged.levels.get(e.key) !== 0);
  assert.ok(flipped.length <= 3, `${flipped.length} chunks changed level for a nudge`);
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
  assert.equal(gl.live.size, 2, 'small meshes share one buffer');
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
  assert.equal(gl.live.size, 2);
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
  assert.equal(next.made, 2);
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

test('flat and overview colours are the averages of the block textures, not the map colours', () => {
  const grass = PSE.lod.faceColor(2, 0, 0), again = PSE.lod.faceColor(2, 0, 0);
  assert.equal(grass, again, 'cached');
  assert.equal(grass.length, 3);
  assert.ok(grass.every(v => v >= 0 && v <= 255));
  // The textured grass top is a dark green; the map colour is much brighter.
  assert.ok(grass[1] > grass[0] && grass[1] > grass[2], 'green');
  assert.ok(grass[1] < PSE.blockColor(2, 0)[1], 'darker than the map colour');
  // The side of a grass block is different from its top.
  assert.notDeepEqual(PSE.lod.faceColor(2, 0, 1), grass);
  // A block nothing is known about falls back to the map colour.
  assert.deepEqual(PSE.lod.faceColor(4000, 0, 0), PSE.blockColor(4000, 0));
});
test('known sizes are used instead of guesses, and the plan stays under what the card trims down to', () => {
  const entries = grid(12), c = { ...cfg, budget: 1e6, queue: 1e9 }, size = { 0: 50e3, 1: 10e3 };
  const list = S.plan(entries, [8, 40, 8], () => 2, () => true, c, () => false, { reach: 2000, size: (e, l) => size[l] });
  let n = 0; for (const l of list.levels.values()) n += size[l] || 0;
  assert.ok(n <= 1e6 * c.evict, n + ' bytes'); assert.ok(n > 1e6 * c.evict * .8, n + ' bytes');
});
test('a camera that keeps moving does not put the same chunks on the card over and over', () => {
  const entries = grid(40), c = { ...cfg, budget: 4e6 }, bytes = e => 30e3 + (e.x * 7 + e.z * 13) % 40 * 1e3, have = new Map(), flat = new Set(), seen = new Set();
  let puts = 0;
  for (let step = 0; step < 100; step++) {
    const list = S.plan(entries, [100 + step * 4, 40, 320], e => have.get(e.key) ?? 2, () => true, c, e => flat.has(e.key), { reach: 1300, size: (e, l) => (l ? bytes(e) / 4 : bytes(e)) });
    for (const w of list) { puts++; seen.add(w.e.key + w.level); have.set(w.e.key, w.level); if (w.level) flat.add(w.e.key); else flat.delete(w.e.key); }
    for (const [k, l] of have) if ((list.levels.get(k) ?? 2) > l && !list.some(w => w.e.key === k)) { have.delete(k); flat.delete(k); }
  }
  assert.ok(puts < seen.size * 1.5, puts + ' puts of ' + seen.size + ' meshes');
});
test('the overview follows the world it is given, and makes only the tiles a preview touches again', async () => {
  const gen = require('../bench/gen'), world = await PSE.terrain.open(await gen.files(PSE, 'rolling', 32)), all = [[-1e6, -1e6], [1e6, 1e6]];
  const n = 125, s = { w: 5, h: 5, l: 5, blocks: new Uint16Array(n).fill(57), data: new Uint8Array(n), tiles: [] };
  const plain = world.preview(0, ...all), shown = world.preview(0, ...all, { paste: { origin: [20, 100, 20], s } });
  const ov = S.overview(shown, 0, { color: PSE.blockColor, tile: 8 });
  for (const t of ov.pending(0, 0)) ov.build(t);
  assert.equal(ov.chunks.get('1,1').tops[4 * 16 + 4], 104);
  assert.equal(ov.read(plain), 1); assert.ok(ov.chunks.get('1,1').tops[4 * 16 + 4] < 100);
});
test('barriers and structure voids are looked through from far away', async () => {
  const gen = require('../bench/gen'), world = await PSE.terrain.open(await gen.files(PSE, 'mixed', 16)), all = [[-1e6, -1e6], [1e6, 1e6]];
  const meshes = shown => { const ov = S.overview(shown, 0, { color: PSE.lod.faceColor, tile: 8 }); return [...ov.tiles.values()].map(t => { const m = ov.build(t); return m && { key: t.key, box: m.box, parts: m.split.parts, bytes: Buffer.from(m.split.bytes) }; }); };
  // Walls and a roof well above the ground, over land and water, in more than one chunk and tile.
  const w = 200, h = 20, l = 200, s = { w, h, l, blocks: new Uint16Array(w * h * l), data: new Uint8Array(w * h * l), tiles: [] };
  for (let y = 0; y < h; y++) for (let z = 0; z < l; z++) for (let x = 0; x < w; x++) if (y === h - 1 || !x || !z || x === w - 1 || z === l - 1) s.blocks[(y * l + z) * w + x] = x % 3 ? 166 : 217;
  const over = paste => world.preview(0, ...all, { paste: { origin: [-100, 200, -100], s: paste } });
  assert.deepEqual(meshes(over(s)), meshes(world.preview(0, ...all)));
  // A block standing on the ground under the roof is still seen, in its own colour.
  const block = id => { const c = { ...s, blocks: s.blocks.slice(), data: s.data.slice() }; if (!id) c.blocks.fill(0); c.blocks[(4 * l + 90) * w + 90] = 35; c.data[(4 * l + 90) * w + 90] = 14; return c; };
  assert.deepEqual(meshes(over(block(166))), meshes(over(block(0))));
  // Nothing but barriers is nothing to see.
  const only = { surfaces: () => [{ x: 0, z: 0, ids: new Uint16Array(256).fill(166), tops: new Int16Array(256).fill(3) }], copy: () => ({ w: 16, h: 4, l: 16, blocks: new Uint16Array(1024).fill(166), data: new Uint8Array(1024) }) };
  assert.deepEqual(meshes(only), [null]);
});
test('the ledger keeps nothing of an owner that has let everything go', () => {
  const l = new S.Ledger(1e6), owner = { uid: 'a' };
  l.add(owner, 'x', 10); l.remove(owner, 'x');
  assert.ok(!Object.values(l).some(v => v instanceof Set || v instanceof Map ? [...v.values()].includes(owner) : v === owner));
  assert.equal(l.total, 0);
});

test('the residency counts only the changes that can bring something hidden into sight', () => {
  const res = S.residency(fakeGl(), new S.Ledger(1e9)), shut = new Uint8Array(6), open = new Uint8Array(6).fill(63);
  res.put('0,0', 0, split(), box, { links: shut }); res.put('1,0', 0, split(), box, { links: null });
  res.put('0,0', 0, split(), box, { links: new Uint8Array(6) }); res.put('0,0', 1, split(), box, { links: shut }); res.drop('0,0', 0); res.drop('1,0', 0);
  assert.equal(res.opened, 0, 'new, rebuilt as it was, swapped for its flat mesh, or nothing to see through');
  res.put('0,0', 1, split(), box, { links: open });
  assert.equal(res.opened, 1, 'a way through was made');
  res.drop('0,0', 1);
  assert.equal(res.opened, 2, 'a chunk with walls left');
});

test('a tile that lost all its chunks is named, once, so its mesh can be taken off the card', () => {
  const chunk = (x, z) => ({ x, z, tops: new Int16Array(256).fill(3), ids: new Uint16Array(256).fill(2) });
  const near = chunk(0, 0), far = chunk(9, 0), world = list => ({ surfaces: () => list });
  const ov = S.overview(world([near, far]), 0, { color: PSE.blockColor, tile: 8 });
  assert.deepEqual(ov.emptied(), []);
  ov.read(world([near]));
  assert.deepEqual(ov.emptied(), ['1,0']);
  assert.deepEqual(ov.emptied(), []);
});

test('for the whole map no chunk is left to the overview while flat blocks fit, and full meshes get all the room there is', () => {
  const entries = grid(40), room = (full, flat) => ({ ...cfg, whole: true, queue: 1e9, budget: (full * 100e3 + flat * 30e3) / cfg.evict + 1 });
  const count = c => { const n = [0, 0, 0]; for (const l of S.plan(entries, [8, 40, 8], () => 2, () => true, c, () => false, { reach: 8000 }).levels.values()) n[l]++; n[2] = 1600 - n[0] - n[1]; return n; };
  assert.deepEqual(count(room(1600, 0)), [1600, 0, 0]);
  assert.deepEqual(count(room(600, 1000)), [600, 1000, 0]);
  // Not even flat blocks fit everywhere: near is still in full, and far is the overview.
  const [full, , none] = count(room(0, 800)); assert.ok(full > 50 && none > 0);
});

test('meshes in a shared buffer never overlap, room that is given back is used again, and other bases stay apart', () => {
  const gl = fakeGl(), shelf = S.shelf(gl), held = [];
  let seed = 5; const r = n => (seed = Math.imul(seed, 48271) & 0x7fffffff) % n;
  const check = () => {
    for (const p of shelf.pages) {
      const mine = held.filter(m => m.page === p).map(m => [m.first, m.faces]), all = [...mine, ...p.free].sort((a, b) => a[0] - b[0]);
      let at = 0; for (const [first, n] of all) { assert.equal(first, at); at += n; }
      assert.equal(at, p.faces); assert.equal(p.left, p.free.reduce((n, f) => n + f[1], 0));
      for (let i = 1; i < p.free.length; i++) assert.ok(p.free[i - 1][0] + p.free[i - 1][1] < p.free[i][0], 'free stretches are joined');
    }
  };
  for (let i = 0; i < 1500; i++) {
    if (held.length && r(5) < 2) shelf.drop(held.splice(r(held.length), 1)[0]);
    else { const base = [r(2) * 2048, 0], m = shelf.put(new Uint8Array(64 * (1 + r(3000))), base); assert.deepEqual(m.page.base, base); held.push(m); }
    if (i % 50 === 0) check();
  }
  const big = shelf.put(new Uint8Array(64 * 70000), [0, 0]); assert.equal(big.page.faces, 70000); held.push(big); check();
  for (const m of held.splice(0)) shelf.drop(m);
  assert.equal(shelf.pages.length, 0); assert.equal(gl.live.size, 0);
});

test('half empty buffers are put together, a buffer at a time, and every mesh keeps its own bytes', () => {
  const gl = fakeGl(), data = new Map(), bound = {};
  Object.assign(gl, { COPY_READ_BUFFER: 7, COPY_WRITE_BUFFER: 8 });
  const bind = gl.bindBuffer; gl.bindBuffer = (t, b) => { bind(t, b); bound[t] = b; };
  gl.bufferData = (t, d) => { if (t === 1) data.set(bound[t], new Uint8Array(d.byteLength ?? d)); };
  gl.bufferSubData = (t, at, d) => data.get(bound[t]).set(d, at);
  gl.copyBufferSubData = (a, b, from, to, n) => { assert.notEqual(bound[a], bound[b]); data.get(bound[b]).set(data.get(bound[a]).subarray(from, from + n), to); };
  const ledger = new S.Ledger(1e12), res = S.residency(gl, ledger);
  let seed = 9; const r = n => (seed = Math.imul(seed, 48271) & 0x7fffffff) % n;
  for (let i = 0; i < 600; i++) res.put('c' + i, 0, { bytes: new Uint8Array(64 * (500 + r(4000))).fill(i % 251 + 1), parts: [{ glass: false }], base: [(i % 2) * 2048, 0] }, box);
  const full = res.pages();
  for (let i = 0; i < 600; i++) if (r(10) < 7) res.drop('c' + i, 0);
  let steps = 0; while (res.tidy()) assert.ok(++steps < 200, 'it never ends');
  const need = res.list.reduce((n, m) => n + m.faces, 0) / 65536;
  assert.ok(res.pages() < full && res.pages() <= need * 1.25 + 2, `${res.pages()} buffers for ${need.toFixed(1)}`);
  for (const m of res.list) { const at = data.get(m.page.buf).subarray(m.first * 64, (m.first + m.faces) * 64); assert.deepEqual(m.page.base, [(+m.key.slice(1) % 2) * 2048, 0]); assert.ok(at.every(b => b === +m.key.slice(1) % 251 + 1), m.key); }
  assert.equal(res.tidy(), false);
  res.dispose(); assert.equal(gl.live.size, 0);
});

test('for the whole map near chunks stay in full, however little room flat blocks leave', () => {
  const entries = grid(60), n = 3600, flat = 12e3, full = 45e3;
  for (let s = .9; s < 1.2; s += .01) {
    const c = { ...cfg, whole: true, queue: 1e9, budget: n * flat * s / cfg.evict };
    const levels = S.plan(entries, [480, 40, 480], () => 2, () => true, c, () => false, { reach: 8000, avg0: full, avg1: flat }).levels, f = [...levels.values()].filter(l => l === 0).length;
    assert.ok(f > 300, `${f} in full at ${s.toFixed(2)}`); assert.equal(levels.get('30,30'), 0);
  }
});
