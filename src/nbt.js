(() => {
  const PSE = (globalThis.PSE ||= {});
  const dec = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }), enc = new TextEncoder();
  // Text as Java writes it, and the game with it: UTF-8, but a character past U+FFFF, such as an emoji, is two halves of three bytes
  // each, and a zero is two bytes. Plain UTF-8 is read too, as this site used to write it.
  function text(b) {
    try { return dec.decode(b); } catch { /* halves, a long zero, or damage */ }
    let s = '';
    for (let i = 0; i < b.length;) {
      const c = b[i], n = c < 0x80 ? 1 : c >> 5 === 6 ? 2 : c >> 4 === 14 ? 3 : c >> 3 === 30 ? 4 : 0;
      let v = n === 1 ? c : c & (0x7f >> n), k = 1;
      while (k < n && (b[i + k] & 0xc0) === 0x80) v = v << 6 | b[i + k++] & 63;
      const good = n && k === n && v <= 0x10ffff;
      s += good ? String.fromCodePoint(v) : '\ufffd';
      i += good ? n : 1;
    }
    return s;
  }
  function bytesOf(s) {
    if (!/[\0\ud800-\udfff]/.test(s)) return enc.encode(s);
    const out = [];
    for (let i = 0; i < s.length; i++) {
      const c = s.charCodeAt(i);
      if (c && c < 0x80) out.push(c);
      else if (c < 0x800) out.push(0xc0 | c >> 6, 0x80 | c & 63);
      else out.push(0xe0 | c >> 12, 0x80 | c >> 6 & 63, 0x80 | c & 63);
    }
    return Uint8Array.from(out);
  }
  // Where a character of four bytes starts at or after i, or -1.
  const four = (b, i, end) => { for (; i + 3 < end; i++) if (b[i] >> 3 === 30 && b[i + 1] >> 6 === 2 && b[i + 2] >> 6 === 2 && b[i + 3] >> 6 === 2) return i; return -1; };
  // This site once wrote an emoji as one piece of four bytes, which the game does not know. Gives the bytes with such texts written its way, and all
  // else as it is: the very same array when there is nothing to do. at: where the NBT starts. What cannot be read is left alone.
  function mend(b, at = 0, end = { p: 0 }) {
    const d = new DataView(b.buffer, b.byteOffset, b.byteLength), cuts = [], SIZE = [0, 1, 2, 4, 8, 4, 8];
    let p = at;
    const skip = n => { if (n < 0 || p + n > b.length) throw new Error('cut short'); p += n; };
    const num = () => { skip(4); return d.getInt32(p - 4); };
    const str = () => {
      skip(2); const from = p, n = d.getUint16(p - 2); skip(n);
      if (four(b, from, p) < 0) return;
      const text = bytesOf(dec.decode(b.subarray(from, p)));
      if (text.length <= 65535) cuts.push([from, p, text]);
    };
    const val = t => {
      if (t > 0 && t < 7) return skip(SIZE[t]);
      if (t === 7) return skip(num());
      if (t === 8) return str();
      if (t === 9) { skip(1); const it = b[p - 1], n = num(); if (it === 0) return; for (let i = 0; i < n; i++) val(it); return; }
      if (t === 10) { for (;;) { skip(1); const k = b[p - 1]; if (!k) return; str(); val(k); } }
      if (t === 11) return skip(num() * 4);
      if (t === 12) return skip(num() * 8);
      throw new Error('no such tag');
    };
    try { skip(1); if (b[p - 1] !== 10) return b; str(); val(10); } catch { return b; }
    end.p = p;
    if (!cuts.length) return b;
    const out = new Uint8Array(b.length + cuts.reduce((n, [f, t, x]) => n + x.length - (t - f), 0));
    let to = 0, from = 0;
    for (const [f, t, x] of cuts) {
      out.set(b.subarray(from, f), to); to += f - from;
      out[to - 2] = x.length >> 8; out[to - 1] = x.length & 255;
      out.set(x, to); to += x.length; from = t;
    }
    out.set(b.subarray(from), to);
    end.p = p + out.length - b.length;
    return out;
  }
  function read(b) {
    const d = new DataView(b.buffer, b.byteOffset, b.byteLength);
    let p = 0;
    const need = n => { if (n < 0 || p + n > b.length) throw new Error('NBT data is cut short'); };
    const u8 = () => { need(1); return b[p++]; };
    const num = (get, n) => { need(n); const v = d[get](p); p += n; return v; };
    const str = () => { const n = num('getUint16', 2); need(n); const s = text(b.subarray(p, p + n)); p += n; return s; };
    function val(t) {
      switch (t) {
        case 1: return { t, v: num('getInt8', 1) };
        case 2: return { t, v: num('getInt16', 2) };
        case 3: return { t, v: num('getInt32', 4) };
        case 4: return { t, v: num('getBigInt64', 8) };
        case 5: return { t, v: num('getFloat32', 4) };
        case 6: return { t, v: num('getFloat64', 8) };
        case 7: { const n = num('getInt32', 4); need(n); const v = b.slice(p, p + n); p += n; return { t, v }; }
        case 8: return { t, v: str() };
        case 9: { const it = u8(), n = num('getInt32', 4), v = []; for (let i = 0; i < n; i++) v.push(val(it)); return { t, it, v }; }
        case 10: {
          const v = {};
          for (let k; (k = u8()); ) {
            const name = str(), x = val(k);
            // Set the plain way, this one name would be lost and everything after it written wrong.
            if (name === '__proto__') Object.defineProperty(v, name, { value: x, enumerable: true, configurable: true, writable: true }); else v[name] = x;
          }
          return { t, v };
        }
        case 11: { const n = num('getInt32', 4), v = []; for (let i = 0; i < n; i++) v.push(num('getInt32', 4)); return { t, v }; }
        case 12: { const n = num('getInt32', 4), v = []; for (let i = 0; i < n; i++) v.push(num('getBigInt64', 8)); return { t, v }; }
        default: throw new Error('Unknown NBT tag ' + t + ' at byte ' + p);
      }
    }
    const t = u8(), name = str(), tag = val(t);
    return { name, tag, end: p };
  }
  function write(name, tag) {
    let buf = new Uint8Array(4096), d = new DataView(buf.buffer), p = 0;
    const room = n => {
      if (p + n <= buf.length) return;
      const nb = new Uint8Array(Math.max(buf.length * 2, p + n)); nb.set(buf); buf = nb; d = new DataView(buf.buffer);
    };
    const num = (set, n, v) => { room(n); d[set](p, v); p += n; };
    const raw = x => { room(x.length); buf.set(x, p); p += x.length; };
    const str = s => {
      const x = bytesOf(s);
      // The length has two bytes. A longer text would put everything after it in the wrong place.
      if (x.length > 65535) throw new Error('A text is too long.');
      num('setUint16', 2, x.length); raw(x);
    };
    function val(g) {
      const v = g.v;
      switch (g.t) {
        case 1: return num('setInt8', 1, v);
        case 2: return num('setInt16', 2, v);
        case 3: return num('setInt32', 4, v);
        case 4: return num('setBigInt64', 8, BigInt(v));
        case 5: return num('setFloat32', 4, v);
        case 6: return num('setFloat64', 8, v);
        case 7: num('setInt32', 4, v.length); return raw(v);
        case 8: return str(v);
        case 9: num('setUint8', 1, g.it); num('setInt32', 4, v.length); return v.forEach(val);
        case 10: for (const k in v) { num('setUint8', 1, v[k].t); str(k); val(v[k]); } return num('setUint8', 1, 0);
        case 11: num('setInt32', 4, v.length); return v.forEach(x => num('setInt32', 4, x));
        case 12: num('setInt32', 4, v.length); return v.forEach(x => num('setBigInt64', 8, x));
      }
    }
    num('setUint8', 1, tag.t); str(name); val(tag);
    return buf.slice(0, p);
  }
  const clamp = (lo, hi) => x => Math.min(hi, Math.max(lo, Math.round(Number(x) || 0)));
  const cb = clamp(-128, 127), cs = clamp(-32768, 32767), ci = clamp(-2147483648, 2147483647);
  // A spawner can name the spot its mob appears at. That spot is counted from the world's middle, so it goes along when the spawner does. v: the tag of the block.
  const spotMoved = (v, by) => { const p = v.SpawnData?.v?.Pos; if (p?.v?.length === 3) p.v = p.v.map((n, i) => ({ ...n, v: n.v + by[i] })); };
  PSE.nbt = { spotMoved, mend, four,
    read, write, text,
    B: x => ({ t: 1, v: cb(x) }), S: x => ({ t: 2, v: cs(x) }), I: x => ({ t: 3, v: ci(x) }),
    L: x => ({ t: 4, v: BigInt(x) }), F: x => ({ t: 5, v: +x }), D: x => ({ t: 6, v: +x }),
    Str: x => ({ t: 8, v: String(x) }), C: v => ({ t: 10, v }),
    List: (it, v) => ({ t: 9, it, v }),
    // A world's seed as a long. One that is not a number is 0.
    seed: s => { try { return BigInt.asIntN(64, BigInt(s)); } catch { return 0n; } },
  };
})();
