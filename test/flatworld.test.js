const { test } = require('node:test'), assert = require('node:assert'), zlib = require('node:zlib'), fs = require('fs');
for (const f of ['nbt', 'inflate', 'archive', 'players', 'entities', 'world', 'terrain', 'schem', 'javablocks', 'gamerules', 'items', 'legacychunk', 'flatworld', 'javaworld', 'javachunk', 'javaconvert', 'consolesave', 'consolewrite', 'javawrite', 'zip', 'thumb', 'sfo', 'wallmaps', 'mobs', 'carry', 'ps4save', 'anyworld']) {
  try { require(`../src/${f}.js`); } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; }
}
const N = PSE.nbt, A = PSE.anyworld;
const CLASSIC = { layers: [[7, 1], [3, 2], [2, 1]], biome: 1 };
// What the game itself wrote for three worlds, up to where only zeros follow.
const REAL = [
  ['05000c436c617373696320466c6174030007000100030002000200010210010001200200010120', CLASSIC],
  ['05000c436c617373696320466c61740400070001002a000a00030002000200010110010023', { layers: [[7, 1], [42, 10], [3, 2], [2, 1]], biome: 35 }],
  ['05000c436c617373696320466c61740200070001000200010110010002', { layers: [[7, 1], [2, 1]], biome: 2 }],
];
const full = hex => { const b = new Uint8Array(1024); b.set(Buffer.from(hex, 'hex')); return b; };
test('the layers of a flat PS4 world are read the way the game wrote them', () => {
  for (const [hex, want] of REAL) assert.deepEqual(PSE.flatworld.read(full(hex)), want);
  assert.equal(PSE.flatworld.read(new Uint8Array(1024)), null);
  assert.equal(PSE.flatworld.read(new Uint8Array(3)), null);
});
test('layers are written byte for byte as the game does', () => {
  for (const [hex, want] of REAL.slice(1)) assert.deepEqual(PSE.flatworld.write(want), full(hex));
});

const file = (path, bytes) => ({ path, read: async () => new Uint8Array(bytes) });
const S = N.Str, layer = (block, height) => N.C({ block: S('minecraft:' + block), height: N.I(height) });
const flatGen = layers => N.C({ 'minecraft:overworld': N.C({ type: S('minecraft:overworld'), generator: N.C({ type: S('minecraft:flat'), settings: N.C({ biome: S('minecraft:desert'), layers: N.List(10, layers) }) }) }) });
// A small Java world with ground from "low" up, and a gold block standing on it.
function java({ low = 0, version = 1343, data = {}, more = [], ground = ['bedrock', 'dirt', 'dirt', 'grass_block'], cleared = null }) {
  const names = ['air', ...new Set(ground), 'gold_block'], idx = Array(4096).fill(0);
  ground.forEach((g, y) => { for (let i = 0; i < 256; i++) idx[y * 256 + i] = names.indexOf(g); });
  idx[ground.length * 256] = names.indexOf('gold_block');
  const longs = { t: 12, v: Array.from({ length: 256 }, (_, i) => BigInt.asIntN(64, idx.slice(i * 16, i * 16 + 16).reduce((s, v, k) => s | (BigInt(v) << BigInt(k * 4)), 0n))) };
  const chunk = (x, z) => {
    const pal = N.List(10, (cleared === `${x},${z}` ? names.map(() => 'air') : names).map(n => N.C({ Name: S('minecraft:' + n) }))), Y = N.B(low >> 4);
    const chest = N.C({ id: S('minecraft:chest'), x: N.I(x * 16 + 1), y: N.I(low + ground.length), z: N.I(z * 16), Items: N.List(10, []) });
    const pig = N.C({ id: S('minecraft:pig'), Pos: N.List(6, [N.D(x * 16 + 5), N.D(low + ground.length), N.D(z * 16 + 5)]) });
    return version >= 2860
      ? N.C({ DataVersion: N.I(version), xPos: N.I(x), zPos: N.I(z), yPos: N.I(-4), Status: S('minecraft:full'), sections: N.List(10, [N.C({ Y, block_states: N.C({ palette: pal, data: longs }) })]), block_entities: N.List(10, [chest]), entities: N.List(10, [pig]) })
      : N.C({ DataVersion: N.I(version), Level: N.C({ xPos: N.I(x), zPos: N.I(z), Status: S('full'), Sections: N.List(10, [N.C({ Y, Palette: pal, BlockStates: longs })]), TileEntities: N.List(10, [chest]), Entities: N.List(10, []) }) });
  };
  const head = Buffer.alloc(8192), parts = []; let sector = 2;
  for (const [x, z] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
    const c = zlib.deflateSync(N.write('', chunk(x, z))), n = Math.ceil((c.length + 5) / 4096), b = Buffer.alloc(n * 4096);
    b.writeUInt32BE(c.length + 1, 0); b[4] = 2; c.copy(b, 5); head.writeUInt32BE((sector << 8) | n, (x + z * 32) * 4); parts.push(b); sector += n;
  }
  const level = N.write('', N.C({ Data: N.C({ LevelName: S('Flat'), DataVersion: N.I(version), SpawnX: N.I(3), SpawnY: N.I(low + 4), SpawnZ: N.I(3), GameType: N.I(1), Time: N.L(5), DayTime: N.L(5), ...data }) }));
  return A.openFiles({ files: [file('w/level.dat', zlib.gzipSync(level)), file('w/region/r.0.0.mca', Buffer.concat([head, ...parts])), ...more] });
}
const old = (name, text) => ({ generatorName: S(name), ...(text === undefined ? {} : { generatorOptions: S(text) }), RandomSeed: N.L(77) });
async function onPS4(src) {
  const out = await A.convert(src, 'ps4'), back = await A.open(new Blob([out.bytes])), tag = N.read(back.files.get('level.dat')).tag.v.Data.v;
  return { back, tag, world: await PSE.terrain.open(back.blocks) };
}
const column = (w, n = 5) => Array.from({ length: n }, (_, y) => w.get(0, 9, y, 9).id);

test('a flat Java world is a flat world on the PS4, with the same layers', async () => {
  const cases = [
    [old('flat', ''), CLASSIC],
    [old('flat'), CLASSIC],
    [old('flat', '2;7,10x42,2x3,2;35;'), { layers: [[7, 1], [42, 10], [3, 2], [2, 1]], biome: 35 }],
    [old('flat', '3;minecraft:bedrock,2*minecraft:dirt,minecraft:grass;1;village'), CLASSIC],
    [{ generatorName: S('flat'), generatorOptions: N.C({ biome: S('minecraft:desert'), layers: N.List(10, [layer('bedrock', 1), layer('grass_block', 1)]) }) }, { layers: [[7, 1], [2, 1]], biome: 2 }],
    [{ WorldGenSettings: N.C({ seed: N.L(9), dimensions: flatGen([layer('bedrock', 1), layer('dirt', 2), layer('grass_block', 1)]) }) }, { ...CLASSIC, biome: 2 }],
  ];
  for (const [data, want] of cases) {
    const { tag } = await onPS4(await java({ data }));
    assert.equal(tag.generatorName.v, 'flat');
    assert.deepEqual(PSE.flatworld.read(tag.generatorOptions.v), want);
  }
});
test('since 26.1 the kind of world is in a file of its own', async () => {
  const more = [file('w/data/minecraft/world_gen_settings.dat', zlib.gzipSync(N.write('', N.C({ data: N.C({ seed: N.L(4), dimensions: flatGen([layer('bedrock', 1), layer('grass_block', 1)]) }) }))))];
  const src = await java({ more });
  assert.equal(src.seed, '4');
  assert.deepEqual(src.flat, { layers: [[7, 1], [2, 1]], biome: 2 });
});
test('a chunk that was cleared to air stays empty, so the game makes no land there', async () => {
  for (const version of [1631, 2586]) {
    const { back, world } = await onPS4(await java({ version, data: old('flat', ''), cleared: '1,0' }));
    assert.equal(world.count(0), 4);
    assert.ok(world.rawChunks().some(c => c.dim === 0 && c.x === 1 && c.z === 0));
    for (const y of [0, 3, 4]) assert.equal(world.get(0, 25, y, 9).id, 0);
    assert.deepEqual(column(world), [7, 3, 3, 2, 0]);
    assert.deepEqual(world.selfCheck(), { bad: 0, chunks: 4 });
    const again = await A.convert(back, 'java');
    assert.equal(again.chunks, 4);
    assert.equal((await onPS4(await A.open(new Blob([again.bytes])))).world.count(0), 4);
  }
});
test('a normal Java world stays a normal world', async () => {
  const { tag } = await onPS4(await java({ data: old('default', '') }));
  assert.equal(tag.generatorName.v, 'default'); assert.equal(tag.generatorOptions, undefined);
});
test('a flat world with its ground below zero comes up whole', async () => {
  const data = { WorldGenSettings: N.C({ seed: N.L(9), dimensions: flatGen([layer('bedrock', 1), layer('dirt', 2), layer('grass_block', 1)]) }) };
  const { back, world } = await onPS4(await java({ low: -64, version: 3955, data }));
  assert.deepEqual(column(world), [7, 3, 3, 2, 0]);
  assert.equal(world.get(0, 0, 4, 0).id, 41);
  assert.equal(back.spawn[1], 4);
  const raw = world.rawChunks().find(c => c.dim === 0 && c.x === 0 && c.z === 0).raw;
  let tiles = null; for (let i = raw.length - 4; i > 78 && !tiles; i--) if (raw[i] === 10) try { const r = N.read(raw.subarray(i)); if (i + r.end === raw.length) tiles = r.tag.v.TileEntities?.v; } catch { /* not here */ }
  assert.equal(tiles[0].v.y.v, 4);
  const pigs = PSE.entities.read(back.files.get('entities.dat')).chunks.flatMap(c => c.tag.v.Entities.v);
  assert.deepEqual(pigs.map(p => p.v.Pos.v[1].v), [4, 4, 4, 4]);
});
test('a flat world from before 1.18 keeps its height after an upgrade', async () => {
  const data = { WorldGenSettings: N.C({ seed: N.L(9), dimensions: flatGen([layer('bedrock', 1), layer('dirt', 2), layer('grass_block', 1)]) }) };
  const { world } = await onPS4(await java({ low: 0, version: 3955, data }));
  assert.equal(world.get(0, 0, 4, 0).id, 41);
});
test('a flat PS4 world is flat in Java with the same layers', async () => {
  const main = new Uint8Array(fs.readFileSync('test/fixtures/GAMEDATA')), dir = 'test/fixtures/regions/', name = 'GAMEDATA_00000000';
  const src = await A.openFiles({ files: [file('a/GAMEDATA', main), file('b/' + name, fs.readFileSync(dir + name))] });
  for (const to of ['java', 'java7']) {
    const again = await A.open(new Blob([(await A.convert(src, to)).bytes]));
    assert.deepEqual(again.flat, { layers: [[7, 1], [42, 10], [3, 2], [2, 1]], biome: 35 }, to);
  }
});
test('a world put into an open save brings its kind of land and its seed', async () => {
  const save = await PSE.archive.open(new Uint8Array(fs.readFileSync('test/fixtures/GAMEDATA'))), level = save.get('level.dat');
  const read = b => N.read(b).tag.v.Data.v, room = { size: 54, hell: 3 };
  const plain = read(A.settle(level, await A.into(await java({ data: old('default', '') }), room)));
  assert.equal(plain.generatorName.v, 'default'); assert.equal(plain.generatorOptions, undefined); assert.equal(String(plain.RandomSeed.v), '77');
  const flat = read(A.settle(level, await A.into(await java({ data: old('flat', '') }), room)));
  assert.equal(flat.generatorName.v, 'flat'); assert.deepEqual(PSE.flatworld.read(flat.generatorOptions.v), CLASSIC);
  assert.equal(flat.Difficulty.v, read(level).Difficulty.v);
});
