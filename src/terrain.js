// The PS4 keeps blocks in separate files, GAMEDATA_00000000 and friends. This reads them for the map and writes changed ones back.
(() => {
  const PSE = (globalThis.PSE ||= {});
  // Each file starts with its unpacked size. A zero byte is a run of zeros: the next byte is the length, or 0 and then a 16-bit length minus 256.
  // lax: a file that ends too soon is taken as far as it goes, for a world that was opened before that was refused.
  function unpack(s, lax) {
    const size = s.length < 4 ? 0 : new DataView(s.buffer, s.byteOffset, 4).getUint32(0, true);
    // Far more than any real one unpacks to.
    if (size > 1 << 28) throw new Error('A block file in that save is damaged.');
    const o = new Uint8Array(size);
    let p = 0;
    for (let i = 4; i < s.length && p < o.length;) {
      const c = s[i++];
      if (c) { o[p++] = c; continue; }
      let n = s[i++];
      if (!n) { n = ((s[i] << 8) | s[i + 1]) + 256; i += 2; }
      p += n;
    }
    // It ends before it is full: part of the file is missing.
    if (p < size && !lax) throw new Error('A block file in that save is damaged.');
    return o;
  }
  function pack(b) {
    const o = [b.length & 255, (b.length >> 8) & 255, (b.length >> 16) & 255, b.length >>> 24];
    for (let i = 0; i < b.length;) {
      if (b[i]) { o.push(b[i++]); continue; }
      let n = 0;
      while (i + n < b.length && !b[i + n] && n < 65791) n++;
      i += n;
      if (n < 256) o.push(0, n); else o.push(0, 0, (n - 256) >> 8, (n - 256) & 255);
    }
    return Uint8Array.from(o);
  }
  // most: a damaged chunk can unpack into gigabytes, so it stops there.
  async function pipe(bytes, stream, most = 0) {
    if (most) {
      const parts = [], from = new Blob([bytes]).stream().pipeThrough(stream).getReader();
      let n = 0;
      for (;;) {
        const { done, value } = await from.read();
        if (done) return new Uint8Array(await new Blob(parts).arrayBuffer());
        if ((n += value.length) > most) { from.cancel().catch(() => {}); throw new Error('Too big'); }
        parts.push(value);
      }
    }
    return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
  }
  const BITS = { 2: 1, 3: 1, 4: 2, 5: 2, 6: 3, 7: 3, 8: 4, 9: 4 };
  const HEAD = 0x4e;
  const section = (c, s) => (c[0x3e + s] ? HEAD + ((c[0x1e + s * 2] << 8) | c[0x1f + s * 2]) : -1);
  // One grid is 4x4x4 blocks, index x*16 + z*4 + y. Odd formats and 15 carry a second layer: the liquid a block sits in.
  const u16 = (c, i) => c[i] | (c[i + 1] << 8);
  // A layer stored as a short list of blocks and, for each of the 64 places, which one of them is there.
  function readLayer(c, at, bits, start, out) {
    // Eight places at a time: their bits lie in one byte for each plane.
    for (let j = 0; j < 8; j++) {
      const p = c[start + j], q = bits > 1 ? c[start + 8 + j] : 0, r = bits > 2 ? c[start + 16 + j] : 0, t = bits > 3 ? c[start + 24 + j] : 0;
      for (let n = 0, i = j * 8; n < 8; n++, i++) {
        const s = 7 - n, k = ((p >> s) & 1) | (((q >> s) & 1) << 1) | (((r >> s) & 1) << 2) | (((t >> s) & 1) << 3);
        out[i] = c[at + k * 2] | (c[at + k * 2 + 1] << 8);
      }
    }
  }
  // The blocks of one grid, written into "out", so that reading many grids makes no arrays.
  function readBlocks(c, base, g, out) {
    const b0 = c[base + g * 2], b1 = c[base + g * 2 + 1], f = b1 >> 4;
    const at = base + 128 + ((((b1 & 15) << 8) | b0) * 4);
    if (f === 0) out.fill(b0 | (b1 << 8));
    else if (f >= 14) for (let i = 0; i < 64; i++) out[i] = u16(c, at + i * 2);
    else if (BITS[f]) readLayer(c, at, BITS[f], at + (2 << BITS[f]), out);
    else throw new Error('Unknown block format ' + f);
  }
  // Put one grid, or the part of it inside the box, into the arrays of copy(). They are small functions of their own on purpose: inside copy() the
  // browser kept giving up on its fast version of it, and then a single chunk took as long as two frames. from is where the first block goes, row
  // and floor how far on the next z and y are.
  function oneKind(v, blocks, data, from, row, floor, across, up, along) {
    const id = (v >> 4) & 0x7ff, d = v & 15;
    if (!v || v === 0xffff) return;
    for (let y = 0; y <= up; y++) for (let z = 0; z <= along; z++) for (let x = 0, o = from + y * floor + z * row; x <= across; x++, o++) { blocks[o] = id; data[o] = d; }
  }
  function place(cells, blocks, data, from, row, floor, xa, xb, ya, yb, za, zb) {
    for (let y = ya; y <= yb; y++) for (let z = za; z <= zb; z++) {
      let o = from + (y - ya) * floor + (z - za) * row, q = (xa & 3) * 16 + (z & 3) * 4 + (y & 3);
      for (let x = xa; x <= xb; x++, o++, q += 16) {
        const v = cells[q];
        if (v && v !== 0xffff) { blocks[o] = (v >> 4) & 0x7ff; data[o] = v & 15; }
      }
    }
  }
  // The same with the liquid the blocks sit in. Says whether any block stands in water.
  function placeWet(cells, liquid, blocks, data, wet, from, row, floor, xa, xb, ya, yb, za, zb) {
    let any = false;
    for (let y = ya; y <= yb; y++) for (let z = za; z <= zb; z++) {
      let o = from + (y - ya) * floor + (z - za) * row, q = (xa & 3) * 16 + (z & 3) * 4 + (y & 3);
      for (let x = xa; x <= xb; x++, o++, q += 16) {
        const v = cells[q];
        if (!v || v === 0xffff) continue;
        const id = (v >> 4) & 0x7ff;
        if (isWater((liquid[q] >> 4) & 0x7ff)) {
          // Nothing but water is water.
          if (!id) { blocks[o] = 9; continue; }
          wet[o] = 1; any = true;
        }
        blocks[o] = id; data[o] = v & 15;
      }
    }
    return any;
  }
  function readGrid(c, base, g) {
    const b0 = c[base + g * 2], b1 = c[base + g * 2 + 1], f = b1 >> 4;
    const at = base + 128 + ((((b1 & 15) << 8) | b0) * 4), blocks = new Uint16Array(64);
    let liquid = null;
    readBlocks(c, base, g, blocks);
    if (f === 15) { liquid = new Uint16Array(64); for (let i = 0; i < 64; i++) liquid[i] = u16(c, at + 128 + i * 2); }
    else if (BITS[f] && f & 1) { liquid = new Uint16Array(64); readLayer(c, at, BITS[f], at + (2 << BITS[f]) + BITS[f] * 8, liquid); }
    return { blocks, liquid };
  }
  function gridBytes(c, base, g) {
    const b0 = c[base + g * 2], b1 = c[base + g * 2 + 1], f = b1 >> 4;
    if (f === 0) return { f, b0, b1, data: null };
    const at = base + 128 + ((((b1 & 15) << 8) | b0) * 4), bits = BITS[f];
    const len = f === 14 ? 128 : f === 15 ? 256 : (2 << bits) + bits * 8 * (f & 1 ? 2 : 1);
    return { f, data: c.subarray(at, at + len) };
  }
  // The kinds of block in a grid, and which one each place has. Gives the bits a number takes, or 0 when there are more than 16 kinds.
  const kinds = new Uint16Array(16), which = new Uint8Array(128);
  let few = 0;
  function sortOut(blocks, liquid) {
    few = 0;
    for (let i = 0; i < (liquid ? 128 : 64); i++) {
      const v = i < 64 ? blocks[i] : liquid[i - 64];
      let k = 0;
      while (k < few && kinds[k] !== v) k++;
      if (k === few) { if (few === 16) return 0; kinds[few++] = v; }
      which[i] = k;
    }
    return liquid || few > 8 ? 4 : few > 4 ? 3 : few > 2 ? 2 : 1;
  }
  function encodeGrid({ blocks, liquid, packed }, tight) {
    if (packed && !(tight && packed.data)) return packed;
    const wet = liquid && liquid.some(v => v);
    if (!wet && blocks[0] < 0x1000 && blocks.every(v => v === blocks[0])) return { f: 0, b0: blocks[0] & 255, b1: blocks[0] >> 8, data: null };
    if (tight) {
      // The way the game packs them: the kinds in the order they turn up, the places left over as ffff, then a bit of every block's number at a time.
      // For blocks in water the game's saves show one small form, with room for 16 kinds: the kinds of both, then the numbers of the blocks and of the water.
      const n = wet ? 128 : 64, bits = sortOut(blocks, wet ? liquid : null);
      if (bits) {
        const data = new Uint8Array((2 << bits) + bits * n / 8).fill(255, 0, 2 << bits);
        for (let k = 0; k < few; k++) { data[k * 2] = kinds[k] & 255; data[k * 2 + 1] = kinds[k] >> 8; }
        for (let i = 0; i < n; i++) for (let b = 0, k = which[i], at = (2 << bits) + (i >> 6) * bits * 8 + ((i & 63) >> 3); b < bits; b++) if (k >> b & 1) data[at + b * 8] |= 128 >> (i & 7);
        return { f: bits * 2 + (wet ? 1 : 0), data };
      }
    }
    const data = new Uint8Array(wet ? 256 : 128);
    for (let i = 0; i < 64; i++) {
      data[i * 2] = blocks[i] & 255; data[i * 2 + 1] = blocks[i] >> 8;
      if (wet) { data[128 + i * 2] = liquid[i] & 255; data[129 + i * 2] = liquid[i] >> 8; }
    }
    return { f: wet ? 15 : 14, data };
  }
  // Rebuilds a chunk with some grids replaced. changed: Map of section*64+grid -> {blocks, liquid}. Everything after the blocks is kept as is.
  // tight: packs small the new grids and those an earlier edit left loose, for a chunk that would not fit otherwise.
  // More than 510 loose ones never fit, so then it is not tried.
  function rebuild(c, changed, tight = changed.size > 510) {
    const oldSize = ((c[0x1c] << 8) | c[0x1d]) << 8, parts = [], head = c.slice(0, HEAD);
    let addr = 0;
    for (let s = 0; s < 16; s++) {
      head[0x1e + s * 2] = addr >> 8; head[0x1f + s * 2] = addr & 255;
      const base = section(c, s);
      const touched = [...changed.keys()].some(k => k >> 6 === s);
      if (base < 0 && !touched) { head[0x3e + s] = 0; continue; }
      const grids = [];
      let size = 128;
      for (let g = 0; g < 64; g++) {
        const ch = changed.get(s * 64 + g);
        const e = ch ? encodeGrid(ch, tight) : base < 0 ? { f: 0, b0: 0, b1: 0, data: null } : tight && c[base + g * 2 + 1] >> 4 >= 14 ? encodeGrid(readGrid(c, base, g), true) : gridBytes(c, base, g);
        grids.push(e);
        if (e.data) size += e.data.length;
      }
      const sec = new Uint8Array(Math.ceil(size / 256) * 256);
      let p = 0;
      grids.forEach((e, g) => {
        if (!e.data) { sec[g * 2] = e.b0; sec[g * 2 + 1] = e.b1; return; }
        sec[g * 2] = (p / 4) & 255; sec[g * 2 + 1] = (e.f << 4) | ((p / 4) >> 8);
        sec.set(e.data, 128 + p); p += e.data.length;
      });
      head[0x3e + s] = sec.length >> 8;
      parts.push(sec); addr += sec.length;
    }
    if (addr > 0xff00 && !tight) return rebuild(c, changed, true);
    if (addr > 0xff00) throw new Error('That is too many different blocks in one spot. Try a smaller area.');
    head[0x1c] = 0; head[0x1d] = addr >> 8;
    const rest = c.subarray(HEAD + oldSize), out = new Uint8Array(HEAD + addr + rest.length);
    out.set(head); let p = HEAD;
    for (const x of parts) { out.set(x, p); p += x.length; }
    out.set(rest, p);
    return out;
  }
  // After the blocks, light and biomes, a chunk ends with one NBT compound holding chests, signs and other blocks with data.
  function extras(c) {
    const N = PSE.nbt;
    for (let i = c.length - 4; i > HEAD; i--) {
      if (c[i] !== 10 || c[i + 1] || c[i + 2]) continue;
      try { const r = N.read(c.subarray(i)); if (i + r.end === c.length && r.tag.v.TileEntities) return { at: i, name: r.name, tag: r.tag }; } catch { /* not the start */ }
    }
    return null;
  }
  // Finding that compound is slow, and every chunk next to one being drawn asks again. Nothing changes a chunk's bytes in place:
  // an edit makes new ones and undo brings the old ones back. So the chests and signs are remembered for each set of bytes,
  // and forgotten with it. What this returns is shared: copy it before changing it.
  const remembered = new WeakMap();
  function tilesIn(c) {
    let list = remembered.get(c);
    if (list === undefined) remembered.set(c, list = extras(c)?.tag.v.TileEntities.v || null);
    return list;
  }
  // The heads among a chunk's top blocks, by column: what kind each is and how it is turned, which is saved beside the blocks.
  function headsOn(c, { ids, tops }) {
    if (!ids.includes(144)) return null;
    const out = new Map();
    for (const { v } of tilesIn(c) || []) {
      if (!v.SkullType || !v.x || !v.y || !v.z) continue;
      const i = (v.z.v & 15) * 16 + (v.x.v & 15);
      if (ids[i] === 144 && tops[i] === v.y.v) out.set(i, { type: v.SkullType.v, rot: v.Rot?.v || 0 });
    }
    return out;
  }
  // Changes are made on a fresh read, never on what tilesIn remembers.
  function withExtras(c, fn) {
    const e = extras(c);
    if (!e || !fn(e.tag.v.TileEntities)) return c;
    const tail = PSE.nbt.write(e.name, e.tag), out = new Uint8Array(e.at + tail.length);
    out.set(c.subarray(0, e.at)); out.set(tail, e.at);
    return out;
  }
  const cells = new Uint16Array(64);
  // ---- Light and heights, worked out again for chunks whose blocks changed ----
  // What a chunk is to light: for each block how much it takes away, and in the upper four bits how bright it shines.
  function shapeOf(raw) {
    const { opacity, glow } = PSE.legacychunk, blocks = new Uint16Array(65536), liquid = new Uint16Array(65536), shape = new Uint8Array(65536);
    for (let s = 0; s < 16; s++) {
      const base = section(raw, s);
      if (base >= 0) for (let g = 0; g < 64; g++) {
        if (!raw[base + g * 2] && !raw[base + g * 2 + 1]) continue;
        const f = raw[base + g * 2 + 1] >> 4, wet = f === 15 || (BITS[f] && f & 1) ? readGrid(raw, base, g).liquid : null, from = (s * 16 + (g & 3) * 4) * 256 + ((g >> 2) & 3) * 64 + (g >> 4) * 4;
        readBlocks(raw, base, g, cells);
        for (let i = 0; i < 64; i++) {
          const at = from + (i & 3) * 256 + ((i >> 2) & 3) * 16 + (i >> 4), id = (cells[i] >> 4) & 0x7ff, o = opacity[id];
          blocks[at] = cells[i];
          if (wet) liquid[at] = wet[i];
          shape[at] = (wet?.[i] && o < 3 ? 3 : o) | glow[id] << 4;
        }
      }
    }
    return { blocks, liquid, shape };
  }
  // Light that comes in from the sides, over what is there already. around: the same light in the chunks west, east, north and south.
  // Gives own itself when nothing does. From layer `top` up no chunk has anything that this light could change.
  function flowIn(own, shape, around, top) {
    let out = own; // copied once something does come in
    const queue = [], give = (i, v) => {
      if (v < 2) return;
      const o = shape[i] & 15, n = v - (o || 1);
      if (o === 15 || n <= out[i]) return;
      if (out === own) out = own.slice();
      out[i] = n; queue.push(i);
    };
    [[0, 15], [15, 0], [0, 240], [240, 0]].forEach(([mine, theirs], s) => {
      const from = around[s];
      if (from) for (let y = 0; y < top; y += 256) for (let i = 0; i < 16; i++) { const step = s < 2 ? i * 16 : i; give(y + mine + step, from[y + theirs + step]); }
    });
    for (let h = 0; h < queue.length; h++) {
      const i = queue[h], v = out[i];
      if (v < 2) continue;
      if (i & 15) give(i - 1, v);
      if ((i & 15) < 15) give(i + 1, v);
      if (i & 240) give(i - 16, v);
      if ((i & 240) < 240) give(i + 16, v);
      if (i > 255) give(i - 256, v);
      if (i < 65280) give(i + 256, v);
    }
    return out;
  }
  // The same chunk with this light and these heights. What is null stays as it was.
  function withLight(raw, sky, light, heights) {
    const L = PSE.legacychunk, at = [HEAD + (((raw[0x1c] << 8) | raw[0x1d]) << 8)];
    for (let k = 0; k < 4; k++) at.push(at[k] + 132 + raw[at[k] + 3] * 128);
    const parts = [raw.subarray(0, at[0]), ...(sky ? [L.planes(sky, 0), L.planes(sky, 32768)] : [raw.subarray(at[0], at[2])]), L.planes(light, 0), L.planes(light, 32768),
      heights || raw.subarray(at[4], at[4] + 256), raw.subarray(at[4] + 256)];
    const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    let p = 0;
    for (const x of parts) { out.set(x, p); p += x.length; }
    return out;
  }
  // Behind the light come the heights, two flags and the biomes, and then the chests and signs.
  function mended(raw) {
    if (!PSE.nbt?.mend) return raw;
    let at = HEAD + (((raw[0x1c] << 8) | raw[0x1d]) << 8);
    for (let k = 0; k < 4; k++) at += 132 + raw[at + 3] * 128;
    at += 256 + 2 + 256;
    return at < raw.length && PSE.nbt.four(raw, at, raw.length) >= 0 ? PSE.nbt.mend(raw, at) : raw;
  }
  function withHeights(raw, heights) {
    let at = HEAD + (((raw[0x1c] << 8) | raw[0x1d]) << 8);
    for (let k = 0; k < 4; k++) at += 132 + raw[at + 3] * 128;
    const out = raw.slice();
    out.set(heights, at);
    return out;
  }
  // Big jobs are generators that stop now and then. This one runs a job to its end in one go.
  const atOnce = job => { for (;;) { const r = job.next(); if (r.done) return r.value; } };
  // And this one lets the page draw and answer in between. A page nobody sees gets few turns, so there it goes on without them.
  async function inTurns(job) {
    for (let from = performance.now(); ;) {
      const r = job.next();
      if (r.done) return r.value;
      if (performance.now() - from < 40 || globalThis.document?.hidden) continue;
      await new Promise(go => setTimeout(go, 0));
      from = performance.now();
    }
  }
  // How many chunks are lit anew at once, and the size of the squares a bigger area is lit in, in chunks.
  const LIT = 400, PART = 16;
  const BESIDE = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  // next: [[chunk, its new bytes], ...], by x and then z. chunkAt gives a chunk by its place. Gives the same list with the light worked out again, and with
  // the chunks beside them whose light this changes. Outside the overworld the game keeps no sky light of its own, so there it stays as it is.
  // all: the new bytes of every chunk of the job, when next is one part of it.
  const relit = (...job) => atOnce(relighting(...job));
  function* relighting(next, chunkAt, all = null) {
    const L = PSE.legacychunk;
    if (!L) return next;
    // A big area goes in parts, each lit with what is around it, so that the light of only one part is held at a time.
    if (!all && next.length > LIT) {
      const parts = new Map(), out = new Map(next), whole = new Map(next);
      for (const e of next) { const key = e[0].dim + ',' + (e[0].x >> 4) + ',' + (e[0].z >> 4); if (!parts.has(key)) parts.set(key, []); parts.get(key).push(e); }
      for (const part of parts.values()) for (const [k, raw] of yield* relighting(part, chunkAt, whole)) out.set(k, raw);
      return [...out];
    }
    const fresh = all || new Map(next), alone = new Map(), same = new Set();
    // A chunk lit by itself. top: from there up it is open sky, with only the light of what is right below it.
    const self = raw => {
      let v = alone.get(raw);
      if (v === undefined) {
        try { const { blocks, liquid, shape } = shapeOf(raw); let i = 65535; while (i >= 0 && !shape[i]) i--; v = { shape, heights: L.heights(blocks), top: ((i >> 8) + 1) * 256, ...L.light(blocks, liquid) }; } catch { v = null; }
        alone.set(raw, v);
      }
      return v;
    };
    // Gives the light of these chunks as it is with rawOf's bytes. Light goes 14 blocks at most, so it all happens inside them and the chunks around them.
    // There it flows over the borders until nothing changes any more.
    const lighting = rawOf => function* (list) {
      const all = new Map(), id = (dim, x, z) => dim + ',' + x + ',' + z;
      for (const k of list) for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) {
        const key = id(k.dim, k.x + i, k.z + j);
        if (all.has(key)) continue;
        const c = i || j ? chunkAt(k.dim, k.x + i, k.z + j) : k, raw = c && rawOf(c), me = raw ? self(raw) : null;
        all.set(key, me && { ...me, dim: k.dim, x: k.x + i, z: k.z + j });
        yield;
      }
      let turn = new Set([...all.values()].filter(Boolean));
      for (const c of turn) c.around = BESIDE.map(([i, j]) => all.get(id(c.dim, c.x + i, c.z + j)) || null);
      while (turn.size) {
        const later = new Set();
        for (const c of turn) {
          const top = Math.min(65536, Math.max(c.top, ...c.around.map(n => n?.top || 0)) + 15 * 256);
          const light = flowIn(c.light, c.shape, c.around.map(n => n?.light), top), sky = c.dim ? c.sky : flowIn(c.sky, c.shape, c.around.map(n => n?.sky), top);
          if (light === c.light && sky === c.sky) continue;
          c.light = light; c.sky = sky;
          for (const n of c.around) if (n) later.add(n);
          yield;
        }
        turn = later;
      }
      return new Map(list.map(k => [k, all.get(id(k.dim, k.x, k.z))]));
    };
    const now = lighting(k => fresh.get(k) || k.raw), before = lighting(k => k.raw), lights = yield* now(next.map(([k]) => k)), out = [];
    const litOne = ([k, raw]) => {
      // Stone that became wood changes nothing for the light, and then the game's own stays. In a big job that is not looked for: it takes time.
      if (!all && next.length <= 64) {
        const a = self(k.raw)?.shape, b = self(raw)?.shape;
        if (a && b && a.every((v, i) => v === b[i])) { same.add(k); return [k, raw]; }
      }
      const lit = lights.get(k);
      return [k, lit ? withLight(raw, k.dim ? null : lit.sky, lit.light, lit.heights) : raw]; // a light list that cannot be read is left as it was
    };
    for (const e of next) { out.push(litOne(e)); yield; }
    // From the edge of what changed outwards, for as long as the light at a border is another than before.
    // One that was edited without a change to its own light can still get another from beside it.
    const done = n => fresh.has(n) && !same.has(n), seen = new Set([...fresh.keys()].filter(done));
    const border = (a, b, s) => { for (let y = 0; y < 65536; y += 256) for (let i = 0; i < 16; i++) { const o = y + (s < 2 ? i * 16 + s * 15 : (s - 2) * 240 + i); if (a.light[o] !== b.light[o] || a.sky[o] !== b.sky[o]) return true; } return false; };
    const spread = (k, a, b) => BESIDE.map(([i, j], s) => { const n = chunkAt(k.dim, k.x + i, k.z + j); return n?.raw && !seen.has(n) && border(a, b, s) ? n : null; }).filter(Boolean);
    const rim = next.map(([k]) => k).filter(k => !same.has(k) && BESIDE.some(([i, j]) => { const n = chunkAt(k.dim, k.x + i, k.z + j); return n && !done(n); }));
    const was = yield* before(rim);
    let edge = new Set();
    for (const k of rim) { const a = was.get(k), b = lights.get(k); if (a && b) for (const n of spread(k, a, b)) edge.add(n); }
    while (edge.size) {
      const list = [...edge], old = yield* before(list), is = yield* now(list);
      for (const k of list) seen.add(k);
      edge = new Set();
      for (const k of list) {
        const a = old.get(k), b = is.get(k);
        if (!a || !b) continue;
        // Only the places that differ are written, over what the game had.
        const raw = fresh.get(k) || k.raw, { sky, light } = L.decode(raw);
        for (let i = 0; i < 65536; i++) { if (a.light[i] !== b.light[i]) light[i] = b.light[i]; if (a.sky[i] !== b.sky[i]) sky[i] = b.sky[i]; }
        const lit = [k, withLight(raw, k.dim ? null : sky, light, null)], at = same.has(k) ? out.findIndex(o => o[0] === k) : -1;
        if (at < 0) out.push(lit); else out[at] = lit;
        for (const n of spread(k, a, b)) edge.add(n);
        yield;
      }
    }
    return out;
  }
  // The top block of every column. Read from the top down, and a part of 4 by 4 columns is done as soon as each of them has its block.
  // A chunk's surface with nothing above max, kept until its bytes or the height change.
  function lowered(k, field, max) {
    const raw = k[field], kept = (k.lowered ||= {})[field];
    if (kept?.raw === raw && kept.max === max) return kept.top;
    const top = surface(raw, k.x, k.z, max);
    k.lowered[field] = { raw, max, top };
    return top;
  }
  const isWater = id => id === 8 || id === 9;
  // Blocks above max are passed over, which is how the maps look under a roof.
  function surface(c, x, z, max = 255) {
    const out = { x, z, ids: new Uint16Array(256), datas: new Uint8Array(256), tops: new Int16Array(256).fill(-1) }, { ids, datas, tops } = out, left = new Uint8Array(16).fill(16);
    let parts = 16;
    for (let s = max >> 4; s >= 0 && parts; s--) {
      const base = section(c, s);
      if (base < 0) continue;
      for (let q = 0; q < 16; q++) for (let gy = 3; gy >= 0 && left[q]; gy--) {
        if (s * 16 + gy * 4 > max) continue;
        const g = q * 4 + gy, b0 = c[base + g * 2], b1 = c[base + g * 2 + 1];
        if (!b0 && !b1) continue;
        readBlocks(c, base, g, cells);
        const col = (q & 3) * 64 + (q >> 2) * 4;
        for (let k = 0; k < 16; k++) {
          const o = col + (k & 3) * 16 + (k >> 2);
          if (tops[o] >= 0) continue;
          for (let y = 3; y >= 0; y--) {
            const v = cells[k * 4 + y], id = (v >> 4) & 0x7ff;
            if (!id || v === 0xffff || s * 16 + gy * 4 + y > max) continue;
            tops[o] = s * 16 + gy * 4 + y; ids[o] = id; datas[o] = v & 15;
            if (!--left[q]) parts--;
            break;
          }
        }
      }
    }
    // The upper half of a tall plant saves only that it is the upper half: its kind, which colors it, is in the block below.
    for (let o = 0; o < 256; o++) {
      if (ids[o] !== 175 || !(datas[o] & 8) || tops[o] < 1) continue;
      const y = tops[o] - 1, base = section(c, y >> 4);
      if (base < 0) continue;
      readBlocks(c, base, (o & 15) >> 2 << 4 | (o >> 6) << 2 | (y & 15) >> 2, cells);
      const low = cells[(o & 3) * 16 + ((o >> 4) & 3) * 4 + (y & 3)];
      if (((low >> 4) & 0x7ff) === 175) datas[o] = 8 | (low & 7);
    }
    // Under water, how far down it goes, up to 7 blocks: the far land shades it the way the near chunks do.
    let last = -1;
    for (let o = 0; o < 256; o++) {
      if (!isWater(ids[o])) continue;
      const deep = out.deep ||= new Uint8Array(256);
      let n = 1;
      for (let y = tops[o] - 1; y >= 0 && n < 7; y--, n++) {
        const base = section(c, y >> 4);
        if (base < 0) break;
        const g = (o & 15) >> 2 << 4 | (o >> 6) << 2 | (y & 15) >> 2, at = base + g * 2;
        if (at !== last) { last = at; if (c[at] || c[at + 1]) readBlocks(c, base, g, cells); else cells.fill(0); }
        if (!isWater((cells[(o & 3) * 16 + ((o >> 4) & 3) * 4 + (y & 3)] >> 4) & 0x7ff)) break;
      }
      deep[o] = n;
    }
    return out;
  }
  // For the flat map: under each column whose top block does not hide the ground, the first block that does (its height in
  // "at", id * 16 + data in "beds"), and the height of any water on the way.
  function under(c, { ids, tops }, hides) {
    const beds = new Uint16Array(256), water = new Int16Array(256).fill(-1), at = new Int16Array(256).fill(-1), grids = new Map();
    for (let i = 0; i < 256; i++) {
      if (tops[i] < 0 || hides(ids[i])) continue;
      const x = i & 15, z = i >> 4;
      for (let y = tops[i]; y >= 0; y--) {
        const s = y >> 4, base = section(c, s), g = (x >> 2) * 16 + (z >> 2) * 4 + ((y & 15) >> 2);
        if (base < 0) { y = s * 16; continue; }
        let cells = grids.get(s * 64 + g);
        if (!cells) { grids.set(s * 64 + g, cells = new Uint16Array(64)); readBlocks(c, base, g, cells); }
        const v = cells[(x & 3) * 16 + (z & 3) * 4 + (y & 3)], id = (v >> 4) & 0x7ff;
        if (!id || v === 0xffff) continue;
        if (id === 8 || id === 9) { if (water[i] < 0) water[i] = y; continue; }
        if (hides(id)) { beds[i] = id * 16 + (v & 15); at[i] = y; break; }
      }
    }
    return { beds, water, at };
  }
  // The PS4 has blocks above 255 (the ocean update), so only ids far outside its range are refused.
  const known = id => id > 0 && id < 512;
  const dimOf = name => ({ '0000': 0, '0001': -1, '0002': 1 })[/^GAMEDATA_([0-9a-f]{4})[0-9a-f]{4}$/i.exec(name)?.[1]];
  // A number for each version of a chunk's bytes. An edit makes new bytes, and undo brings the old ones back.
  // Where the light and the height table of a chunk's bytes start and end. Nothing on the screen is made from those.
  function unseen(c) {
    const from = HEAD + (((c[0x1c] << 8) | c[0x1d]) << 8);
    let p = from;
    for (let k = 0; k < 4; k++) p += 132 + (((c[p] << 24) | (c[p + 1] << 16) | (c[p + 2] << 8) | c[p + 3]) >>> 0) * 128;
    return [from, p + 256];
  }
  // Whether two versions of a chunk look the same, so that a torch does not have every chunk its light reaches drawn anew.
  function looksSame(a, b) {
    const [from, end] = unseen(a), [start, stop] = unseen(b);
    if (from !== start || !(end <= a.length && stop <= b.length) || a.length - end !== b.length - stop) return false;
    for (let i = 0; i < from; i++) if (a[i] !== b[i]) return false;
    for (let i = end, k = stop; i < a.length; i++, k++) if (a[i] !== b[k]) return false;
    return true;
  }
  const numbers = new WeakMap();
  let numbered = 0;
  const number = o => numbers.get(o) || (numbers.set(o, ++numbered), numbered);
  // Bytes 4 to 27 of a chunk say where it is, when it was last saved and how long players have been there.
  const VARIES = 28;
  // One number for everything else, to find chunks that are the same as each other.
  function likeness(c) {
    let h = 2166136261;
    for (let i = 0; i < c.length; i++) { if (i === 4) i = VARIES; h = Math.imul(h ^ c[i], 16777619); }
    return c.length + ':' + (h >>> 0);
  }
  // The same bytes, saying they are the chunk at x, z.
  function placed(c, x, z) {
    const v = new DataView(c.buffer, c.byteOffset);
    if (v.getInt32(4) === x && v.getInt32(8) === z) return c;
    const out = c.slice(), d = new DataView(out.buffer);
    d.setInt32(4, x); d.setInt32(8, z);
    return out;
  }
  // A region file holds 16 by 16 chunks. Its name says which, and its table has 32 places a row, half of them used.
  const hex = v => (v & 255).toString(16).padStart(2, '0');
  const regionName = (x, z) => `GAMEDATA_0000${hex(x >> 4)}${hex(z >> 4)}`;
  const slotOf = (x, z) => (x & 15) + (z & 15) * 32;
  // What a chunk takes in a region file before the zeros are packed away.
  async function sectorsFor(raw) {
    const z = await pipe(raw, new CompressionStream('deflate')), out = new Uint8Array(z.length + 8), d = new DataView(out.buffer);
    d.setUint32(0, (z.length | 0x40000000) >>> 0, true); d.setUint32(4, raw.length, true);
    out.set(z, 8);
    return out;
  }
  // The overworld chunks of a box "width" chunks across, centred on 0, 0: the middle one first, then ring by ring.
  function rings(width) {
    const lo = -Math.floor(width / 2), hi = lo + width - 1, out = [];
    const add = (x, z) => { if (x >= lo && x <= hi && z >= lo && z <= hi) out.push([x, z]); };
    add(0, 0);
    for (let r = 1; r <= -lo || r <= hi; r++) {
      for (let x = -r; x <= r; x++) add(x, -r);
      for (let z = -r + 1; z <= r; z++) add(r, z);
      for (let x = r - 1; x >= -r; x--) add(x, r);
      for (let z = r - 1; z > -r; z--) add(-r, z);
    }
    return out;
  }
  // opts.replace: the files are a whole new world. Every chunk counts as changed, and the regions named in
  // opts.blank (the old world's) are written out empty so nothing of it is left.
  async function open(files, opts = {}) {
    const regions = [], chunks = new Map(), history = [], undone = [];
    const blockIn = (raw, x, y, z) => {
      const [key, i] = gridOf(x, y, z), base = raw ? section(raw, key >> 6) : -1, v = base < 0 ? 0 : readGrid(raw, base, key & 63).blocks[i];
      return v === 0xffff ? { id: 0, data: 0 } : { id: (v >> 4) & 0x7ff, data: v & 15 };
    };
    // Each step knows when it was made, so one Undo can cover these and the edits to players and settings in the order they happened.
    let fresh = () => {};
    const record = step => { step.at = Date.now(); history.push(step); undone.length = 0; fresh(); };
    // The last two steps as one, when there are two since depth. What the first had of a chunk is the oldest.
    const asOne = depth => {
      if (history.length - depth !== 2) return;
      const [first, second] = history.splice(-2), had = new Set(first.map(([k]) => k));
      record([...first, ...second.filter(([k]) => !had.has(k))]);
    };
    let unread = 0, undos = 0, runs = 0, flat, turn = performance.now();
    for (const f of files) {
      const dim = dimOf(f.name);
      if (dim === undefined) continue;
      if (!f.bytes.length) { unread++; continue; }
      const bytes = unpack(f.bytes, opts.trusted), d = new DataView(bytes.buffer), region = { name: f.name, size: f.bytes.length, from: f.bytes, bytes, chunks: [] };
      regions.push(region);
      const jobs = [];
      for (let e = 0; e < 1024 && e * 4 + 4 <= bytes.length; e++) {
        const entry = d.getUint32(e * 4, true), p = (entry >>> 8) * 4096;
        if (p && p + 8 > bytes.length) unread++;
        if (!p || p + 8 > bytes.length) continue;
        const head = d.getUint32(p, true), stored = bytes.subarray(p, Math.min(bytes.length, p + (entry & 255) * 4096));
        const k = { e, stored, raw: null, original: null, region };
        region.chunks.push(k);
        const packed = bytes.subarray(p + 8, p + 8 + (head & 0xffffff)), size = d.getUint32(p + 4, true);
        const place = raw => {
          // A Switch, and tools for any console, code runs of the same byte before packing, and say so in the highest bit.
          if (head >>> 31) { try { raw = PSE.consolesave.unrle(raw, size); } catch { unread++; return; } }
          // Chunks from before the Aquatic update, for the converter. The editor leaves them as they are.
          if (opts.old && (raw[0] === 10 || (raw[0] === 0 && raw[1] > 7 && raw[1] < 12))) { try { raw = opts.old(raw, dim) || raw; } catch { unread++; return; } }
          if (raw[1] === 12) raw = PSE.legacychunk.lifted(raw);
          if (raw.length < HEAD || raw[1] < 12) { unread++; return; }
          const v = new DataView(raw.buffer, raw.byteOffset);
          k.raw = k.original = raw; k.x = v.getInt32(4); k.z = v.getInt32(8); k.dim = dim;
          chunks.set(`${dim}:${k.x}:${k.z}`, k);
        };
        // Unpacked here and now. What that does not take is left for the browser to judge.
        const raw = size && size < 1 << 22 ? (head >>> 31 ? PSE.inflate?.(packed, size * 2 + 16, true) : PSE.inflate?.(packed, size)) : null;
        if (raw) place(raw);
        else jobs.push(pipe(packed, new DecompressionStream('deflate'), 1 << 24).then(place, () => { unread++; /* an unreadable chunk is kept untouched and left off the map */ }));
        // The page gets a turn now and then.
        if (performance.now() - turn > 40) { await new Promise(go => setTimeout(go, 0)); turn = performance.now(); }
      }
      await Promise.all(jobs);
    }
    if (opts.replace) {
      for (const k of chunks.values()) { k.opened = k.raw; k.original = null; }
      for (const name of opts.blank || []) if (!regions.some(r => r.name === name)) regions.push({ name, bytes: new Uint8Array(8192), chunks: [], forced: true });
    }
    // A chunk of a world that replaces another has no original in the save, only what it was when it came in.
    const asOpened = k => k.opened || k.original;
    const at = (dim, x, z) => chunks.get(`${dim}:${x >> 4}:${z >> 4}`);
    const chunkOf = (dim, x, z) => chunks.get(`${dim}:${x}:${z}`);
    const regionFor = name => {
      let r = regions.find(r => r.name === name);
      if (!r) regions.push(r = { name, bytes: new Uint8Array(8192), chunks: [], fresh: true });
      return r;
    };
    // A chunk this site makes. It has no "original": it was not in the save that was opened.
    const add = (x, z, base, stored, ground, time) => {
      const region = regionFor(regionName(x, z));
      const k = { e: slotOf(x, z), stored, raw: base, original: null, base, dim: 0, x, z, time, region,
        surface: { x, z, ids: ground.ids, datas: ground.datas, tops: ground.tops } };
      region.chunks.push(k);
      chunks.set(`0:${x}:${z}`, k);
      return k;
    };
    const drop = gone => {
      for (const k of gone) chunks.delete(`0:${k.x}:${k.z}`);
      for (const r of new Set([...gone].map(k => k.region))) r.chunks = r.chunks.filter(k => !gone.has(k));
    };
    // Places a region file already uses, even when its chunk could not be read. Nothing is made there.
    const unreadable = () => new Set(regions.flatMap(r => (dimOf(r.name) === 0 ? r.chunks.filter(k => !k.raw).map(k => r.name.toLowerCase() + ':' + k.e) : [])));
    // Says whether a chunk could be made at a block of the overworld: the ground is known, and the place is inside
    // a world "width" chunks across. Remembers its answers for the one job it was made for.
    const maker = (world, width) => {
      const memo = new Map();
      let taken = null;
      return (dim, x, z) => {
        if (dim !== 0 || !width) return false;
        const cx = x >> 4, cz = z >> 4, key = cx + ',' + cz, lo = -Math.floor(width / 2);
        let ok = memo.get(key);
        if (ok === undefined) {
          ok = cx >= lo && cx < lo + width && cz >= lo && cz < lo + width && !chunks.has(`0:${cx}:${cz}`) && !!world.superflat();
          if (ok) ok = !(taken ||= unreadable()).has(`${regionName(cx, cz)}:${slotOf(cx, cz)}`.toLowerCase());
          memo.set(key, ok);
        }
        return ok;
      };
    };
    // One part of 4 by 4 by 4 blocks of a chunk, to be changed.
    const gridFrom = (raw, key) => { const base = section(raw, key >> 6); return base < 0 ? { blocks: new Uint16Array(64), liquid: null } : readGrid(raw, base, key & 63); };
    // Goes through a box chunk by chunk: fn(cx, cz, grids), where grids(each) calls each(key, x0, x1, y0, y1, z0, z1) for every part of 4 by 4 by 4
    // blocks the box reaches in that chunk, with the ends that are inside the box.
    const eachChunk = function* (lo, hi, fn) {
      for (let cx = lo[0] >> 4; cx <= hi[0] >> 4; cx++) for (let cz = lo[2] >> 4; cz <= hi[2] >> 4; cz++, yield) fn(cx, cz, each => {
        const xa = Math.max(lo[0], cx * 16), xb = Math.min(hi[0], cx * 16 + 15), za = Math.max(lo[2], cz * 16), zb = Math.min(hi[2], cz * 16 + 15);
        for (let gy = Math.max(0, lo[1]) >> 2; gy <= hi[1] >> 2; gy++) for (let gx = xa >> 2; gx <= xb >> 2; gx++) for (let gz = za >> 2; gz <= zb >> 2; gz++) {
          each((gy >> 2) * 64 + (gx & 3) * 16 + (gz & 3) * 4 + (gy & 3), Math.max(xa, gx * 4), Math.min(xb, gx * 4 + 3), Math.max(0, lo[1], gy * 4), Math.min(hi[1], gy * 4 + 3), Math.max(za, gz * 4), Math.min(zb, gz * 4 + 3));
        }
      });
    };
    // What is under each column of a building, z * w + x: 0 no chunk, 1 a chunk, 2 one that can be made.
    const columnsOf = (world, dim, origin, { w, l }, reach) => {
      const out = new Uint8Array(w * l), can = maker(world, reach);
      for (let z = 0; z < l; z++) for (let x = 0; x < w; x++) {
        const px = origin[0] + x, pz = origin[2] + z;
        // The same all through a chunk, so it is asked where one starts.
        out[z * w + x] = x && px & 15 ? out[z * w + x - 1] : z && pz & 15 ? out[(z - 1) * w + x] : at(dim, px, pz) ? 1 : can(dim, px, pz) ? 2 : 0;
      }
      return out;
    };
    // Whether every block of a building has somewhere to go.
    const fits = (world, dim, origin, s, air, reach = 0) => {
      const spots = columnsOf(world, dim, origin, s, reach), all = !spots.includes(0), size = s.w * s.l;
      for (let y = 0; y < s.h; y++) {
        const high = origin[1] + y < 0 || origin[1] + y > 255;
        if (all && !high) continue;
        for (let c = 0; c < size; c++) if ((high || !spots[c]) && (air || known(s.blocks[y * size + c]))) return false;
      }
      return true;
    };
    const gridOf = (x, y, z) => [(y >> 4) * 64 + ((x & 15) >> 2) * 16 + ((z & 15) >> 2) * 4 + ((y & 15) >> 2), (x & 3) * 16 + (z & 3) * 4 + (y & 3)];
    return {
      count: dim => [...chunks.values()].filter(k => k.dim === dim).length,
      // The ground of a Superflat world, learnt from the chunks in the save that nobody has touched: the layers,
      // and one of those chunks to copy. Null when the save does not show clearly what its ground is made of.
      superflat() {
        if (flat !== undefined) return flat;
        const groups = new Map(), mine = [...chunks.values()].filter(k => k.dim === 0 && !k.base);
        for (const k of mine) {
          const key = likeness(k.original);
          const g = groups.get(key) || groups.set(key, { n: 0, k }).get(key);
          g.n++;
        }
        // The layers of a chunk in which every level is one block all the way across.
        const layersOf = k => {
          const c = this.copy(0, [k.x * 16, 0, k.z * 16], [k.x * 16 + 15, 255, k.z * 16 + 15], 'original'), out = [];
          if (c.tiles.length) return null;
          for (let y = 0; y < 256; y++) {
            const id = c.blocks[y * 256], data = c.data[y * 256];
            for (let i = 1; i < 256; i++) if (c.blocks[y * 256 + i] !== id || c.data[y * 256 + i] !== data) return null;
            const last = out[out.length - 1];
            if (!id) continue;
            if (last && last.id === id && last.data === data && last.to === y - 1) last.to = y;
            else out.push({ id, data, from: y, to: y });
          }
          return out.length ? out : null;
        };
        const found = [];
        for (const g of [...groups.values()].sort((a, b) => b.n - a.n).slice(0, 12)) {
          const layers = layersOf(g.k);
          if (layers) found.push({ ...g, layers, key: JSON.stringify(layers) });
        }
        const best = found[0];
        // A handful of chunks, or two kinds of ground about as common as each other, is a guess. No guessing.
        const sure = best && best.n >= Math.max(9, mine.length / 10) && !found.some(f => f.key !== best.key && f.n > best.n / 4);
        if (!sure) return (flat = null);
        const base = best.k.original.slice();
        base.fill(0, 20, VARIES); // nobody has spent any time in a new chunk
        const d = new DataView(best.k.region.bytes.buffer);
        return (flat = { layers: best.layers, seen: best.n, base, ground: surface(base, 0, 0), time: d.getUint32(4096 + best.k.e * 4, true) });
      },
      // The overworld chunks not in the save, inside a box "width" chunks across around 0, 0, nearest the middle first.
      missing(width) {
        // A place a region file already uses is left alone, even when its chunk could not be read.
        const taken = unreadable();
        return rings(width).filter(([x, z]) => !chunks.has(`0:${x}:${z}`) && !taken.has(`${regionName(x, z)}:${slotOf(x, z)}`.toLowerCase()));
      },
      // One chunk of flat ground, at chunk x, z, with nothing stored for it yet: it is packed when the save is exported.
      make(x, z) {
        const ground = this.superflat();
        return add(x, z, ground.base, null, ground.ground, ground.time);
      },
      // Makes those chunks, a batch at a time so the page stays awake. All of them are one undo step.
      async generate(list, { batch = 128, onBatch = () => {}, cancelled = () => false } = {}) {
        const ground = this.superflat();
        if (!ground) throw new Error('This world\'s ground cannot be told from its save');
        const step = [];
        record(step);
        try {
          for (let i = 0; i < list.length && !cancelled(); i += batch) {
            const some = list.slice(i, i + batch).filter(([x, z]) => !chunks.has(`0:${x}:${z}`));
            const stored = await Promise.all(some.map(([x, z]) => sectorsFor(placed(ground.base, x, z))));
            if (history[history.length - 1] !== step) break; // undone while it was being made
            const made = some.map(([x, z], j) => add(x, z, ground.base, stored[j], ground.ground, ground.time));
            for (const k of made) step.push([k, null]);
            await onBatch(made, step.length);
          }
        } finally {
          if (!step.length && history[history.length - 1] === step) history.pop();
          runs++;
        }
        return step.length;
      },
      // Whether a chunk could be made at that block, and the height of the top layer of the ground there.
      canMake(dim, x, z, width) { return maker(this, width)(dim, x, z); },
      groundTop() { return this.superflat()?.layers.at(-1).to ?? -1; },
      // Whether the download will hold block files the opened save did not have.
      addsFiles: () => regions.some(r => r.fresh && r.chunks.length > 0),
      isGenerated: (dim, x, z) => !!chunks.get(`${dim}:${x}:${z}`)?.base,
      // Every chunk, as [x, z, made by this site].
      *places(dim) { for (const k of chunks.values()) if (k.dim === dim) yield [k.x, k.z, !!k.base]; },
      *surfaces(dim) { for (const k of chunks.values()) if (k.dim === dim) yield (k.surface ||= surface(k.raw, k.x, k.z)); },
      // Everything the flat map draws a chunk from. What is under the surface is only worked out here, and kept with the chunk's bytes.
      *columns(dim, hides, max = 255) {
        for (const k of chunks.values()) {
          if (k.dim !== dim) continue;
          if (max < 255) {
            const top = lowered(k, 'raw', max);
            yield { ...top, ...(top.below ||= { ...under(k.raw, top, hides), heads: headsOn(k.raw, top) }), x: k.x, z: k.z, made: !!k.base, biomes: PSE.biomes?.read(k.raw) || null };
            continue;
          }
          const top = (k.surface ||= surface(k.raw, k.x, k.z));
          if (k.underOf !== k.raw) { k.underOf = k.raw; k.below = { ...under(k.raw, top, hides), heads: headsOn(k.raw, top) }; }
          yield { ...top, ...k.below, x: k.x, z: k.z, made: !!k.base, biomes: PSE.biomes?.read(k.raw) || null };
        }
      },
      get(dim, x, y, z) {
        return blockIn(at(dim, x, z)?.raw, x, y, z);
      },
      // The highest height that shows what is under a roof of bedrock: below the bedrock, where at least a third of the layer is
      // open. 255 when there is no roof. Some chunks from all over stand for the rest.
      under(dim) {
        const all = [...chunks.values()].filter(k => k.dim === dim), some = all.filter((k, i) => i % Math.ceil(all.length / 48) === 0);
        const open = new Uint32Array(128), rock = new Uint32Array(128), n = some.length * 256;
        for (const k of some) {
          const { blocks } = this.copy(dim, [k.x * 16, 0, k.z * 16], [k.x * 16 + 15, 127, k.z * 16 + 15]);
          for (let i = 0; i < blocks.length; i++) if (!blocks[i]) open[i >> 8]++; else if (blocks[i] === 7) rock[i >> 8]++;
        }
        if (!n || !rock.subarray(120).some(v => v > n * .9)) return 255;
        let y = 127;
        while (y > 64 && rock[y] > n * .05) y--; // less than that is the walls around the edge
        for (let q = y; q > 40; q--) if (open[q] * 3 >= n) return q;
        return y;
      },
      // The same as this[what](...job), but the page can draw and answer while it runs. what: fill, paste or move.
      gently(what, ...job) { return inTurns(this[{ fill: 'filling', paste: 'pasting', move: 'moving' }[what]](...job)); },
      // With only = { id, data? }, just the blocks of that kind change. "part" is a side of the box, or something from
      // shapes.build that fits it: then only its cells change, and an id of null takes each block from there.
      fill(...job) { return atOnce(this.filling(...job)); },
      *filling(dim, a, b, id, data, only, part) {
        const lo = a.map((v, i) => Math.min(v, b[i])), hi = a.map((v, i) => Math.max(v, b[i]));
        lo[1] = Math.max(0, lo[1]); hi[1] = Math.min(255, hi[1]);
        const per = new Map(), kinds = only && [].concat(only), shape = part?.mask ? part : null, inPart = !shape && part && part !== 'all';
        const w = hi[0] - lo[0] + 1, l = hi[2] - lo[2] + 1, low = Math.min(a[1], b[1]);
        const cell = (x, y, z) => ((y - low) * l + z - lo[2]) * w + x - lo[0];
        const written = only || inPart || shape ? new Uint8Array(Math.max(0, w * l * (hi[1] - low + 1))) : null;
        // An id of null stands for every block, and air is not one.
        const wanted = v => { const id = (v >> 4) & 0x7ff; return kinds.some(o => o.id == null ? id : id === o.id && (o.data == null || (v & (o.mask ?? 15)) === o.data)); };
        let n = 0;
        // All of a box in one block: a part of 4 by 4 by 4 that is wholly inside is not looked into, and they all share one.
        const v = (id << 4) | data, full = { blocks: new Uint16Array(64).fill(v), liquid: null };
        full.packed = encodeGrid(full);
        if (!written) yield* eachChunk(lo, hi, (cx, cz, grids) => {
          const k = chunks.get(`${dim}:${cx}:${cz}`), changed = new Map();
          if (!k) return;
          grids((key, x0, x1, y0, y1, z0, z1) => {
            const cells = (x1 - x0 + 1) * (y1 - y0 + 1) * (z1 - z0 + 1);
            n += cells;
            if (cells === 64) { changed.set(key, full); return; }
            const g = gridFrom(k.raw, key);
            for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) {
              const i = (x & 3) * 16 + (z & 3) * 4 + (y & 3);
              g.blocks[i] = v;
              if (g.liquid) g.liquid[i] = 0;
            }
            changed.set(key, g);
          });
          if (changed.size) per.set(k, changed);
        });
        else for (let x = lo[0]; x <= hi[0]; x++) for (let z = lo[2]; z <= hi[2]; z++) {
          if (!(z & 15)) yield;
          const k = at(dim, x, z);
          if (!k) continue;
          let changed = per.get(k);
          let fresh = !changed;
          if (!changed) changed = new Map();
          for (let y = lo[1]; y <= hi[1]; y++) {
            const c = cell(x, y, z);
            // The space inside a shape is only emptied by a fill, not by a replace.
            if (shape && (!shape.mask[c] || (only && shape.mask[c] === 3))) continue;
            const [key, i] = gridOf(x, y, z);
            let g = changed.get(key);
            if (!g) { const base = section(k.raw, key >> 6); changed.set(key, g = base < 0 ? { blocks: new Uint16Array(64), liquid: null } : readGrid(k.raw, base, key & 63)); }
            if (inPart) {
              const wall = x === lo[0] || x === hi[0] || z === lo[2] || z === hi[2], shell = wall || y === lo[1] || y === hi[1];
              if (!{ walls: wall, floor: y === lo[1], top: y === hi[1], shell, inside: !shell }[part]) continue;
            }
            if (only && !wanted(g.blocks[i] === 0xffff ? 0 : g.blocks[i])) continue;
            if (written) written[c] = 1;
            g.blocks[i] = id == null ? (shape.blocks[c] << 4) | shape.data[c] : (id << 4) | data;
            if (g.liquid) g.liquid[i] = 0;
            n++;
            if (fresh) { per.set(k, changed); fresh = false; }
          }
        }
        if (!n) return 0;
        const inside = t => { const p = [t.v.x.v, t.v.y.v, t.v.z.v]; return p.every((v, i) => v >= lo[i] && v <= hi[i]) && (!written || !!written[cell(...p)]); };
        const built = [];
        for (const [k, changed] of per) {
          built.push([k, withExtras(rebuild(k.raw, changed), list => {
            const keep = list.v.filter(t => !inside(t)), removed = keep.length !== list.v.length;
            list.v = keep;
            return removed;
          })]);
          yield;
        }
        const next = yield* relighting(built, chunkOf);
        record(next.map(([k]) => [k, k.raw]));
        for (const [k, raw] of next) { k.raw = raw; k.surface = null; }
        return n;
      },
      // A box of the world as a building: ids, data and the chests and signs inside it, all relative to the low corner.
      // "extra" holds chunks to read where the world has none.
      copy(dim, a, b, field = 'raw', extra = null) {
        const lo = a.map((v, i) => Math.floor(Math.min(v, b[i]))), hi = a.map((v, i) => Math.floor(Math.max(v, b[i])));
        const [w, h, l] = hi.map((v, i) => v - lo[i] + 1), blocks = new Uint16Array(w * h * l), data = new Uint8Array(w * h * l), tiles = [];
        const bottom = Math.max(0, lo[1]), top = Math.min(255, hi[1]), cells = new Uint16Array(64);
        // Blocks that stand in water, kept beside them in the save.
        let wet = null, soaked = false;
        for (let cx = lo[0] >> 4; cx <= hi[0] >> 4; cx++) for (let cz = lo[2] >> 4; cz <= hi[2] >> 4; cz++) {
          const k = chunks.get(`${dim}:${cx}:${cz}`) || extra?.get(`${dim}:${cx}:${cz}`);
          if (!k) continue;
          const c = k[field];
          if (!c) continue;
          // The part of the box inside this chunk, counted from the chunk's corner. Each grid it touches is read once.
          const x0 = Math.max(0, lo[0] - cx * 16), x1 = Math.min(15, hi[0] - cx * 16), z0 = Math.max(0, lo[2] - cz * 16), z1 = Math.min(15, hi[2] - cz * 16);
          for (let s = bottom >> 4; s <= top >> 4; s++) {
            const base = section(c, s);
            if (base < 0) continue;
            const y0 = Math.max(0, bottom - s * 16), y1 = Math.min(15, top - s * 16);
            for (let gx = x0 >> 2; gx <= x1 >> 2; gx++) for (let gz = z0 >> 2; gz <= z1 >> 2; gz++) for (let gy = y0 >> 2; gy <= y1 >> 2; gy++) {
              const g = gx * 16 + gz * 4 + gy;
              if (!c[base + g * 2] && !c[base + g * 2 + 1]) continue; // nothing but air
              const format = c[base + g * 2 + 1] >> 4, liquid = format === 15 || (BITS[format] && format & 1) ? readGrid(c, base, g).liquid : null;
              const xa = Math.max(x0, gx * 4), xb = Math.min(x1, gx * 4 + 3), za = Math.max(z0, gz * 4), zb = Math.min(z1, gz * 4 + 3), ya = Math.max(y0, gy * 4), yb = Math.min(y1, gy * 4 + 3);
              const from = ((s * 16 + ya - lo[1]) * l + (cz * 16 + za - lo[2])) * w + (cx * 16 + xa - lo[0]);
              if (!format) { oneKind(u16(c, base + g * 2), blocks, data, from, w, l * w, xb - xa, yb - ya, zb - za); continue; }
              readBlocks(c, base, g, cells);
              if (liquid && !wet && liquid.some((v, i) => isWater((v >> 4) & 0x7ff) && (cells[i] >> 4) & 0x7ff)) wet = new Uint8Array(w * h * l);
              if (liquid) { if (placeWet(cells, liquid, blocks, data, wet, from, w, l * w, xa, xb, ya, yb, za, zb)) soaked = true; } else place(cells, blocks, data, from, w, l * w, xa, xb, ya, yb, za, zb);
            }
          }
          for (const t of tilesIn(c) || []) {
            const p = [t.v.x.v, t.v.y.v, t.v.z.v];
            if (!p.every((v, i) => v >= lo[i] && v <= hi[i])) continue;
            const copied = structuredClone(t);
            ['x', 'y', 'z'].forEach((n, i) => { copied.v[n] = PSE.nbt.I(p[i] - lo[i]); });
            PSE.nbt.spotMoved(copied.v, lo.map(n => -n));
            tiles.push(copied);
          }
        }
        return soaked ? { w, h, l, blocks, data, tiles, wet } : { w, h, l, blocks, data, tiles };
      },
      // The biome of each column of a chunk, z * 16 + x, or null.
      biomes(dim, x, z, field = 'raw') { const c = chunks.get(`${dim}:${x}:${z}`)?.[field]; return c ? PSE.biomes?.read(c) || null : null; },
      // What a chunk looks like depends on its own bytes and on those of the chunks around it.
      signature(dim, x, z, field = 'raw') {
        // Generated chunks share their bytes, so the place is part of the name too.
        let s = `${x},${z};`;
        for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
          const k = at(dim, (x + i) * 16, (z + j) * 16), c = k?.[field];
          if (c && c !== k.numbered) {
            if (k.numbered && !numbers.has(c) && looksSame(k.numbered, c)) numbers.set(c, number(k.numbered));
            k.numbered = c;
          }
          s += (c ? number(c) : 0) + ',';
        }
        return s;
      },
      // Part of the world for the 3D view, as it is, as it was opened, or with a building laid over it. Nothing is written.
      // Blocks above "max" are left out, as if they were air.
      preview(dim, lo, hi, { original = false, paste = null, max = 255 } = {}) {
        const world = this, field = original ? 'original' : 'raw';
        const mine = [...chunks.values()].filter(k => k.dim === dim && k.x >= lo[0] >> 4 && k.x <= hi[0] >> 4 && k.z >= lo[1] >> 4 && k.z <= hi[1] >> 4);
        // The chunks a building would have made for it, from the ground of the world, so they show before it is placed.
        const extra = new Map(), here = (x, z) => at(dim, x, z) || extra.get(`${dim}:${x >> 4}:${z >> 4}`);
        if (paste?.reach && !original) {
          const { origin, s, air, reach } = paste, can = maker(this, reach);
          for (let z = 0; z < s.l; z++) for (let x = 0; x < s.w; x++) {
            const px = origin[0] + x, pz = origin[2] + z;
            if (here(px, pz) || !can(dim, px, pz)) continue;
            for (let y = 0; y < s.h; y++) {
              if ((!air && !known(s.blocks[(y * s.l + z) * s.w + x])) || origin[1] + y < 0 || origin[1] + y > 255) continue;
              const ground = this.superflat(), cx = px >> 4, cz = pz >> 4;
              const k = { dim, x: cx, z: cz, raw: ground.base, surface: { x: cx, z: cz, ids: ground.ground.ids, datas: ground.ground.datas, tops: ground.ground.tops } };
              extra.set(`${dim}:${cx}:${cz}`, k);
              mine.push(k);
              break;
            }
          }
        }
        // Takes out of a copy that starts at height "from" everything that is above max.
        const lid = (s, from) => {
          const keep = Math.max(0, max + 1 - from);
          if (keep >= s.h) return s;
          for (const a of [s.blocks, s.data, s.wet]) a?.fill(0, keep * s.w * s.l);
          s.tiles = s.tiles.filter(t => t.v.y.v < keep);
          return s;
        };
        return {
          count: () => mine.length,
          signature(d, x, z) {
            let s = world.signature(dim, x, z, field) + (max < 255 ? '^' + max : '');
            if (!paste) return s;
            for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (extra.has(`${dim}:${x + i}:${z + j}`)) s += `+${i},${j}`;
            // Only chunks the building reaches, or touches, look different with it.
            const { origin, s: b, air } = paste, near = (v, from, len) => v * 16 + 16 >= from && v * 16 - 1 <= from + len - 1;
            return near(x, origin[0], b.w) && near(z, origin[2], b.l) ? `${s}${number(b)}@${origin}${air ? 'air' : ''}` : s;
          },
          biomes: (d, x, z) => world.biomes(dim, x, z, field),
          edits: () => 0,
          stamp: () => '',
          // The block under the pointer is asked for here, just as in the world itself.
          get(d, x, y, z) {
            if (y > max) return { id: 0, data: 0 };
            if (paste) {
              const { origin, s, air } = paste, p = [x - origin[0], y - origin[1], z - origin[2]];
              if (p[0] >= 0 && p[1] >= 0 && p[2] >= 0 && p[0] < s.w && p[1] < s.h && p[2] < s.l && here(x, z)) {
                const o = (p[1] * s.l + p[2]) * s.w + p[0], id = known(s.blocks[o]) ? s.blocks[o] : 0;
                if (id || air || s.mask?.[o]) return { id, data: id ? s.data[o] : 0 };
              }
            }
            return blockIn(here(x, z)?.[field], x, y, z);
          },
          *surfaces() {
            for (const k of mine) {
              if (original && !k.original) continue;
              // A whole world is thousands of chunks, so their surfaces are kept and only copied when a building changes them.
              const kept = max < 255 ? lowered(k, field, max) : original ? (k.originalSurface ||= surface(k.original, k.x, k.z)) : (k.surface ||= surface(k.raw, k.x, k.z));
              if (!paste || !k.raw || k.x * 16 + 15 < paste.origin[0] || k.z * 16 + 15 < paste.origin[2] || k.x * 16 >= paste.origin[0] + paste.s.w || k.z * 16 >= paste.origin[2] + paste.s.l) { yield kept; continue; }
              const out = { ...kept, tops: kept.tops.slice(), ids: kept.ids.slice(), datas: kept.datas.slice() }, { origin, s, air } = paste, raw = k[field];
              for (let i = 0; i < 256; i++) {
                const wx = k.x * 16 + (i & 15), wz = k.z * 16 + (i >> 4), x = wx - origin[0], z = wz - origin[2], was = kept.tops[i];
                if (x < 0 || x >= s.w || z < 0 || z >= s.l || was >= origin[1] + s.h) continue;
                // Down from the top of the building: the first block of it, or of the world where the building leaves the world alone.
                let y = Math.min(max, origin[1] + s.h - 1), id = 0, data = 0;
                for (; y >= 0; y--) {
                  const o = y < origin[1] ? -1 : ((y - origin[1]) * s.l + z) * s.w + x;
                  id = o >= 0 && known(s.blocks[o]) ? s.blocks[o] : 0;
                  data = id && s.data ? s.data[o] : 0;
                  if (!id && y <= was && !(o >= 0 && (air || s.mask?.[o]))) ({ id, data } = y === was ? { id: kept.ids[i], data: kept.datas[i] } : blockIn(raw, wx, y, wz));
                  if (id) break;
                }
                out.tops[i] = y; out.ids[i] = id;
                out.datas[i] = id === 175 && data & 8 && y > origin[1] && s.blocks[((y - 1 - origin[1]) * s.l + z) * s.w + x] === 175 ? 8 | (s.data[((y - 1 - origin[1]) * s.l + z) * s.w + x] & 7) : id ? data : 0;
              }
              yield out;
            }
          },
          copy(d, a, b) {
            const out = lid(world.copy(dim, a, b, field, extra), Math.min(a[1], b[1]));
            if (!paste) return out;
            const { origin, s, air } = paste, from = a.map((v, i) => Math.min(v, b[i]));
            const shift = (t, i) => t.v['xyz'[i]].v + origin[i] - from[i];
            out.tiles.unshift(...out.tiles.splice(0).filter(t => !(s.tiles || []).some(p => [0, 1, 2].every(i => shift(p, i) === t.v['xyz'[i]].v))));
            for (const t of s.tiles || []) {
              const c = structuredClone(t);
              [0, 1, 2].forEach(i => { c.v['xyz'[i]] = PSE.nbt.I(shift(t, i)); });
              if (c.v.y.v + from[1] <= max) out.tiles.push(c);
            }
            for (let y = 0; y < s.h; y++) for (let z = 0; z < s.l; z++) for (let x = 0; x < s.w; x++) {
              const p = [origin[0] + x - from[0], origin[1] + y - from[1], origin[2] + z - from[2]];
              if (p[0] < 0 || p[1] < 0 || p[2] < 0 || p[0] >= out.w || p[1] >= out.h || p[2] >= out.l) continue;
              if (origin[1] + y < 0 || origin[1] + y > max || !here(origin[0] + x, origin[2] + z)) continue;
              const o = (y * s.l + z) * s.w + x, id = known(s.blocks[o]) ? s.blocks[o] : 0, q = (p[1] * out.l + p[2]) * out.w + p[0];
              if (!id && !air && !s.mask?.[o]) continue;
              out.blocks[q] = id; out.data[q] = id ? s.data[o] : 0;
              const wet = id && s.wet?.[o] ? 1 : 0;
              if (wet) out.wet ||= new Uint8Array(out.blocks.length);
              if (out.wet) out.wet[q] = wet;
            }
            return out;
          },
        };
      },
      // The box of chunks that have edits in them, for each dimension.
      changed() {
        const out = new Map();
        for (const k of chunks.values()) {
          if (k.raw === k.original) continue;
          const b = out.get(k.dim) || out.set(k.dim, { dim: k.dim, lo: [Infinity, Infinity], hi: [-Infinity, -Infinity] }).get(k.dim);
          [k.x, k.z].forEach((v, i) => { b.lo[i] = Math.min(b.lo[i], v * 16); b.hi[i] = Math.max(b.hi[i], v * 16 + 15); });
        }
        return [...out.values()];
      },
      // What pasting would do, without doing it.
      planPaste(dim, origin, s, { air = false, reach = 0 } = {}) {
        let placed = 0, outside = 0, o = 0;
        const { w, h, l, blocks, data } = s, found = new Uint32Array(2048), replaced = {}, fresh = new Set(), spots = columnsOf(this, dim, origin, s, reach);
        const now = this.copy(dim, origin, [origin[0] + w - 1, origin[1] + h - 1, origin[2] + l - 1]);
        for (let y = 0; y < h; y++) {
          const high = origin[1] + y < 0 || origin[1] + y > 255;
          for (let c = 0; c < w * l; c++, o++) {
            const id = known(blocks[o]) ? blocks[o] : 0;
            if (!id && !air) continue;
            if (high || !spots[c]) { outside++; continue; }
            if (spots[c] === 2) { spots[c] = 3; fresh.add(((origin[0] + c % w) >> 4) + ',' + ((origin[2] + Math.floor(c / w)) >> 4)); }
            if (id) placed++;
            const was = now.blocks[o];
            if (was && (was !== id || now.data[o] !== data[o])) found[was]++;
          }
        }
        found.forEach((n, id) => { if (n) replaced[id] = n; });
        return { placed, outside, replaced, newChunks: fresh.size };
      },
      // With "reach", the chunks the building needs that the save does not have are made first, from the ground of the world.
      paste(...job) { return atOnce(this.pasting(...job)); },
      *pasting(dim, origin, s, { air = false, reach = 0 } = {}) {
        if (!fits(this, dim, origin, s, air, reach)) return false;
        const made = [];
        try {
          return yield* this.place(dim, origin, s, air, made);
        } catch (e) { drop(new Set(made)); throw e; }
      },
      *place(dim, origin, s, air, made) {
        const per = new Map(), { w, h, l, blocks, data } = s, [ox, oy, oz] = origin, ends = [ox + w - 1, Math.min(255, oy + h - 1), oz + l - 1];
        const index = (x, y, z) => ((y - oy) * l + z - oz) * w + x - ox;
        // Whether the building writes to a place, so that what stood there with contents goes.
        const written = (x, y, z) => x >= ox && y >= oy && z >= oz && x <= ends[0] && y <= ends[1] && z <= ends[2] && (air || known(blocks[index(x, y, z)]));
        yield* eachChunk(origin, ends, (cx, cz, grids) => {
          let k = chunks.get(`${dim}:${cx}:${cz}`), changed = null;
          grids((key, x0, x1, y0, y1, z0, z1) => {
            let g = null;
            for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0, o = index(x, y, z); x <= x1; x++, o++) {
              const id = known(blocks[o]) ? blocks[o] : 0;
              if (!id && !air) continue;
              if (!g) {
                if (!k) made.push(k = this.make(cx, cz));
                if (!changed) per.set(k, changed = new Map());
                changed.set(key, g = gridFrom(k.raw, key));
              }
              const i = (x & 3) * 16 + (z & 3) * 4 + (y & 3);
              // A block that stood in water where it came from stands in water here.
              const wet = id && s.wet?.[o];
              g.blocks[i] = id ? ((wet ? id | 0x800 : id) << 4) | data[o] : 0;
              if (wet) (g.liquid ||= new Uint16Array(64))[i] = 8 << 4; else if (g.liquid) g.liquid[i] = 0;
            }
          });
        });
        if (!per.size) { drop(new Set(made)); return false; }
        const incoming = new Map();
        for (const t of s.tiles) {
          const p = [origin[0] + t.v.x.v, origin[1] + t.v.y.v, origin[2] + t.v.z.v];
          if (!written(...p)) continue;
          const c = structuredClone(t), k = at(dim, p[0], p[2]);
          ['x', 'y', 'z'].forEach((n, i) => { c.v[n] = PSE.nbt.I(p[i]); });
          // Files from before this went along have the old place in them. A generator then drops on top of itself.
          const from = c.v.SpawnData?.v?.Pos?.v;
          if (from?.every((n, i) => { const d = n.v - [t.v.x.v, t.v.y.v, t.v.z.v][i]; return i === 1 ? d >= -9 && d <= 17 : Math.abs(d) <= 9; })) PSE.nbt.spotMoved(c.v, origin);
          else if (from && c.v.SpawnData.v.NoAI?.v) delete c.v.SpawnData.v.Pos;
          if (!incoming.has(k)) incoming.set(k, []);
          incoming.get(k).push(c);
        }
        // Every chunk is rebuilt before any is replaced, so a failure leaves the world as it was.
        const all = [];
        for (const [k, changed] of per) {
          const add = incoming.get(k) || [], built = rebuild(k.raw, changed);
          if (add.length && !extras(built)) throw new Error('A chest or sign in this building cannot be saved at that spot');
          all.push([k, withExtras(built, list => {
            const keep = list.v.filter(t => !written(t.v.x.v, t.v.y.v, t.v.z.v));
            const touched = keep.length !== list.v.length || add.length;
            list.v = keep.concat(add);
            if (add.length) list.it = 10;
            return touched;
          })]);
          yield;
        }
        const next = yield* relighting(all, chunkOf);
        // A chunk made for this building is taken away again by the same undo.
        record(next.map(([k]) => [k, made.includes(k) ? null : k.raw]));
        for (const [k, raw] of next) { k.raw = raw; k.surface = null; }
        return true;
      },
      // Takes what is in one box away and puts the building s, copied from it, somewhere else. One undo step.
      move(...job) { return atOnce(this.moving(...job)); },
      *moving(fromDim, a, b, dim, origin, s, options) {
        if (!fits(this, dim, origin, s, options?.air, options?.reach)) return false;
        const depth = history.length;
        const back = () => { while (history.length > depth) this.undo(); undone.length = 0; };
        yield* this.filling(fromDim, a, b, 0, 0);
        try {
          if (!(yield* this.pasting(dim, origin, s, options))) { back(); return false; }
        } catch (e) { back(); throw e; }
        asOne(depth);
        return true;
      },
      // tall: 1 or 2 blocks. Both halves send to the same place. Making a tall one short takes its upper half away. One undo step.
      teleport(dim, pos, target, tall = 1) {
        const k = at(dim, pos[0], pos[2]), top = [pos[0], pos[1] + tall - 1, pos[2]], was = this.gate(dim, ...pos), depth = history.length;
        if (!k || !tilesIn(k.raw) || pos[1] < 0 || top[1] > 255 || !this.fill(dim, pos, top, 209, 0)) return false;
        if (was?.tall > tall) this.fill(dim, [pos[0], pos[1] + 1, pos[2]], [pos[0], pos[1] + 1, pos[2]], 0, 0);
        asOne(depth);
        const N = PSE.nbt, int = N.I;
        k.raw = withExtras(k.raw, list => {
          list.it = 10;
          for (let y = pos[1]; y <= top[1]; y++) list.v.push(N.C({ id: N.Str('minecraft:end_gateway'), x: int(pos[0]), y: int(y), z: int(pos[2]), Age: { t: 4, v: 1000n },
            ExactTeleport: N.B(1), ExitPortal: N.C({ X: int(target[0]), Y: int(target[1]), Z: int(target[2]) }) }));
          return true;
        });
        return true;
      },
      // A mob spawner block with the given spawner fields (SpawnData, delays and so on) stored beside it.
      spawner(dim, pos, fields) {
        const k = at(dim, pos[0], pos[2]);
        if (!k || !tilesIn(k.raw) || pos[1] < 0 || pos[1] > 255 || !this.fill(dim, pos, pos, 52, 0)) return false;
        const N = PSE.nbt, int = N.I;
        k.raw = withExtras(k.raw, list => {
          list.it = 10;
          // A spawner already standing there is replaced, so changing its settings leaves one tile.
          list.v = list.v.filter(t => ![t.v.x?.v, t.v.y?.v, t.v.z?.v].every((n, i) => n === pos[i]));
          list.v.push(N.C({ id: N.Str('minecraft:mob_spawner'), x: int(pos[0]), y: int(pos[1]), z: int(pos[2]), ...fields }));
          return true;
        });
        return true;
      },
      // Any block that carries a tile entity (a hopper, a chest): the block, and its tile with the given id and fields.
      tileBlock(dim, pos, id, data, tileId, fields) {
        const k = at(dim, pos[0], pos[2]);
        if (!k || !tilesIn(k.raw) || pos[1] < 0 || pos[1] > 255 || !this.fill(dim, pos, pos, id, data)) return false;
        const N = PSE.nbt, int = N.I;
        k.raw = withExtras(k.raw, list => {
          list.it = 10;
          list.v = list.v.filter(t => ![t.v.x?.v, t.v.y?.v, t.v.z?.v].every((n, i) => n === pos[i]));
          list.v.push(N.C({ id: N.Str(tileId), x: int(pos[0]), y: int(pos[1]), z: int(pos[2]), ...fields }));
          return true;
        });
        return true;
      },
      spawnerAt(dim, x, y, z) {
        const k = at(dim, x, z), t = k && tilesIn(k.raw)?.find(t => t.v.id?.v === 'minecraft:mob_spawner' && t.v.x.v === x && t.v.y.v === y && t.v.z.v === z);
        return t ? t.v : null;
      },
      // Every mob spawner block in a dimension, with the spawner's own fields.
      spawners(dim) {
        const out = [];
        for (const k of chunks.values()) {
          if (k.dim !== dim) continue;
          // Read again only for the chunks that changed.
          if (k.spawnersOf !== k.raw) { k.spawnersOf = k.raw; k.spawners = (tilesIn(k.raw) || []).filter(t => t.v.id?.v === 'minecraft:mob_spawner').map(t => ({ pos: [t.v.x.v, t.v.y.v, t.v.z.v], tile: t.v })); }
          out.push(...k.spawners);
        }
        return out;
      },
      destination(dim, x, y, z) {
        const k = at(dim, x, z), t = k && tilesIn(k.raw)?.find(t => t.v.id?.v === 'minecraft:end_gateway' && t.v.x.v === x && t.v.y.v === y && t.v.z.v === z);
        const e = t?.v.ExitPortal?.v;
        return e ? [e.X.v, e.Y.v, e.Z.v] : null;
      },
      // The whole teleport block that x, y, z is a part of: { pos: its lowest block, tall: 1 or 2, to }, or null. Two on top of each other that send to the same place are one.
      gate(dim, x, y, z) {
        const to = this.destination(dim, x, y, z);
        if (!to) return null;
        const same = n => this.destination(dim, x, n, z)?.every((v, i) => v === to[i]);
        let low = y;
        while (same(low - 1)) low--;
        low = y - (y - low) % 2;
        return { pos: [x, low, z], tall: same(low + 1) ? 2 : 1, to };
      },
      gateways(dim) {
        const out = [];
        for (const k of chunks.values()) {
          if (k.dim !== dim) continue;
          if (k.gatesOf !== k.raw) {
            k.gatesOf = k.raw;
            k.gates = (tilesIn(k.raw) || []).filter(t => t.v.id?.v === 'minecraft:end_gateway' && t.v.ExitPortal)
              .map(t => ({ pos: [t.v.x.v, t.v.y.v, t.v.z.v], to: ['X', 'Y', 'Z'].map(n => t.v.ExitPortal.v[n].v) }));
          }
          out.push(...k.gates);
        }
        return out;
      },
      // Puts a teleport block somewhere else, as tall as it was and still sending to the same place. One undo step.
      moveTeleport(dim, from, to) {
        const g = this.gate(dim, ...from);
        if (!g) return false;
        // One that sends to itself was not told where yet, and stays that way.
        const dest = g.to.every((n, i) => n === g.pos[i]) ? to : g.to;
        return this.rehome(dim, g.pos, g.tall, to, () => this.teleport(dim, to, dest, g.tall));
      },
      // Puts a spawner somewhere else, with these fields. One undo step.
      moveSpawner(dim, from, to, fields) {
        return !!this.spawnerAt(dim, ...from) && this.rehome(dim, from, 1, to, () => this.spawner(dim, to, fields));
      },
      // Takes a block of this height away and lets put() build it at "to", when there is room for it. If it does not work, nothing changes.
      rehome(dim, from, tall, to, put) {
        if (to[1] < 0 || to[1] + tall > 256) return false;
        for (let y = to[1]; y < to[1] + tall; y++) if (this.get(dim, to[0], y, to[2]).id && !(to[0] === from[0] && to[2] === from[2] && y >= from[1] && y < from[1] + tall)) return false;
        const depth = history.length, back = () => { while (history.length > depth) this.undo(); undone.length = 0; };
        this.fill(dim, from, [from[0], from[1] + tall - 1, from[2]], 0, 0);
        try { if (!put()) { back(); return false; } } catch (e) { back(); throw e; }
        asOne(depth);
        return true;
      },
      containers(dim) {
        const out = [];
        for (const k of chunks.values()) {
          if (k.dim !== dim) continue;
          if (k.tilesOf !== k.raw) {
            k.tilesOf = k.raw;
            k.tiles = (tilesIn(k.raw) || []).filter(t => t.v.Items).map(t => ({ id: t.v.id?.v || '', x: t.v.x.v, y: t.v.y.v, z: t.v.z.v, items: t.v.Items.v }));
          }
          out.push(...k.tiles);
        }
        return out;
      },
      setContainer(dim, pos, items) {
        const k = at(dim, pos[0], pos[2]);
        if (!k) return false;
        const raw = withExtras(k.raw, list => {
          const t = list.v.find(t => t.v.Items && t.v.x.v === pos[0] && t.v.y.v === pos[1] && t.v.z.v === pos[2]);
          if (!t) return false;
          t.v.Items = PSE.nbt.List(items.length ? 10 : 0, items);
          return true;
        });
        if (raw === k.raw) return false;
        record([[k, k.raw]]);
        k.raw = raw;
        return true;
      },
      // The closest empty block beside a position, with something solid under it.
      spotNear(dim, p) {
        const [px, py, pz] = p.map(Math.floor);
        for (let r = 1; r <= 4; r++) for (const dy of [0, -1, -2, 1, 2, -3, 3]) for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
          const q = [px + dx, py + dy, pz + dz];
          if (q[1] < 1 || q[1] > 255 || !at(dim, q[0], q[2])) continue;
          if (!this.get(dim, ...q).id && this.get(dim, q[0], q[1] - 1, q[2]).id) return q;
        }
        return null;
      },
      addChest(dim, pos, items = []) {
        const k = at(dim, pos[0], pos[2]);
        if (!k || pos[1] < 0 || pos[1] > 255 || !tilesIn(k.raw)) return false;
        if (this.containers(dim).some(c => c.x === pos[0] && c.y === pos[1] && c.z === pos[2])) return false;
        if (!this.fill(dim, pos, pos, 54, 2)) return false;
        const N = PSE.nbt;
        k.raw = withExtras(k.raw, list => {
          list.it = 10;
          list.v.push(N.C({ id: N.Str('minecraft:chest'), x: N.I(pos[0]), y: N.I(pos[1]), z: N.I(pos[2]), Lock: N.Str(''), Items: N.List(items.length ? 10 : 0, items) }));
          return true;
        });
        return true;
      },
      undo() {
        const last = history.pop();
        if (!last) return false;
        undos++;
        undone.push({ step: last, now: last.map(([k]) => [k, k.raw]), at: performance.now() });
        const gone = new Set();
        for (const [k, raw] of last) { if (raw) { k.raw = raw; k.surface = null; } else gone.add(k); }
        if (gone.size) drop(gone);
        return true;
      },
      // Puts back what the last undo took away, until something new is changed.
      redo() {
        const last = undone.pop();
        if (!last) return false;
        undos++;
        // A chunk that was made and then undone comes back as well.
        const made = new Set(last.step.filter(([, raw]) => !raw).map(([k]) => k));
        for (const k of made) { k.region.chunks.push(k); chunks.set(`0:${k.x}:${k.z}`, k); }
        for (const [k, raw] of last.now) if (k.raw !== raw) { k.raw = raw; k.surface = null; }
        last.step.at = Date.now(); history.push(last.step);
        return true;
      },
      redos: () => undone.length,
      // fn is called at every new edit. A new edit of the one half leaves nothing to redo in the other.
      onEdit(fn) { fresh = fn; },
      noRedo() { undone.length = 0; },
      lastUndo: () => undone.at(-1)?.at || 0,
      edits: () => history.length + (opts.replace ? 1 : 0),
      lastEdit: () => (history.length ? history.at(-1).at || 1 : 0),
      names: () => regions.map(r => r.name),
      // How many chunks could not be read.
      unread: () => unread,
      // Every chunk as the PS4 keeps it, for writing the world out in another form.
      rawChunks: () => [...chunks.values()].filter(k => k.raw).map(k => ({ dim: k.dim, x: k.x, z: k.z, raw: placed(k.raw, k.x, k.z), time: k.time || 0 })),
      // The changed chunks and the undo steps, to carry on after a refresh. A chunk as it was opened is stored as null.
      dump() {
        // In a step, 0 stands for "was not there" and null for "as it was opened".
        const id = k => `${k.dim}:${k.x}:${k.z}`, keep = (k, raw) => (!raw ? 0 : raw === asOpened(k) ? null : raw);
        const made = [...chunks.values()].filter(k => k.base);
        return {
          added: made.map(k => [k.x, k.z]),
          base: made[0]?.base,
          now: [...chunks.values()].filter(k => k.raw !== (k.base || asOpened(k))).map(k => [id(k), k.raw]),
          times: history.map(step => step.at || 0),
          history: history.map(step => step.map(([k, raw]) => [id(k), keep(k, raw)])),
        };
      },
      restore(saved) {
        const get = key => { const k = chunks.get(key); if (!k) throw new Error('This work belongs to another world'); return k; };
        if (saved.added?.length) {
          const ground = surface(saved.base, 0, 0), time = Math.floor(Date.now() / 1000);
          for (const [x, z] of saved.added) if (!chunks.has(`0:${x}:${z}`)) add(x, z, saved.base, null, ground, time);
        }
        for (const [key, raw] of saved.now) { const k = get(key); k.raw = raw; k.surface = null; }
        history.splice(0, history.length, ...saved.history.map(step => step.map(([key, raw]) => [get(key), raw === 0 ? null : raw || asOpened(get(key))])));
        history.forEach((step, k) => { step.at = saved.times?.[k] || 0; });
      },
      // Changes whenever the blocks might have, for anything that caches a picture of them.
      stamp: () => history.length + '.' + undos + '.' + runs,
      selfCheck() {
        let bad = 0;
        for (const k of chunks.values()) {
          const all = new Map();
          for (let s = 0; s < 16; s++) { const base = section(k.raw, s); if (base >= 0) for (let g = 0; g < 64; g++) all.set(s * 64 + g, readGrid(k.raw, base, g)); }
          const copy = rebuild(k.raw, new Map()), re = rebuild(k.raw, all);
          for (const [key, g] of all) for (const c of [copy, re]) {
            const h = readGrid(c, section(c, key >> 6), key & 63);
            if (h.blocks.some((v, i) => v !== g.blocks[i]) || (g.liquid || []).some((v, i) => v !== (h.liquid ? h.liquid[i] : 0))) { bad++; break; }
          }
        }
        return { bad, chunks: chunks.size };
      },
      async export() {
        const out = [];
        for (const r of regions) {
          if (!r.forced && !r.chunks.some(k => k.raw !== k.original)) continue;
          const parts = [];
          let sector = 2;
          const table = r.bytes.slice(0, 8192), d = new DataView(table.buffer);
          // A place whose chunk lay past the end of a cut off file would point into another chunk now.
          const held = new Set(r.chunks.map(k => k.e));
          for (let e = 0; e < 1024; e++) if (!held.has(e)) { d.setUint32(e * 4, 0, true); d.setUint32(4096 + e * 4, 0, true); }
          for (const k of r.chunks) {
            let stored = k.stored;
            // The file is written anyway, so an emoji the old way on a sign or in a chest is put right too.
            // One that could not be read has nothing to look at and goes out as it came.
            const raw = k.raw && mended(k.raw);
            // A generated chunk that has not been edited since was compressed when it was made.
            if (raw !== k.raw || (k.raw !== k.original && !(k.stored && k.raw === k.base))) stored = await sectorsFor(placed(raw, k.x, k.z));
            if (k.base) d.setUint32(4096 + k.e * 4, k.time, true);
            const n = Math.ceil(stored.length / 4096);
            if (n > 255) throw new Error('One chunk got too big to save. Undo the last fill.');
            d.setUint32(k.e * 4, ((sector << 8) | n) >>> 0, true);
            parts.push([sector, stored]); sector += n;
          }
          const bytes = new Uint8Array(sector * 4096);
          bytes.set(table);
          for (const [s, x] of parts) bytes.set(x, s * 4096);
          out.push({ name: r.name, bytes: pack(bytes) });
        }
        return out;
      },
      // How big the block files of the whole save are with these exported ones in it, the way a save counts: in blocks of 32 KB.
      // Every file of the half as it will be: the changed ones, and the others exactly as they came.
      files(exported) {
        const all = new Map(regions.filter(r => r.from).map(r => [r.name, r.from]));
        for (const f of exported) all.set(f.name, f.bytes);
        return [...all].map(([name, bytes]) => ({ name, bytes }));
      },
      size(exported) {
        const all = new Map(regions.filter(r => r.size).map(r => [r.name, r.size]));
        for (const f of exported) all.set(f.name, f.bytes.length);
        return [...all.values()].reduce((n, v) => n + Math.ceil(v / 32768) * 32768, 0);
      },
    };
  }
  PSE.terrain = { open, relit, dimOf, pack, unpack };
})();
