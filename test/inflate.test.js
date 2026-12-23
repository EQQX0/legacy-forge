const { test } = require('node:test');
const assert = require('node:assert'), zlib = require('node:zlib');
require('../src/inflate.js');
const same = (raw, opts) => { const z = zlib.deflateSync(raw, opts), got = PSE.inflate(z, raw.length); assert.ok(got, 'was refused'); assert.ok(Buffer.from(got).equals(Buffer.from(raw))); };
let seed = 5; const rnd = n => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
const noise = n => Uint8Array.from({ length: n }, () => rnd(256)), text = n => Uint8Array.from({ length: n }, () => 97 + Math.min(rnd(26), rnd(26), rnd(26))), runs = n => { const o = new Uint8Array(n); for (let i = 0; i < n;) { const v = rnd(5), l = 1 + rnd(400); o.fill(v, i, i + l); i += l; } return o; };
test('what comes out is what went in, for every kind of packing', () => {
  for (const n of [0, 1, 2, 300, 70000]) for (const raw of [noise(n), text(n), runs(n), new Uint8Array(n)]) {
    for (const level of [0, 1, 6, 9]) same(raw, { level });
    for (const strategy of [zlib.constants.Z_FIXED, zlib.constants.Z_HUFFMAN_ONLY, zlib.constants.Z_RLE]) same(raw, { strategy });
  }
});
test('damaged data is refused, never passed on as something else', () => {
  const raw = text(4000), z = zlib.deflateSync(raw);
  for (let i = 0; i < z.length; i++) for (const bit of [1, 16, 128]) {
    const bad = Uint8Array.from(z); bad[i] ^= bit;
    const got = PSE.inflate(bad, raw.length);
    // The checksum is a weak one, so now and then damage gets past it. Then zlib itself takes it too.
    let want = null; try { want = zlib.inflateSync(bad); } catch { /* refused */ }
    assert.ok(got === null || (want && Buffer.from(got).equals(want)), 'byte ' + i);
  }
  for (const n of [0, 1, 5, 100, z.length - 1]) assert.equal(PSE.inflate(z.subarray(0, n), raw.length), null);
  assert.equal(PSE.inflate(Uint8Array.from([...z, 0]), raw.length), null); assert.equal(PSE.inflate(z, raw.length - 1), null); assert.equal(PSE.inflate(z, raw.length + 1), null);
});
test('a header that asks for a window zlib does not have is refused', () => {
  const raw = text(100), z = Uint8Array.from(zlib.deflateSync(raw));
  for (let c = 8; c < 16; c++) { z[0] = c << 4 | 8; z[1] = (31 - (z[0] * 256) % 31) % 31; assert.throws(() => zlib.inflateSync(z)); assert.equal(PSE.inflate(z, raw.length), null); }
});
