const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path'), zlib = require('zlib');
require('../src/nbt.js'); require('../src/legacychunk.js');
const L = PSE.legacychunk;
const dir = path.join(__dirname, 'fixtures', 'regions');
function unpack(s) {
  const o = new Uint8Array(new DataView(s.buffer, s.byteOffset, 4).getUint32(0, true));
  let p = 0;
  for (let i = 4; i < s.length && p < o.length;) { const c = s[i++]; if (c) { o[p++] = c; continue; } let n = s[i++]; if (!n) { n = ((s[i] << 8) | s[i + 1]) + 256; i += 2; } p += n; }
  return o;
}
// Some real chunks from the sample save.
function sample(count) {
  const out = [];
  for (const name of fs.readdirSync(dir).filter(n => /^GAMEDATA_0000/.test(n))) {
    const b = unpack(new Uint8Array(fs.readFileSync(path.join(dir, name)))), d = new DataView(b.buffer);
    for (let e = 0; e < 1024 && out.length < count; e++) {
      const en = d.getUint32(e * 4, true), p = (en >>> 8) * 4096;
      if (!p || p + 8 > b.length) continue;
      try { out.push(new Uint8Array(zlib.inflateSync(Buffer.from(b.subarray(p + 8, p + 8 + (d.getUint32(p, true) & 0xffffff)))))); } catch { /* unreadable */ }
    }
    if (out.length >= count) break;
  }
  return out.filter(c => c.length > 0x4e);
}
test('a real chunk decodes and encodes back to the same blocks, light and biomes', () => {
  const chunks = sample(60);
  assert.ok(chunks.length >= 30);
  for (const c of chunks) {
    const a = L.decode(c), raw = L.encode({ ...a, tiles: [], time: 1 }), b = L.decode(raw);
    assert.deepStrictEqual([...b.blocks], [...a.blocks]);
    assert.deepStrictEqual([...b.liquid], [...a.liquid]);
    assert.deepStrictEqual([...b.sky], [...a.sky]);
    assert.deepStrictEqual([...b.light], [...a.light]);
    assert.deepStrictEqual([...b.heights], [...a.heights]);
    assert.deepStrictEqual([...b.biomes], [...a.biomes]);
    assert.strictEqual(b.x, a.x); assert.strictEqual(b.z, a.z); assert.strictEqual(b.flags, 2046);
  }
});
test('the heightmap worked out from the blocks matches the game\'s for natural terrain', () => {
  let same = 0, all = 0;
  for (const c of sample(80)) {
    const a = L.decode(c), h = L.heights(a.blocks);
    for (let i = 0; i < 256; i++) { all++; if (Math.abs(h[i] - a.heights[i]) <= 1) same++; }
  }
  assert.ok(same / all > 0.9, `only ${same / all} of columns agree`);
});
test('the light worked out from the blocks is close to the game\'s', () => {
  let same = 0, all = 0, sameB = 0;
  for (const c of sample(80)) {
    const a = L.decode(c), { sky, light } = L.light(a.blocks, a.liquid);
    for (let i = 0; i < 65536; i++) { if (!(a.blocks[i] >> 4) && a.sky[i] === 15 && sky[i] === 15 || a.sky[i] === sky[i]) same++; all++; if (a.light[i] === light[i]) sameB++; }
  }
  assert.ok(same / all > 0.95, `sky light agrees on only ${same / all}`);
  assert.ok(sameB / all > 0.95, `block light agrees on only ${sameB / all}`);
});
test('a chunk too full for the plain form is packed, and reads back exactly', () => {
  const full = (kinds, wet) => {
    const blocks = new Uint16Array(65536), liquid = new Uint16Array(65536);
    for (let i = 0; i < 65536; i++) {
      // The upper half has two kinds everywhere, so the lower half may have many.
      blocks[i] = 16 + ((i * 7 + (i >> 4) * 3 + (i >> 8) * 5) % (i < 32768 ? kinds : 2)) * 16;
      if (wet && i < 32768 && !(i % 3)) { blocks[i] |= 0x8000; liquid[i] = 8 << 4; }
    }
    return { x: 3, z: -4, blocks, liquid, sky: new Uint8Array(65536), light: new Uint8Array(65536), heights: new Uint8Array(256), biomes: new Uint8Array(256), tiles: [], time: 1 };
  };
  for (const [kinds, wet] of [[2, false], [4, false], [7, false], [16, false], [2, true], [6, true]]) {
    const c = full(kinds, wet), b = L.decode(L.encode(c));
    assert.deepStrictEqual(Buffer.from(b.blocks.buffer), Buffer.from(c.blocks.buffer), `${kinds} ${wet}`);
    assert.deepStrictEqual(Buffer.from(b.liquid.buffer), Buffer.from(c.liquid.buffer), `${kinds} ${wet}`);
  }
  // More kinds than any packing has room for.
  assert.throws(() => L.encode(full(60, false)), /too big/);
});
