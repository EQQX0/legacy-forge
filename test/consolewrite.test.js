const test = require('node:test'), assert = require('node:assert'), zlib = require('zlib'), fs = require('fs');
for (const f of ['nbt', 'inflate', 'archive', 'players', 'world', 'terrain', 'schem', 'javablocks', 'gamerules', 'items', 'legacychunk', 'flatworld', 'javaworld', 'javachunk', 'javaconvert', 'consolesave', 'consolewrite', 'javawrite', 'zip', 'entities', 'wallmaps', 'mobs', 'carry', 'sfo', 'thumb', 'ps4save', 'anyworld']) require(`../src/${f}.js`);
require('../data/ps4blank.js');
const CS = PSE.consolesave, CW = PSE.consolewrite;
function realChunks(n) {
  const out = [];
  for (const name of fs.readdirSync('test/fixtures/regions').filter(f => /^GAMEDATA_0000/.test(f))) {
    const b = PSE.terrain.unpack(new Uint8Array(fs.readFileSync('test/fixtures/regions/' + name))), d = new DataView(b.buffer);
    for (let e = 0; e < 1024 && out.length < n; e++) {
      const en = d.getUint32(e * 4, true), p = (en >>> 8) * 4096;
      if (!p) continue;
      const raw = new Uint8Array(zlib.inflateSync(Buffer.from(b.subarray(p + 8, p + 8 + (d.getUint32(p, true) & 0xffffff)))));
      if (raw[1] === 13) { const v = new DataView(raw.buffer); out.push({ x: v.getInt32(4), z: v.getInt32(8), raw, time: 7 }); }
    }
  }
  return out;
}
const N = PSE.nbt, unzip = out => PSE.javaworld.fromZip(new Blob([out.bytes]));
const paths = async out => (await unzip(out)).files.map(f => f.path).filter(p => p !== 'Steps.txt').sort();
const level = PSE.anyworld.level({ name: 'x', seed: '5' });
const NAMES = { wiiu: [/^\d{12}$/, /^\d{12}\.ext$/], switch: [/^\d{12}\.dat$/, /^\d{12}\.ext$/, /^\d{12}\.sub\/GAMEDATA_[0-9a-f]{8}$/], vita: [/^PCSB00560--\d{12}\/GAMEDATA\.bin$/, /^PCSB00560--\d{12}\/THUMBDATA\.bin$/],
  ps3: ['GAMEDATA', 'THUMB', 'METADATA', 'PARAM\\.SFO', 'ICON0\\.PNG'].map(n => new RegExp(`^BLES01976--\\d{12}/${n}$`)) };
const pig = (x, id = 'pig') => N.C({ id: N.Str('minecraft:' + id), Pos: N.List(6, [x, 70, 5].map(N.D)), Rotation: N.List(5, [0, 0].map(N.F)) });
const living = (...list) => PSE.entities.write({ chunks: [{ x: 0, z: 0, name: '', tag: N.C({ Entities: N.List(10, list) }) }], tail: new Uint8Array(0) });
const readBack = async out => {
  const src = await PSE.anyworld.openFiles(await unzip(out));
  if (src.raws) return { src, chunks: await src.raws(), files: src.files };
  const r = await CS.convert(src.save, { size: 100000, keepRaw: true });
  return { src, chunks: [0, -1, 1].flatMap(d => r.raws[d].map(c => ({ ...c, dim: d }))), files: new Map([...src.files, ...r.entities]) };
};
for (const platform of ['wiiu', 'switch', 'ps3', 'vita']) {
  test(`a world written for ${platform} has the files of that console and reads back with the same blocks, mobs and name`, async () => {
    const chunks = realChunks(5), first = chunks[0];
    const files = new Map([['level.dat', level], ['P_abc.dat', new Uint8Array([9])], ['entities.dat', PSE.entities.write({ chunks: [{ x: first.x, z: first.z, name: '', tag: N.C({ Entities: N.List(10, [pig(first.x * 16 + 2), pig(first.x * 16 + 3, 'panda')]) }) }], tail: new Uint8Array(0) })]]);
    const gone = [], out = await CW.build(platform, { chunks: { 0: chunks, '-1': [{ ...first, x: 1, z: 1 }] }, files, name: 'Zoë\u{1f600}', onStray: n => gone.push(n) });
    const list = await paths(out);
    for (const re of NAMES[platform]) assert.ok(list.some(p => re.test(p)), `${re} in ${list}`);
    assert.ok(list.every(p => NAMES[platform].some(re => re.test(p))), list.join());
    const { src, chunks: got, files: back } = await readBack(out);
    assert.equal(src.kind, platform);
    if (platform !== 'vita') assert.equal(src.name, 'Zoë\u{1f600}');
    assert.equal(got.length, chunks.length + 1);
    assert.deepEqual([...back.get('P_abc.dat')], [9]);
    for (const c of chunks) {
      const a = PSE.legacychunk.decode(c.raw), b = PSE.legacychunk.decode(got.find(g => !g.dim && g.x === c.x && g.z === c.z).raw);
      const want = a.blocks.map((w, i) => { const to = CW.older((w >> 4) & 0x7ff, w & 15, i & 15, i >> 8, (i >> 4) & 15); return to ? (to[0] | ((w >> 4) & 0x800)) << 4 | to[1] : w; });
      assert.deepEqual(b.blocks, want); assert.deepEqual(b.sky, a.sky); assert.deepEqual(b.biomes, a.biomes);
    }
    assert.deepEqual(gone, ['panda']);
    assert.deepEqual(PSE.mobs.fromConsole(back, new Map())[0].map(m => m.id), ['pig']);
  });
}
test('PS3, Wii U and Vita keep mobs in the chunk and have no entity files, a Switch has the files', async () => {
  for (const platform of ['wiiu', 'switch', 'ps3', 'vita']) {
    const [c] = realChunks(1), out = await CW.build(platform, { chunks: { 0: [{ ...c, x: 0, z: 0 }] }, files: new Map([['level.dat', level], ['entities.dat', living(pig(2))]]) });
    const src = await PSE.anyworld.openFiles(await unzip(out));
    assert.equal(src.files.has('entities.dat'), platform === 'switch', platform);
  }
});
test('blocks and items from after the Aquatic update become the nearest there is and are counted', async () => {
  const L = PSE.legacychunk, blocks = new Uint16Array(65536);
  blocks[0] = 362 << 4; blocks[1] = 324 << 4 | 2; blocks[2] = 319 << 4; blocks[3] = 139 << 4 | 6; blocks[4] = 1 << 4; blocks[5] = 370 << 4; blocks[6] = 279 << 4 | 1;
  const box = N.C({ id: N.Str('minecraft:barrel'), x: N.I(0), y: N.I(0), z: N.I(0), Items: N.List(10, ['crossbow', 'stone', 'lantern'].map((n, i) => N.C({ id: N.Str('minecraft:' + n), Slot: N.B(i), Count: N.B(2), Damage: N.S(0) }))) });
  const lit = L.light(blocks), raw = L.encode({ x: 0, z: 0, blocks, sky: lit.sky, light: lit.light, heights: L.heights(blocks), biomes: new Uint8Array(256), tiles: [box] });
  const unknown = new Map(), lost = new Map(), out = await CW.build('wiiu', { chunks: { 0: [{ x: 0, z: 0, raw }] }, files: new Map([['level.dat', level]]), unknown, lost });
  const { chunks: [c] } = await readBack(out), d = L.decode(c.raw), tile = N.read(d.nbt).tag.v.TileEntities.v[0];
  assert.deepEqual([...d.blocks.slice(0, 6)].map(w => w >> 4), [54, 67, 190, 139, 1, 1]);
  assert.equal(d.blocks[3] & 15, 0);
  assert.equal([...unknown.values()].reduce((a, b) => a + b, 0), 1);
  assert.deepEqual([...lost], [['crossbow', 2], ['lantern', 2]]);
  assert.equal(tile.v.id.v, 'minecraft:chest'); assert.deepEqual(tile.v.Items.v.map(i => i.v.id.v), ['minecraft:stone']);
});
test('the run-length coding and the zero packing come back as they were', () => {
  const b = Uint8Array.from({ length: 9000 }, (_, i) => (i % 700 < 300 ? 255 : i % 700 < 620 ? 0 : i % 5 ? 255 : i));
  for (const x of [b, new Uint8Array(1000), new Uint8Array(3).fill(255), new Uint8Array(4).fill(255)]) { assert.deepEqual(CS.unrle(CW.rle(x), x.length), x); assert.deepEqual(CS.unzero(CW.zeros(x).subarray(8), x.length), x); }
});
test('the open save can be read out as raw chunks', async () => {
  const files = fs.readdirSync('test/fixtures/regions').filter(f => /^GAMEDATA_0000/.test(f)).slice(0, 1).map(f => ({ name: f, bytes: new Uint8Array(fs.readFileSync('test/fixtures/regions/' + f)) }));
  const w = await PSE.terrain.open(files), raw = w.rawChunks();
  assert.ok(raw.length > 0);
  const v = new DataView(raw[0].raw.buffer, raw[0].raw.byteOffset);
  assert.equal(v.getInt32(4), raw[0].x);
});
test('newer items by the names the PS4 has for them become older ones or are left out', async () => {
  const L = PSE.legacychunk, blocks = new Uint16Array(65536), lit = L.light(blocks), names = [['cobblestone_stairs', 0], ['sign_spruce', 0], ['dye', 17], ['banner_pattern', 1], ['blastfurnace', 0], ['smoothstone', 0], ['smooth_granite_stairs', 0], ['end_brick_stairs', 0], ['stonecutter2', 0], ['wood', 1], ['dirt', 0]];
  const box = N.C({ id: N.Str('minecraft:chest'), x: N.I(0), y: N.I(0), z: N.I(0), Items: N.List(10, names.map(([n, d], i) => N.C({ id: N.Str('minecraft:' + n), Slot: N.B(i), Count: N.B(1), Damage: N.S(d) }))) });
  const raw = L.encode({ x: 0, z: 0, blocks, sky: lit.sky, light: lit.light, heights: L.heights(blocks), biomes: new Uint8Array(256), tiles: [box] }), lost = new Map();
  const { chunks: [c] } = await readBack(await CW.build('switch', { chunks: { 0: [{ x: 0, z: 0, raw }] }, files: new Map([['level.dat', level]]), lost }));
  assert.deepEqual(N.read(L.decode(c.raw).nbt).tag.v.TileEntities.v[0].v.Items.v.map(i => i.v.id.v.slice(10) + ':' + i.v.Damage.v), ['cobblestone_stairs:0', 'sign:0', 'dye:4', 'wood:1', 'dirt:0']);
  assert.equal(lost.size, 6);
});
test('newer mobs that ride something or come out of a spawner stay out of the older consoles too', async () => {
  const L = PSE.legacychunk, blocks = new Uint16Array(65536), as = id => N.C({ id: N.Str('minecraft:' + id) }), lit = L.light(blocks);
  const spawner = (x, now, ...next) => N.C({ id: N.Str('minecraft:mob_spawner'), x: N.I(x), y: N.I(0), z: N.I(0), SpawnData: as(now), SpawnPotentials: N.List(10, next.map(n => N.C({ Weight: N.I(1), Entity: as(n) }))) });
  blocks[0] = blocks[1] = blocks[2] = 52 << 4;
  const raw = L.encode({ x: 0, z: 0, blocks, sky: lit.sky, light: lit.light, heights: L.heights(blocks), biomes: new Uint8Array(256), tiles: [spawner(0, 'pillager', 'fox', 'zombie'), spawner(1, 'fox'), spawner(2, 'cat', 'cat')] });
  const cow = pig(3, 'cow'); cow.v.Passengers = N.List(10, [pig(3, 'pillager'), pig(3, 'cat')]);
  const gone = [], out = await CW.build('switch', { chunks: { 0: [{ x: 0, z: 0, raw }] }, files: new Map([['level.dat', level], ['entities.dat', living(cow)]]), onStray: n => gone.push(n) });
  const { chunks: [c], files } = await readBack(out), t = N.read(L.decode(c.raw).nbt).tag.v.TileEntities.v, id = x => x.v.id.v.replace('minecraft:', '');
  assert.deepEqual(t.map(s => id(s.v.SpawnData)), ['zombie', 'pig', 'ocelot']);
  assert.deepEqual(t[0].v.SpawnPotentials.v.map(p => id(p.v.Entity)), ['zombie']);
  assert.deepEqual(PSE.entities.read(files.get('entities.dat')).chunks[0].tag.v.Entities.v[0].v.Passengers.v.map(id), ['ocelot']);
  assert.deepEqual(gone.sort(), ['fox', 'fox', 'pillager', 'pillager']);
});
test('a Switch save with mobs in a chunk, a wild size and names in capitals opens, and keeps the mobs', async () => {
  const L = PSE.legacychunk, [c] = realChunks(1), d = L.decode(c.raw), at = L.tagsAt(c.raw), r = N.read(c.raw.subarray(at));
  r.tag.v.Entities = N.List(10, [pig(3, 'cow')]);
  const tail = N.write(r.name, r.tag), raw = new Uint8Array(at + tail.length); raw.set(c.raw.subarray(0, at)); raw.set(tail, at);
  const here = PSE.entities.write({ chunks: [{ x: c.x, z: c.z, name: '', tag: N.C({ Entities: N.List(10, [pig(3)]) }) }], tail: new Uint8Array(0) });
  const zip = await unzip(await CW.build('switch', { chunks: { 0: [c] }, files: new Map([['level.dat', PSE.world.setLevel(level, { XZSize: 2000000 })], ['entities.dat', here]]) }));
  const source = { ...zip, files: zip.files.map(f => ({ ...f, path: f.path.replace('.dat', '.DAT').replace('.sub', '.SUB'), read: () => f.read() })) };
  const src = await PSE.anyworld.openFiles(source), rawChunks = PSE.terrain.open;
  assert.equal(src.size, 320);
  PSE.terrain.open = async (...a) => { const w = await rawChunks(...a), all = w.rawChunks(); all[0].raw = raw; return { ...w, rawChunks: () => all }; };
  try { await src.raws(); } finally { PSE.terrain.open = rawChunks; }
  const [k] = PSE.entities.read(src.files.get('entities.dat')).chunks;
  assert.deepEqual(k.tag.v.Entities.v.map(e => e.v.id.v), ['minecraft:pig', 'minecraft:cow']); assert.ok(d);
});
test('a chunk that unpacks into far more than it says is left alone', async () => {
  const bomb = zlib.deflateSync(Buffer.alloc(1 << 26)), file = Buffer.alloc(8192 + Math.ceil((bomb.length + 8) / 4096) * 4096);
  file.writeUInt32BE((2 << 8) | ((file.length - 8192) / 4096), 0); file.writeUInt32BE(bomb.length, 8192); file.writeUInt32BE(5000, 8196); bomb.copy(file, 8200);
  const w = await PSE.terrain.open([{ name: 'GAMEDATA_00000000', bytes: PSE.terrain.pack(new Uint8Array(file)) }]);
  assert.equal(w.rawChunks().length, 0); assert.equal(w.unread(), 1);
});
