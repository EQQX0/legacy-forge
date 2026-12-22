const test = require('node:test'), assert = require('node:assert'), zlib = require('zlib'), fs = require('fs');
for (const f of ['nbt', 'terrain', 'schem', 'javablocks', 'gamerules', 'items', 'legacychunk', 'javaworld', 'javachunk', 'wallmaps', 'mobs', 'javaconvert', 'consolesave', 'consolewrite']) require(`../src/${f}.js`);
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
for (const platform of ['wiiu', 'switch', 'ps3']) {
  test(`a world written for ${platform} reads back with the same chunks and files`, async () => {
    const chunks = realChunks(5), level = new Uint8Array([1, 2, 3, 4]);
    const out = await CW.build(platform, { chunks: { 0: chunks, '-1': [{ ...chunks[0], x: 1, z: 1, raw: chunks[0].raw }] }, files: new Map([['level.dat', level], ['P_abc.dat', new Uint8Array([9])]]) });
    const save = await CS.open(out.bytes);
    assert.equal(save.be, CW.TARGETS[platform].be);
    assert.deepStrictEqual([...save.files.get('level.dat')], [1, 2, 3, 4]);
    assert.ok(save.files.has('P_abc.dat'));
    const names = [...save.files.keys()].filter(n => /\.mcr$/.test(n));
    assert.ok(names.some(n => /^DIM-1r\./.test(n)), 'the Nether has its own region file');
    const r = await CS.convert(save, { size: 100000 });
    assert.equal(r.chunks, chunks.length + 1);
  });
}
test('the open save can be read out as raw chunks', async () => {
  const files = fs.readdirSync('test/fixtures/regions').filter(f => /^GAMEDATA_0000/.test(f)).slice(0, 1).map(f => ({ name: f, bytes: new Uint8Array(fs.readFileSync('test/fixtures/regions/' + f)) }));
  const w = await PSE.terrain.open(files), raw = w.rawChunks();
  assert.ok(raw.length > 0);
  const v = new DataView(raw[0].raw.buffer, raw[0].raw.byteOffset);
  assert.equal(v.getInt32(4), raw[0].x);
});
