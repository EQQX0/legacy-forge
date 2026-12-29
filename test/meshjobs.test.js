// The queue between the world and the workers: nothing stale on screen, nothing built twice, and a way back when workers fail.
const test = require('node:test'), assert = require('node:assert');
for (const f of ['nbt', 'zip', 'terrain', 'mesh', 'schematic']) require(`../src/${f}.js`);
require('../data/blocktex.js'); require('../data/tileavg.js'); require('../ui/blocks.js'); require('../src/lod.js'); require('../src/meshjobs.js');
const gen = require('../bench/gen');
const J = PSE.meshJobs;

let files;
const open = async () => PSE.terrain.open(files ||= await gen.files(PSE, 'mixed'));
const written = new Map();
const sign = lines => { const k = lines.join('\n'); if (!written.has(k)) written.set(k, written.size); return written.get(k); };
test.beforeEach(() => PSE.mesh.forget());

// Workers that answer only when the test says so.
function fakes(opts = {}) {
  const made = [];
  const spawn = () => {
    const w = { jobs: [], dead: false, postMessage(m, transfer) { this.jobs.push(structuredClone(m, { transfer })); }, terminate() { this.dead = true; } };
    w.answer = (i = 0) => { const job = w.jobs.splice(i, 1)[0]; w.onmessage({ data: { id: job.id, ...J.run(job), ms: 1 } }); };
    w.ready = () => w.onmessage({ data: { ready: true } });
    made.push(w);
    return w;
  };
  const pool = J.pool({ spawn, size: 2, ...opts });
  return {
    made, pool,
    live: () => made.filter(w => !w.dead),
    busy: () => made.filter(w => !w.dead && w.jobs.length),
    // Answers until nothing is left, newest first when backwards, so results come back out of order.
    finish(backwards) {
      for (let n = 0; n < 2000; n++) {
        const w = made.find(w => !w.dead && w.jobs.length);
        if (!w) return;
        w.answer(backwards ? w.jobs.length - 1 : 0);
      }
      assert.fail('never finished');
    },
  };
}
// A view that records what is on screen.
function screen(pool, world, opts = {}) {
  const shown = new Map(), log = [];
  const v = J.view(pool, {
    world, dim: 0, sign, focus: opts.focus || (() => ({ x: 0, z: 0 })), visible: opts.visible,
    show: (c, value) => { log.push(c.x + ',' + c.z); shown.set(c.x + ',' + c.z, value); },
    remove: c => shown.delete(c.x + ',' + c.z),
  });
  return { v, shown, log, world };
}
// Every chunk on screen is exactly what the world looks like now.
function current({ shown, world }) {
  let chunks = 0;
  for (const c of world.surfaces(0)) {
    const want = J.run(J.snapshot(world, 0, c, sign)).split, got = shown.get(c.x + ',' + c.z), at = `chunk ${c.x},${c.z}`;
    assert.equal(!!got, !!want, at);
    if (!want) continue;
    chunks++;
    assert.ok(Buffer.from(got.split.bytes).equals(Buffer.from(want.bytes)), at + ' shows other blocks');
  }
  assert.equal(shown.size, chunks);
}
const settle = () => new Promise(resolve => setTimeout(resolve, 40));
// The fallback works in bursts on timers.
async function until(done) { for (let n = 0; n < 500 && !done(); n++) await new Promise(r => setTimeout(r, 10)); assert.ok(done()); }
const all = s => { const p = s.v.progress(); return p.total > 0 && p.done === p.total && !p.waiting; };
const BORDER = [[15, 45, 15], [16, 45, 16]];

test('chunks are built nearest first, two jobs to a worker and never one chunk twice', async () => {
  const f = fakes(), world = await open(), s = screen(f.pool, world, { focus: () => ({ x: 64, z: 64 }) });
  await settle();
  const first = f.made.flatMap(w => w.jobs.map(j => j.origin));
  assert.ok(first.every(([x, , z]) => Math.hypot(x + 1 - 64, z + 1 - 64) <= 24), JSON.stringify(first));
  const seen = new Set();
  for (let n = 0; n < 400 && !all(s); n++) {
    // On a busy computer the world is still being read here.
    if (!f.busy().length) { await settle(); continue; }
    assert.ok(f.pool.inFlight <= 4);
    const w = f.busy()[0], key = w.jobs[0].origin.join();
    assert.ok(!seen.has(key), 'built twice: ' + key);
    seen.add(key);
    w.answer();
  }
  assert.ok(all(s));
  assert.equal(seen.size, world.count(0));
  current(s);
});
test('an edit while its chunk is being built throws that answer away', async () => {
  const f = fakes(), world = await open(), s = screen(f.pool, world);
  await settle();
  // Edit every chunk that is in flight, then let the old answers arrive.
  for (const w of f.made) for (const j of w.jobs) world.fill(0, [j.origin[0] + 5, 50, j.origin[2] + 5], [j.origin[0] + 6, 52, j.origin[2] + 6], 41, 0);
  const stale = f.made[0].jobs[0].origin;
  s.v.refresh(world);
  f.made[0].answer(0);
  assert.ok(!s.shown.has(`${(stale[0] + 1) / 16},${(stale[2] + 1) / 16}`), 'the stale answer was shown');
  f.finish(true);
  current(s);
});
test('an edit while another level of its chunk is being built still changes what is on screen', async () => {
  const f = fakes(), world = await open(), shown = new Map();
  let want = 0;
  const v = J.view(f.pool, { world, dim: 0, sign, auto: false, focus: () => ({ x: 0, z: 0 }), keep: (e, l) => l === want, show: (c, value, i, l) => shown.set(l, value), remove: (c, l) => shown.delete(l) });
  await settle();
  const e = [...v.entries()][0];
  v.want([{ e, level: 0 }]); f.finish();
  assert.ok(shown.get(0));
  // The budget asks for flat blocks, and while they are made the camera comes back and the chunk is edited.
  want = 1; v.want([{ e, level: 1 }]); assert.ok(f.busy().length);
  want = 0; world.fill(0, [e.x * 16 + 5, 50, e.z * 16 + 5], [e.x * 16 + 6, 52, e.z * 16 + 6], 41, 0);
  v.refresh(world); f.finish();
  assert.ok(Buffer.from(shown.get(0).split.bytes).equals(Buffer.from(J.run(J.snapshot(world, 0, e.c, sign)).split.bytes)), 'the old blocks are still shown');
  v.drop();
});
test('edits are caught even when the view was not told about them', async () => {
  const f = fakes(), world = await open(), s = screen(f.pool, world);
  await settle();
  world.fill(0, [0, 40, 0], [40, 90, 40], 57, 0);
  f.finish();
  s.v.refresh(world);
  f.finish();
  current(s);
});
test('rapid edits, undos and doing them again, with answers held back and out of order', async () => {
  const f = fakes(), world = await open(), s = screen(f.pool, world);
  await settle();
  f.finish();
  const edit = () => world.fill(0, ...BORDER, 41, 0);
  for (const step of [edit, () => world.fill(0, [15, 45, 15], [15, 45, 15], 95, 3), () => world.undo(), () => world.undo(), edit, () => world.undo(), edit]) {
    step();
    s.v.refresh(world);
    for (const w of f.busy().slice(0, 1)) w.answer(w.jobs.length - 1);
  }
  f.finish(true);
  current(s);
  world.undo();
  s.v.refresh(world);
  f.finish();
  current(s);
});
test('the old picture stays up until the new one arrives', async () => {
  const f = fakes(), world = await open(), s = screen(f.pool, world);
  await settle();
  f.finish();
  const before = s.shown.get('0,0');
  world.fill(0, [5, 60, 5], [5, 60, 5], 41, 0);
  s.v.refresh(world);
  assert.equal(s.shown.get('0,0'), before);
  f.finish();
  assert.notEqual(s.shown.get('0,0'), before);
  current(s);
});
test('refreshing again and again with nothing changed builds nothing', async () => {
  const f = fakes(), world = await open(), s = screen(f.pool, world);
  await settle();
  f.finish();
  const jobs = f.pool.stats.jobs;
  for (let i = 0; i < 5; i++) s.v.refresh(world);
  assert.equal(f.pool.inFlight, 0);
  assert.equal(f.pool.stats.jobs, jobs);
});
test('a chunk emptied of blocks leaves the screen', async () => {
  const f = fakes(), world = await open(), s = screen(f.pool, world);
  await settle();
  f.finish();
  assert.ok(s.shown.has('2,2'));
  world.fill(0, [32, 0, 32], [47, 255, 47], 0, 0);
  s.v.refresh(world);
  f.finish();
  assert.ok(!s.shown.has('2,2'));
  current(s);
});
// A plain wall of stone, w blocks long, as the Text tool and pictures give the view.
const wall = w => { const n = w * 20 * 4; return PSE.schematic.asWorld({ w, h: 20, l: 4, blocks: new Uint16Array(n).fill(1), data: new Uint8Array(n), tiles: [] }); };
test('a smaller building in the same view leaves nothing of the larger one behind', async () => {
  const f = fakes(), s = screen(f.pool, wall(200));
  await settle(); f.finish(); await until(() => all(s));
  const before = s.shown.size;
  s.world = wall(40); s.v.refresh(s.world);
  await settle(); f.finish(); await until(() => all(s));
  assert.ok(s.shown.size < before);
  current(s);
  s.world = wall(200); s.v.refresh(s.world);
  await settle(); f.finish(); await until(() => all(s));
  assert.equal(s.shown.size, before); current(s);
});
test('an answer for a part that is gone by then is not shown', async () => {
  const f = fakes(), s = screen(f.pool, wall(200));
  await settle();
  // Far parts are being built when the building gets small.
  s.world = wall(10); s.v.refresh(s.world);
  await settle(); f.finish(true); await until(() => all(s));
  current(s);
  assert.equal(s.v.stats().inFlight, 0);
});

test('switching worlds while jobs run shows nothing of the old one and ends the workers', async () => {
  const f = fakes(), old = await open(), a = screen(f.pool, old);
  await settle();
  const workers = [...f.made], late = workers[0].jobs[0];
  a.v.drop();
  await null;
  assert.ok(workers.every(w => w.dead));
  workers[0].onmessage({ data: { id: late.id, ...J.run(late) } });
  assert.equal(a.log.length, 0);
  assert.equal(f.pool.building.size, 0);
  const next = await open(), b = screen(f.pool, next);
  await settle();
  f.finish();
  current(b);
});
test('a view replaced by another keeps the same workers', async () => {
  const f = fakes(), world = await open(), a = screen(f.pool, world);
  await settle();
  // The viewer makes the new view in the same breath as it drops the old one.
  const next = await open();
  a.v.drop();
  const b = screen(f.pool, next);
  await settle();
  assert.equal(f.made.length, 2);
  f.finish();
  current(b);
});
test('two views of the same blocks build each chunk once', async () => {
  const f = fakes(), world = await open(), a = screen(f.pool, world), b = screen(f.pool, world, { visible: () => false });
  await settle();
  f.finish();
  assert.ok(all(a) && all(b));
  assert.equal(f.pool.stats.jobs, world.count(0));
  current(b);
});
test('workers with nothing to do are ended, and started again when there is', async () => {
  const f = fakes({ idle: 10 }), world = await open(), s = screen(f.pool, world);
  await settle();
  f.finish();
  await settle();
  assert.equal(f.pool.size, 0);
  world.fill(0, [5, 60, 5], [5, 60, 5], 41, 0);
  s.v.refresh(world);
  assert.ok(f.busy().length > 0, 'started again');
  f.finish();
  current(s);
});
test('one crash is replaced, and its chunks are built again', async () => {
  const f = fakes(), world = await open(), s = screen(f.pool, world);
  await settle();
  f.made[0].ready();
  f.made[0].onerror({});
  assert.ok(f.made[0].dead && !f.pool.off);
  f.finish();
  current(s);
});
test('a second crash gives up on workers and finishes on the main thread', async () => {
  const f = fakes(), world = await open(), s = screen(f.pool, world);
  await settle();
  for (let i = 0; i < 2; i++) { const w = f.live()[0]; w.ready(); w.onmessageerror({}); }
  assert.ok(f.pool.off && f.made.every(w => w.dead));
  await until(() => all(s));
  current(s);
});
test('a worker that never starts, or cannot be made, means the main thread does it', async () => {
  const f = fakes(), world = await open(), s = screen(f.pool, world);
  await settle();
  f.made[0].onerror({});
  assert.ok(f.pool.off);
  await until(() => all(s));
  current(s);
  PSE.mesh.forget();
  for (const spawn of [() => { throw new Error('SecurityError'); }, false]) {
    const t = screen(J.pool({ spawn }), await open());
    await until(() => all(t));
    current(t);
    PSE.mesh.forget();
  }
});
test('without workers an edit is on screen as soon as the view is refreshed', async () => {
  const world = await open(), s = screen(J.pool({ spawn: false }), world);
  await until(() => all(s));
  world.fill(0, ...BORDER, 41, 0);
  s.v.refresh(world);
  current(s);
});
test('a worker that stops answering is given up on, but not while the tab is hidden', async () => {
  let hidden = true;
  const f = fakes({ timeout: 15, hidden: () => hidden }), world = await open(), s = screen(f.pool, world);
  await settle();
  assert.ok(f.made.every(w => !w.dead), 'given up on while hidden');
  for (const w of f.made) w.ready();
  hidden = false;
  f.pool.rearm();
  await until(() => f.pool.off);
  await until(() => all(s));
  current(s);
});
test('a chunk a worker cannot build is built on the main thread instead', async () => {
  const f = fakes(), world = await open(), s = screen(f.pool, world);
  await settle();
  const job = f.made[0].jobs.shift();
  f.made[0].onmessage({ data: { id: job.id, error: 'boom' } });
  f.finish();
  assert.ok(!f.pool.off);
  current(s);
});

test('the far land goes to the workers one tile at a time, and is made on the page when they break', async () => {
  const posted = [], got = [], local = []; let answer = null, tiles = [1, 2, 3];
  const thread = { terminate() {}, postMessage(m) { posted.push(m); answer = r => thread.onmessage({ data: { id: m.id, ...r } }); } };
  const pool = PSE.meshJobs.pool({ spawn: () => thread, size: 1 });
  const land = PSE.meshJobs.land(pool, { ready: () => tiles.length > 0, next: () => { const tile = tiles.shift(); return { tile, land: { n: tile, H: new Int16Array(4), ID: new Uint16Array(4) } }; },
    done: (t, split) => got.push([t, split]), failed: t => tiles.unshift(t), local: () => local.push(tiles.length) });
  land.pump(); assert.equal(posted.length, 1, 'one at a time'); assert.equal(posted[0].land.n, 1);
  answer({ split: 'a' }); assert.deepEqual(got, [[1, 'a']]); assert.equal(posted.length, 2);
  const warn = console.warn; console.warn = () => {}; answer({ error: 'broke' }); console.warn = warn;
  assert.deepEqual([tiles, local, land.off, posted.length], [[2, 3], [2], true, 2]);
  land.drop();
});
// A building of w by h by l with a shell of stone, a door and a sign in it.
function hut(w = 37, h = 9, l = 21) {
  const N = PSE.nbt, s = { w, h, l, blocks: new Uint16Array(w * h * l), data: new Uint8Array(w * h * l), tiles: [] }, at = (x, y, z) => (y * l + z) * w + x;
  for (let y = 0; y < h; y++) for (let z = 0; z < l; z++) for (let x = 0; x < w; x++) if (!x || !y || !z || x === w - 1 || z === l - 1) s.blocks[at(x, y, z)] = (x + z) % 5 ? 1 : 98;
  s.blocks[at(17, 1, 5)] = 63; s.data[at(17, 1, 5)] = 4;
  s.tiles.push(N.C({ id: N.Str('minecraft:sign'), x: N.I(17), y: N.I(1), z: N.I(5), Text1: N.Str('hello') }));
  s.tiles.push(N.C({ id: N.Str('minecraft:chest'), x: N.I(3), y: N.I(1), z: N.I(5) }));
  return s;
}
const spots = s => { const out = []; for (let x = 0; x < s.w; x += 16) for (let z = 0; z < s.l; z += 16) out.push([x, z]); return out; };
function holding(pool, world, s, at) {
  const shown = new Map(), log = { finished: 0 };
  const p = J.pieces(pool, { take: ([x, z]) => J.piece(world, 0, s.now || s, at, x, z, sign), show: ([x, z], split) => { if (split) shown.set(x + ',' + z, Buffer.from(split.bytes).toString('base64')); else shown.delete(x + ',' + z); }, finished: () => log.finished++ });
  return { p, shown, log };
}
const nothing = { copy: (dim, a, b) => { const [w, h, l] = [0, 1, 2].map(i => b[i] - a[i] + 1); return { w, h, l, blocks: new Uint16Array(w * h * l), data: new Uint8Array(w * h * l) }; } };

test('a held building looks the same from the workers as from the page', async () => {
  const s = hut(), f = fakes(), a = holding(f.pool, nothing, s, [3, 20, -7]);
  a.p.start(spots(s)); f.finish(true);
  const b = holding(J.pool({ spawn: null }), nothing, s, [3, 20, -7]);
  b.p.start(spots(s));
  while (!b.log.finished) await new Promise(r => setTimeout(r, 5));
  assert.equal(a.shown.size, 6);
  assert.deepEqual([...a.shown].sort(), [...b.shown].sort());
  assert.equal(a.log.finished, 1);
  // The chest's contents stay here; what is drawn from a tag goes along.
  assert.deepEqual(J.piece(nothing, 0, s, [0, 0, 0], 16, 0, sign).s.tiles.map(t => t.v.id.v), ['minecraft:sign']);
  a.p.drop(); b.p.drop();
});
test('what the world has already, and what is outside its height, is left out of a held building', () => {
  const s = hut(), same = { copy: (dim, a, b) => { const out = nothing.copy(dim, a, b); for (let y = 0; y < out.h; y++) for (let z = 0; z < out.l; z++) for (let x = 0; x < out.w; x++) {
    const p = [a[0] + x, a[1] + y - 250, a[2] + z], i = (y * out.l + z) * out.w + x, q = (p[1] * s.l + p[2]) * s.w + p[0];
    if (p[0] >= 0 && p[1] >= 0 && p[2] >= 0 && p[0] < s.w && p[1] < s.h && p[2] < s.l) { out.blocks[i] = s.blocks[q]; out.data[i] = s.data[q]; } } return out; } };
  for (const [x, z] of spots(s)) assert.equal(J.piece(same, 0, s, [0, 250, 0], x, z, sign), null);
  const cut = J.piece(nothing, 0, s, [0, 250, 0], 0, 0, sign).s, low = J.piece(nothing, 0, s, [0, -3, 0], 0, 0, sign).s, layer = 18 * 18;
  assert.ok(cut.blocks.subarray(0, 6 * layer).some(b => b) && !cut.blocks.subarray(6 * layer).some(b => b));
  assert.ok(!low.blocks.subarray(0, 3 * layer).some(b => b) && low.blocks.subarray(3 * layer).some(b => b));
  assert.equal(J.piece(nothing, 0, s, [0, 300, 0], 0, 0, sign), null);
});
test('a building turned or let go while it is being drawn shows nothing of the old one', () => {
  const one = hut(), two = hut(21, 9, 37), s = { now: one }, f = fakes(), a = holding(f.pool, nothing, s, [0, 5, 0]);
  a.p.start(spots(one)); f.made[0].answer();
  s.now = two; a.shown.clear(); a.p.start(spots(two)); f.finish(true);
  const b = holding(fakes().pool, nothing, two, [0, 5, 0]);
  assert.equal(a.log.finished, 1); assert.equal(a.shown.size, 6);
  a.p.start(spots(two)); a.shown.clear(); a.p.start([]); f.finish();
  assert.equal(a.shown.size, 0);
  a.p.drop(); b.p.drop();
});
test('a held building is finished when a worker breaks, and when all of them do', async () => {
  for (const breaks of [1, 2]) {
    const s = hut(), f = fakes(), a = holding(f.pool, nothing, s, [0, 5, 0]);
    f.made.forEach(w => w.ready());
    a.p.start(spots(s));
    for (let n = 0; n < breaks; n++) { const w = f.live()[0]; w.ready(); w.onerror({}); }
    f.finish();
    for (let n = 0; n < 100 && !a.log.finished; n++) await new Promise(r => setTimeout(r, 5));
    assert.equal(a.shown.size, 6); assert.equal(a.log.finished, 1);
    a.p.drop();
  }
});

test('answers that come together share one stretch of time, and the rest follows a moment later', async () => {
  const world = await open(), copy = world.copy;
  let copies = 0;
  world.copy = function (...a) { const until = performance.now() + 3; while (performance.now() < until); copies++; return copy.apply(this, a); };
  const f = fakes({ size: 4, share: () => 5 }), s = screen(f.pool, world);
  // The heights are read in slices first, and then every worker gets its first jobs.
  for (let i = 0; i < 100 && f.made.reduce((n, w) => n + w.jobs.length, 0) < 8; i++) await new Promise(r => setTimeout(r, 10));
  assert.equal(f.made.reduce((n, w) => n + w.jobs.length, 0), 8);
  await new Promise(r => setTimeout(r, 40));
  // Built beforehand, as real workers do it at the same time.
  const answers = f.made.flatMap(w => w.jobs.splice(0).map(job => [w, { data: { id: job.id, ...J.run(job), ms: 1 } }]));
  copies = 0;
  for (const [w, answer] of answers) w.onmessage(answer);
  assert.ok(copies >= 1 && copies <= 3, copies + ' copies in one go');
  for (let i = 0; i < 300 && s.v.progress().done < s.v.progress().total; i++) { f.finish(); await new Promise(r => setTimeout(r, 5)); }
  world.copy = copy;
  current(s);
  s.v.drop();
});
