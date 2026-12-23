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
test('a building over chunk borders changes its own blocks and nothing around it', async () => {
  const fs = require('fs'), path = require('path'), dir = path.join(__dirname, 'fixtures', 'regions');
  const w = await PSE.terrain.open([{ name: 'GAMEDATA_0000ffff', bytes: new Uint8Array(fs.readFileSync(path.join(dir, 'GAMEDATA_0000ffff'))) }]);
  const at = [-39, 9, -38], s = { w: 27, h: 11, l: 22, blocks: new Uint16Array(27 * 11 * 22), data: new Uint8Array(27 * 11 * 22), tiles: [] };
  for (let i = 0; i < s.blocks.length; i++) if (i * 7 % 5 > 1) { s.blocks[i] = i % 3 ? 35 : 300; s.data[i] = i % 16; }
  const lo = at.map(v => v - 6), hi = [at[0] + s.w + 5, at[1] + s.h + 5, at[2] + s.l + 5], before = w.copy(0, lo, hi);
  for (const air of [false, true]) {
    assert.equal(w.paste(0, at, s, { air }), true);
    const now = w.copy(0, lo, hi);
    let wrong = 0;
    for (let y = 0; y < now.h; y++) for (let z = 0; z < now.l; z++) for (let x = 0; x < now.w; x++) {
      const o = (y * now.l + z) * now.w + x, p = [x - 6, y - 6, z - 6], own = p[0] >= 0 && p[1] >= 0 && p[2] >= 0 && p[0] < s.w && p[1] < s.h && p[2] < s.l, q = (p[1] * s.l + p[2]) * s.w + p[0];
      const mine = own && (s.blocks[q] || air), want = mine ? [s.blocks[q], s.data[q]] : [before.blocks[o], before.data[o]];
      if (now.blocks[o] !== want[0] || now.data[o] !== want[1]) wrong++;
    }
    assert.equal(wrong, 0);
    w.undo();
    assert.deepEqual(w.copy(0, lo, hi).blocks, before.blocks);
  }
  const box = [at, [at[0] + s.w - 1, at[1] + s.h - 1, at[2] + s.l - 1]];
  assert.equal(w.fill(0, ...box, 0, 0), s.blocks.length);
  assert.ok(w.copy(0, ...box).blocks.every(b => !b));
  assert.equal(w.get(0, at[0] - 1, at[1], at[2]).id, before.blocks[(6 * before.l + 6) * before.w + 5]);
});
test('a whole chunk filled with a newer block still fits, and a build knows its front after it is turned', async () => {
  const fs = require('fs'), path = require('path'), dir = path.join(__dirname, 'fixtures', 'regions');
  const w = await PSE.terrain.open([{ name: 'GAMEDATA_0000ffff', bytes: new Uint8Array(fs.readFileSync(path.join(dir, 'GAMEDATA_0000ffff'))) }]);
  require('../src/schematic.js');
  const a = [-48, 0, -48], b = [-17, 255, -17];
  assert.equal(w.fill(0, a, b, 300, 2), 32 * 256 * 32);
  const got = w.copy(0, a, b);
  assert.ok(got.blocks.every(v => v === 300) && got.data.every(v => v === 2));
  const s = { w: 5, h: 3, l: 7, blocks: new Uint16Array(105), data: new Uint8Array(105), tiles: [] };
  s.blocks[(1 * 7 + 0) * 5 + 2] = 64;
  assert.deepEqual(PSE.schematic.front(s), { side: 'north', door: true });
  assert.deepEqual(PSE.schematic.front(PSE.schematic.rotate(s)), { side: 'east', door: true });
});
