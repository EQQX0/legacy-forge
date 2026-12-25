const test = require('node:test'), assert = require('node:assert');
const fs = require('fs'), path = require('path');
require('../src/nbt.js'); require('../src/terrain.js'); require('../src/mesh.js');
const T = () => PSE.terrain, dir = path.join(__dirname, 'fixtures', 'regions');
const open = () => T().open(fs.readdirSync(dir).map(name => ({ name, bytes: new Uint8Array(fs.readFileSync(path.join(dir, name))) })));

test('a chunk keeps its signature until it or a neighbour changes, and gets it back on undo', async () => {
  const w = await open(), sig = () => [w.signature(0, 1, 1), w.signature(0, 2, 1), w.signature(0, 6, 6)];
  const before = sig();
  assert.deepEqual(sig(), before);
  w.fill(0, [20, 60, 20], [20, 60, 20], 41, 0);
  const after = sig();
  assert.notEqual(after[0], before[0]);
  assert.notEqual(after[1], before[1]);
  assert.equal(after[2], before[2]);
  w.undo();
  assert.deepEqual(sig(), before);
});
test('light alone does not have a chunk drawn again, and what shows does', async () => {
  const w = await open(), all = [...w.surfaces(0)].map(c => [c.x, c.z]), sigs = () => all.map(([x, z]) => w.signature(0, x, z));
  const changed = (a, b) => a.filter((s, i) => s !== b[i]).length, before = sigs();
  w.fill(0, [40, 60, 40], [40, 60, 40], 89, 0);
  const lit = sigs(); assert.equal(changed(before, lit), 9);
  w.undo(); assert.deepEqual(sigs(), before);
  w.redo(); assert.deepEqual(sigs(), lit);
});
test('before and after previews share every chunk that did not change', async () => {
  const w = await open(), all = [[-1e6, -1e6], [1e6, 1e6]];
  const view = o => w.preview(0, ...all, o);
  const s = { w: 2, h: 1, l: 2, blocks: Uint16Array.from([1, 1, 1, 1]), data: new Uint8Array(4), tiles: [] };
  const plain = view({ original: true }), pasted = view({ paste: { origin: [20, 60, 20], s, air: false } });
  assert.equal(plain.signature(0, 6, 6), w.signature(0, 6, 6));
  assert.equal(pasted.signature(0, 6, 6), w.signature(0, 6, 6));
  assert.notEqual(pasted.signature(0, 1, 1), w.signature(0, 1, 1));
  const moved = view({ paste: { origin: [21, 60, 20], s, air: false } });
  assert.notEqual(moved.signature(0, 1, 1), pasted.signature(0, 1, 1));
});
test('a mesh is built once per signature, and the oldest go when the cache is full', () => {
  let built = 0;
  const make = () => ({ split: { bytes: new Uint8Array(1000) }, n: ++built });
  assert.equal(PSE.mesh.cached('a', make).n, 1);
  assert.equal(PSE.mesh.cached('a', make).n, 1);
  assert.equal(PSE.mesh.cached(undefined, make).n, 2);
  PSE.mesh.cacheLimit = 2500;
  PSE.mesh.cached('b', make); PSE.mesh.cached('c', make);
  assert.equal(PSE.mesh.cached('c', make).n, 4);
  assert.equal(PSE.mesh.cached('a', make).n, 5);
});
test('a building on its own is built once until it or the layers shown change', () => {
  require('../src/schematic.js');
  const s = { w: 2, h: 2, l: 2, blocks: new Uint16Array(8).fill(1), data: new Uint8Array(8), tiles: [] };
  const sig = (model, layers) => PSE.schematic.asWorld(model, layers).signature(0, 0, 0);
  assert.equal(sig(s, 2), sig(s, 2));
  assert.notEqual(sig(s, 2), sig(s, 1));
  assert.notEqual(sig(s, 2), sig({ ...s }, 2));
  assert.notEqual(sig(s, 2), PSE.schematic.asWorld(s, 2).signature(0, 1, 0));
});
