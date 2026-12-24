const test = require('node:test'), assert = require('node:assert'), zlib = require('zlib'), fs = require('fs');
for (const f of ['nbt', 'terrain', 'schem', 'javablocks', 'gamerules', 'items', 'legacychunk', 'javaworld', 'javachunk', 'javawrite']) require(`../src/${f}.js`);
test('a PS4 chunk written as Java 1.12 reads back as the same blocks, through the Java reader', async () => {
  const name = fs.readdirSync('test/fixtures/regions').find(f => /^GAMEDATA_0000/.test(f));
  const b = PSE.terrain.unpack(new Uint8Array(fs.readFileSync('test/fixtures/regions/' + name))), d = new DataView(b.buffer);
  let raw;
  for (let e = 0; e < 1024 && !raw; e++) { const en = d.getUint32(e * 4, true), p = (en >>> 8) * 4096; if (p) raw = new Uint8Array(zlib.inflateSync(Buffer.from(b.subarray(p + 8, p + 8 + (d.getUint32(p, true) & 0xffffff))))); }
  const v = new DataView(raw.buffer), x = v.getInt32(4), z = v.getInt32(8);
  const files = await PSE.javawrite.build({ chunks: { 0: [{ x, z, raw }] }, spawn: [x * 16, 70, z * 16], name: 'Round trip' });
  const w = await PSE.javaworld.open({ files: files.map(f => ({ path: f.name, size: f.bytes.length, read: async () => f.bytes })) });
  assert.equal(w.name, 'Round trip'); assert.deepEqual(w.spawn, [x * 16, 70, z * 16]);
  const [entry] = w.list(0), [got] = await w.chunks(entry);
  assert.equal(got.x, x); assert.equal(got.z, z);
  const back = PSE.javachunk.decode(got.tag), orig = PSE.legacychunk.decode(raw);
  let same = 0, total = 0;
  for (let i = 0; i < 65536; i++) { total++; if (Math.min(orig.blocks[i] >> 4, orig.blocks[i] >> 4 > 255 ? 1 : 999) === (back.blocks[i] >> 4)) same++; }
  assert.ok(same / total > 0.99, `${same}/${total}`);
});

test('blocks Java 1.12 lacks become the nearest one, and what stood in water leaves water', () => {
  const hold = { x: 0, z: 0, blocks: new Uint16Array(65536), sky: new Uint8Array(65536), light: new Uint8Array(65536), heights: new Uint8Array(256), biomes: new Uint8Array(256) };
  const WET = 0x800, rows = [[WET, 0, 9, 0], [WET | 9, 0, 9, 0], [WET | 258, 6, 9, 0], [WET | 270, 0, 9, 0], [WET | 263, 2, 9, 0], [263, 2, 0, 0], [WET | 44, 3, 44, 3], [WET | 54, 2, 54, 2], [WET | 312, 11, 44, 11],
    [274, 13, 96, 13], [298, 8, 162, 8], [313, 9, 17, 13], [331, 7, 156, 7], [349, 1, 89, 0], [349, 0, 50, 5], [361, 4, 213, 0], [259, 3, 251, 14], [343, 3, 68, 3], [999, 0, 1, 0]];
  rows.forEach(([id, d], i) => { hold.blocks[i] = (id << 4) | d; });
  const orig = PSE.legacychunk.decode; PSE.legacychunk.decode = () => hold;
  try {
    const at = (v, i) => { const s = PSE.javawrite.chunkTag(new Uint8Array(0), v).tag.v.Level.v.Sections.v[0].v; return [s.Blocks.v[i], (s.Data.v[i >> 1] >> (i & 1 ? 4 : 0)) & 15]; };
    rows.forEach(([id, d, want, data], i) => assert.deepEqual(at('1.12', i), [want, data], `${id & 0x7ff}:${d}`));
    assert.deepEqual(at('1.7', 16), [35, 14]); assert.deepEqual(at('1.7', 15), [89, 0]);
    assert.deepEqual(at('1.7', 11), [17, 13]);
  } finally { PSE.legacychunk.decode = orig; }
});

test('a Java world keeps its name, mode, difficulty and time, in a folder of its own', async () => {
  const files = await PSE.javawrite.build({ chunks: {}, name: 'My: <map>?', play: { mode: 2, difficulty: 0, time: '2670437', day: '6000' }, flat: true });
  assert.deepEqual(files.map(f => f.name), ['My map converted/level.dat']);
  const D = PSE.nbt.read(new Uint8Array(zlib.gunzipSync(files[0].bytes))).tag.v.Data.v, get = k => String(D[k].v);
  assert.deepEqual(['LevelName', 'GameType', 'Difficulty', 'Time', 'DayTime', 'generatorName'].map(get), ['My: <map>?', '2', '0', '2670437', '6000', 'flat']);
  for (const [name, want] of [['CON', 'CON world'], ['..', 'World'], ['', 'World'], ['\u00a7aIsland', 'Island']]) assert.equal((await PSE.javawrite.build({ chunks: {}, name }))[0].name, want + ' converted/level.dat');
});

test('older Java targets turn blocks they lack into the nearest one, tell what became stone, and drop the data version', async () => {
  const W = PSE.javawrite;
  assert.ok(W.HAS['1.12'](255) && W.HAS['1.8'](197) && !W.HAS['1.8'](198));
  assert.ok(W.HAS['1.11'](234) && !W.HAS['1.11'](235) && W.HAS['1.11'](255));
  assert.ok(W.HAS['1.10'](217) && !W.HAS['1.10'](218) && W.HAS['1.10'](255) && W.HAS['1.9'](212) && !W.HAS['1.9'](213) && W.HAS['1.9'](255));
  assert.ok(W.HAS['1.7'](175) && W.HAS['1.7'](164) && !W.HAS['1.7'](165) && !W.HAS['1.7'](176));
  const hold = { x: 0, z: 0, blocks: new Uint16Array(65536), sky: new Uint8Array(65536), light: new Uint8Array(65536), heights: new Uint8Array(256), biomes: new Uint8Array(256) };
  hold.blocks[0] = (169 << 4) | 3; hold.blocks[1] = (35 << 4) | 5;
  const orig = PSE.legacychunk.decode; PSE.legacychunk.decode = () => hold;
  try {
    const t7 = W.chunkTag(new Uint8Array(0), '1.7').tag.v.Level.v.Sections.v[0].v, t12 = W.chunkTag(new Uint8Array(0), '1.12').tag.v.Level.v.Sections.v[0].v;
    assert.deepEqual([t7.Blocks.v[0], t7.Blocks.v[1], t7.Data.v[0]], [89, 35, 5 << 4]);
    assert.equal(t12.Blocks.v[0], 169);
    const as = (id, d, v, gone) => { hold.blocks.fill(0); hold.blocks[0] = (id << 4) | d; const s = W.chunkTag(new Uint8Array(0), v, null, [], gone).tag.v.Level.v.Sections.v[0]?.v; return s ? [s.Blocks.v[0], s.Data.v[0] & 15] : [0, 0]; };
    for (const [id, d, v, want] of [[251, 14, '1.11', [35, 14]], [252, 3, '1.9', [35, 3]], [248, 2, '1.11', [159, 13]], [214, 0, '1.9', [35, 14]], [215, 0, '1.9', [112, 0]], [216, 4, '1.9', [155, 3]], [208, 0, '1.8', [3, 1]],
      [207, 3, '1.8', [141, 7]], [205, 8, '1.8', [44, 15]], [198, 2, '1.8', [50, 4]], [168, 0, '1.7', [35, 9]], [179, 0, '1.7', [159, 1]], [193, 5, '1.7', [64, 5]], [184, 6, '1.7', [107, 6]], [259, 3, '1.9', [35, 14]],
      // The PS4 has more kinds of these slabs than Java 1.12, which would show them as red sandstone and purpur.
      [322, 0, '1.12', [43, 8]], [205, 2, '1.12', [44, 7]], [205, 11, '1.12', [44, 8]], [182, 3, '1.12', [44, 0]], [182, 1, '1.12', [182, 0]], [204, 2, '1.12', [43, 7]], [205, 8, '1.12', [205, 8]]]) assert.deepEqual(as(id, d, v), want, `${id}:${d} in ${v}`);
    const gone = new Map();
    assert.deepEqual(as(999, 0, '1.12', gone), [1, 0]); assert.deepEqual([...gone], [['Block 999', 1]]);
    // Everything up to 255 that 1.12 has is something in every version, apart from blocks that hold their own and the structure block.
    for (const v of ['1.11', '1.10', '1.9', '1.8', '1.7']) for (let id = 1; id < 253; id++) as(id, 0, v, gone);
    // 217 is the structure void, which nobody sees.
    assert.deepEqual([...gone.keys()].sort(), ['Block 176', 'Block 177', 'Block 217', 'Block 999']);
    gone.clear(); as(258, 0, '1.12', gone); as(279, 0, '1.12', gone); as(9, 0, '1.12', gone);
    assert.deepEqual([...gone], [['Block 258', 1], ['Block 279', 1]]);
  } finally { PSE.legacychunk.decode = orig; }
  const files = await W.build({ chunks: {}, version: '1.7' }), lv = files.find(f => f.name === 'World converted/level.dat');
  assert.ok(lv);
  const text = require('zlib').gunzipSync(Buffer.from(lv.bytes)).toString('latin1');
  assert.ok(!text.includes('DataVersion'));
  for (const [v, n] of [['1.9', 169], ['1.10', 510], ['1.11', 922]]) {
    const f = (await W.build({ chunks: {}, version: v })).find(x => x.name === 'World converted/level.dat');
    assert.ok(require('zlib').gunzipSync(Buffer.from(f.bytes)).includes(Buffer.from([0, 0, n >> 8, n & 255])));
  }
  assert.ok((await W.build({ chunks: {}, version: '1.12' })).some(f => require('zlib').gunzipSync(Buffer.from(f.bytes)).toString('latin1').includes('DataVersion')));
});

test('1.7 turns granite, diorite, andesite and wet sponge back into stone and sponge', () => {
  const W = PSE.javawrite;
  const hold = { x: 0, z: 0, blocks: new Uint16Array(65536), sky: new Uint8Array(65536), light: new Uint8Array(65536), heights: new Uint8Array(256), biomes: new Uint8Array(256) };
  hold.blocks[0] = (1 << 4) | 3; hold.blocks[1] = (1 << 4) | 6; hold.blocks[2] = (19 << 4) | 1; hold.blocks[3] = (35 << 4) | 5;
  const orig = PSE.legacychunk.decode; PSE.legacychunk.decode = () => hold;
  try {
    const nib = (t, i) => (t.Data.v[i >> 1] >> (i & 1 ? 4 : 0)) & 15;
    const t7 = W.chunkTag(new Uint8Array(0), '1.7').tag.v.Level.v.Sections.v[0].v;
    assert.deepEqual([0, 1, 2, 3].map(i => nib(t7, i)), [0, 0, 0, 5]);
    const t8 = W.chunkTag(new Uint8Array(0), '1.8').tag.v.Level.v.Sections.v[0].v;
    assert.deepEqual([0, 1, 2, 3].map(i => nib(t8, i)), [3, 6, 1, 5]);
  } finally { PSE.legacychunk.decode = orig; }
});
