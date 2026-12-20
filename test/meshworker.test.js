// The worker must make the very same bytes as building on the main thread.
const test = require('node:test'), assert = require('node:assert');
const fs = require('fs'), path = require('path');
const { Worker } = require('node:worker_threads');
for (const f of ['nbt', 'zip', 'terrain', 'mesh', 'schematic']) require(`../src/${f}.js`);
require('../data/blocktex.js'); require('../data/tileavg.js'); require('../ui/blocks.js'); require('../src/lod.js'); require('../src/meshjobs.js');
const gen = require('../bench/gen');
const J = PSE.meshJobs, src = path.join(__dirname, '..', 'src');

// The real worker script, given the few things a browser worker has that Node does not.
const SHIM = `
  const { parentPort, workerData: src } = require('node:worker_threads');
  const vm = require('vm'), fs = require('fs'), path = require('path');
  const load = f => { const p = path.join(src, f); vm.runInThisContext(fs.readFileSync(p, 'utf8'), { filename: p }); };
  globalThis.importScripts = (...files) => files.forEach(load);
  globalThis.postMessage = (m, transfer) => parentPort.postMessage(m, transfer);
  load('meshworker.js');
  parentPort.on('message', data => globalThis.onmessage({ data }));
`;
let worker;
const replies = new Map();
test.before(() => new Promise((resolve, reject) => {
  worker = new Worker(SHIM, { eval: true, workerData: src });
  worker.on('error', reject);
  worker.on('message', m => (m.ready ? resolve() : replies.get(m.id)(m)));
}));
test.after(() => worker.terminate());
let ids = 0;
const ask = job => new Promise(resolve => {
  const id = ++ids;
  replies.set(id, resolve);
  worker.postMessage({ ...job, id }, [job.s.blocks.buffer, job.s.data.buffer]);
});

// The signs as world3d numbers them.
function numbering() {
  const written = new Map();
  return lines => { const k = lines.join('\n'); if (!written.has(k)) written.set(k, written.size); return written.get(k); };
}
// What the viewer did before workers: copy, build and split on one thread, numbering signs as build meets them.
function direct(world, dim, c, sign) {
  let top = 0;
  for (const t of c.tops) if (t > top) top = t;
  const x0 = c.x * 16, z0 = c.z * 16;
  const s = world.copy(dim, [x0 - 1, 0, z0 - 1], [x0 + 16, top + 1, z0 + 16]);
  const m = PSE.mesh.build(s, { origin: [x0 - 1, 0, z0 - 1], tex: PSE.blockTextures, color: PSE.blockColor, ground: true, sign });
  return { split: m.count ? PSE.mesh.split(m.bytes) : null, count: m.count };
}
const seen = { chunks: 0, triangles: 0, signs: 0, glass: 0, chests: 0 };
async function same(world, dim, list, what) {
  const a = numbering(), b = numbering();
  for (const c of list) {
    const want = direct(world, dim, c, a), job = J.snapshot(world, dim, c, b);
    seen.signs += job.signs.length;
    seen.chests += job.s.blocks.filter(id => id === 54).length;
    const got = await ask(job), at = `${what} chunk ${c.x},${c.z}`;
    assert.equal(got.error, undefined, at);
    assert.equal(got.count, want.count, at + ' triangles');
    assert.equal(!!got.split, !!want.split, at);
    if (want.split) {
      assert.ok(Buffer.from(got.split.bytes).equals(Buffer.from(want.split.bytes)), at + ' vertex bytes');
      assert.deepEqual(got.split.parts, want.split.parts, at + ' parts');
      seen.glass += want.split.parts.some(p => p.glass);
    }
    seen.chunks++; seen.triangles += want.count / 3;
  }
}
const regions = () => fs.readdirSync(path.join(__dirname, 'fixtures', 'regions')).map(name => ({ name, bytes: new Uint8Array(fs.readFileSync(path.join(__dirname, 'fixtures', 'regions', name))) }));

test('signsIn lists exactly what build asks sign() about, in the same order', async () => {
  const world = await PSE.terrain.open(await gen.files(PSE, 'mixed'));
  let total = 0;
  for (const c of world.surfaces(0)) {
    const asked = [];
    direct(world, 0, c, lines => { asked.push(lines); return 0; });
    let top = 0;
    for (const t of c.tops) if (t > top) top = t;
    const s = world.copy(0, [c.x * 16 - 1, 0, c.z * 16 - 1], [c.x * 16 + 16, top + 1, c.z * 16 + 16]);
    assert.deepEqual(PSE.mesh.signsIn(s), asked, `chunk ${c.x},${c.z}`);
    total += asked.length;
  }
  assert.ok(total > 20, 'the made-up world has signs: ' + total);
});
test('the worker builds a made-up world of every block shape, signs, chests and glass, byte for byte', async () => {
  const world = await PSE.terrain.open(await gen.files(PSE, 'mixed'));
  await same(world, 0, [...world.surfaces(0)], 'mixed');
  assert.ok(seen.signs > 20 && seen.glass > 0 && seen.chests > 0, JSON.stringify(seen));
});
test('the worker builds the real fixture world byte for byte, edge chunks with missing neighbours included', async () => {
  const world = await PSE.terrain.open(regions());
  for (const dim of [0, -1, 1]) await same(world, dim, [...world.surfaces(dim)].filter((c, i) => i % 3 === 0 || Math.abs(c.x) < 4), 'fixture ' + dim);
});
test('the worker builds the decrypted save byte for byte', async () => {
  const found = await PSE.zip.openSave(new Uint8Array(fs.readFileSync(path.join(__dirname, 'fixtures', 'decrypted.zip'))));
  const world = await PSE.terrain.open(found.blocks);
  await same(world, 0, [...world.surfaces(0)].filter((c, i) => i % 9 === 0), 'save');
});
test('the worker builds a building model byte for byte', async () => {
  const s = { w: 3, h: 2, l: 3, blocks: Uint16Array.from({ length: 18 }, (_, i) => [1, 95, 63, 54, 20, 53][i % 6]), data: new Uint8Array(18), tiles: [] };
  const world = PSE.schematic.asWorld(s);
  await same(world, 0, [...world.surfaces()], 'model');
});
test('a build that throws is answered with the reason, and the worker carries on', async () => {
  const bad = await new Promise(resolve => { replies.set(-1, resolve); worker.postMessage({ id: -1, s: null, origin: [0, 0, 0], signs: [] }); });
  assert.match(bad.error, /./);
  const good = await ask({ s: { w: 3, h: 1, l: 3, blocks: Uint16Array.from([0, 0, 0, 0, 1, 0, 0, 0, 0]), data: new Uint8Array(9), tiles: [] }, origin: [0, 0, 0], signs: [] });
  assert.ok(good.count > 0);
});
