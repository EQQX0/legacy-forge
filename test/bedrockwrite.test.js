const test = require('node:test'), assert = require('node:assert'), zlib = require('zlib'), fs = require('fs');
for (const f of ['nbt', 'terrain', 'gamerules', 'items', 'legacychunk', 'bedrockwrite']) require(`../src/${f}.js`);
require('../data/bedrockblocks.js');
const BW = PSE.bedrockwrite;
// A reader for the log, written separately from the writer: checks every CRC and rebuilds the puts.
function readLog(bytes) {
  const recs = [];
  let p = 0, pending = [];
  while (p < bytes.length) {
    const room = 32768 - (p % 32768);
    if (room < 7) { p += room; continue; }
    const d = new DataView(bytes.buffer, bytes.byteOffset + p), len = d.getUint16(4, true), type = bytes[p + 6];
    const data = bytes.subarray(p + 7, p + 7 + len), crc = d.getUint32(0, true);
    const want = (((BW.crc32c(Uint8Array.of(type), data) >>> 15) | (BW.crc32c(Uint8Array.of(type), data) << 17)) + 0xa282ead8) >>> 0;
    assert.equal(crc, want, 'crc at ' + p);
    pending.push(data); p += 7 + len;
    if (type === 1 || type === 4) { recs.push(Buffer.concat(pending)); pending = []; }
  }
  return recs;
}
const varint = (b, p) => { let n = 0, s = 0; for (;;) { const c = b[p.i++]; n += (c & 127) * 2 ** s; if (c < 128) return n; s += 7; } };
function puts(batch) {
  const out = [], p = { i: 12 }, count = batch.readUInt32LE(8);
  for (let n = 0; n < count; n++) { assert.equal(batch[p.i++], 1); const kl = varint(batch, p), k = batch.subarray(p.i, p.i + kl); p.i += kl; const vl = varint(batch, p), v = batch.subarray(p.i, p.i + vl); p.i += vl; out.push([k, v]); }
  return out;
}
test('a PS4 chunk becomes Bedrock records that read back as the same blocks', async () => {
  const name = fs.readdirSync('test/fixtures/regions').find(f => /^GAMEDATA_0000/.test(f));
  const b = PSE.terrain.unpack(new Uint8Array(fs.readFileSync('test/fixtures/regions/' + name))), d = new DataView(b.buffer);
  let raw;
  for (let e = 0; e < 1024 && !raw; e++) { const en = d.getUint32(e * 4, true), p = (en >>> 8) * 4096; if (p) raw = new Uint8Array(zlib.inflateSync(Buffer.from(b.subarray(p + 8, p + 8 + (d.getUint32(p, true) & 0xffffff))))); }
  const files = await BW.build({ chunks: { 0: [{ x: 0, z: 0, raw }] }, name: 'Bedrock test' });
  const by = Object.fromEntries(files.map(f => [f.name, f.bytes]));
  assert.equal(Buffer.from(by['db/CURRENT']).toString(), 'MANIFEST-000001\n');
  const lv = Buffer.from(by['level.dat']);
  assert.equal(lv.readUInt32LE(0), 10); assert.equal(lv.readUInt32LE(4), lv.length - 8);
  const all = readLog(by['db/000002.log']).flatMap(puts), orig = PSE.legacychunk.decode(raw);
  assert.ok(all.some(([k]) => k[8] === 0x76) && all.some(([k]) => k[8] === 0x36) && all.some(([k]) => k[8] === 0x2d));
  for (let i = 1; i < all.length; i++) assert.ok(Buffer.compare(all[i - 1][0], all[i][0]) <= 0, 'keys in order');
  let checked = 0, same = 0;
  for (const [k, v] of all) {
    if (k[8] !== 0x2f) continue;
    const Y = k[9]; assert.equal(v[0], 8); const bits = v[2] >> 1, per = Math.floor(32 / bits), words = Math.ceil(4096 / per);
    const pal = []; let p = 3 + words * 4; const n = v.readUInt32LE(p); p += 4;
    for (let i = 0; i < n; i++) { p += 4; p += 2 + 4; const nl = v.readUInt16LE(p - 2 + 0); /* skip name header */ }
    // read the palette entries: compound, string "name", short "val"
    p = 3 + words * 4 + 4;
    for (let i = 0; i < n; i++) {
      assert.equal(v[p++], 10); p += 2; assert.equal(v[p++], 8); p += 2 + v.readUInt16LE(p); const sl = v.readUInt16LE(p); p += 2; const name = v.subarray(p, p + sl).toString(); p += sl;
      assert.equal(v[p++], 2); p += 2 + v.readUInt16LE(p); const val = v.readUInt16LE(p); p += 2; assert.equal(v[p++], 0);
      pal.push([name.replace('minecraft:', ''), val]);
    }
    for (let x = 0; x < 16; x++) for (let z = 0; z < 16; z++) for (let y = 0; y < 16; y++) {
      const idx = (x * 16 + z) * 16 + y, w = Math.floor(idx / per), sh = (idx % per) * bits, got = pal[(v.readUInt32LE(3 + w * 4) >>> sh) & ((1 << bits) - 1)];
      const o = orig.blocks[(Y * 16 + y) * 256 + z * 16 + x], want = o >> 4 ? BW.nameOf(o >> 4, o & 15) || ['stone', 0] : ['air', 0];
      checked++; if (got[0] === want[0] && got[1] === want[1]) same++;
    }
  }
  assert.ok(checked > 0); assert.equal(same, checked);
});
test('a block with a value nobody lists stays that block', () => {
  const W = PSE.bedrockwrite;
  assert.equal(W.nameOf(257, 3)[0], W.nameOf(257, 0)[0]);
  assert.deepEqual(W.nameOf(264, 11), ['coral_fan', 3]);
  assert.equal(W.nameOf(999, 0) ?? null, null);
  for (let id = 1; id < 400; id++) if (W.nameOf(id, 0)) for (let d = 0; d < 16; d++) assert.ok(W.nameOf(id, d), id + ':' + d);
});
