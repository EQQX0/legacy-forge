// What cannot be seen from the camera is not drawn, and nothing that can be seen is ever left out.
const { test } = require('node:test');
const assert = require('node:assert');
for (const f of ['mesh', 'caves']) require(`../src/${f}.js`);
const C = PSE.caves;
let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
// A world of side chunks each way and high blocks tall. solid(x, y, z) says where the stone is; round it is open air.
function make(side, high, solid) {
  const n = side * 16, grid = new Uint8Array(n * n * high);
  for (let y = 0; y < high; y++) for (let z = 0; z < n; z++) for (let x = 0; x < n; x++) grid[(y * n + z) * n + x] = solid(x, y, z) ? 1 : 0;
  const at = (x, y, z) => (x < 0 || z < 0 || x >= n || z >= n || y >= high ? 0 : y < 0 ? 1 : grid[(y * n + z) * n + x]);
  const list = [];
  for (let cz = 0; cz < side; cz++) for (let cx = 0; cx < side; cx++) {
    const s = { w: 18, h: high, l: 18, blocks: new Uint16Array(18 * 18 * high) };
    for (let y = 0; y < high; y++) for (let z = 0; z < 18; z++) for (let x = 0; x < 18; x++) s.blocks[(y * 18 + z) * 18 + x] = at(cx * 16 + x - 1, y, cz * 16 + z - 1);
    list.push({ x: cx, z: cz, links: C.links(s), slices: Math.ceil(high / 16) });
  }
  return { list, at, n, high, seen: (x, y, z) => (list[(z >> 4) * side + (x >> 4)].sight >> (y >> 4)) & 1 };
}
// Looks along many lines and says how many blocks were hit in a cube that was called hidden.
function missed(w, eye, lines = 4000) {
  let bad = 0, hits = 0;
  for (let i = 0; i < lines; i++) {
    const v = [rnd() - .5, rnd() - .5, rnd() - .5], len = Math.hypot(...v), hit = PSE.mesh.pick((x, y, z) => w.at(x, y, z) === 1, eye, v.map(q => q / len), 300);
    if (!hit || hit.at[1] < 0) continue;
    hits++; if (!w.seen(...hit.at)) bad++;
  }
  return { bad, hits };
}
const hill = (x, z) => 44 + Math.round(6 * Math.sin(x / 9) + 5 * Math.cos(z / 7));
test('a closed cave is hidden from above and from the side, and there once the camera is in it', () => {
  const hole = (x, y, z) => Math.hypot(x - 40, (y - 10) * 1.5, z - 40) < 9, w = make(5, 64, (x, y, z) => y < hill(x, z) && !hole(x, y, z));
  C.look(w.list, [40, 90, 40]); assert.equal(w.seen(40, 2, 40), 0); assert.equal(w.seen(40, 45, 40), 1); assert.deepEqual(missed(w, [40.5, 90.5, 40.5]).bad, 0);
  C.look(w.list, [40.5, 10.5, 40.5]); assert.equal(w.seen(40, 2, 40), 1); assert.equal(missed(w, [40.5, 10.5, 40.5]).bad, 0);
  assert.equal(w.seen(5, 45, 5), 0, 'from in there the land above is hidden');
});
test('a shaft opens the cave below it', () => {
  const w = make(3, 64, (x, y, z) => y < 50 && !(Math.hypot(x - 24, y - 10, z - 24) < 7) && !(x >= 23 && x <= 25 && z >= 23 && z <= 25));
  C.look(w.list, [24.5, 80.5, 24.5]); assert.equal(w.seen(24, 2, 24), 1);
});
test('nothing that a line of sight reaches is ever called hidden, in worlds full of holes', () => {
  let hits = 0, hidden = 0;
  for (let k = 0; k < 14; k++) {
    const holes = Array.from({ length: 30 + k * 6 }, () => [rnd() * 80, rnd() * 50, rnd() * 80, 2 + rnd() * 5]);
    const w = make(5, 60, (x, y, z) => y < hill(x, z) && !holes.some(h => Math.abs(h[0] - x) < 9 && Math.hypot(h[0] - x, h[1] - y, h[2] - z) < h[3]));
    const eyes = [[rnd() * 80, 70, rnd() * 80], [-40, 30 * rnd(), 200 * rnd()], ...holes.slice(0, 6).map(h => h.slice(0, 3))];
    for (const eye of eyes) {
      if (w.at(...eye.map(Math.floor))) continue;
      C.look(w.list, eye);
      const m = missed(w, eye, 1500); assert.equal(m.bad, 0, 'world ' + k + ' from ' + eye.map(Math.round)); hits += m.hits;
      for (const c of w.list) for (let s = 0; s < 4; s++) if (!(c.sight >> s & 1)) hidden++;
    }
  }
  assert.ok(hits > 20000 && hidden > 100, hits + ' lines, ' + hidden + ' hidden');
});
test('glass and other blocks that can be looked through do not close anything', () => {
  const s = { w: 18, h: 16, l: 18, blocks: new Uint16Array(18 * 18 * 16).fill(20) };
  assert.equal(C.links(s), null);
  s.blocks.fill(1); assert.deepEqual([...C.links(s)], [0, 0, 0, 0, 0, 0]);
});
test('a face belongs to the cube its block is in, on the edge of two cubes too', () => {
  const at = (dir, a, b) => C.span({ dir, box: [0, a, 0, 16, b, 16] });
  assert.equal(at(1, 0, 16), 1); assert.equal(at(1, 16, 32), 2); assert.equal(at(1, 10, 40), 7);
  assert.equal(at(0, 48, 48), 4, 'the top of the block under the edge'); assert.equal(at(5, 48, 48), 8, 'the bottom of the block over it');
  assert.equal(at(0, 48, 50), 12); assert.equal(at(6, 48, 48), 12); assert.equal(at(0, 256, 256), 1 << 15); assert.equal(at(5, 0, 0), 1); assert.equal(C.span({}), 65535);
});
test('every face of a real mesh is in a cube its own block is in', () => {
  for (const f of ['lod', 'meshjobs']) require(`../src/${f}.js`);
  const s = { w: 18, h: 64, l: 18, blocks: new Uint16Array(18 * 18 * 64), data: new Uint8Array(18 * 18 * 64), tiles: [] }, tex = { map: {} };
  for (let y = 0; y < 64; y++) {
    s.blocks.fill(0); s.blocks[(y * 18 + 5) * 18 + 5] = 1;
    for (const p of PSE.mesh.split(PSE.mesh.build(s, { origin: [-1, 0, -1], tex, color: () => [9, 9, 9] }).bytes).parts) assert.ok(C.span(p) >> (y >> 4) & 1, 'y ' + y + ' side ' + p.dir);
  }
});
test('from under the world nothing is hidden: there is no floor to look through', () => {
  const w = make(5, 64, (x, y, z) => y < hill(x, z) && !(Math.hypot(x - 60, y - 20, z - 60) < 7));
  C.look(w.list, [8, -20, 8]);
  for (const c of w.list) assert.equal(c.sight, 65535);
});
