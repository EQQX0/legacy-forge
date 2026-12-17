const { test } = require('node:test');
const assert = require('node:assert');
require('../src/nbt.js'); require('../convert/lce.js');
const N = PSE.nbt, L = PSE.lce;
const chunk = (dim, x, z, tiles = []) => {
  const nbt = N.write('', N.C({ TileEntities: N.List(10, tiles), TileTicks: N.List(10, []) }));
  const raw = new Uint8Array(600 + nbt.length), d = new DataView(raw.buffer);
  d.setUint16(0, 12); d.setInt32(2, x); d.setInt32(6, z); raw.fill(255, 100, 108); raw.fill(7, 200, 520); raw[530] = 255;
  raw.set(nbt, 600);
  return { dim, x, z, time: 5, raw };
};
const pig = N.C({ id: N.Str('minecraft:pig') });
const world = () => ({
  versions: [11, 11], name: 'My World', thumb: Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, 1, 2, 3]),
  files: [{ name: 'level.dat', time: 9n, bytes: N.write('', N.C({ Data: N.C({ x: N.I(1) }) })) }, { name: 'data/map_0.dat', time: 9n, bytes: Uint8Array.from([10, 0, 0, 0]) }],
  chunks: [chunk(0, 0, 0, [N.C({ id: N.Str('Chest') })]), chunk(0, -17, 20), chunk(-1, 3, -2), chunk(1, -1, -1)],
  entities: [{ dim: 0, x: 0, z: 0, list: [pig] }],
});
const key = c => [c.dim, c.x, c.z].join();
const sorted = cs => [...cs].sort((a, b) => (key(a) < key(b) ? -1 : 1));
for (const target of ['ps4', 'switch', 'wiiu', 'vita', 'rpcs3']) {
  test(`a world written for ${target} reads back with the same chunks, mobs and files`, async () => {
    const out = await L.write(world(), target);
    const back = await L.read(out.files);
    assert.equal(back.console, target);
    assert.deepEqual(sorted(back.chunks).map(c => [key(c), c.raw]), sorted(world().chunks).map(c => [key(c), c.raw]));
    assert.deepEqual(back.entities.filter(e => e.list.length), world().entities);
    assert.deepEqual(back.files.map(f => [f.name, f.bytes]).sort(), world().files.map(f => [f.name, f.bytes]).sort());
  });
}
test('chunk run-length coding survives runs of every length, including of 255', () => {
  for (const v of [0, 7, 255]) for (const n of [1, 2, 3, 4, 5, 255, 256, 257, 700]) {
    const a = new Uint8Array(n + 2).fill(v); a[0] = 9; a[n + 1] = 3;
    assert.deepEqual(L.unrle(L.rle(a), a.length), a, `${n} of ${v}`);
  }
});
test('a Wii U save keeps its file list big-endian', async () => {
  const out = await L.write(world(), 'wiiu');
  const main = out.files.find(f => !f.path.endsWith('.ext')).bytes;
  const raw = new Uint8Array(await new Response(new Blob([main.subarray(8)]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
  assert.equal(new DataView(raw.buffer).getUint16(10), 11);
});
test('on the older consoles mobs are stored inside their chunk', async () => {
  const out = await L.write(world(), 'rpcs3');
  const main = out.files.find(f => /\/GAMEDATA$/.test(f.path)).bytes;
  assert.ok(!Buffer.from(main).toString('utf16le').includes('entities.dat'));
});
test('chunks outside what the older consoles can hold are left out and counted', async () => {
  const w = world(); w.chunks.push(chunk(0, 40, 0));
  const out = await L.write(w, 'vita');
  assert.equal(out.dropped.chunks, 1);
  assert.equal((await L.read(out.files)).chunks.length, 4);
  assert.equal((await L.write(w, 'switch')).dropped.chunks, 0);
});
test('players and the map owner table belong to one console and are left out for another', async () => {
  const w = world(); w.console = 'ps4';
  w.files.push({ name: 'players/123.dat', time: 1n, bytes: Uint8Array.of(1) }, { name: 'data/largeMapDataMappings.dat', time: 1n, bytes: Uint8Array.of(2) });
  const out = await L.write(w, 'wiiu');
  assert.equal(out.dropped.players, 1);
  assert.equal((await L.read(out.files)).files.length, 2);
  assert.equal((await L.read((await L.write(w, 'ps4')).files)).files.length, 4);
});
test('a big world is marked as 54 chunks wide for the older consoles', async () => {
  const w = world(); w.files[0].bytes = N.write('', N.C({ Data: N.C({ XZSize: N.I(320), HellScale: N.I(8), LevelName: N.Str('x') }) }));
  const size = async t => N.read((await L.read((await L.write(w, t)).files)).files.find(f => f.name === 'level.dat').bytes).tag.v.Data.v;
  assert.deepEqual([(await size('vita')).XZSize.v, (await size('vita')).HellScale.v], [54, 3]);
  assert.equal((await size('switch')).XZSize.v, 320);
});
test('files that are not a console world are refused in plain words', async () => {
  await assert.rejects(L.read([{ path: 'holiday.txt', bytes: new Uint8Array(40).fill(65) }]), /could not find a Minecraft/);
});
test('a PS3 save comes with the metadata files the emulator lists it by', async () => {
  const names = (await L.write(world(), 'rpcs3')).files.map(f => f.path.split('/').pop()).sort();
  assert.deepEqual(names, ['GAMEDATA', 'ICON0.PNG', 'METADATA', 'PARAM.SFO', 'THUMB']);
});
require('../convert/zip.js');
test('a zip is read back as its files with their folders', async () => {
  require('../src/zip.js');
  const made = PSE.zip.make([{ name: 'dec.0/GAMEDATA', bytes: Uint8Array.of(1, 2, 3) }, { name: 'dec.1/GAMEDATA_00000000', bytes: Uint8Array.of(4) }]);
  assert.deepEqual(await PSE.lcezip.read(made), [{ path: 'dec.0/GAMEDATA', bytes: Uint8Array.of(1, 2, 3) }, { path: 'dec.1/GAMEDATA_00000000', bytes: Uint8Array.of(4) }]);
  assert.deepEqual(await PSE.lcezip.read(PSE.lcezip.make([{ path: 'a/b.dat', bytes: Uint8Array.of(9) }])), [{ path: 'a/b.dat', bytes: Uint8Array.of(9) }]);
});
test('something that is not a zip is refused in plain words', async () => {
  await assert.rejects(PSE.lcezip.read(new Uint8Array(100)), /not a zip/);
});
