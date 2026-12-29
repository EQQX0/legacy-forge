const { test } = require('node:test');
const assert = require('node:assert');
require('../src/shapes.js');
const P = PSE.shapes, SHAPES = ['box', 'open', 'walls', 'floor', 'top', 'inside', 'sphere', 'dome', 'cylinder', 'cone', 'pyramid', 'torus', 'arch', 'diamond'];
const count = (m, v) => m.reduce((n, c) => n + (v == null ? c === 1 || c === 2 : c === v), 0);
const at = ([w, , l], x, y, z) => (y * l + z) * w + x;
const each = ([w, h, l], fn) => { for (let y = 0; y < h; y++) for (let z = 0; z < l; z++) for (let x = 0; x < w; x++) fn(x, y, z); };

test('every shape gives blocks in any box, however small, and fills the array it should', () => {
  for (const shape of SHAPES) for (const size of [[1, 1, 1], [2, 2, 2], [1, 9, 4], [7, 1, 7], [16, 9, 11]]) for (const hollow of [false, true]) {
    const m = P.mask(shape, size, { hollow, thick: 2 });
    assert.equal(m.length, size[0] * size[1] * size[2]);
    if (shape !== 'inside') assert.ok(count(m) > 0, `${shape} ${size} ${hollow}`);
  }
});
test('every shape is the same on its left and right, front and back', () => {
  for (const shape of SHAPES) for (const size of [[9, 7, 13], [10, 8, 12]]) {
    const m = P.mask(shape, size, { hollow: true, thick: 1 });
    each(size, (x, y, z) => {
      assert.equal(m[at(size, x, y, z)], m[at(size, size[0] - 1 - x, y, z)], shape);
      assert.equal(m[at(size, x, y, z)], m[at(size, x, y, size[2] - 1 - z)], shape);
    });
  }
});
test('the parts of a box hold as many blocks as they did before there were shapes', () => {
  const n = (shape, o) => count(P.mask(shape, [5, 4, 5], o));
  assert.deepEqual([n('box'), n('walls'), n('floor'), n('top'), n('box', { hollow: true }), n('inside')], [100, 64, 25, 25, 82, 18]);
});
test('an open box is a floor and four walls, with nothing on top', () => {
  const size = [8, 4, 6], m = P.mask('open', size, { thick: 1 });
  assert.equal(count(m), 48 + 3 * (8 * 6 - 6 * 4));
  assert.equal(m[at(size, 3, 3, 3)], 0);
  assert.ok(m[at(size, 0, 3, 3)] && m[at(size, 3, 0, 3)]);
});
test('a hollow box can be open at the top, at the bottom or both, and then only its walls are left', () => {
  const size = [9, 7, 8], open = (o, shape = 'box') => P.mask(shape, size, { hollow: true, thick: 2, ...o }), walls = P.mask('walls', size, { thick: 2 });
  assert.deepEqual(open({ noTop: true, noBottom: true }), walls);
  assert.deepEqual(open({ noTop: true }), P.mask('open', size, { thick: 2 }));
  // Upside down it is the same box, open on the other side.
  const [w, h, l] = size, top = open({ noTop: true }), bottom = open({ noBottom: true }), layer = (m, y) => m.slice(y * w * l, (y + 1) * w * l);
  for (let y = 0; y < h; y++) assert.deepEqual(layer(bottom, y), layer(top, h - 1 - y));
  assert.deepEqual(P.mask('box', size, { noTop: true, noBottom: true }), P.mask('box', size), 'a filled box has nothing to open');
  const air = open({ noTop: true, noBottom: true, empty: true });
  assert.deepEqual(air.map(v => (v === 3 ? 0 : v)), walls);
  assert.ok(!air.includes(0), 'emptying the inside empties the openings too');
});
test('a tube, a dome without a floor, and an edge that stays round an opening', () => {
  const size = [15, 9, 15], middle = (m, y) => m[(y * 15 + 7) * 15 + 7], make = (shape, o) => P.mask(shape, size, { hollow: true, thick: 1, ...o });
  const tube = make('cylinder', { noTop: true, noBottom: true });
  for (let y = 0; y < 9; y++) { assert.equal(middle(tube, y), 0); assert.deepEqual(tube.slice(y * 225, (y + 1) * 225), tube.slice(0, 225)); }
  assert.deepEqual([middle(make('dome'), 0), middle(make('dome', { noBottom: true }), 0), middle(make('dome', { noBottom: true }), 8)], [1, 0, 1]);
  const count = m => m.filter(v => v === 2).length;
  assert.equal(count(make('box', { noTop: true, edge: true })), count(make('box', { edge: true })));
});
test('a hollow shape is part of the filled one, and thicker walls hold more', () => {
  for (const shape of ['box', 'sphere', 'dome', 'cylinder', 'cone', 'pyramid', 'torus', 'diamond']) {
    const size = [21, 15, 21], full = P.mask(shape, size), one = P.mask(shape, size, { hollow: true, thick: 1 }), two = P.mask(shape, size, { hollow: true, thick: 2 });
    one.forEach((v, i) => { if (v) assert.ok(two[i]); if (two[i]) assert.ok(full[i]); });
    assert.ok(count(one) < count(two) && count(two) < count(full), shape);
  }
});
test('emptying the inside marks just the space the walls close in', () => {
  const size = [15, 15, 15], full = P.mask('sphere', size), m = P.mask('sphere', size, { hollow: true, thick: 1, empty: true });
  assert.equal(count(m) + count(m, 3), count(full));
  assert.equal(m[at(size, 7, 7, 7)], 3);
  assert.equal(m[0], 0);
  assert.equal(P.mask('open', [5, 3, 5], { empty: true })[at([5, 3, 5], 2, 2, 2)], 3);
});
test('a cylinder and a torus can lie on their side', () => {
  const size = [9, 9, 9], up = P.mask('cylinder', size, { dir: 'y' }), side = P.mask('cylinder', size, { dir: 'x' });
  assert.ok(!up[at(size, 0, 4, 0)] && up[at(size, 4, 0, 4)] && up[at(size, 4, 8, 0)]);
  assert.ok(!side[at(size, 4, 0, 0)] && side[at(size, 0, 4, 4)]);
  const ring = [15, 3, 15], t = P.mask('torus', ring, { dir: 'y' });
  assert.ok(!t[at(ring, 7, 1, 7)] && t[at(ring, 0, 1, 7)]);
});
test('an arch has an opening right through it', () => {
  const size = [11, 9, 4], m = P.mask('arch', size, { dir: 'z', thick: 2 });
  for (let z = 0; z < 4; z++) assert.ok(!m[at(size, 5, 0, z)] && m[at(size, 1, 0, z)] && m[at(size, 5, 8, z)] && !m[at(size, 0, 8, z)]);
});
test('the edges of a box can have their own block', () => {
  const size = [6, 5, 7], m = P.mask('box', size, { edge: true });
  assert.equal(count(m, 2), 4 * (6 + 5 + 7) - 16);
  const s = P.build(m, size, [{ id: 1, data: 0, pct: 100 }], { edge: { id: 155, data: 1 } });
  assert.equal(s.blocks[0], 155); assert.equal(s.data[0], 1);
  assert.equal(s.blocks[at(size, 3, 2, 3)], 1);
});

const mix = [{ id: 155, data: 0, pct: 50 }, { id: 169, data: 0, pct: 25 }, { id: 17, data: 2, pct: 15 }, { id: 246, data: 0, pct: 10 }];
const PATTERNS = ['streaks', 'speckle', 'patches', 'gradient'];
test('every pattern keeps to the percentages', () => {
  for (const size of [[30, 1, 30], [30, 5, 30]]) for (const pattern of PATTERNS) for (const seed of [1, 2, 3]) {
    const m = P.mask('open', size, { thick: 1 }), s = P.build(m, size, mix, { pattern, length: 4, seed }), n = count(m);
    for (const b of mix) { const got = s.blocks.reduce((t, id) => t + (id === b.id), 0) / n * 100; assert.ok(Math.abs(got - b.pct) < 2, `${pattern} ${size} ${b.id}: ${got}`); }
  }
});
test('percentages that do not add up to 100 count as shares', () => {
  const size = [20, 1, 20], s = P.build(P.mask('box', size), size, [{ id: 1, data: 0, pct: 60 }, { id: 4, data: 0, pct: 20 }], { pattern: 'speckle', seed: 5 });
  assert.equal(s.blocks.filter(id => id === 1).length, 300);
});
test('the same seed builds the same thing, another seed does not', () => {
  const size = [20, 4, 20], m = P.mask('box', size), go = (pattern, seed) => P.build(m, size, mix, { pattern, length: 4, seed });
  for (const p of PATTERNS) { assert.deepEqual(go(p, 7), go(p, 7)); assert.notDeepEqual(go(p, 7).blocks, go(p, 8).blocks); }
});
// How long the lines of one block are, on average, along one row of cells.
const runs = ids => { let n = 1; for (let i = 1; i < ids.length; i++) n += ids[i] !== ids[i - 1]; return ids.length / n; };
const mean = a => a.reduce((p, q) => p + q, 0) / a.length;
test('streaks run the way they are told on the floor, and along all four walls', () => {
  const size = [60, 8, 60], many = Array.from({ length: 10 }, (_, i) => ({ id: i + 1, data: 0, pct: 10 }));
  const s = P.build(P.mask('open', size, { thick: 1 }), size, many, { pattern: 'streaks', length: 5, axis: 'x', seed: 3 });
  const row = f => Array.from({ length: 58 }, (_, i) => s.blocks[at(size, ...f(i + 1))]), inner = Array.from({ length: 50 }, (_, i) => i + 5), up = [1, 2, 3, 4, 5, 6, 7];
  const near = (v, what) => assert.ok(v > 3.8 && v < 7, `${what}: ${v}`);
  near(mean(inner.map(z => runs(row(i => [i, 0, z])))), 'floor');
  assert.ok(mean(inner.map(x => runs(row(i => [x, 0, i])))) < 1.5);
  near(mean(up.map(y => runs(row(i => [i, y, 0])))), 'north'); near(mean(up.map(y => runs(row(i => [i, y, 59])))), 'south');
  near(mean(up.map(y => runs(row(i => [0, y, i])))), 'west'); near(mean(up.map(y => runs(row(i => [59, y, i])))), 'east');
});
test('a log lies along its streak, and stands when it is the only block', () => {
  const size = [30, 1, 30], m = P.mask('box', size), logs = (axis, list) => { const s = P.build(m, size, list, { pattern: 'streaks', length: 5, axis, seed: 1 }); return new Set([...s.data].filter((_, i) => s.blocks[i] === 17)); };
  assert.deepEqual([...logs('x', mix)], [6]); assert.deepEqual([...logs('z', mix)], [10]); assert.deepEqual([...logs('x', [mix[2]])], [2]);
});
test('a gradient goes from the first block at the bottom to the last at the top', () => {
  const size = [10, 20, 10], s = P.build(P.mask('box', size), size, [{ id: 1, data: 0, pct: 50 }, { id: 4, data: 0, pct: 50 }], { pattern: 'gradient', axis: 'y', seed: 1 });
  assert.equal(s.blocks[at(size, 5, 0, 5)], 1); assert.equal(s.blocks[at(size, 5, 19, 5)], 4);
});
test('patches clump more than speckle', () => {
  const size = [40, 1, 40], m = P.mask('box', size), len = pattern => { const s = P.build(m, size, mix, { pattern, length: 5, seed: 2 }); return mean(Array.from({ length: 40 }, (_, z) => runs([...s.blocks.slice(z * 40, z * 40 + 40)]))); };
  assert.ok(len('patches') > 2 * len('speckle'));
});
test('a mix is read from blocks that are there, without the air, adding up to 100', () => {
  const blocks = new Uint16Array([1, 1, 1, 4, 4, 0, 0, 17, 17]), data = new Uint8Array([0, 0, 0, 0, 0, 0, 0, 2, 6]);
  const got = P.shares({ blocks, data }, (id, d) => ({ id, data: id === 17 ? d & 3 : 0 }));
  assert.deepEqual(got.map(b => [b.id, b.data]), [[1, 0], [4, 0], [17, 2]]);
  assert.equal(got.reduce((n, b) => n + b.pct, 0), 100);
  assert.deepEqual(P.shares({ blocks: new Uint16Array(3), data: new Uint8Array(3) }, (id, d) => ({ id, data: d })), []);
});
test('the biggest box is built in a few seconds', () => {
  const size = [144, 144, 144], m = P.mask('sphere', size);
  for (const pattern of PATTERNS) { const t = performance.now(); P.build(m, size, mix, { pattern, length: 5, seed: 1 }); assert.ok(performance.now() - t < 5000, pattern); }
});
test('a block moved to another place in the mix takes its percentage along, and the gradient follows the new order', () => {
  const S = PSE.shapes, a = { id: 1, data: 0, pct: 20 }, b = { id: 4, data: 0, pct: 30 }, c = { id: 13, data: 0, pct: 50 }, mix = [a, b, c];
  assert.deepEqual(S.moved(mix, 0, 2), [b, c, a]);
  assert.deepEqual(S.moved(mix, 2, 0), [c, a, b]);
  assert.deepEqual(S.moved(mix, 0, 8), [b, c, a], 'an empty place is the end');
  assert.deepEqual(S.moved(mix, 1, 1), mix);
  assert.deepEqual(mix, [a, b, c], 'the old list stays as it was');
  const ends = list => { const out = S.build(new Uint8Array(4 * 40 * 4).fill(1), [4, 40, 4], list, { pattern: 'gradient' }); return [out.blocks[0], out.blocks[out.blocks.length - 1]]; };
  assert.deepEqual(ends(mix), [1, 13]);
  assert.deepEqual(ends(S.moved(mix, 0, 2)), [4, 1]);
});
