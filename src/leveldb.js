// Reads a LevelDB folder (Bedrock worlds keep their blocks in one): the write-ahead logs and the sorted tables, newest write wins.
// source: { files: [{ path, read() }] } with paths like "db/000005.ldb".
(() => {
  const PSE = (globalThis.PSE ||= {});
  const inflate = async (b, kind) => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream(kind))).arrayBuffer());
  const damaged = () => new Error('That world is damaged and cannot be read.');
  function varint(b, p) { let n = 0, s = 0; for (;;) { if (p.i >= b.length || s > 49) throw damaged(); const c = b[p.i++]; n += (c & 127) * 2 ** s; if (c < 128) return n; s += 7; } }
  // Snappy, as LevelDB's tables use it.
  function snappy(src) {
    const p = { i: 0 }, size = varint(src, p);
    // Two bytes give 64 at the most.
    if (size > src.length * 64) throw damaged();
    const out = new Uint8Array(size);
    let o = 0;
    while (p.i < src.length && o < size) {
      const t = src[p.i++], kind = t & 3;
      if (kind === 0) {
        let n = (t >> 2) + 1;
        if (n > 60) { const extra = n - 60; n = 0; for (let k = 0; k < extra; k++) n |= src[p.i++] << (8 * k); n += 1; }
        if (n < 0 || p.i + n > src.length || o + n > size) throw damaged();
        out.set(src.subarray(p.i, p.i + n), o); p.i += n; o += n;
        continue;
      }
      let n, off;
      if (kind === 1) { n = 4 + ((t >> 2) & 7); off = ((t >> 5) << 8) | src[p.i++]; }
      else if (kind === 2) { n = 1 + (t >> 2); off = src[p.i] | (src[p.i + 1] << 8); p.i += 2; }
      else { n = 1 + (t >> 2); off = src[p.i] | (src[p.i + 1] << 8) | (src[p.i + 2] << 16) | (src[p.i + 3] * 2 ** 24); p.i += 4; }
      if (!off || off > o || o + n > size) throw damaged();
      for (let k = 0; k < n; k++, o++) out[o] = out[o - off];
    }
    if (o !== size) throw damaged();
    return out;
  }
  // The entries of one block: [key, value] with the prefix sharing undone.
  function entries(b) {
    if (b.length < 4) throw damaged();
    const d = new DataView(b.buffer, b.byteOffset, b.byteLength), restarts = d.getUint32(b.length - 4, true), end = b.length - 4 - restarts * 4, out = [], p = { i: 0 };
    if (end < 0) throw damaged();
    let key = new Uint8Array(0);
    while (p.i < end) {
      const shared = varint(b, p), own = varint(b, p), vl = varint(b, p);
      if (shared > key.length || p.i + own + vl > end) throw damaged();
      const k = new Uint8Array(shared + own); k.set(key.subarray(0, shared)); k.set(b.subarray(p.i, p.i + own), shared); p.i += own;
      out.push([k, b.subarray(p.i, p.i + vl)]); p.i += vl; key = k;
    }
    return out;
  }
  async function block(file, h) {
    if (h.offset + h.size >= file.length) throw damaged();
    const raw = file.subarray(h.offset, h.offset + h.size), type = file[h.offset + h.size];
    if (type === 0) return raw;
    if (type === 1) return snappy(raw);
    if (type === 2) return inflate(raw, 'deflate');
    if (type === 4) return inflate(raw, 'deflate-raw');
    throw new Error('This world uses a compression that is not supported (' + type + ').');
  }
  const handle = (b, p) => ({ offset: varint(b, p), size: varint(b, p) });
  async function table(file, put) {
    if (file.length < 48) throw damaged();
    const f = file.subarray(file.length - 48), p = { i: 0 };
    handle(f, p);
    const index = handle(f, p);
    for (const [, v] of entries(await block(file, index))) {
      for (const [k, val] of entries(await block(file, handle(v, { i: 0 })))) {
        if (k.length < 8) continue;
        const seq = new DataView(k.buffer, k.byteOffset + k.length - 8).getUint32(0, true) / 256 + new DataView(k.buffer, k.byteOffset + k.length - 8).getUint32(4, true) * 2 ** 24;
        put(k.subarray(0, k.length - 8), (k[k.length - 8] === 0 ? null : val), Math.floor(seq));
      }
    }
  }
  function log(bytes, put) {
    let p = 0, parts = [];
    while (p + 7 <= bytes.length) {
      const room = 32768 - (p % 32768);
      if (room < 7) { p += room; continue; }
      const len = bytes[p + 4] | (bytes[p + 5] << 8), type = bytes[p + 6];
      if (type === 0 && !len) { p += 7; continue; }
      // The game was stopped while it wrote this one. LevelDB itself leaves it out as well.
      if (p + 7 + len > bytes.length) break;
      parts.push(bytes.subarray(p + 7, p + 7 + len)); p += 7 + len;
      if (type !== 1 && type !== 4) continue;
      const rec = parts.length === 1 ? parts[0] : Uint8Array.from(parts.flatMap(x => [...x]));
      parts = [];
      if (rec.length < 12) throw damaged();
      const d = new DataView(rec.buffer, rec.byteOffset, rec.byteLength), count = d.getUint32(8, true), q = { i: 12 };
      let seq = d.getUint32(0, true) + d.getUint32(4, true) * 2 ** 32;
      for (let n = 0; n < count && q.i < rec.length; n++, seq++) {
        const t = rec[q.i++], kl = varint(rec, q), k = rec.subarray(q.i, q.i + kl); q.i += kl;
        if (q.i > rec.length) throw damaged();
        if (t === 1) { const vl = varint(rec, q); if (q.i + vl > rec.length) throw damaged(); put(k, rec.subarray(q.i, q.i + vl), seq); q.i += vl; } else put(k, null, seq);
      }
    }
  }
  // Every key and its latest value, as a Map keyed by the key's hex.
  async function read(source, root = '') {
    const all = new Map(), put = (k, v, seq) => { const h = [...k].map(c => c.toString(16).padStart(2, '0')).join(''), had = all.get(h); if (!had || had.seq <= seq) all.set(h, { key: k.slice(), value: v && v.slice(), seq }); };
    const mine = source.files.filter(f => f.path.startsWith(root + 'db/'));
    for (const f of mine.filter(f => /\.ldb$|\.sst$/.test(f.path))) await table(await f.read(), put);
    for (const f of mine.filter(f => /\.log$/.test(f.path))) log(await f.read(), put);
    return all;
  }
  PSE.leveldb = { read, snappy };
})();
