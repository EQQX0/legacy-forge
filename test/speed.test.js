// Guards for the faster block reading, chest and sign cache, hidden-block skipping and culling.
const test = require('node:test'), assert = require('node:assert');
const fs = require('fs'), path = require('path');
require('../src/nbt.js'); require('../src/terrain.js'); require('../src/mesh.js');
const dir = path.join(__dirname, 'fixtures', 'regions');
const open = () => PSE.terrain.open(fs.readdirSync(dir).map(name => ({ name, bytes: new Uint8Array(fs.readFileSync(path.join(dir, name))) })));
function matches(w, lo, hi) {
  const s = w.copy(0, lo, hi);
  let wrong = 0;
  for (let x = 0; x < s.w; x++) for (let z = 0; z < s.l; z++) for (let y = 0; y < s.h; y++) {
    const inWorld = lo[1] + y >= 0 && lo[1] + y <= 255, o = (y * s.l + z) * s.w + x;
    const g = inWorld ? w.get(0, lo[0] + x, lo[1] + y, lo[2] + z) : { id: 0, data: 0 };
    wrong += s.blocks[o] !== g.id || s.data[o] !== g.data;
  }
  return wrong;
}

test('a copied box holds what each block says, across chunk and section borders, above and below the world', async () => {
  const w = await open();
  w.fill(0, [-19, 13, -19], [21, 18, 21], 35, 14, undefined, 'walls');
  w.fill(0, [-3, 14, -3], [3, 17, 3], 5, 2);
  assert.equal(matches(w, [-21, -2, -18], [22, 34, 19]), 0);
  assert.equal(matches(w, [1, 250, 1], [2, 258, 2]), 0);
});
test('a copied box is air where there is no chunk', async () => {
  const w = await open(), s = w.copy(0, [99990, 0, 99990], [100000, 20, 100000]);
  assert.ok(s.blocks.every(v => v === 0));
  assert.deepEqual(s.tiles, []);
});
test('chests and signs follow every edit and undo, never a remembered older one', async () => {
  const w = await open(), box = () => w.copy(0, [0, 40, 0], [31, 50, 31]).tiles.map(t => t.v.id.v).sort();
  const state = () => [box(), w.containers(0).length, w.gateways(0).length, w.destination(0, 5, 45, 5)];
  const empty = state();
  assert.ok(w.teleport(0, [5, 45, 5], [100, 20, -60]));
  const one = state();
  assert.ok(w.addChest(0, [20, 45, 20]));
  const two = state();
  assert.deepEqual(two, [['minecraft:chest', 'minecraft:end_gateway'], empty[1] + 1, empty[2] + 1, [100, 20, -60]]);
  w.undo();
  assert.deepEqual(state(), one);
  w.undo();
  assert.deepEqual(state(), empty);
});
test('changing what copy() handed out does not change the world', async () => {
  const w = await open();
  w.addChest(0, [4, 45, 4]);
  const a = w.copy(0, [4, 45, 4], [4, 45, 4]);
  a.tiles[0].v.id.v = 'changed';
  assert.equal(w.copy(0, [4, 45, 4], [4, 45, 4]).tiles[0].v.id.v, 'minecraft:chest');
});

// A block in the middle of a 3x3x3 lump of another, inside a ring of air.
function faces(inner, outer) {
  const n = 7, blocks = new Uint16Array(n ** 3), data = new Uint8Array(n ** 3);
  for (let x = 2; x <= 4; x++) for (let y = 2; y <= 4; y++) for (let z = 2; z <= 4; z++) blocks[(y * n + z) * n + x] = x === 3 && y === 3 && z === 3 ? inner : outer;
  return PSE.mesh.build({ w: n, h: n, l: n, blocks, data }, { origin: [0, 0, 0], tex: { map: {} }, color: () => [1, 2, 3], join: false }).count / 6;
}
test('a buried whole block adds nothing', () => {
  assert.equal(faces(1, 1), 54);
  assert.equal(faces(56, 1), 54);
  assert.equal(faces(20, 1), 60); // the six around it now show their side of the glass
});
test('a buried partial block is still drawn', () => {
  for (const id of [44, 53, 85, 102, 37, 50, 64, 171]) assert.ok(faces(id, 1) > 54, 'block ' + id);
});
test('solid blocks behind glass and leaves are still drawn', () => {
  for (const see of [20, 95, 18]) assert.ok(faces(1, see) > faces(see, see), 'block ' + see);
});

test('the frustum worked out once gives the same answer for every part', () => {
  const M = PSE.mesh, parts = [];
  for (let i = 0; i < 300; i++) {
    const at = [(i * 37) % 200 - 100, (i * 11) % 60 - 10, (i * 53) % 200 - 100];
    parts.push({ dir: i % 7, glass: i % 9 === 0, box: [...at, at[0] + 4, at[1] + 4, at[2] + 4], first: i * 6, count: i % 3 ? 6 : 3 });
  }
  const f = 1 / Math.tan(.5), view = [f, 0, 0, 0, 0, f, 0, 0, 0, 0, -6001 / 5999, -1, 0, 0, -12000 / 5999, 0], planes = M.planes(view);
  for (const p of parts) assert.equal(M.seen(planes, p.box), M.visible(view, p.box));
  for (const glass of [false, true]) {
    const n = M.ranges(parts, planes, view, [0, 0, 0], 400, glass);
    assert.deepEqual(Array.from({ length: n }, (_, i) => [M.drawn[i * 2], M.drawn[i * 2 + 1]]), M.draws(parts, view, [0, 0, 0], 400, glass));
    assert.ok(n > 0);
  }
});
test('solid parts are ordered by the way they face, then by height; glass keeps its order', () => {
  const s = { w: 5, h: 48, l: 5, blocks: new Uint16Array(5 * 48 * 5), data: new Uint8Array(5 * 48 * 5) };
  for (const [y, id] of [[5, 1], [40, 1], [10, 95], [30, 95]]) s.blocks[(y * 5 + 2) * 5 + 2] = id;
  const { parts } = PSE.mesh.split(PSE.mesh.build(s, { origin: [0, 0, 0], tex: { map: {} }, color: () => [1, 2, 3] }).bytes);
  assert.deepEqual(parts.filter(p => !p.glass).map(p => p.dir), [0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5]);
  assert.deepEqual(parts.filter(p => p.glass).map(p => p.dir), [0, 1, 2, 3, 4, 5, 0, 1, 2, 3, 4, 5]);
});
