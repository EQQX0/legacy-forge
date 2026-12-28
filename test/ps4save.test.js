// A converted world made into a PS4 save of its own, on the parts of a real save.
const test = require('node:test'), assert = require('node:assert');
for (const f of ['nbt', 'archive', 'players', 'world', 'entities', 'terrain', 'schem', 'javablocks', 'items', 'legacychunk', 'flatworld', 'javaworld', 'javachunk', 'wallmaps', 'mobs', 'javaconvert', 'consolesave', 'consolewrite', 'javawrite', 'bedrockwrite', 'leveldb', 'bedrockworld', 'zip', 'carry', 'sfo', 'thumb', 'ps4save', 'anyworld']) require(`../src/${f}.js`);
require('../data/catalog.js'); require('../data/bedrockblocks.js');
const { sfo: S, thumb: T, anyworld: A, ps4save: P } = PSE, enc = s => new TextEncoder().encode(s);
// { key: [text or number of blocks, room] }
function sfo(values) {
  const keys = Object.keys(values), names = enc(keys.join('\0') + '\0'), kAt = 20 + keys.length * 16, dAt = Math.ceil((kAt + names.length) / 4) * 4;
  const b = new Uint8Array(dAt + keys.reduce((s, k) => s + values[k][1], 0)), d = new DataView(b.buffer);
  d.setUint32(0, 0x46535000, true); d.setUint32(8, kAt, true); d.setUint32(12, dAt, true); d.setUint32(16, keys.length, true); b.set(names, kAt);
  let k = 0, at = 0;
  keys.forEach((key, i) => { const [v, max] = values[key], e = 20 + i * 16, text = typeof v === 'string' ? enc(v + '\0') : null; d.setUint16(e, k, true); d.setUint32(e + 4, text ? text.length : 8, true); d.setUint32(e + 8, max, true); d.setUint32(e + 12, at, true); if (text) b.set(text, dAt + at); else d.setBigUint64(dAt + at, BigInt(v), true); k += key.length + 1; at += max; });
  return b;
}
const chunk = (t, data) => { const b = new Uint8Array(12 + data.length); new DataView(b.buffer).setUint32(0, data.length); b.set(enc(t), 4); b.set(data, 8); return b; };
const PICTURE = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10, ...chunk('tEXt', enc('4J_SEED\x00-55\x004J_HOSTOPTIONS\x00be15c6ac\x004J_TEXTUREPACK\x000')), ...chunk('IEND', new Uint8Array(0))]);
const file = (path, bytes) => ({ path, size: bytes.length, read: async () => bytes });
const real = (without = '') => ({ files: [0, 1].flatMap(n => { const r = `dec_CUSA00744-250101101010.${n}_CUSA00744/`; return [
  file(r + 'sce_sys/param.sfo', sfo({ SAVEDATA_BLOCKS: [512, 8], SAVEDATA_DIRECTORY: ['CUSA00744-250101101010.' + n, 32], SUBTITLE: ['Old' + (n ? ' - World Data 1' : ''), 128], TITLE_ID: ['CUSA00744', 12] })),
  file(r + 'sce_sys/keystone', Uint8Array.of(n, 9)), file(r + 'sce_sys/icon0.png', Uint8Array.of(1)), file(r + 'sce_sys/notes.txt', Uint8Array.of(2)), ...(n ? [] : [file(r + 'THUMB', PICTURE)])]; }).filter(f => !without || !f.path.endsWith(without)) });
const when = new Date(2026, 11, 22, 9, 5, 7);

test('a save is made new: its own name and id, the real one’s key', async () => {
  const s = await P.shell(real()), menu = { Difficulty: 3, GameType: 1, WorldSize: 3 };
  const m = P.make(s, [{ name: 'GAMEDATA', bytes: Uint8Array.of(5) }], [{ name: 'GAMEDATA_00000000', bytes: new Uint8Array(15 << 20) }], { name: '§aSky', seed: '77', menu }, when), get = n => m.files.find(f => f.name === n)?.bytes;
  assert.deepEqual(m.saves, [{ name: 'CUSA00744-261222090507.0', mb: 16 }, { name: 'CUSA00744-261222090507.1', mb: 32 }]);
  const a = get('1 - CUSA00744-261222090507.0/sce_sys/param.sfo'), b = get('2 - CUSA00744-261222090507.1/sce_sys/param.sfo');
  assert.deepEqual([S.name(a), S.name(b), S.get(a, 'SAVEDATA_DIRECTORY'), S.get(b, 'SAVEDATA_DIRECTORY'), S.get(b, 'TITLE_ID')], ['Sky', 'Sky - World Data 1', m.saves[0].name, m.saves[1].name, 'CUSA00744']);
  const blocks = x => { const at = x.length - 128 - 12 - 32 - 8; return Number(new DataView(x.buffer).getBigUint64(at, true)); };
  assert.deepEqual([blocks(a), blocks(b)], [512, 1024]);
  assert.deepEqual([...get('2 - CUSA00744-261222090507.1/sce_sys/keystone')], [1, 9]); assert.equal(m.files.some(f => /notes/.test(f.name)), false);
  const t = get('1 - CUSA00744-261222090507.0/files/THUMB'); assert.deepEqual(T.read(t), menu); assert.match(String.fromCharCode(...t), /4J_SEED\x0077\x004J_HOST/);
  assert.match(new TextDecoder().decode(get('Steps.txt')), /savename: CUSA00744-261222090507\.1\r\n +savesize_mb: 32/);
});
test('a long name is cut to what fits, and many files go in batches', async () => {
  const m = P.make(await P.shell(real()), [], Array.from({ length: 95 }, (_, i) => ({ name: 'GAMEDATA_' + i, bytes: Uint8Array.of(1) })), { name: 'é'.repeat(200), seed: '1', menu: {} }, when);
  const n = S.name(m.files.find(f => /\.1\/sce_sys\/param/.test(f.name)).bytes); assert.match(n, /^é+ - World Data 1$/); assert.ok(enc(n).length < 128);
  assert.deepEqual([m.files.filter(f => /\.1\/files\//.test(f.name)).length, m.files.filter(f => /\.1\/files 2\//.test(f.name)).length], [90, 5]);
  assert.match(new TextDecoder().decode(m.files[0].bytes), /There are 95 of them[^]*Google Drive[^]*"files 2"/);
});
test('a save without its key or half of it is not one to build on', async () => {
  assert.equal(await P.shell(real('keystone')), null); assert.equal(await P.shell({ files: real().files.slice(0, 4) }), null);
});
test('a Java world made into a new PS4 save keeps how it is played', async () => {
  const L = PSE.legacychunk, blocks = new Uint16Array(65536).fill(16, 0, 1024), liquid = new Uint16Array(65536), l = L.light(blocks, liquid), raw = L.encode({ x: 0, z: 0, blocks, liquid, sky: l.sky, light: l.light, heights: L.heights(blocks), biomes: new Uint8Array(256).fill(1), tiles: [] });
  const ps4 = { kind: 'ps4', files: new Map([['level.dat', A.level({ name: 'W', spawn: [3, 4, 3] })], ['entities.dat', new Uint8Array(4)]]), times: [], raws: async () => [{ dim: 0, x: 0, z: 0, time: 1, raw }], name: 'W', spawn: [3, 4, 3], seed: '1', size: 54, hell: 3 };
  const java = await A.open(new Blob([(await A.convert(ps4, 'java')).bytes]));
  java.name = 'My Java'; java.play = { mode: 1, difficulty: 3, time: 900n, day: 13000n };
  const out = await A.convert(java, 'ps4', { shell: await P.shell(real()) }), back = await A.open(new Blob([out.bytes])), v = PSE.world.readLevel(back.files.get('level.dat'));
  assert.equal(out.saves.length, 2); assert.equal(back.kind, 'ps4'); assert.equal(back.shell.name, 'My Java'); assert.equal((await back.raws()).length, 1);
  assert.deepEqual([v.GameType, v.Difficulty, String(v.Time), String(v.DayTime)], [1, 3, '900', '13000']);
  assert.equal(T.read(back.shell.thumb).GameType, 1);
  // Without a save to build on it is the old two folders, every region in them.
  const plain = await A.convert(java, 'ps4'); assert.equal(plain.saves, null);
});
test('a save from nothing has all a real one has, and nobody in it', async () => {
  require('../data/ps4blank.js');
  const us = P.blank('CUSA00744');
  assert.equal(S.get(us.halves[1].get('param.sfo'), 'TITLE_ID'), 'CUSA00744');
  assert.equal(us.halves[0].get('keystone').length, 96);
  const s = P.blank('CUSA00265'), b = s.halves[0].get('param.sfo'), d = new DataView(b.buffer);
  // Where the game's own puts things, and how big it is.
  assert.deepEqual([b.length, d.getUint32(8, true), d.getUint32(12, true), d.getUint32(16, true)], [2728, 212, 348, 12]);
  assert.deepEqual(['CATEGORY', 'FORMAT', 'MAINTITLE', 'TITLE_ID'].map(k => S.get(b, k)), ['sd', 'obs', 'Minecraft: PlayStation®4 Edition', 'CUSA00265']);
  assert.equal(d.getUint32(20 + 4 * 16 + 4, true), 3);
  assert.ok(b.subarray(348, 356).every(x => !x)); assert.ok(b.subarray(348 + 1172, 348 + 1172 + 44).every(x => !x));
  assert.equal(String.fromCharCode(...s.halves[0].get('keystone').subarray(0, 8)), 'keystone'); assert.equal(s.halves[0].get('keystone').length, 96);
  assert.equal(T.read(s.thumb).Difficulty, 0); assert.equal(PSE.zip.make([{ name: 'a', bytes: s.thumb }]).length > 0, true);
  const m = P.make(s, [], [], { name: 'Sky', seed: '-5', menu: { Difficulty: 2, GameType: 1, WorldSize: 4 } }, when), again = await P.shell({ files: m.files.map(f => file(f.name, f.bytes)) });
  assert.deepEqual([again.name, again.title, T.read(again.thumb)], ['Sky', 'CUSA00265', { Difficulty: 2, GameType: 1, WorldSize: 4 }]);
});

test('a save from nothing has the picture of 228 x 128 the console wants, in both halves', () => {
  const { halves } = PSE.ps4save.blank('CUSA00265');
  for (const n of [0, 1]) {
    const png = Buffer.from(halves[n].get('icon0.png'));
    assert.equal(png.toString('latin1', 1, 4), 'PNG'); assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [228, 128]);
  }
});
