// Which letters a font file (.ttf or .woff2) has.
const fs = require('node:fs'), path = require('node:path'), zlib = require('node:zlib'), ROOT = path.join(__dirname, '..');
// Which letters a font has, from its cmap table.
function letters(file) {
  const b = fs.readFileSync(path.join(ROOT, file)), has = new Set();
  let data = b, at = null;
  if (b.toString('latin1', 0, 4) === 'wOF2') {
    let p = 48, total = 0;
    const num = () => { let n = 0; for (;;) { const x = b[p++]; n = n * 128 + (x & 127); if (!(x & 128)) return n; } };
    for (let i = 0; i < b.readUInt16BE(12); i++) {
      const flag = b[p++], known = flag & 63, tag = known === 63 ? b.toString('latin1', p, p += 4) : known === 0 ? 'cmap' : '', shape = known === 10 || known === 11 || tag === 'glyf' || tag === 'loca';
      const size = num(), stored = shape ? (flag >> 6 !== 3 ? num() : size) : flag >> 6 ? num() : size;
      if (tag === 'cmap') at = total;
      total += stored;
    }
    data = zlib.brotliDecompressSync(b.subarray(p, p + b.readUInt32BE(20)));
  } else for (let i = 0; i < b.readUInt16BE(4); i++) if (b.toString('latin1', 12 + i * 16, 16 + i * 16) === 'cmap') at = b.readUInt32BE(20 + i * 16);
  const c = data.subarray(at);
  for (let i = 0; i < c.readUInt16BE(2); i++) {
    const t = c.subarray(c.readUInt32BE(8 + i * 8));
    if (t.readUInt16BE(0) === 12) for (let g = 0; g < t.readUInt32BE(12); g++) for (let u = t.readUInt32BE(16 + g * 12); u <= t.readUInt32BE(20 + g * 12); u++) has.add(u);
    if (t.readUInt16BE(0) === 4) { const n = t.readUInt16BE(6) / 2; for (let s = 0; s < n; s++) for (let u = t.readUInt16BE(16 + n * 2 + s * 2); u <= t.readUInt16BE(14 + s * 2) && u < 65535; u++) has.add(u); }
  }
  return has;
}
module.exports = letters;
