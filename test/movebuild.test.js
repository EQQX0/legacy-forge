const { test } = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
require('../src/nbt.js'); require('../src/terrain.js');
const T = globalThis.PSE.terrain, N = globalThis.PSE.nbt, dir = path.join(__dirname, 'fixtures', 'regions');
const open = () => T.open(fs.readdirSync(dir).map(name => ({ name, bytes: new Uint8Array(fs.readFileSync(path.join(dir, name))) })));
const A = [3, 100, -5], B = [5, 101, -3];
const box = (w, at) => { const c = w.copy(0, at, [at[0] + 2, at[1] + 1, at[2] + 2]); return { blocks: [...c.blocks], data: [...c.data], signs: c.tiles.map(t => [t.v.x.v, t.v.y.v, t.v.z.v, t.v.Text1.v]) }; };
async function built() {
  const w = await open();
  w.fill(0, A, B, 5, 2);
  const s = { w: 1, h: 1, l: 1, blocks: Uint16Array.of(63), data: Uint8Array.of(0), tiles: [N.C({ id: N.Str('minecraft:sign'), x: N.I(0), y: N.I(0), z: N.I(0), Text1: N.Str('hi') })] };
  w.paste(0, [4, 101, -4], s);
  return { w, was: box(w, A), house: w.copy(0, A, B) };
}
const empty = w => box(w, A).blocks.every(id => !id) && !box(w, A).signs.length;

test('a moved building arrives with its sign, leaves air behind, and one undo puts it back', async () => {
  const { w, was, house } = await built(), to = [40, 100, 20];
  assert.equal(w.move(0, A, B, 0, to, house), true);
  assert.deepEqual(box(w, to), was);
  assert.ok(empty(w));
  w.undo();
  assert.deepEqual(box(w, A), was);
  assert.ok(box(w, to).blocks.every(id => !id));
});
test('a building can move onto part of where it stood', async () => {
  const { w, was, house } = await built(), to = [4, 100, -5];
  assert.equal(w.move(0, A, B, 0, to, house), true);
  assert.deepEqual(box(w, to), was);
  assert.equal(w.get(0, 3, 100, -5).id, 0);
});
test('a move that does not fit changes nothing', async () => {
  const { w, was, house } = await built(), stamp = w.stamp();
  assert.equal(w.move(0, A, B, 0, [100000, 100, 0], house), false);
  assert.equal(w.move(0, A, B, 0, [40, 255, 20], house), false);
  assert.equal(w.stamp(), stamp);
  assert.deepEqual(box(w, A), was);
});
