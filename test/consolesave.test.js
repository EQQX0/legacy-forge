const test = require('node:test'), assert = require('node:assert'), zlib = require('zlib'), fs = require('fs');
for (const f of ['nbt', 'terrain', 'schem', 'javablocks', 'gamerules', 'items', 'legacychunk', 'javaworld', 'javachunk', 'wallmaps', 'mobs', 'javaconvert', 'consolesave']) require(`../src/${f}.js`);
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
