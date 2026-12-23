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

// Chunks made for a building, instead of all at once.
const house = (n = 3) => ({ w: n, h: 2, l: n, blocks: new Uint16Array(n * n * 2).fill(5), data: new Uint8Array(n * n * 2), tiles: [] });
const spot = async (width = 72) => {
  const src = files(), w = await T.open(src), have = new Set([...w.places(0)].map(c => c[0] + ',' + c[1]));
  const [x, z] = w.missing(width).find(([x, z]) => have.has((x + 1) + ',' + z) || have.has((x - 1) + ',' + z));
  return { src, w, x, z, y: w.groundTop() + 1, have };
};
test('a building on land the save does not have makes the chunk it needs, and nothing else', async () => {
  const { w, x, z, y } = await spot(), had = w.count(0), s = house();
  assert.equal(w.planPaste(0, [x * 16 + 4, y, z * 16 + 4], s).outside, 18, 'without reach it is outside');
  const plan = w.planPaste(0, [x * 16 + 4, y, z * 16 + 4], s, { reach: 72 });
  assert.deepEqual([plan.outside, plan.newChunks, plan.placed], [0, 1, 18]);
  assert.equal(w.count(0), had, 'planning makes nothing');
  assert.equal(w.paste(0, [x * 16 + 4, y, z * 16 + 4], s), false);
  assert.equal(w.paste(0, [x * 16 + 4, y, z * 16 + 4], s, { reach: 72 }), true);
  assert.equal(w.count(0), had + 1);
  assert.equal(w.isGenerated(0, x, z), true);
  assert.equal(w.get(0, x * 16 + 5, y, z * 16 + 5).id, 5);
  assert.equal(w.get(0, x * 16 + 5, y - 1, z * 16 + 5).id, 2);
});
test('a building across an old chunk and a missing one only makes the missing one', async () => {
  const { w, x, z, y, have } = await spot(), side = have.has((x + 1) + ',' + z) ? 1 : -1, edge = side > 0 ? x * 16 + 14 : x * 16 - 1;
  const had = w.count(0), plan = w.planPaste(0, [edge, y, z * 16 + 4], house(3), { reach: 72 });
  assert.equal(plan.newChunks, 1);
  assert.equal(w.paste(0, [edge, y, z * 16 + 4], house(3), { reach: 72 }), true);
  assert.equal(w.count(0), had + 1);
  for (let dx = 0; dx < 3; dx++) assert.equal(w.get(0, edge + dx, y, z * 16 + 5).id, 5);
});
test('one undo takes the building and its chunks away, and the save is as it was', async () => {
  const { w, x, z, y } = await spot(), had = w.count(0);
  w.paste(0, [x * 16 + 14, y, z * 16 + 4], house(6), { reach: 72 });
  assert.ok(w.count(0) > had);
  w.undo();
  assert.equal(w.count(0), had);
  assert.equal(w.addsFiles(), false);
  assert.deepEqual(await w.export(), []);
});
test('the made chunks are in the export, packed, and the others are untouched', async () => {
  const { src, w, x, z, y } = await spot();
  w.paste(0, [x * 16 + 4, y, z * 16 + 4], house(), { reach: 72 });
  const out = await w.export(), again = await T.open(after(src, out)), was = headers(src), now = headers(after(src, out));
  for (const [key, bytes] of was) assert.ok(now.get(key)?.equals(bytes), 'an existing chunk changed: ' + key);
  assert.equal(again.get(0, x * 16 + 5, y, z * 16 + 5).id, 5);
  assert.equal(again.get(0, x * 16 + 5, y - 1, z * 16 + 5).id, 2);
  assert.equal(again.selfCheck().bad, 0);
});
test('nothing is made outside the size of the world, or in a world with unknown ground', async () => {
  const { w, y } = await spot();
  assert.equal(w.planPaste(0, [-40 * 16, y, 0], house(), { reach: 72 }).outside, 18);
  assert.equal(w.paste(0, [-40 * 16, y, 0], house(), { reach: 72 }), false);
  assert.equal(w.canMake(-1, 0, 0, 72), false);
  const none = await T.open([]);
  assert.equal(none.canMake(0, 0, 0, 72), false);
});
test('a made chunk and its building come back after a refresh, and undo still works', async () => {
  const { w, x, z, y } = await spot(), had = w.count(0);
  w.paste(0, [x * 16 + 4, y, z * 16 + 4], house(), { reach: 72 });
  const next = await T.open(files());
  next.restore(structuredClone(w.dump()));
  assert.equal(next.count(0), had + 1);
  assert.equal(next.get(0, x * 16 + 5, y, z * 16 + 5).id, 5);
  next.undo();
  assert.equal(next.count(0), had);
});
test('a building moved onto missing land takes its chunks along in the same undo', async () => {
  const { w, x, z, y } = await spot(), had = w.count(0), a = [0, y, 0], b = [2, y + 1, 2];
  w.fill(0, a, b, 5, 0);
  const s = w.copy(0, a, b), steps = w.edits();
  assert.equal(w.move(0, a, b, 0, [x * 16 + 4, y, z * 16 + 4], s, { reach: 72 }), true);
  assert.equal(w.count(0), had + 1);
  assert.equal(w.get(0, x * 16 + 5, y, z * 16 + 5).id, 5);
  assert.equal(w.get(0, 1, y, 1).id, 0);
  w.undo();
  assert.equal(w.count(0), had);
  assert.equal(w.get(0, 1, y, 1).id, 5);
});
test('a preview shows the chunks a building would have made, as placing it then makes them', async () => {
  const w = await T.open(files()), [cx, cz] = w.missing(72)[0], reach = 72, origin = [cx * 16 + 10, 100, cz * 16 + 10];
  const s = { w: 9, h: 2, l: 9, blocks: new Uint16Array(162).fill(57), data: new Uint8Array(162), tiles: [] };
  const p = w.preview(0, [-1e6, -1e6], [1e6, 1e6], { paste: { origin, s, reach } });
  const a = [cx * 16, 0, cz * 16], b = [cx * 16 + 31, 110, cz * 16 + 31], shown = p.copy(0, a, b), count = p.count();
  const near = [...p.surfaces(0)].filter(c => c.x >= cx && c.x <= cx + 1 && c.z >= cz && c.z <= cz + 1).map(c => [c.x, c.z, Math.max(...c.tops)]);
  assert.equal(p.get(0, origin[0], 100, origin[2]).id, 57);
  assert.equal(w.count(0), [...w.places(0)].length, 'nothing is made by looking');
  const signed = p.signature(0, cx - 1, cz);
  assert.notEqual(signed, w.preview(0, [-1e6, -1e6], [1e6, 1e6]).signature(0, cx - 1, cz));
  assert.equal(w.paste(0, origin, s, { reach }), true);
  same(shown, w.copy(0, a, b));
  assert.equal(count, w.count(0));
  assert.deepEqual(near.sort(), [...w.surfaces(0)].filter(c => c.x >= cx && c.x <= cx + 1 && c.z >= cz && c.z <= cz + 1).map(c => [c.x, c.z, Math.max(...c.tops)]).sort());
});
