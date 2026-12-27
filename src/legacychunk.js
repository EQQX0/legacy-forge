// Builds and reads one chunk the way the PS4 stores it, from plain arrays of blocks.
// Working arrays are indexed y * 256 + z * 16 + x. A block is one number: id * 16 + data.
// A block sitting in water (a waterlogged one) has 0x800 added to its id and a water word in the liquid array.
(() => {
  const PSE = (globalThis.PSE ||= {});
  const HEAD = 0x4e, WATER = 8 << 4;
  const BITS = { 2: 1, 3: 1, 4: 2, 5: 2, 6: 3, 7: 3, 8: 4, 9: 4 };
  const u16 = (c, i) => c[i] | (c[i + 1] << 8);
  const grid = (x, y, z) => ((x >> 2) & 3) * 16 + ((z >> 2) & 3) * 4 + ((y & 15) >> 2);
  const cell = (x, y, z) => (x & 3) * 16 + (z & 3) * 4 + (y & 3);

  // ---- Reading ----
  function layer(c, at, bits, start, out) {
    for (let i = 0; i < 64; i++) {
      let k = 0;
      for (let b = 0; b < bits; b++) k |= ((c[start + b * 8 + (i >> 3)] >> (7 - (i & 7))) & 1) << b;
      out[i] = u16(c, at + k * 2);
    }
  }
  function readGrid(c, base, g, blocks, liquid) {
    const b0 = c[base + g * 2], b1 = c[base + g * 2 + 1], f = b1 >> 4;
    const at = base + 128 + ((((b1 & 15) << 8) | b0) * 4);
    if (f === 0) blocks.fill(b0 | (b1 << 8));
    else if (f >= 14) for (let i = 0; i < 64; i++) blocks[i] = u16(c, at + i * 2);
    else if (BITS[f]) layer(c, at, BITS[f], at + (2 << BITS[f]), blocks);
    else throw new Error('Unknown block format ' + f);
    if (!liquid) return;
    liquid.fill(0);
    if (f === 15) for (let i = 0; i < 64; i++) liquid[i] = u16(c, at + 128 + i * 2);
    else if (BITS[f] && f & 1) layer(c, at, BITS[f], at + (2 << BITS[f]) + BITS[f] * 8, liquid);
  }
  function store(c, p) {
    const n = ((c[p] << 24) | (c[p + 1] << 16) | (c[p + 2] << 8) | c[p + 3]) >>> 0;
    if (n > 128 || p + 132 + n * 128 > c.length) throw new Error('A chunk has a damaged light list');
    return { idx: c.subarray(p + 4, p + 132), planes: c.subarray(p + 132, p + 132 + n * 128), end: p + 132 + n * 128 };
  }
  // The values of one light list: 128 planes of 16 by 16 half-bytes, x * 16 + z, the low half first.
  function unstore(s, out, from) {
    for (let y = 0; y < 128; y++) {
      const k = s.idx[y], o = from + y * 256;
      for (let i = 0; i < 256; i++) {
        const v = k >= 128 ? (k === 129 ? 15 : 0) : (s.planes[k * 128 + (i >> 1)] >> (i & 1 ? 4 : 0)) & 15;
        const x = i >> 4, z = i & 15;
        out[o + z * 16 + x] = v;
      }
    }
  }
  // Whether everything decode() needs is there, without reading it all.
  function whole(c) {
    try {
      for (let s = 0; s < 16; s++) {
        if (!c[0x3e + s]) continue;
        const base = HEAD + ((c[0x1e + s * 2] << 8) | c[0x1f + s * 2]);
        for (let g = 0; g < 64; g++) {
          const b1 = c[base + g * 2 + 1], f = b1 >> 4, at = base + 128 + ((((b1 & 15) << 8) | c[base + g * 2]) * 4);
          if (b1 === undefined || f && f < 14 && !BITS[f] || f && at + (f === 15 ? 256 : f === 14 ? 128 : (2 << BITS[f]) + BITS[f] * (f & 1 ? 16 : 8)) > c.length) return false;
        }
      }
      let p = HEAD + (((c[0x1c] << 8) | c[0x1d]) << 8);
      for (let k = 0; k < 4; k++) p = store(c, p).end;
      return true;
    } catch { return false; }
  }
  // Where the lists of a whole chunk start that are written as tags.
  function tagsAt(c) { let p = HEAD + (((c[0x1c] << 8) | c[0x1d]) << 8); for (let k = 0; k < 4; k++) p = store(c, p).end; return p + 514; }
  // Whether the list of chests, signs and the like of a whole chunk can be read.
  function listed(c) {
    try { const p = tagsAt(c); if (c.length > p) PSE.nbt.read(c.subarray(p)); return true; } catch { return false; }
  }
  function decode(c) {
    const v = new DataView(c.buffer, c.byteOffset, c.byteLength);
    const blocks = new Uint16Array(65536), liquid = new Uint16Array(65536), tmpB = new Uint16Array(64), tmpL = new Uint16Array(64);
    for (let s = 0; s < 16; s++) {
      if (!c[0x3e + s]) continue;
      const base = HEAD + ((c[0x1e + s * 2] << 8) | c[0x1f + s * 2]);
      for (let g = 0; g < 64; g++) {
        readGrid(c, base, g, tmpB, tmpL);
        const gx = (g >> 4) * 4, gz = ((g >> 2) & 3) * 4, gy = s * 16 + (g & 3) * 4;
        for (let i = 0; i < 64; i++) {
          const o = (gy + (i & 3)) * 256 + (gz + ((i >> 2) & 3)) * 16 + gx + (i >> 4);
          blocks[o] = tmpB[i]; liquid[o] = tmpL[i];
        }
      }
    }
    let p = HEAD + (((c[0x1c] << 8) | c[0x1d]) << 8);
    const lists = [];
    for (let k = 0; k < 4; k++) { const s = store(c, p); lists.push(s); p = s.end; }
    const sky = new Uint8Array(65536), light = new Uint8Array(65536);
    unstore(lists[0], sky, 0); unstore(lists[1], sky, 128 * 256); unstore(lists[2], light, 0); unstore(lists[3], light, 128 * 256);
    const heights = c.slice(p, p + 256), flags = (c[p + 256] << 8) | c[p + 257], biomes = c.slice(p + 258, p + 514);
    const nbt = c.subarray(p + 514);
    return { x: v.getInt32(4), z: v.getInt32(8), blocks, liquid, sky, light, heights, flags, biomes, nbt, head: c.slice(0, 4) };
  }

  // ---- Writing ----
  // A grid of 16 kinds of block or fewer: the kinds, then one bit plane after another, first of the blocks and then of the liquid. Null when there are more.
  function packed(blocks, liquid) {
    const kinds = [...new Set(liquid ? [...blocks, ...liquid] : blocks)], bits = [1, 2, 3, 4].find(n => kinds.length <= 1 << n);
    if (!bits) return null;
    const list = 2 << bits, data = new Uint8Array(list + bits * (liquid ? 16 : 8)).fill(255, 0, list), of = new Map(kinds.map((w, k) => [w, k]));
    kinds.forEach((w, k) => { data[k * 2] = w & 255; data[k * 2 + 1] = w >> 8; });
    const plane = (from, at) => { for (let i = 0; i < 64; i++) { const k = of.get(from[i]); for (let n = 0; n < bits; n++) if ((k >> n) & 1) data[at + n * 8 + (i >> 3)] |= 128 >> (i & 7); } };
    plane(blocks, list);
    if (liquid) plane(liquid, list + bits * 8);
    return { f: bits * 2 + (liquid ? 1 : 0), data };
  }
  // Grids of 4 by 4 by 4. One that is a single plain block is stored as that number alone.
  // tight: grids with few kinds of block are stored as a list of the kinds and a short number for each block, for a chunk that would not fit otherwise.
  // 1 leaves the ones with water in them plain, as nearly all in real saves are. 2 packs those too.
  function section(blocks, liquid, s, tight = 0) {
    const grids = [];
    let any = false, size = 128;
    const b = new Uint16Array(64), l = new Uint16Array(64);
    for (let g = 0; g < 64; g++) {
      const gx = (g >> 4) * 4, gz = ((g >> 2) & 3) * 4, gy = s * 16 + (g & 3) * 4;
      let wet = false;
      for (let i = 0; i < 64; i++) {
        const o = (gy + (i & 3)) * 256 + (gz + ((i >> 2) & 3)) * 16 + gx + (i >> 4);
        b[i] = blocks[o]; l[i] = liquid ? liquid[o] : 0;
        if (l[i]) wet = true;
      }
      let one = true;
      for (let i = 1; i < 64 && one; i++) if (b[i] !== b[0]) one = false;
      if (!wet && one && b[0] < 0x1000) { grids.push({ f: 0, b0: b[0] & 255, b1: b[0] >> 8, data: null }); if (b[0]) any = true; continue; }
      any = true;
      const small = tight > (wet ? 1 : 0) && packed(b, wet ? l : null);
      if (small) { grids.push(small); size += small.data.length; continue; }
      const data = new Uint8Array(wet ? 256 : 128);
      for (let i = 0; i < 64; i++) {
        data[i * 2] = b[i] & 255; data[i * 2 + 1] = b[i] >> 8;
        if (wet) { data[128 + i * 2] = l[i] & 255; data[129 + i * 2] = l[i] >> 8; }
      }
      grids.push({ f: wet ? 15 : 14, data }); size += data.length;
    }
    if (!any) return null;
    const sec = new Uint8Array(Math.ceil(size / 256) * 256);
    let p = 0;
    grids.forEach((e, g) => {
      if (!e.data) { sec[g * 2] = e.b0; sec[g * 2 + 1] = e.b1; return; }
      sec[g * 2] = (p / 4) & 255; sec[g * 2 + 1] = (e.f << 4) | ((p / 4) >> 8);
      sec.set(e.data, 128 + p); p += e.data.length;
    });
    return sec;
  }
  // One light list from 128 planes of values 0 to 15. A plane that is all one of 0 and 15 costs a single byte.
  function planes(values, from) {
    const idx = new Uint8Array(128), data = [];
    for (let y = 0; y < 128; y++) {
      const o = from + y * 256, first = values[o];
      let same = true;
      for (let i = 1; i < 256 && same; i++) if (values[o + i] !== first) same = false;
      if (same && (first === 0 || first === 15)) { idx[y] = first ? 129 : 128; continue; }
      const p = new Uint8Array(128);
      for (let i = 0; i < 256; i++) {
        const x = i >> 4, z = i & 15, v = values[o + z * 16 + x];
        p[i >> 1] |= i & 1 ? v << 4 : v;
      }
      idx[y] = data.length; data.push(p);
    }
    const out = new Uint8Array(4 + 128 + data.length * 128);
    out[3] = data.length; out.set(idx, 4);
    data.forEach((p, k) => out.set(p, 132 + k * 128));
    return out;
  }
  // The block entities of a chunk, and the two empty lists the game expects after them.
  function tail(tiles) {
    const N = PSE.nbt;
    return N.write('', N.C({ TileEntities: tiles.length ? N.List(10, tiles) : N.List(0, []), TileTicks: N.List(0, []), SpawnAreas: N.List(0, []) }));
  }
  // A chunk of version 12, from the Aquatic update, as version 13: the same but for two bytes that say how the grids are laid out.
  function lifted(c) { const out = new Uint8Array(c.length + 2); out[1] = 13; out[2] = 4; out.set(c.subarray(2), 4); return out; }
  // c: { x, z, blocks, liquid, sky, light, heights, biomes, tiles, head, time }
  function encode(c, tight = 0) {
    const head = new Uint8Array(HEAD), dv = new DataView(head.buffer), parts = [];
    head.set(c.head || [0, 13, 4, 0]);
    dv.setInt32(4, c.x); dv.setInt32(8, c.z);
    dv.setBigInt64(12, BigInt(c.time || 0));
    let addr = 0;
    for (let s = 0; s < 16; s++) {
      head[0x1e + s * 2] = addr >> 8; head[0x1f + s * 2] = addr & 255;
      const sec = section(c.blocks, c.liquid, s, tight);
      if (!sec) { head[0x3e + s] = 0; continue; }
      head[0x3e + s] = sec.length >> 8;
      parts.push(sec); addr += sec.length;
    }
    if (addr > 0xff00 && tight < 2) return encode(c, tight + 1);
    if (addr > 0xff00) throw new Error('A chunk got too big to save');
    head[0x1c] = 0; head[0x1d] = addr >> 8;
    const lists = [planes(c.sky, 0), planes(c.sky, 128 * 256), planes(c.light, 0), planes(c.light, 128 * 256)];
    const nbt = tail(c.tiles || []);
    const flags = Uint8Array.of(2046 >> 8, 2046 & 255);
    const all = [head, ...parts, ...lists, c.heights, flags, c.biomes, nbt];
    const out = new Uint8Array(all.reduce((n, a) => n + a.length, 0));
    let p = 0;
    for (const a of all) { out.set(a, p); p += a.length; }
    return out;
  }

  // ---- Light ----
  // How much of the light a block takes away (15 stops it), and how bright it shines.
  const opacity = new Uint8Array(4096).fill(15), glow = new Uint8Array(4096);
  const clear = [0, 6, 20, 26, 27, 28, 31, 32, 37, 38, 39, 40, 50, 51, 55, 59, 63, 64, 65, 66, 68, 69, 70, 71, 72, 75, 76, 77, 78, 83, 85, 90, 92, 93, 94, 95, 96, 101, 102, 104, 105, 106, 107,
    111, 113, 115, 119, 120, 127, 131, 132, 139, 140, 141, 142, 143, 144, 147, 148, 149, 150, 151, 157, 160, 166, 167, 171, 175, 176, 177, 178, 183, 184, 185, 186, 187, 188, 189, 190, 191, 192,
    193, 194, 195, 196, 197, 198, 199, 200, 207, 217, 255, 258, 263, 264, 265, 266, 267, 268, 270, 271, 272, 274, 275, 276, 277, 278, 301, 302, 303, 304, 305, 306, 307, 308, 309, 310, 319, 320,
    321, 337, 338, 339, 340, 341, 342, 343, 344, 345, 346, 349, 354, 361, 363];
  for (const id of clear) opacity[id] = 0;
  opacity[18] = 1; opacity[161] = 1; opacity[30] = 1; opacity[8] = opacity[9] = 3; opacity[79] = 3; opacity[212] = 3; opacity[258] = opacity[270] = 1;
  Object.entries({ 50: 14, 51: 15, 62: 13, 74: 9, 76: 7, 89: 15, 90: 11, 91: 15, 10: 15, 11: 15, 116: 7, 119: 15, 124: 15, 130: 7, 138: 15, 169: 15, 198: 14, 213: 3, 256: 15,
    349: 15, 361: 15, 117: 1 }).forEach(([id, v]) => { glow[id] = v; });
  const idOf = w => (w >> 4) & 0x7ff;
  // Sky and block light for a whole chunk. Neighbouring chunks are not looked at, so light stops at the edge of the chunk.
  const ROUND = 131071, queue = new Int32Array(ROUND + 1);
  // The number of layers from the bottom that hold anything. Above them is open sky.
  const layers = (blocks, liquid) => { let i = 65535; while (i >= 0 && !blocks[i] && !(liquid && liquid[i])) i--; return (i >> 8) + 1; };
  function light(blocks, liquid) {
    const sky = new Uint8Array(65536), lit = new Uint8Array(65536), op = new Uint8Array(65536), top = layers(blocks, liquid) * 256;
    let tail = 0;
    for (let i = 0; i < top; i++) {
      const id = idOf(blocks[i]), o = opacity[id], g = glow[id];
      op[i] = liquid && liquid[i] && o < 3 ? 3 : o;
      if (g) { lit[i] = g; queue[tail++] = i; }
    }
    const spread = field => {
      const give = (j, v) => {
        const o = op[j];
        if (o >= 15) return;
        const n = v - (o || 1);
        if (n > field[j]) { field[j] = n; queue[tail++ & ROUND] = j; }
      };
      for (let head = 0; head < tail; head++) {
        const i = queue[head & ROUND], v = field[i];
        if (v <= 1) continue;
        if (i & 15) give(i - 1, v);
        if ((i & 15) < 15) give(i + 1, v);
        if (i & 240) give(i - 16, v);
        if ((i & 240) < 240) give(i + 16, v);
        if (i > 255) give(i - 256, v);
        if (i < 65280) give(i + 256, v);
      }
    };
    spread(lit);
    // Straight down from the sky, losing what each block takes.
    sky.fill(15, top);
    const level = new Uint8Array(256).fill(15);
    for (let y = top - 256; y >= 0; y -= 256) for (let col = 0; col < 256; col++) {
      const o = op[y + col];
      let v = level[col];
      if (o) level[col] = v = o >= 15 || o > v ? 0 : v - o;
      sky[y + col] = v;
    }
    // Sky light that is brighter than the light beside it spreads sideways under overhangs and into caves.
    tail = 0;
    for (let i = 0; i < top; i++) {
      const v = sky[i] - 1;
      if (v < 1) continue;
      const x = i & 15, z = i & 240;
      if ((x > 0 && sky[i - 1] < v && op[i - 1] < 15) || (x < 15 && sky[i + 1] < v && op[i + 1] < 15) ||
        (z > 0 && sky[i - 16] < v && op[i - 16] < 15) || (z < 240 && sky[i + 16] < v && op[i + 16] < 15)) queue[tail++] = i;
    }
    spread(sky);
    return { sky, light: lit };
  }
  // For each column, one more than the height of the highest block that stops light (a flower or a torch does not count).
  function heights(blocks) {
    const out = new Uint8Array(256), done = new Uint8Array(256);
    for (let y = layers(blocks) - 1, left = 256; y >= 0 && left; y--) for (let col = 0; col < 256; col++) {
      if (done[col] || !opacity[idOf(blocks[y * 256 + col])] || !blocks[y * 256 + col]) continue;
      done[col] = 1; left--;
      out[col] = y > 254 ? 255 : y + 1;
    }
    return out;
  }

  PSE.legacychunk = { encode, decode, lifted, tagsAt, tail, store, unstore, whole, listed, light, heights, section, planes, opacity, glow, grid, cell };
})();
