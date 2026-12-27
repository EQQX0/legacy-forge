// Unpacks zlib data in one go. The browser's own DecompressionStream is quick with large files, but starting it costs more than unpacking a chunk,
// and a world has thousands. Gives null for anything that is not exactly right, down to the checksum, so the caller can let the browser judge it.
(() => {
  const PSE = (globalThis.PSE ||= {});
  const LEN = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258], LEN_BITS = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
  const FAR = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577], FAR_BITS = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
  const ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
  // A look-up table as wide as the longest code: value * 16 + length, 0 for no code.
  const counts = new Uint16Array(16), next = new Uint16Array(16);
  function table(lengths, from, n, out) {
    counts.fill(0);
    let max = 0;
    for (let i = 0; i < n; i++) { const l = lengths[from + i]; counts[l]++; if (l > max) max = l; }
    counts[0] = 0;
    if (!max) { out[0] = out[1] = 0; return 1; }
    let code = 0, room = 1;
    for (let l = 1; l <= max; l++) { room = room * 2 - counts[l]; if (room < 0) return 0; code = (code + counts[l - 1]) << 1; next[l] = code; }
    // Codes that do not use up all the room are only allowed when there is a single one.
    if (room > 0 && !(max === 1 && counts[1] === 1)) return 0;
    const size = 1 << max;
    if (room > 0) out.fill(0, 0, size);
    for (let i = 0; i < n; i++) {
      const l = lengths[from + i];
      if (!l) continue;
      let c = next[l]++, r = 0;
      for (let k = 0; k < l; k++) { r = (r << 1) | (c & 1); c >>= 1; }
      for (; r < size; r += 1 << l) out[r] = (i << 4) | l;
    }
    return max;
  }
  const lit = new Uint16Array(32768), dist = new Uint16Array(32768), small = new Uint16Array(128), lengths = new Uint8Array(320);
  const fixedLit = new Uint16Array(512), fixedDist = new Uint16Array(32);
  lengths.fill(8, 0, 144); lengths.fill(9, 144, 256); lengths.fill(7, 256, 280); lengths.fill(8, 280, 288); table(lengths, 0, 288, fixedLit);
  lengths.fill(5, 0, 32); table(lengths, 0, 32, fixedDist);

  // b: the packed bytes, size: how many come out, or with atMost the most that may. padded: something may follow the checksum.
  function inflate(b, size, atMost = false, padded = false) {
    const end = b.length - 4;
    if (end < 3 || (b[0] & 15) !== 8 || b[0] >> 4 > 7 || (b[0] * 256 + b[1]) % 31 || b[1] & 32) return null;
    const out = new Uint8Array(size);
    let p = 2, hold = 0, bits = 0, n = 0, last = 0;
    while (!last) {
      while (bits < 3) { if (p >= end) return null; hold |= b[p++] << bits; bits += 8; }
      last = hold & 1;
      const type = (hold >> 1) & 3;
      hold >>>= 3; bits -= 3;
      if (type === 3) return null;
      if (type === 0) {
        p -= bits >> 3; hold = bits = 0;
        const len = b[p] | (b[p + 1] << 8);
        if (p + 4 + len > end || n + len > size || (len ^ (b[p + 2] | (b[p + 3] << 8))) !== 65535) return null;
        out.set(b.subarray(p + 4, p + 4 + len), n); p += 4 + len; n += len;
        continue;
      }
      let L = fixedLit, D = fixedDist, lw = 9, dw = 5;
      if (type === 2) {
        while (bits < 14) { if (p >= end) return null; hold |= b[p++] << bits; bits += 8; }
        const nl = (hold & 31) + 257, nd = ((hold >> 5) & 31) + 1, nc = ((hold >> 10) & 15) + 4;
        hold >>>= 14; bits -= 14;
        if (nl > 286 || nd > 30) return null;
        lengths.fill(0, 0, 19);
        for (let i = 0; i < nc; i++) { while (bits < 3) { if (p >= end) return null; hold |= b[p++] << bits; bits += 8; } lengths[ORDER[i]] = hold & 7; hold >>>= 3; bits -= 3; }
        const sw = table(lengths, 0, 19, small);
        if (!sw) return null;
        for (let i = 0; i < nl + nd;) {
          while (bits < 14 && p < end) { hold |= b[p++] << bits; bits += 8; }
          const e = small[hold & ((1 << sw) - 1)], l = e & 15, v = e >> 4;
          if (!l || l > bits) return null;
          hold >>>= l; bits -= l;
          if (v < 16) { lengths[i++] = v; continue; }
          const more = v === 16 ? 2 : v === 17 ? 3 : 7, again = (v === 18 ? 11 : 3) + (hold & ((1 << more) - 1)), what = v === 16 ? (i ? lengths[i - 1] : 16) : 0;
          if (more > bits || what > 15 || i + again > nl + nd) return null;
          hold >>>= more; bits -= more;
          lengths.fill(what, i, i + again); i += again;
        }
        if (!lengths[256]) return null;
        L = lit; D = dist;
        lw = table(lengths, 0, nl, L); dw = table(lengths, nl, nd, D);
        if (!lw || !dw) return null;
      }
      const lm = (1 << lw) - 1, dm = (1 << dw) - 1;
      for (;;) {
        // hold has room for 32 bits: 15 for a code and 5 more for a length, or 15 and then 13 for a distance.
        while (bits < 20 && p < end) { hold |= b[p++] << bits; bits += 8; }
        const e = L[hold & lm], l = e & 15;
        let v = e >> 4;
        if (!l || l > bits) return null;
        hold >>>= l; bits -= l;
        if (v < 256) { if (n >= size) return null; out[n++] = v; continue; }
        if (v === 256) break;
        v -= 257;
        if (v > 28) return null;
        const lb = LEN_BITS[v], len = LEN[v] + (hold & ((1 << lb) - 1));
        if (lb > bits) return null;
        hold >>>= lb; bits -= lb;
        while (bits < 15 && p < end) { hold |= b[p++] << bits; bits += 8; }
        const f = D[hold & dm], fl = f & 15, fv = f >> 4;
        if (!fl || fl > bits || fv > 29) return null;
        hold >>>= fl; bits -= fl;
        const fb = FAR_BITS[fv];
        while (bits < fb) { if (p >= end) return null; hold |= b[p++] << bits; bits += 8; }
        const far = FAR[fv] + (hold & ((1 << fb) - 1));
        hold >>>= fb; bits -= fb;
        if (far > n || n + len > size) return null;
        if (far === 1) { out.fill(out[n - 1], n, n + len); n += len; } else if (far >= len && len > 32) { out.copyWithin(n, n - far, n - far + len); n += len; } else for (const to = n + len; n < to; n++) out[n] = out[n - far];
      }
    }
    const sum = p - (bits >> 3);
    if ((n !== size && !atMost) || (padded ? sum > end : sum !== end)) return null;
    let s1 = 1, s2 = 0;
    for (let i = 0; i < n;) { const to = Math.min(n, i + 3800); for (; i < to; i++) { s1 += out[i]; s2 += s1; } s1 %= 65521; s2 %= 65521; }
    return b[sum] === s2 >> 8 && b[sum + 1] === (s2 & 255) && b[sum + 2] === s1 >> 8 && b[sum + 3] === (s1 & 255) ? (atMost ? out.slice(0, n) : out) : null;
  }
  PSE.inflate = inflate;
})();
