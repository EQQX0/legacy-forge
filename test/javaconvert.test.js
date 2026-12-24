const test = require('node:test'), assert = require('node:assert'), zlib = require('zlib');
for (const f of ['nbt', 'archive', 'world', 'schem', 'javablocks', 'gamerules', 'items', 'legacychunk', 'javaworld', 'javachunk', 'terrain', 'wallmaps', 'mobs', 'javaconvert']) { try { require(`../src/${f}.js`); } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; } }
const N = PSE.nbt;
const pal = list => N.List(10, list.map(n => N.C({ Name: N.Str('minecraft:' + n) })));
// A 1.13 chunk with stone from y=0 to y=top.
function chunkNbt(cx, cz, top) {
  const idx = Array(4096).fill(0);
  const secs = [];
  for (let Y = 0; Y * 16 <= top; Y++) {
    const cells = Array(4096).fill(0);
    for (let i = 0; i < 4096; i++) cells[i] = Y * 16 + (i >> 8) <= top ? 1 : 0;
    const out = Array(4096 / 16 * 4 / 4 | 0).fill(0n); // 4 bits => 16 values per long
    const longs = Array(256).fill(0n);
    cells.forEach((v, i) => { longs[i >> 4] |= BigInt(v) << BigInt((i & 15) * 4); });
    secs.push(N.C({ Y: N.B(Y), Palette: pal(['air', 'stone']), BlockStates: { t: 12, v: longs.map(x => BigInt.asIntN(64, x)) } }));
  }
  return N.write('', N.C({ Level: N.C({ xPos: N.I(cx), zPos: N.I(cz), Sections: N.List(10, secs) }) }));
}
function region(chunks) {
  const head = Buffer.alloc(8192), parts = [];
  let sector = 2;
  for (const [cx, cz, nbt] of chunks) {
    const z = zlib.deflateSync(Buffer.from(nbt)), b = Buffer.alloc(Math.ceil((z.length + 5) / 4096) * 4096);
    b.writeUInt32BE(z.length + 1, 0); b[4] = 2; z.copy(b, 5);
    head.writeUInt32BE(((sector << 8) | (b.length / 4096)) >>> 0, ((cx & 31) + (cz & 31) * 32) * 4);
    parts.push(b); sector += b.length / 4096;
  }
  return new Uint8Array(Buffer.concat([head, ...parts]));
}
const file = (path, bytes) => ({ path, size: bytes.length, read: async () => bytes });
function world(spawn, chunks) {
  const level = zlib.gzipSync(Buffer.from(N.write('', N.C({ Data: N.C({ LevelName: N.Str('Test'), SpawnX: N.I(spawn[0]), SpawnY: N.I(spawn[1]), SpawnZ: N.I(spawn[2]), DataVersion: N.I(1631), Time: N.L ? N.L(5n) : N.I(5) }) }))));
  return { files: [file('World/level.dat', new Uint8Array(level)), file('World/region/r.0.0.mca', region(chunks.map(([x, z, t]) => [x, z, chunkNbt(x, z, t)])))] };
}
test('a Java world is read, moved so its spawn is in the middle, and written as PS4 regions', async () => {
  const w = await PSE.javaworld.open(world([40, 70, 40], [[2, 2, 40], [3, 2, 50], [20, 20, 30]]));
  assert.equal(w.format, 'anvil'); assert.equal(w.name, 'Test'); assert.deepEqual(w.spawn, [40, 70, 40]);
  let last = 0;
  const r = await PSE.javaconvert.convert(w, { size: 54, onProgress: (d, t) => { last = t; } });
  assert.equal(r.chunks, 3); assert.deepEqual(r.shift, [-2, -2]); assert.deepEqual(r.spawn, [8, 70, 8]);
  const names = r.files.map(f => f.name).sort();
  assert.deepEqual(names, ['GAMEDATA_00000000', 'GAMEDATA_00000101']);
  const t = await PSE.terrain.open(r.files.map(f => ({ name: f.name, bytes: f.bytes })));
  assert.equal(t.get(0, 8, 40, 8).id, 1, 'stone under the spawn');
  assert.equal(t.get(0, 8, 41, 8).id, 0, 'air above it');
  assert.equal(t.get(0, 24, 50, 8).id, 1);
  assert.equal(t.get(0, 8, 0, 8).id, 1);
});
test('chunks outside the world size are left out, and a cancel stops the job', async () => {
  const w = await PSE.javaworld.open(world([0, 70, 0], [[0, 0, 10], [30, 30, 10]]));
  const r = await PSE.javaconvert.convert(w, { size: 20 });
  assert.equal(r.chunks, 1);
  await assert.rejects(PSE.javaconvert.convert(w, { cancelled: () => true }), e => e.cancelled);
});
test('the Nether is centred on an eighth of the spawn, and Nether and End land outside the size is told', async () => {
  // Spawn chunk 100: Java's Nether for it is chunk 12.
  const w = async (nether, end) => PSE.javaworld.open({ files: [...world([1608, 70, 1608], []).files.slice(0, 1), file('World/region/r.3.3.mca', region([[100, 100, chunkNbt(100, 100, 10)]])),
    file('World/DIM-1/region/r.0.0.mca', region(nether.map(([x, z]) => [x, z, chunkNbt(x, z, 10)]))), file('World/DIM1/region/r.0.0.mca', region(end.map(([x, z]) => [x, z, chunkNbt(x, z, 10)])))] });
  const go = async (...a) => PSE.javaconvert.convert(await w(...a), { size: 54, keepRaw: true });
  const r = await go([[12, 12], [4, 20]], [[0, 0]]);
  assert.deepEqual(r.raws[-1].map(c => [c.x, c.z]).sort(), [[-8, 8], [0, 0]]); assert.equal(r.left, 0);
  assert.deepEqual(r.moved(-1), [-192, -192]);
  assert.equal((await go([[12, 12], [30, 12]], [[0, 0]])).left, 1);
  assert.equal((await go([[12, 12]], [[0, 0], [15, 0]])).left, 1);
});
test('damaged chunks are left out and counted once each', async () => {
  const src = world([40, 70, 40], [[2, 2, 40], [3, 2, 50], [4, 2, 50]]), f = src.files[1], bytes = await f.read();
  bytes.fill(0x55, 8192 + 5, 8192 + 60); // the first chunk's own bytes
  new DataView(bytes.buffer, bytes.byteOffset).setUint32((3 + 2 * 32) * 4, 0xffff01); // the second is said to be past the end
  const w = await PSE.javaworld.open(src), r = await PSE.javaconvert.convert(w, { size: 54 });
  assert.equal(r.chunks, 1);
  assert.equal(w.damaged.size, 2);
});
