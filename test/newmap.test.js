const { test } = require('node:test');
const assert = require('node:assert');
const zlib = require('node:zlib');
for (const m of ['nbt', 'archive', 'save', 'players', 'world']) require('../src/' + m + '.js');
const N = PSE.nbt, W = PSE.world;
function gamedata(files) {
  const names = Object.keys(files), body = names.reduce((s, n) => s + files[n].length, 0), raw = Buffer.alloc(12 + body + names.length * 144);
  raw.writeUInt32LE(12 + body, 0); raw.writeUInt32LE(names.length, 4);
  let p = 12, q = 12 + body;
  for (const n of names) {
    raw.set(files[n], p); raw.write(n, q, 'utf16le');
    raw.writeUInt32LE(files[n].length, q + 128); raw.writeUInt32LE(p, q + 132);
    p += files[n].length; q += 144;
  }
  return new Uint8Array(Buffer.concat([Buffer.alloc(8), zlib.deflateSync(raw)]));
}
const map = fill => N.write('', N.C({ data: N.C({ scale: N.B(3), dimension: N.B(0), xCenter: N.I(128), zCenter: N.I(64), colors: { t: 7, v: new Uint8Array(16384).fill(fill) } }) }));
// Two players owning one map number each, then one bit per map number that is taken.
function table(bits) {
  const b = Buffer.alloc(4 + 2 * (28 + 4 + 16) + 64);
  b.writeUInt32BE(2, 0); b.writeUInt32BE(1, 32); b.writeUInt32BE(1, 80);
  b.set(bits, 100);
  return new Uint8Array(b);
}
const T = 'data/largeMapDataMappings.dat';
const open = (nums, bits) => PSE.save.open(gamedata({ [T]: table(bits), ...Object.fromEntries(nums.map(n => [`data/map_${n}.dat`, map(9)])) }));
const make = s => { let id; s.edit('New map', a => { id = W.newMap(a); }); return id; };
test('a new map takes the lowest free number and marks it taken for the game', async () => {
  const s = await open([0, 1, 3], [0b1011]);
  assert.equal(make(s), 2);
  assert.equal(s.archive.get(T)[100], 0b1111);
  assert.equal(make(s), 4);
  assert.equal(s.archive.get(T)[100], 0b11111);
});
test('a number the game marked taken is skipped even without a file', async () => {
  assert.equal(make(await open([0], [0b0111])), 3);
});
test('the new map is blank and locked', async () => {
  const s = await open([0], [1]), b = s.archive.get(`data/map_${make(s)}.dat`);
  assert.ok(W.mapColors(b).every(v => v === 0));
  assert.ok(W.mapLocked(b));
});
test('the new map is still there after export and reopening', async () => {
  const s = await open([0], [1]);
  make(s);
  const again = await PSE.archive.open(await s.export());
  assert.deepEqual(again.names(), [T, 'data/map_0.dat', 'data/map_1.dat']);
  assert.equal(again.get(T)[100], 3);
});
test('undo removes the file and frees the number', async () => {
  const s = await open([0], [1]);
  make(s);
  assert.equal(s.undo(), 'New map');
  assert.ok(!s.archive.has('data/map_1.dat'));
  assert.equal(s.archive.get(T)[100], 1);
});
test('it refuses when the game table does not match the maps in the save', async () => {
  const s = await open([0, 5], [1]);
  assert.throws(() => make(s), /map list/);
  assert.equal(s.changes().length, 0);
});
test('it refuses when the save has no map to copy', async () => {
  const s = await open([], [0]);
  assert.throws(() => make(s), /one map/);
});
