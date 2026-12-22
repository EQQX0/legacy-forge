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

test('older Java targets turn blocks they lack into stone and drop the data version', async () => {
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
    assert.deepEqual([t7.Blocks.v[0], t7.Blocks.v[1], t7.Data.v[0]], [1, 35, 5 << 4]);
    assert.equal(t12.Blocks.v[0], 169);
  } finally { PSE.legacychunk.decode = orig; }
  const files = await W.build({ chunks: {}, version: '1.7' }), lv = files.find(f => f.name === 'World/level.dat');
  assert.ok(lv);
  const text = require('zlib').gunzipSync(Buffer.from(lv.bytes)).toString('latin1');
  assert.ok(!text.includes('DataVersion'));
  for (const [v, n] of [['1.9', 169], ['1.10', 510], ['1.11', 922]]) {
    const f = (await W.build({ chunks: {}, version: v })).find(x => x.name === 'World/level.dat');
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
