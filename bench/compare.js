// Checks that the working tree makes the same blocks, triangles and pictures as another version.
// node bench/compare.js [git ref, default 48781ec]
const assert = require('assert'), load = require('./load'), C = require('./common');
const ref = process.argv[2] || '48781ec', was = load(ref), now = load();
const json = v => JSON.stringify(v, (k, x) => (typeof x === 'bigint' ? x + 'n' : x));
const same = (a, b, what) => { if (Buffer.compare(Buffer.from(a.buffer, a.byteOffset, a.byteLength), Buffer.from(b.buffer, b.byteOffset, b.byteLength))) assert.fail('different: ' + what); };
function copies(a, b, what) {
  assert.deepStrictEqual([a.w, a.h, a.l], [b.w, b.h, b.l], what);
  same(a.blocks, b.blocks, what + ' blocks'); same(a.data, b.data, what + ' data');
  // Chunks finish unpacking in no fixed order, so neither do chests and signs from different chunks.
  assert.deepStrictEqual(a.tiles.map(json).sort(), b.tiles.map(json).sort(), what + ' chests and signs');
}
// The order of triangles only matters among those facing the same way (and among all glass), so compare those sequences.
function sequences(split, ranges) {
  const out = {};
  for (const p of split.parts) {
    if (ranges && !ranges.some(([f, n]) => p.first >= f && p.first + p.count <= f + n)) continue;
    const key = p.glass ? 'glass' : 'solid' + p.dir;
    (out[key] ||= []).push(Buffer.from(split.bytes.buffer, split.bytes.byteOffset + p.first * 16, p.count * 16));
  }
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, Buffer.concat(v).toString('base64')]));
}
const total = { chunks: 0, triangles: 0, views: 0 };
function meshes(sa, sb, c, what, extra) {
  const a = C.build(was, sa, c, extra), b = C.build(now, sb, c, extra);
  same(a.bytes, b.bytes, what + ' mesh');
  const x = was.mesh.split(a.bytes), y = now.mesh.split(b.bytes);
  assert.deepStrictEqual(sequences(y), sequences(x), what + ' split');
  total.chunks++; total.triangles += a.count / 3;
  return { x, y };
}

async function worlds() {
  for (const kind of C.gen.KINDS) {
    const files = await C.gen.files(was, kind), a = await C.open(was, files), b = await C.open(now, files);
    const sa = C.pick(a, true), sb = C.pick(b, true), olds = [], news = [];
    for (let i = 0; i < sa.length; i++) {
      const x = C.copy(a, sa[i]), y = C.copy(b, sb[i]);
      copies(x, y, `${kind} chunk ${sa[i].x},${sa[i].z}`);
      const m = meshes(x, y, sa[i], `${kind} chunk ${sa[i].x},${sa[i].z}`);
      if (olds.length < 64 && m.x.parts.length) {
        const bx = C.meshBox(sa[i]);
        olds.push({ box: bx, parts: m.x.parts, split: m.x, glass: m.x.parts.some(p => p.glass) }); news.push({ box: bx, parts: m.y.parts, split: m.y, glass: m.y.parts.some(p => p.glass) });
      }
    }
    // The same triangles are drawn from any camera.
    for (const cam of C.views([olds[0]?.box[0] ?? 0, 30, olds[0]?.box[2] ?? 0], olds.length ? 60 : 0)) {
      const seen = [new Map(), new Map()];
      for (const [i, [PSE, list]] of [[was, olds], [now, news]].entries()) C.frame(PSE, list, cam, (f, n, m) => { const k = list.indexOf(m); (seen[i].get(k) || seen[i].set(k, []).get(k)).push([f, n]); });
      assert.deepStrictEqual([...seen[1].keys()].sort(), [...seen[0].keys()].sort(), kind + ' chunks on screen');
      for (const [k, r] of seen[0]) assert.deepStrictEqual(sequences(news[k].split, seen[1].get(k)), sequences(olds[k].split, r), kind + ' triangles on screen');
      total.views++;
    }
    console.log(kind.padEnd(8), 'same,', sa.length, 'chunks');
  }
}

// Every block number with every data value, packed together, so hidden-block skipping meets every shape.
function fuzz() {
  let seed = 1;
  const r = n => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) % (n * 65536) >> 16;
  const solids = [1, 2, 3, 5, 20, 95, 18, 9];
  for (let round = 0; round < 400; round++) {
    const w = 8, h = 8, l = 8, s = { w, h, l, blocks: new Uint16Array(w * h * l), data: new Uint8Array(w * h * l), tiles: [] };
    // Some rounds are mostly one solid or see-through block, so that blocks end up buried.
    const main = solids[round % solids.length], mix = [0, .03, .15, .6][round % 4];
    for (let i = 0; i < w * h * l; i++) {
      const odd = r(1000) < mix * 1000;
      s.blocks[i] = odd ? (r(8) ? 1 + r(364) : 0) : main; s.data[i] = odd || r(4) === 0 ? r(16) : 0;
    }
    if (round % 2) s.tiles = [{ v: { id: { v: 'Sign' }, x: { v: 3 }, y: { v: 3 }, z: { v: 3 }, Text1: { v: 'hi' } } }];
    meshes(s, s, { x: 2, z: -3 }, 'fuzz ' + round, { ground: round % 3 === 0, join: round % 5 !== 0 });
  }
  console.log('fuzz     same, 400 boxes');
}

// The same edits on both, looking after every step, so a stale cache would show.
async function edits() {
  const files = await C.gen.files(was, 'mixed'), a = await C.open(was, files), b = await C.open(now, files);
  const sorted = l => l.map(json).sort();
  const look = w => ({ box: w.copy(0, [0, 0, 0], [47, 63, 47]), gates: sorted(w.gateways(0)), chests: sorted(w.containers(0)), dest: w.destination(0, 5, 50, 5), moved: w.destination(0, 9, 50, 9) });
  const steps = [['teleport', 0, [5, 50, 5], [100, 20, -60]], ['addChest', 0, [6, 50, 6], []], ['moveTeleport', 0, [5, 50, 5], [9, 50, 9]], ['fill', 0, [0, 40, 0], [20, 55, 20], 57, 0],
    ['undo'], ['undo'], ['fill', 0, [2, 20, 2], [30, 40, 30], 95, 3], ['paste', 0, [3, 40, 3], { w: 1, h: 1, l: 1, blocks: Uint16Array.from([63]), data: new Uint8Array(1), tiles: [] }], ['undo'], ['undo'], ['undo'], ['undo']];
  for (const [i, [op, ...args]] of [['stamp'], ...steps].entries()) {
    assert.strictEqual(a[op](...args) + '', b[op](...args) + '', 'step ' + i + ' ' + op);
    for (let again = 0; again < 2; again++) { const x = look(a), y = look(b); copies(x.box, y.box, 'step ' + i + ' ' + op); delete x.box; delete y.box; assert.strictEqual(json(y), json(x), 'step ' + i + ' ' + op); }
  }
  console.log('edits    same,', steps.length, 'steps with undo');
}

(async () => { await worlds(); fuzz(); await edits(); console.log('identical to', ref, total); })().catch(e => { console.error(e.message.slice(0, 600)); process.exit(1); });
