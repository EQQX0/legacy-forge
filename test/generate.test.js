const { test } = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
require('../src/nbt.js'); require('../src/terrain.js');
const T = globalThis.PSE.terrain, dir = path.join(__dirname, 'fixtures', 'regions');
const files = () => fs.readdirSync(dir).map(name => ({ name, bytes: new Uint8Array(fs.readFileSync(path.join(dir, name))) }));
// The exported files laid over the ones that were opened, new ones included.
const after = (src, out) => [...src.filter(f => !out.some(o => o.name === f.name)), ...out];
const whole = (w, x, z) => w.copy(0, [x * 16, 0, z * 16], [x * 16 + 15, 255, z * 16 + 15]);
const same = (a, b) => assert.deepEqual([Buffer.from(a.blocks.buffer), Buffer.from(a.data)], [Buffer.from(b.blocks.buffer), Buffer.from(b.data)]);
const headers = list => new Map(list.flatMap(f => {
  const b = T.unpack(f.bytes), d = new DataView(b.buffer), out = [];
  for (let e = 0; e < 1024; e++) { const en = d.getUint32(e * 4, true); if (en) out.push([f.name + ':' + e, Buffer.from(b.subarray((en >>> 8) * 4096, ((en >>> 8) + (en & 255)) * 4096))]); }
  return out;
}));

test('the ground is learnt from untouched chunks', async () => {
  const ground = (await T.open(files())).superflat();
  assert.ok(ground.seen > 1000);
  assert.equal(ground.layers[0].from, 0);
  assert.equal(ground.layers.at(-1).id, 2);
});
test('missing chunks come middle first and ring by ring, and skip what is there', async () => {
  const w = await T.open(files()), list = w.missing(64);
  const ring = list.map(([x, z]) => Math.max(Math.abs(x), Math.abs(z)));
  assert.deepEqual(ring, [...ring].sort((a, b) => a - b));
  assert.equal(list.length, 64 * 64 - [...w.places(0)].filter(([x, z]) => x >= -32 && x < 32 && z >= -32 && z < 32).length);
  assert.ok(list.every(([x, z]) => x >= -32 && x < 32 && z >= -32 && z < 32));
  assert.equal(new Set(list.map(String)).size, list.length);
  const empty = (await T.open([])).missing(4);
  assert.deepEqual(empty[0], [0, 0]);
  assert.equal(empty.length, 16);
});
test('generated chunks export to the right places, across regions, and leave the others as they were', async () => {
  const src = files(), w = await T.open(src), ground = w.superflat(), list = w.missing(72), had = w.count(0);
  let reported = 0;
  assert.equal(await w.generate(list, { batch: 100, onBatch: (made, total) => { assert.equal(total, reported += made.length); } }), list.length);
  assert.equal(w.count(0), had + list.length);
  assert.deepEqual(w.missing(72), []);
  const out = await w.export(), again = await T.open(after(src, out));
  assert.equal(again.count(0), had + list.length);
  assert.ok(out.some(o => !src.some(f => f.name === o.name)), 'a new region file');
  const was = headers(src), now = headers(after(src, out));
  for (const [key, bytes] of was) assert.ok(now.get(key)?.equals(bytes), 'an existing chunk changed: ' + key);
  // Read back where each one says it is, in the region its name and place stand for.
  for (const [x, z] of [list[0], list.at(-1), list[list.length >> 1]]) {
    same(whole(again, x, z), whole(w, x, z));
    assert.equal(again.get(0, x * 16 + 3, ground.layers.at(-1).to, z * 16 + 9).id, 2);
    assert.equal(again.get(0, x * 16, ground.layers.at(-1).to + 1, z * 16).id, 0);
  }
  assert.equal(again.selfCheck().bad, 0);
});
test('every chunk already in the save sits where the new ones are put', () => {
  for (const f of files().filter(f => T.dimOf(f.name) === 0)) {
    const [rx, rz] = [13, 15].map(i => (parseInt(f.name.slice(i, i + 2), 16) << 24) >> 24);
    for (const [key, bytes] of headers([f])) {
      const e = Number(key.split(':')[1]), raw = require('zlib').inflateSync(bytes.subarray(8, 8 + (bytes.readUInt32LE(0) & 0xffffff))), x = raw.readInt32BE(4), z = raw.readInt32BE(8);
      assert.deepEqual([x >> 4, z >> 4, (x & 15) + (z & 15) * 32], [rx, rz, e]);
    }
  }
});
test('one chunk, one undo, and an edit on a generated chunk keeps its own place', async () => {
  const src = files(), w = await T.open(src), [first] = w.missing(64), had = w.count(0);
  await w.generate([first]);
  assert.equal(w.count(0), had + 1);
  w.undo();
  assert.equal(w.count(0), had);
  assert.deepEqual(await w.export(), []);
  await w.generate(w.missing(64).slice(0, 40));
  const [x, z] = w.missing(64).length && [...w.places(0)].filter(p => p[2])[33];
  w.fill(0, [x * 16, 80, z * 16], [x * 16, 80, z * 16], 57, 0);
  const again = await T.open(after(src, await w.export()));
  assert.equal(again.get(0, x * 16, 80, z * 16).id, 57);
  assert.equal(again.count(0), had + 40);
});
test('cancelling keeps what was finished, and undo takes it all away', async () => {
  const w = await T.open(files()), list = w.missing(64), had = w.count(0);
  let done = 0;
  assert.equal(await w.generate(list, { batch: 10, onBatch: (m, total) => { done = total; }, cancelled: () => done >= 30 }), 30);
  assert.equal(w.count(0), had + 30);
  assert.deepEqual(w.missing(64), list.slice(30));
  w.undo();
  assert.equal(w.count(0), had);
});
test('generated chunks and their green mark survive a refresh', async () => {
  const src = files(), w = await T.open(src), list = w.missing(64).slice(0, 50);
  await w.generate(list);
  const [x, z] = list[7];
  w.fill(0, [x * 16, 70, z * 16], [x * 16, 70, z * 16], 41, 0);
  const next = await T.open(files());
  next.restore(structuredClone(w.dump()));
  assert.ok(list.every(([x, z]) => next.isGenerated(0, x, z)));
  assert.equal(next.get(0, x * 16, 70, z * 16).id, 41);
  assert.equal([...next.places(0)].filter(p => p[2]).length, 50);
  next.undo(); next.undo();
  assert.equal([...next.places(0)].filter(p => p[2]).length, 0);
});
test('a save that does not show its ground is refused', async () => {
  const w = await T.open([]);
  assert.equal(w.superflat(), null);
  await assert.rejects(w.generate([[0, 0]]));
});
test('other layers are learnt just the same', async () => {
  const src = files(), w = await T.open(src), top = w.superflat().layers.at(-1).to;
  // Sandstone over the whole world, two levels thick, in place of the grass and one above it.
  w.fill(0, [-432, top, -432], [431, top + 1, 431], 24, 0);
  const custom = after(src, await w.export()), c = await T.open(custom), ground = c.superflat();
  assert.deepEqual(ground.layers.at(-1), { id: 24, data: 0, from: top, to: top + 1 });
  const [x, z] = c.missing(64)[0];
  await c.generate([[x, z]]);
  const again = await T.open(after(custom, await c.export()));
  assert.equal(again.get(0, x * 16 + 5, top + 1, z * 16 + 5).id, 24);
  assert.equal(again.get(0, x * 16 + 5, top + 2, z * 16 + 5).id, 0);
});
test('the export knows when it holds block files the save did not have', async () => {
  const w = await T.open(files());
  assert.equal(w.addsFiles(), false);
  await w.generate(w.missing(72));
  assert.equal(w.addsFiles(), true);
  w.undo();
  assert.equal(w.addsFiles(), false);
});
