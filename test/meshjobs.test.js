// The queue between the world and the workers: nothing stale on screen, nothing built twice, and a way back when workers fail.
const test = require('node:test'), assert = require('node:assert');
for (const f of ['nbt', 'zip', 'terrain', 'mesh']) require(`../src/${f}.js`);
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
