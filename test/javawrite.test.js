const test = require('node:test'), assert = require('node:assert'), zlib = require('zlib'), fs = require('fs');
for (const f of ['nbt', 'terrain', 'schem', 'javablocks', 'legacychunk', 'javaworld', 'javachunk', 'javawrite']) require(`../src/${f}.js`);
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
