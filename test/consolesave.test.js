const test = require('node:test'), assert = require('node:assert'), zlib = require('zlib'), fs = require('fs');
for (const f of ['nbt', 'inflate', 'archive', 'players', 'world', 'terrain', 'schem', 'javablocks', 'gamerules', 'items', 'legacychunk', 'flatworld', 'javaworld', 'javachunk', 'javaconvert', 'consolesave', 'consolewrite', 'javawrite', 'zip', 'entities', 'wallmaps', 'mobs', 'carry', 'sfo', 'thumb', 'ps4save', 'anyworld']) require(`../src/${f}.js`);
const CS = PSE.consolesave;
// Real chunks from the PS4 fixture: version 13.
function realChunks(n) {
  const out = [];
  for (const name of fs.readdirSync('test/fixtures/regions').filter(f => /^GAMEDATA_0000/.test(f))) {
    const b = PSE.terrain.unpack(new Uint8Array(fs.readFileSync('test/fixtures/regions/' + name))), d = new DataView(b.buffer);
    for (let e = 0; e < 1024 && out.length < n; e++) {
      const en = d.getUint32(e * 4, true), p = (en >>> 8) * 4096;
      if (!p) continue;
      const raw = new Uint8Array(zlib.inflateSync(Buffer.from(b.subarray(p + 8, p + 8 + (d.getUint32(p, true) & 0xffffff)))));
      if (raw[1] === 13) out.push(raw);
    }
  }
  return out;
}
// The run-length coding the consoles use.
function rle(src) {
  const o = [];
  for (let i = 0; i < src.length;) {
    let n = 1;
    while (i + n < src.length && src[i + n] === src[i] && n < 256) n++;
    if (n >= 4) { o.push(255, n - 1, src[i]); i += n; continue; }
    for (let k = 0; k < n; k++) { if (src[i] === 255) o.push(255, 0); else o.push(src[i]); i++; }
  }
  return Uint8Array.from(o);
}
const be32 = n => { const b = Buffer.alloc(4); b.writeUInt32BE(n >>> 0); return b; };
// A region file the way a big endian console writes it.
function region(chunks, { ps3, useRle }) {
  const head = Buffer.alloc(8192), parts = [];
  let sector = 2;
  chunks.forEach(([slot, payload]) => {
    const data = useRle ? rle(payload) : payload, z = ps3 ? zlib.deflateRawSync(data) : zlib.deflateSync(data), h = ps3 ? 12 : 8;
    const b = Buffer.alloc(Math.ceil((z.length + h) / 4096) * 4096);
    b.writeUInt32BE(((useRle ? 0x80000000 : 0) | z.length) >>> 0, 0); b.writeUInt32BE(payload.length, 4); if (ps3) b.writeUInt32BE(data.length, 8);
    z.copy(b, h);
    head.writeUInt32BE(((sector << 8) | (b.length / 4096)) >>> 0, slot * 4); parts.push(b); sector += b.length / 4096;
  });
  return Buffer.concat([head, ...parts]);
}
function table(entries) {
  const body = [], head = [];
  let at = 12;
  const list = entries.map(([name, bytes]) => { const e = [name, bytes, at]; at += bytes.length; body.push(Buffer.from(bytes)); return e; });
  const ho = at, buf = Buffer.alloc(ho + list.length * 144);
  buf.writeUInt32BE(ho, 0); buf.writeUInt32BE(list.length, 4); buf.writeInt16BE(9, 8); buf.writeInt16BE(9, 10);
  Buffer.concat(body).copy(buf, 12);
  list.forEach(([name, bytes, off], i) => {
    const e = ho + i * 144;
    for (let k = 0; k < name.length; k++) buf.writeUInt16BE(name.charCodeAt(k), e + k * 2);
    buf.writeUInt32BE(bytes.length, e + 128); buf.writeUInt32BE(off, e + 132);
  });
  return buf;
}
const toV12 = raw => { const o = new Uint8Array(raw.length - 2); o[1] = 12; o.set(raw.subarray(4), 2); return o; };
const wiiu = inner => Buffer.concat([Buffer.alloc(4), be32(inner.length), zlib.deflateSync(inner)]);

test('a Wii U save is opened, its chunks come out as the PS4 form, and run-length coding is undone', async () => {
  const chunks = realChunks(4), pos = c => { const v = new DataView(c.buffer, c.byteOffset); return [v.getInt32(4), v.getInt32(8)]; };
  const inner = table([['level.dat', Buffer.from('x')], ['r.0.0.mcr', region(chunks.map((c, i) => [i, c]), { useRle: true })]]);
  const save = await CS.open(new Uint8Array(wiiu(inner)));
  assert.equal(save.platform, 'Wii U');
  const got = [];
  for await (const c of CS.chunksOf(save.files.get('r.0.0.mcr'), save)) got.push(c.payload);
  assert.equal(got.length, chunks.length);
  got.forEach((p, i) => assert.deepStrictEqual(Buffer.from(p), Buffer.from(chunks[i])));
  assert.deepStrictEqual(pos(CS.toPS4(got[0], 0)), pos(chunks[0]));
});
test('a version 12 chunk becomes the PS4 version 13 chunk it came from', () => {
  const [c] = realChunks(1);
  assert.deepStrictEqual(Buffer.from(CS.toPS4(toV12(c), 0)), Buffer.from(c));
});
test('a PS3 save (big endian, raw deflate, 12 byte chunk headers) converts into regions the terrain can read', async () => {
  const chunks = realChunks(3), v = new DataView(chunks[0].buffer, chunks[0].byteOffset), x = v.getInt32(4), z = v.getInt32(8);
  const slot = (x & 31) + (z & 31) * 32;
  const inner = table([['r.0.0.mcr', region([[slot, toV12(chunks[0])]], { ps3: true })], ['level.dat', Buffer.from('x')]]);
  const save = await CS.open(new Uint8Array(inner));
  assert.equal(save.platform, 'PS3');
  const r = await CS.convert(save, { size: 5000 });
  assert.equal(r.chunks, 1);
  const t = await PSE.terrain.open(r.files.map(f => ({ name: f.name, bytes: f.bytes })));
  assert.ok(t.get(0, x * 16, 5, z * 16));
});
test('Xbox 360 and unknown files are refused with a reason', async () => {
  await assert.rejects(CS.open(new Uint8Array(Buffer.from('CON ' + 'x'.repeat(40)))), /Xbox 360/);
  await assert.rejects(CS.open(new Uint8Array(40).fill(7)), /does not look like/);
});

// ---- What real saves showed ----
const N = PSE.nbt, L = PSE.legacychunk;
const u32 = be32, wii = (inner, after = 0) => Buffer.concat([Buffer.alloc(4), be32(inner.length), zlib.deflateSync(inner), Buffer.alloc(after)]);
const pig = (id = 'minecraft:pig') => N.C({ id: N.Str(id), Pos: N.List(6, [3, 70, 5].map(N.D)), Rotation: N.List(5, [0, 0].map(N.F)) });
test('a Wii U file with zeros after what is packed opens, and a cut one does not', async () => {
  const inner = table([['level.dat', Buffer.from('x')], ['r.0.0.mcr', region(realChunks(1).map(c => [0, c]), {})]]);
  assert.equal((await CS.open(new Uint8Array(wii(inner, 5000)))).kind, 'wiiu');
  const whole = wii(inner);
  await assert.rejects(CS.open(new Uint8Array(whole.subarray(0, whole.length - 900))), /damaged/);
});
test('a PS3 chunk with the checksum zlib ends with is read', async () => {
  const [c] = realChunks(1), z = zlib.deflateSync(rle(toV12(c))).subarray(2), file = Buffer.alloc(8192 + Math.ceil((z.length + 12) / 4096) * 4096);
  file.writeUInt32BE((2 << 8) | ((file.length - 8192) / 4096), 0); file.writeUInt32BE((0xc0000000 | z.length) >>> 0, 8192); file.writeUInt32BE(c.length - 2, 8196); z.copy(file, 8204);
  const got = [];
  for await (const x of CS.chunksOf(new Uint8Array(file), { be: true, ps3: true })) got.push(x.payload);
  assert.deepEqual(got, [toV12(c)]);
});
// A version 8 to 11 chunk: a floor of stone with a chest and a slab on it.
function oldChunk(version, tags) {
  const grids = Buffer.alloc(1024 + 12 + 64);
  for (let g = 0; g < 512; g++) { grids[g * 2] = 7; grids[g * 2 + 1] = 0; }
  // Grid x 0, z 0, y 0: air and stone, the stone at the bottom. Grid x 4, z 0, y 0: 64 bytes, one of them a slab at x 5, y 2, z 3.
  grids.writeUInt16LE(0 << 2 | 0, 0); grids[1024] = 0; grids[1025] = 1;
  for (let i = 0; i < 64; i += 4) grids[1026 + (i >> 3)] |= 1 << (i & 7);
  const at = 128; grids.writeUInt16LE((12 / 2) << 2 | 3, at * 2); grids[1024 + 12 + (1 * 16 + 3 * 4 + 2)] = 44;
  const empty = Buffer.concat([u32(0), Buffer.alloc(128, 128)]), data = Buffer.concat([u32(1), Buffer.alloc(128, 128), Buffer.alloc(128)]);
  data[4 + 2] = 0; data[132 + ((5 * 16 + 3) >> 1)] = 11 << 4;
  const head = Buffer.alloc(version > 8 ? 26 : 18); head.writeUInt16BE(version, 0); head.writeInt32BE(1, 2); head.writeInt32BE(-2, 6);
  return new Uint8Array(Buffer.concat([head, u32(grids.length), grids, u32(0), data, empty, empty, empty, empty, empty, Buffer.alloc(256), Buffer.alloc(2), Buffer.alloc(256, 4), Buffer.from(N.write('', N.C(tags)))]));
}
for (const version of [8, 9, 11]) test(`a version ${version} chunk, from before the Aquatic update, becomes a PS4 chunk with its blocks, chests and mobs`, () => {
  const found = { tags: new Map(), mobs: [], frames: [], lost: new Map() }, item = N.C({ id: N.S(264), Count: N.B(3), Damage: N.S(0), Slot: N.B(0) });
  const raw = CS.toPS4(oldChunk(version, { Entities: N.List(10, [pig(), pig('Cow')]), TileEntities: N.List(10, [N.C({ id: N.Str('Chest'), x: N.I(17), y: N.I(1), z: N.I(-31), Items: N.List(10, [item]) })]), TileTicks: N.List(0, []) }), 0, found), c = L.decode(raw);
  assert.equal(c.x, 1); assert.equal(c.z, -2);
  assert.equal(c.blocks[2 * 256 + 3 * 16 + 5], 44 << 4 | 11); assert.equal(c.blocks[2 * 16 + 1], 1 << 4); assert.equal(c.blocks[256], 0);
  assert.equal(c.blocks.filter(Boolean).length, 17); assert.equal(c.biomes[9], 4);
  const [t] = N.read(c.nbt).tag.v.TileEntities.v;
  assert.equal(t.v.id.v, 'minecraft:chest'); assert.equal(t.v.Items.v[0].v.id.v, 'minecraft:diamond');
  assert.equal(found.tags.get('1:-2').length, 1); assert.deepEqual(found.mobs.map(m => m.id), ['cow']);
});
test('a damaged old chunk is counted, and nothing hangs', async () => {
  const good = oldChunk(11, { Entities: N.List(0, []), TileEntities: N.List(0, []) });
  for (const cut of [30, 700, 1200, good.length - 900]) { let r = null; try { r = CS.toPS4(good.slice(0, cut), 0); } catch { /* refused */ } assert.ok(!r); }
  const save = { be: true, ps3: false, files: new Map([['r.0.0.mcr', new Uint8Array(region([[1, good], [2, good.slice(0, 1200)]], { useRle: true }))]]) };
  const r = await CS.convert(save, { keepRaw: true });
  assert.equal(r.chunks, 1); assert.equal(r.damaged, 1);
});
test('a chunk of tags that is 256 high keeps its upper half', () => {
  const Blocks = new Uint8Array(65536), Data = new Uint8Array(32768), at = 32768 + 2 * 2048 + 3 * 128 + 72;
  Blocks[at] = 35; Data[at >> 1] = 14; Blocks[5 * 128] = 7;
  const c = L.decode(CS.toPS4(N.write('', N.C({ Level: N.C({ xPos: N.I(0), zPos: N.I(0), Blocks: { t: 7, v: Blocks }, Data: { t: 7, v: Data }, Biomes: { t: 7, v: new Uint8Array(256).fill(3) } }) })), 0));
  assert.equal(c.blocks[200 * 256 + 3 * 16 + 2], 35 << 4 | 14); assert.equal(c.blocks[5 * 16], 7 << 4); assert.equal(c.biomes[0], 3);
});
test('mobs in the chunks of a Wii U go to the entity files the PS4 has', async () => {
  const [c] = realChunks(1), at = L.tagsAt(c), v = new DataView(c.buffer, c.byteOffset), x = v.getInt32(4), z = v.getInt32(8);
  const tail = N.write('', N.C({ Entities: N.List(10, [pig()]), TileEntities: N.List(0, []), TileTicks: N.List(0, []) })), raw = new Uint8Array(at + tail.length);
  raw.set(c.subarray(0, at)); raw.set(tail, at);
  const r = await CS.convert({ be: true, ps3: false, files: new Map([['r.0.0.mcr', new Uint8Array(region([[0, toV12(raw)]], { useRle: true }))]]) }, { size: 100000, keepRaw: true });
  const [k] = PSE.entities.read(r.entities.get('entities.dat')).chunks;
  assert.deepEqual([k.x, k.z, k.tag.v.Entities.v.length], [x, z, 1]);
  assert.deepEqual(Object.keys(N.read(L.decode(r.raws[0][0].raw).nbt).tag.v).sort(), ['SpawnAreas', 'TileEntities', 'TileTicks']);
});
test('a Switch .dat on its own says what is missing', async () => {
  const inner = PSE.consolewrite.table([['level.dat', new Uint8Array(4)]], false), file = new File([await PSE.consolewrite.wrapped(inner, false)], '261227150209.dat');
  await assert.rejects(PSE.anyworld.open(file), /\.sub folder/);
});
test('an old chunk keeps the light the game worked out', () => {
  const b = oldChunk(11, { Entities: N.List(0, []), TileEntities: N.List(0, []) }), c = Buffer.from(b);
  // The third list is the sky of the lower half: every layer full.
  let p = 26; for (let h = 0; h < 2; h++) p += 4 + c.readUInt32BE(p);
  for (let k = 0; k < 2; k++) p += 4 + (c.readUInt32BE(p) + 1) * 128;
  assert.ok(!L.decode(CS.toPS4(new Uint8Array(c), 0)).sky[0]);
  c.fill(129, p + 4, p + 132);
  const got = L.decode(CS.toPS4(new Uint8Array(c), 0));
  assert.ok(got.sky.subarray(0, 100).every(v => v === 255 || v === 15)); assert.equal(got.blocks[2 * 16 + 1], 1 << 4);
});
test('a damaged table that names one chunk a thousand times is read once', async () => {
  const b = region([[0, toV12(realChunks(1)[0])]], { useRle: true });
  for (let i = 1; i < 1024; i++) b.copy(b, i * 4, 0, 4);
  const save = { be: true, ps3: false, files: new Map([['r.0.0.mcr', new Uint8Array(b)]]) }, r = await CS.convert(save, { size: 100000, keepRaw: true });
  assert.equal(r.chunks, 1); assert.equal(r.damaged, 1023);
});
test('a cut Vita save is told as damaged', async () => {
  const b = new Uint8Array(600).fill(7); b.set([0, 0, 0, 0, 0, 0, 1, 0]);
  await assert.rejects(CS.open(b), /damaged/);
});
