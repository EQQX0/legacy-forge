// What an edit leaves behind in a chunk besides its blocks: water, light, heights, room for more, and the table of its region file.
const { test } = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
for (const m of ['nbt', 'terrain', 'legacychunk']) require('../src/' + m + '.js');
const T = PSE.terrain, C = PSE.legacychunk, dir = path.join(__dirname, 'fixtures', 'regions');
const files = () => fs.readdirSync(dir).map(name => ({ name, bytes: new Uint8Array(fs.readFileSync(path.join(dir, name))) }));
const open = () => T.open(files()), chunk = (w, x, z, dim = 0) => C.decode(w.rawChunks().find(k => k.dim === dim && k.x === x && k.z === z).raw);
const same = (a, b) => Buffer.from(a).equals(Buffer.from(b));

test('blocks that stand in water stay in it when they are moved, and show so before', async () => {
  const w = await open(), s = { w: 2, h: 1, l: 1, blocks: Uint16Array.of(85, 85), data: new Uint8Array(2), wet: Uint8Array.of(1, 0), tiles: [] };
  w.fill(0, [3, 200, 3], [8, 201, 8], 0, 0);
  assert.deepEqual([...w.preview(0, [0, 0], [15, 15], { paste: { origin: [3, 200, 3], s } }).copy(0, [3, 200, 3], [4, 200, 3]).wet], [1, 0]);
  assert.ok(w.paste(0, [3, 200, 3], s));
  assert.ok(w.move(0, [3, 200, 3], [4, 200, 3], 0, [6, 201, 6], w.copy(0, [3, 200, 3], [4, 200, 3])));
  const c = w.copy(0, [6, 201, 6], [7, 201, 6]), at = 201 * 256 + 6 * 16 + 6, raw = chunk(w, 0, 0);
  assert.deepEqual([[...c.blocks], [...c.wet]], [[85, 85], [1, 0]]);
  // The way the game writes it: a mark on the block, and water beside it.
  assert.deepEqual([raw.blocks[at], raw.liquid[at], raw.blocks[at + 1], raw.liquid[at + 1]], [(85 | 0x800) << 4, 8 << 4, 85 << 4, 0]);
  assert.equal(w.copy(0, [3, 200, 3], [4, 200, 3]).wet, undefined);
});
test('many small edits fit in a chunk as well as one big one, water too', async () => {
  const w = await open();
  w.paste(0, [0, 0, 0], { w: 16, h: 1, l: 16, blocks: new Uint16Array(256).fill(85), data: new Uint8Array(256), wet: new Uint8Array(256).fill(1), tiles: [] });
  for (let y = 1; y < 160; y++) w.fill(0, [0, y, 0], [15, y, 15], y % 2 ? 1 : 4, 0);
  const c = w.copy(0, [0, 0, 0], [15, 255, 15]);
  assert.ok(c.wet.subarray(0, 256).every(Boolean));
  for (let y = 1; y < 160; y++) for (let x = 0; x < 16; x += 4) assert.equal(c.blocks[y * 256 + 16 + x], y % 2 ? 1 : 4);
});
test('a closed house is dark inside but for its lamp, also across the border of a chunk, and undo brings the old bytes back', async () => {
  const w = await open(), was = w.rawChunks().map(k => [k, k.raw]), a = [10, 150, 4], b = [21, 158, 12];
  w.fill(0, a, b, 1, 0, null, 'shell');
  w.fill(0, a.map(v => v + 1), b.map(v => v - 1), 0, 0);
  const at = (c, x, y, z) => { const o = y * 256 + (z & 15) * 16 + (x & 15); return [c.sky[o], c.light[o]]; };
  assert.deepEqual([at(chunk(w, 0, 0), 12, 154, 8), at(chunk(w, 1, 0), 20, 154, 8)], [[0, 0], [0, 0]]);
  w.fill(0, [15, 154, 8], [15, 154, 8], 89, 0);
  assert.deepEqual([at(chunk(w, 0, 0), 12, 154, 8), at(chunk(w, 1, 0), 18, 154, 8), at(chunk(w, 0, 0), 12, 159, 8)], [[0, 12], [0, 12], [15, 0]]);
  assert.equal(chunk(w, 0, 0).heights[8 * 16 + 12], 159);
  while (w.undo());
  assert.ok(w.rawChunks().every((k, i) => same(k.raw, was[i][1])));
  assert.equal((await w.export()).length, 0);
});
test('light worked out again is the light the game wrote, but for a few places', async () => {
  const w = await open(), game = new Map(w.rawChunks().filter(k => k.dim === 0 && k.raw.length > 2500).slice(0, 40).map(k => [k.x + ',' + k.z, C.decode(k.raw)]));
  let off = 0, all = 0;
  for (const [k, g] of game) {
    const [x, z] = k.split(',').map(Number), p = [x * 16 + 7, 250, z * 16 + 7];
    w.fill(0, p, p, 89, 0); w.fill(0, p, p, 0, 0);
    const c = chunk(w, x, z);
    for (let i = 0; i < 65536; i++) { all++; if (Math.abs(c.sky[i] - g.sky[i]) > 1 || Math.abs(c.light[i] - g.light[i]) > 1) off++; }
  }
  assert.ok(game.size > 20 && off / all < .005, `${off} of ${all}`);
});
test('an edit that means nothing to the light leaves the light alone', async () => {
  const w = await open(), [x, z] = [...w.places(0)][0], y = 0, p = [x * 16 + 1, y, z * 16 + 1], before = chunk(w, x, z);
  assert.equal(w.get(0, ...p).id, 7);
  w.fill(0, p, p, 1, 0);
  const after = chunk(w, x, z);
  assert.ok(same(before.sky, after.sky) && same(before.light, after.light) && same(before.heights, after.heights));
});
test('a chunk cut off the end of its file leaves no place in the table that points into another', async () => {
  const list = files(), f = list.find(f => f.name === 'GAMEDATA_00000000'), raw = T.unpack(f.bytes), d = new DataView(raw.buffer);
  let slot = 0, last = 0;
  for (let e = 0; e < 1024; e++) if (d.getUint32(e * 4, true) >>> 8 > last) { slot = e; last = d.getUint32(e * 4, true) >>> 8; }
  f.bytes = T.pack(raw.slice(0, last * 4096));
  const w = await T.open(list);
  w.fill(0, [0, 200, 0], [200, 210, 200], 1, 0);
  const out = T.unpack((await w.export()).find(o => o.name === f.name).bytes), t = new DataView(out.buffer);
  assert.deepEqual([t.getUint32(slot * 4, true), t.getUint32(4096 + slot * 4, true)], [0, 0]);
});
test('the size of the block files counts the whole save, in blocks of 32 KB', async () => {
  const w = await open(), whole = files().reduce((n, f) => n + Math.ceil(f.bytes.length / 32768) * 32768, 0);
  assert.equal(w.size([]), whole);
  const f = files().find(f => f.name === 'GAMEDATA_00000000');
  assert.equal(w.size([{ name: f.name, bytes: new Uint8Array(1e6) }]) - whole, 31 * 32768 - Math.ceil(f.bytes.length / 32768) * 32768);
});
