// A view that builds only what the camera wants: jobs, stale answers, edits and undo while streaming.
const test = require('node:test'), assert = require('node:assert');
for (const f of ['nbt', 'zip', 'terrain', 'mesh', 'lod']) require(`../src/${f}.js`);
require('../data/blocktex.js'); require('../data/tileavg.js'); require('../ui/blocks.js'); require('../src/meshjobs.js');
const gen = require('../bench/gen');
const J = PSE.meshJobs;
let files;
const open = async () => PSE.terrain.open(files ||= await gen.files(PSE, 'mixed'));
const sign = () => 0;
test.beforeEach(() => PSE.mesh.forget());

function fakes() {
  const made = [];
  const spawn = () => {
    const w = { jobs: [], dead: false, postMessage(m, transfer) { this.jobs.push(structuredClone(m, { transfer })); }, terminate() { this.dead = true; } };
    w.answer = (i = 0) => { const job = w.jobs.splice(i, 1)[0]; w.onmessage({ data: { id: job.id, ...J.run(job), ms: 1 } }); return job; };
    w.ready = () => w.onmessage({ data: { ready: true } });
    made.push(w);
    return w;
  };
  const pool = J.pool({ spawn, size: 2 });
  const jobs = () => made.flatMap(w => w.jobs);
  const finish = () => { for (let n = 0; n < 4000; n++) { const w = made.find(w => !w.dead && w.jobs.length); if (!w) return; w.answer(0); } assert.fail('never finished'); };
  return { made, pool, jobs, finish };
}
// A streaming screen: remembers what is shown at each level.
function screen(pool, world, keep = () => true) {
  const shown = new Map(), log = [];
  const v = J.view(pool, {
    world, dim: 0, sign, auto: false, keep, focus: () => ({ x: 0, z: 0 }),
    show: (c, value, index, level) => { log.push(`${c.x},${c.z}#${level}`); shown.set(`${c.x},${c.z}#${level}`, value); },
    remove: (c, level) => { for (const l of level == null ? [0, 1] : [level]) shown.delete(`${c.x},${c.z}#${l}`); },
  });
  return { v, shown, log, world };
}
const settle = () => new Promise(resolve => setTimeout(resolve, 40));
const list = (v, keys, level = 0) => keys.map(k => ({ e: v.get(k), level }));
const keysOf = world => [...world.surfaces(0)].map(c => c.x + ',' + c.z);

test('nothing is built until the camera asks, and then only what it asked for, in its order', async () => {
  const f = fakes(), world = await open(), s = screen(f.pool, world);
  await settle();
  assert.equal(f.jobs().length, 0, 'no jobs before want()');
  const keys = keysOf(world).slice(0, 6);
  s.v.want(list(s.v, keys));
  f.finish();
  assert.deepEqual([...s.shown.keys()].map(k => k.split('#')[0]).sort(), keys.filter(k => s.shown.has(k + '#0')).sort());
  assert.ok(s.log.length <= 6);
  assert.ok(f.made.every(w => w.jobs.length === 0));
});

test('a new want replaces the waiting list, so chunks the camera left behind are never built', async () => {
  const f = fakes(), world = await open(), s = screen(f.pool, world);
  await settle();
  const keys = keysOf(world);
  s.v.want(list(s.v, keys.slice(0, 40)));
  // Two workers hold four or so jobs; the rest wait. Ask for something else.
  const sent = f.jobs().length;
  s.v.want(list(s.v, keys.slice(40, 44)));
  f.finish();
  const built = new Set([...s.shown.keys()].map(k => k.split('#')[0]));
  const left = keys.slice(4, 40).filter(k => built.has(k));
  assert.ok(left.length === 0, `built ${left.length} chunks nobody wanted any more`);
  assert.ok(sent < 40);
});

test('an answer for a chunk the camera has since left is cached but not drawn', async () => {
  const f = fakes(), world = await open(), s = screen(f.pool, world, () => false);
  await settle();
  s.v.want(list(s.v, keysOf(world).slice(0, 8)));
  f.finish();
  assert.equal(s.shown.size, 0);
  // Asking again uses the cache: no job goes to a worker.
  const keep = true;
  const t = screen(f.pool, world, () => keep);
  await settle();
  t.v.want(list(t.v, keysOf(world).slice(0, 8)));
  assert.equal(f.jobs().length, 0, 'answered from the cache');
  assert.ok(t.shown.size > 0);
});

test('a chunk is never asked for twice while its job is out', async () => {
  const f = fakes(), world = await open(), s = screen(f.pool, world);
  await settle();
  const keys = keysOf(world).slice(0, 12);
  for (let i = 0; i < 5; i++) s.v.want(list(s.v, keys));
  const ids = f.jobs().map(j => j.origin.join());
  assert.equal(new Set(ids).size, ids.length, 'duplicate jobs');
});

test('flat and detailed meshes of one chunk are separate jobs and the detailed one replaces the flat one', async () => {
  const f = fakes(), world = await open(), s = screen(f.pool, world);
  await settle();
  const key = keysOf(world).find(k => J.run(J.snapshot(world, 0, s.v.get(k).c, sign, 1)).split);
  s.v.want(list(s.v, [key], 1));
  f.finish();
  assert.ok(s.shown.has(key + '#1'));
  s.v.want(list(s.v, [key], 0));
  f.finish();
  assert.ok(s.shown.has(key + '#0'));
  assert.ok(!s.shown.has(key + '#1'), 'the flat one is gone once the detailed one is up');
});

test('an edit while streaming rebuilds the chunks on screen and throws away the old answers', async () => {
  const f = fakes(), world = await open(), s = screen(f.pool, world);
  await settle();
  const keys = keysOf(world).slice(0, 10);
  s.v.want(list(s.v, keys));
  f.finish();
  const before = new Map(s.shown);
  world.fill(0, [0, 40, 0], [60, 90, 60], 57, 0);
  s.v.refresh(world);
  f.finish();
  for (const c of world.surfaces(0)) {
    const k = c.x + ',' + c.z + '#0';
    if (!s.shown.has(k)) continue;
    const want = J.run(J.snapshot(world, 0, c, sign)).split;
    assert.ok(want && Buffer.from(s.shown.get(k).split.bytes).equals(Buffer.from(want.bytes)), 'stale mesh on screen at ' + k);
  }
  assert.ok([...s.shown].some(([k, v]) => before.get(k) && v !== before.get(k)), 'something was rebuilt');
});

test('an edit to a chunk that is not on screen costs nothing now and shows up when it is wanted', async () => {
  const f = fakes(), world = await open(), s = screen(f.pool, world);
  await settle();
  const keys = keysOf(world);
  world.fill(0, [0, 40, 0], [30, 90, 30], 57, 0);
  s.v.refresh(world);
  assert.equal(f.jobs().length, 0, 'no job for chunks nobody sees');
  s.v.want(list(s.v, keys.slice(0, 6)));
  f.finish();
  for (const c of world.surfaces(0)) {
    const k = c.x + ',' + c.z + '#0';
    if (s.shown.has(k)) assert.ok(Buffer.from(s.shown.get(k).split.bytes).equals(Buffer.from(J.run(J.snapshot(world, 0, c, sign)).split.bytes)));
  }
});

test('undo while a rebuild is still out leaves the screen matching the world', async () => {
  const f = fakes(), world = await open(), s = screen(f.pool, world);
  await settle();
  const keys = keysOf(world).slice(0, 10);
  s.v.want(list(s.v, keys));
  f.finish();
  const original = new Map(s.shown);
  world.fill(0, [0, 40, 0], [60, 90, 60], 57, 0);
  s.v.refresh(world);
  // Answers are held back; the edit is undone.
  world.undo();
  s.v.refresh(world);
  f.finish();
  for (const [k, v] of s.shown) assert.ok(Buffer.from(v.split.bytes).equals(Buffer.from(original.get(k).split.bytes)), 'undone chunk differs at ' + k);
});

test('a chunk that was let go is built again from the cache when it is wanted back', async () => {
  const f = fakes(), world = await open(), s = screen(f.pool, world);
  await settle();
  const keys = keysOf(world).slice(0, 6);
  s.v.want(list(s.v, keys));
  f.finish();
  const key = [...s.shown.keys()][0].split('#')[0];
  s.shown.delete(key + '#0'); s.v.evicted(key, 0);
  s.v.want(list(s.v, [key]));
  assert.equal(f.jobs().length, 0, 'came from the cache, not a worker');
  assert.ok(s.shown.has(key + '#0'));
});

test('dropping a view while jobs are out shows nothing more and leaves the pool usable', async () => {
  const f = fakes(), world = await open(), s = screen(f.pool, world);
  await settle();
  s.v.want(list(s.v, keysOf(world).slice(0, 20)));
  const out = f.jobs().length;
  assert.ok(out > 0);
  s.v.drop();
  const seen = s.shown.size;
  f.finish();
  assert.equal(s.shown.size, seen, 'answers after the drop were shown');
  const t = screen(f.pool, world);
  await settle();
  t.v.want(list(t.v, keysOf(world).slice(0, 3)));
  f.finish();
  assert.ok(t.shown.size > 0);
});

test('two views of the same world each get their chunks and build each once', async () => {
  const f = fakes(), world = await open(), a = screen(f.pool, world), b = screen(f.pool, world);
  await settle();
  const keys = keysOf(world).slice(0, 10);
  a.v.want(list(a.v, keys)); b.v.want(list(b.v, keys));
  f.finish();
  assert.deepEqual([...a.shown.keys()].sort(), [...b.shown.keys()].sort());
  assert.ok(f.pool.stats.jobs <= keys.length + 2, `jobs ${f.pool.stats.jobs}`);
});

test('detail that has to make room is swapped for a flat mesh, and then nothing is left to do', async () => {
  let detail = true;
  const f = fakes(), world = await open(), s = screen(f.pool, world, (e, level) => detail || level > 0);
  await settle();
  const keys = keysOf(world).slice(0, 4);
  s.v.want(list(s.v, keys)); f.finish();
  const drawn = keys.filter(k => s.shown.has(k + '#0'));
  assert.ok(drawn.length);
  s.v.want(list(s.v, drawn, 1)); assert.equal(f.jobs().length, 0, 'detail that may stay is good enough');
  detail = false;
  s.v.want(list(s.v, drawn, 1)); f.finish();
  for (const k of drawn) assert.ok(s.shown.has(k + '#1'), k);
  for (const k of drawn) { s.shown.delete(k + '#0'); s.v.evicted(k, 0); }
  s.v.want(list(s.v, drawn, 1));
  assert.deepEqual([f.jobs().length, s.v.stats().queued], [0, 0]);
});

test('an answer that came too late, or was for another level, is asked for again by itself', async () => {
  const f = fakes(), world = await open(), s = screen(f.pool, world);
  await settle();
  const key = keysOf(world).find(k => k === '3,3') || keysOf(world)[0], [x, z] = key.split(',').map(Number);
  s.v.want(list(s.v, [key]));
  world.fill(0, [x * 16 + 8, 50, z * 16 + 8], [x * 16 + 8, 50, z * 16 + 8], 41, 0);
  s.v.refresh(world); f.finish();
  assert.ok(s.shown.has(key + '#0'), 'shown after an edit during its first build');
  const g = fakes(), t = screen(g.pool, world); PSE.mesh.forget(); await settle();
  t.v.want(list(t.v, [key], 1)); t.v.want(list(t.v, [key], 0)); g.finish();
  assert.ok(t.shown.has(key + '#0'), 'full detail follows the flat blocks');
});
test('a chunk a worker failed on is built on the page', async () => {
  const f = fakes(), world = await open(), s = screen(f.pool, world), warn = console.warn;
  await settle();
  const key = keysOf(world)[0]; s.v.want(list(s.v, [key]));
  const w = f.made.find(w => w.jobs.length), job = w.jobs.shift();
  console.warn = () => {}; try { w.onmessage({ data: { id: job.id, error: 'made up' } }); f.finish(); } finally { console.warn = warn; }
  assert.ok(s.shown.has(key + '#0'));
});
