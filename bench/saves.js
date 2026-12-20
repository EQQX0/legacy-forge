// Loads real decrypted save zips with the original engine and the working tree, edits both the same way, undoes,
// exports, and reopens the exports. The zips are only read. This does not show that a PS4 accepts them.
// node bench/saves.js path/to/Decrypted-Saves.zip [more.zip ...]
const assert = require('assert'), fs = require('fs'), load = require('./load');
const was = load('48781ec'), now = load();
const bytes = (a, b, what) => assert.ok(Buffer.from(a.buffer, a.byteOffset, a.byteLength).equals(Buffer.from(b.buffer, b.byteOffset, b.byteLength)), 'different: ' + what);
const json = v => JSON.stringify(v, (k, x) => (typeof x === 'bigint' ? x + 'n' : x));
const sorted = l => l.map(json).sort();
function same(x, y, what) {
  assert.deepStrictEqual([x.w, x.h, x.l], [y.w, y.h, y.l], what);
  bytes(x.blocks, y.blocks, what + ' blocks'); bytes(x.data, y.data, what + ' data');
  assert.deepStrictEqual(sorted(x.tiles), sorted(y.tiles), what + ' chests and signs');
}
const DIMS = [0, -1, 1];
// Every chunk, full height.
const areas = w => DIMS.flatMap(dim => [...w.surfaces(dim)].map(c => ({ dim, a: [c.x * 16, 0, c.z * 16], b: [c.x * 16 + 15, 255, c.z * 16 + 15] })));
function sameWorld(a, b, list, what) {
  for (const k of list) same(a.copy(k.dim, k.a, k.b), b.copy(k.dim, k.a, k.b), `${what} chunk ${k.dim}:${k.a[0] >> 4},${k.a[2] >> 4}`);
  for (const dim of DIMS) { assert.deepStrictEqual(sorted(a.gateways(dim)), sorted(b.gateways(dim)), what + ' teleports'); assert.deepStrictEqual(sorted(a.containers(dim)), sorted(b.containers(dim)), what + ' chests'); }
}
let seed = 5;
const r = n => Math.floor((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296 * n);

async function check(path) {
  const zip = new Uint8Array(fs.readFileSync(path)), found = await now.zip.openSave(zip), files = found.blocks;
  const open = (P, list = files) => P.terrain.open(list.map(f => ({ name: f.name, bytes: f.bytes.slice() })));
  const a = await open(was), b = await open(now), all = areas(a);
  console.log(`\n${path}\n  ${files.length} region files, ${DIMS.map(d => b.count(d)).join(' / ')} chunks (overworld / nether / end)`);
  assert.deepStrictEqual(DIMS.map(d => a.count(d)), DIMS.map(d => b.count(d)));
  assert.strictEqual(b.selfCheck().bad, 0);
  sameWorld(a, b, all, 'as opened');
  console.log('  load: every chunk, full height, reads the same in both;', all.length, 'chunks');

  // Random boxes, corners either way round, partly above, below and outside the world.
  const xs = all.filter(k => k.dim === 0).map(k => k.a[0]), zs = all.filter(k => k.dim === 0).map(k => k.a[2]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs) + 15, z0 = Math.min(...zs), z1 = Math.max(...zs) + 15;
  let looked = 0;
  for (let i = 0; i < 1500; i++) {
    const p = [x0 - 10 + r(x1 - x0 + 20), r(300) - 20, z0 - 10 + r(z1 - z0 + 20)], q = [r(50) - 25, r(30) - 15, r(50) - 25].map((v, k) => p[k] + v);
    const box = b.copy(0, p, q);
    same(a.copy(0, p, q), box, 'box ' + i);
    for (let n = 0; n < 20; n++) {
      const at = [r(box.w), r(box.h), r(box.l)], o = (at[1] * box.l + at[2]) * box.w + at[0], w = at.map((v, k) => v + Math.min(p[k], q[k]));
      if (w[1] < 0 || w[1] > 255) continue;
      const g = b.get(0, ...w);
      assert.ok(g.id === box.blocks[o] && g.data === box.data[o], 'copy disagrees with get at ' + w);
      looked++;
    }
  }
  console.log('  copy: 1500 random boxes the same;', looked, 'blocks agree with get()');

  const mid = [(x0 + x1) >> 1, 20, (z0 + z1) >> 1], at = (x, y, z) => [mid[0] + x, y, mid[2] + z];
  const steps = [
    ['fill', 0, at(-40, 10, -40), at(40, 24, 40), 5, 2],
    ['fill', 0, at(-30, 12, -30), at(30, 20, 30), 35, 14, { id: 5, data: 2 }, 'walls'],
    ['teleport', 0, at(1, 40, 1), [100, 60, -100]],
    ['addChest', 0, at(5, 40, 5)],
    ['moveTeleport', 0, at(1, 40, 1), at(2, 40, 2)],
    ['paste', 0, at(-9, 30, -9), { w: 3, h: 2, l: 3, blocks: Uint16Array.from({ length: 18 }, (_, i) => [1, 0, 18, 44, 53, 95][i % 6]), data: Uint8Array.from({ length: 18 }, (_, i) => i % 4), tiles: [] }, { air: true }],
    ['fill', 0, at(0, 25, 0), at(20, 28, 20), 98, 1],
  ];
  const touched = all.filter(k => k.dim === 0 && Math.abs(k.a[0] - mid[0]) <= 64 && Math.abs(k.a[2] - mid[2]) <= 64);
  for (const [i, [op, ...args]] of steps.entries()) {
    assert.strictEqual(a[op](...args) + '', b[op](...args) + '', `step ${i} ${op}`);
    assert.ok(a.edits() === b.edits());
    sameWorld(a, b, touched, `after step ${i} ${op}`);
  }
  console.log('  edit:', steps.map(s => s[0]).join(', '), '- the same after each step');

  // Copy an area with chests and signs spread over several chunks and paste it across new chunk borders.
  for (const [x, z] of [[-4, -4], [20, -3], [-2, 19], [21, 22], [6, 9]]) { a.addChest(0, at(x, 50, z)); b.addChest(0, at(x, 50, z)); }
  const [sa, sb] = [a, b].map(w => w.copy(0, at(-8, 49, -8), at(24, 52, 24)));
  same(sa, sb, 'copy with chests');
  assert.ok(sb.tiles.length >= 5);
  const order = l => l.map(json).join() === sa.tiles.map(json).join();
  assert.strictEqual(a.paste(0, at(-61, 60, -57), sa, {}), b.paste(0, at(-61, 60, -57), sb, {}));
  const near = all.filter(k => k.dim === 0 && Math.abs(k.a[0] - mid[0]) <= 96 && Math.abs(k.a[2] - mid[2]) <= 96);
  sameWorld(a, b, near, 'after pasting chests');
  console.log('  paste:', sb.tiles.length, 'chests and signs, the same', order(sb.tiles) ? 'and in the same order' : 'but listed in another order');

  const exported = async (x, y, what) => {
    const ex = await x.export(), ey = await y.export();
    assert.deepStrictEqual(ex.map(f => f.name), ey.map(f => f.name), what);
    ex.forEach((f, i) => bytes(f.bytes, ey[i].bytes, what + ' ' + f.name));
    return ey;
  };
  // What the decrypt bot would hand back after the exported files are put into the save.
  const reopen = async (out, what) => {
    const merged = files.map(f => out.find(o => o.name === f.name) || f), c = await open(now, merged), d = await open(was, merged);
    assert.strictEqual(c.selfCheck().bad, 0);
    assert.deepStrictEqual(DIMS.map(n => c.count(n)), DIMS.map(n => b.count(n)), what + ' chunk count');
    sameWorld(b, c, all, what + ', reopened here');
    sameWorld(b, d, all, what + ', reopened by the original');
  };
  let out = await exported(a, b, 'export of the edits');
  await reopen(out, 'edits');
  console.log('  export:', out.map(f => f.name).join(', '), '- identical bytes; reopened, every chunk matches');

  // Dumped work survives being restored, as after a browser refresh.
  const again = await open(now);
  again.restore(b.dump());
  sameWorld(b, again, touched, 'restored');
  console.log('  refresh: dumped work restores the same');

  for (let i = a.edits(); i--;) { assert.strictEqual(a.undo(), b.undo()); }
  sameWorld(a, b, touched, 'after undo');
  const fresh = await open(now);
  sameWorld(fresh, b, all, 'undone against as opened');
  assert.deepStrictEqual(await b.export(), []);
  console.log('  undo: back to the save as opened, and nothing is exported');

  // Rewrite every chunk that has bedrock, so the whole world goes through the grid reader and writer.
  const all0 = [[x0, 0, z0], [x1, 0, z1]];
  const n = a.fill(0, ...all0, 7, 0, { id: 7 });
  assert.strictEqual(b.fill(0, ...all0, 7, 0, { id: 7 }), n);
  if (n) {
    out = await exported(a, b, 'export with every chunk rewritten');
    await reopen(out, 'every chunk rewritten');
    console.log('  rewrite:', n, 'bedrock blocks set again; every chunk rebuilt, exported identically and reopened');
    a.undo(); b.undo();
  }
}
(async () => {
  const paths = process.argv.slice(2);
  if (!paths.length) return console.log('Give the path of a Decrypted-Saves zip');
  for (const p of paths) await check(p);
  console.log('\nall save checks passed');
})().catch(e => { console.error(e.message.slice(0, 500)); process.exit(1); });
