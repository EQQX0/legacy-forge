(() => {
  const PSE = (globalThis.PSE ||= {}), N = PSE.nbt;
  const root = tag => tag.v.Data || tag;
  const base = [0x000000,0x7fb238,0xf7e9a3,0xc7c7c7,0xff0000,0xa0a0ff,0xa7a7a7,0x007c00,0xffffff,0xa4a8b8,0x976d4d,0x707070,0x4040ff,0x8f7748,0xfffcf5,0xd87f33,0xb24cd8,0x6699d8,0xe5e533,0x7fcc19,0xf27fa5,0x4c4c4c,0x999999,0x4c7f99,0x7f3fb2,0x334cb2,0x664c33,0x667f33,0x993333,0x191919,0xfaee4d,0x5cdbd5,0x4a80ff,0x00d93a,0x815631,0x700200];
  const shades = [180, 220, 255, 135], palette = [];
  for (let b = 1; b < base.length; b++)
    for (let s = 0; s < 4; s++)
      palette.push({ i: b * 4 + s, rgb: [16, 8, 0].map(k => Math.floor(((base[b] >> k) & 255) * shades[s] / 255)) });
  // A map repaints for players inside its area, so a locked map also has its area moved far away. The old area is kept for unlocking.
  const FAR = 20000000;
  function lock(d, on) {
    if (on) {
      if (d.xCenter && d.xCenter.v !== FAR) { d.LFxCenter = N.I(d.xCenter.v); d.LFzCenter = N.I(d.zCenter.v); }
      d.xCenter = N.I(FAR); d.zCenter = N.I(FAR);
    } else {
      d.xCenter = N.I(d.LFxCenter?.v ?? 0); d.zCenter = N.I(d.LFzCenter?.v ?? 0);
      delete d.LFxCenter; delete d.LFzCenter;
    }
    d.locked = N.B(on ? 1 : 0);
  }
  const colorTag = v => (v.data || { v }).v.colors;
  function nearest(r, g, b) {
    let best = 0, bd = Infinity;
    for (const c of palette) {
      const d = 2 * (c.rgb[0] - r) ** 2 + 4 * (c.rgb[1] - g) ** 2 + 3 * (c.rgb[2] - b) ** 2;
      if (d < bd) { bd = d; best = c.i; }
    }
    return best;
  }
  // The game keeps one bit per taken map number, right after each player's own list of maps.
  const TABLE = 'data/largeMapDataMappings.dat';
  function takenAt(b) {
    const d = new DataView(b.buffer, b.byteOffset, b.byteLength);
    let p = 4;
    for (let n = d.getUint32(0); n > 0 && p + 32 <= b.length; n--) p += 32 + 16 * d.getUint32(p + 28);
    return p;
  }
  // A list with just these map numbers taken, and no player's own yet. It is as long as the ones the game writes.
  function mapTable(ids) {
    const t = new Uint8Array(4 + 65584);
    for (const id of ids) t[4 + (id >> 3)] |= 1 << (id & 7);
    return t;
  }
  function newMap(a) {
    const maps = a.names().map(n => /^data\/map_(\d+)\.dat$/.exec(n)).filter(Boolean);
    if (!maps.length) throw new Error('Make one map in the game first. The site copies it to make more.');
    const t = a.has(TABLE) && a.get(TABLE), at = t ? takenAt(t) : 0;
    const taken = i => (t[at + (i >> 3)] >> (i & 7)) & 1;
    if (!t || at >= t.length || !maps.every(m => at + (m[1] >> 3) < t.length && taken(+m[1])))
      throw new Error('This save keeps its map list in a way I do not know, so I will not add a map to it.');
    let id = 0;
    while (taken(id) || a.has(`data/map_${id}.dat`)) id++;
    if (at + (id >> 3) >= t.length || id > 32767) throw new Error('This save has no free map numbers left.');
    const blank = PSE.players.patch(a.get(maps[0][0]), v => {
      const d = (v.data || { v }).v;
      d.colors.v.fill(0);
      lock(d, true);
      delete d.LFxCenter; delete d.LFzCenter;
    });
    a.add(`data/map_${id}.dat`, blank, maps[0][0]);
    t[at + (id >> 3)] |= 1 << (id & 7);
    a.set(TABLE, t);
    return id;
  }
  // The console's four world sizes. id is the number the load menu's picture uses, chunks is the width, nether how many overworld chunks make one in the Nether.
  const sizes = [[1, 'Classic', 54, 3], [2, 'Small', 64, 3], [3, 'Medium', 192, 6], [4, 'Large', 320, 8]].map(([id, name, chunks, nether]) => ({ id, name, chunks, nether }));
  PSE.world = {
    newMap, mapTable, MAP_TABLE: TABLE,
    mapRgb: i => palette[i - 4].rgb,
    sizes,
    // The first and last block of a world, the same for X and Z. The End has no size in the save, nor has an older save.
    span(L, dim) {
      if (dim === 1 || !L.XZSize) return [-2560, 2560];
      const chunks = dim === -1 ? Math.floor(L.XZSize / (L.HellScale || 3)) : L.XZSize, lo = -Math.floor(chunks / 2) * 16;
      return [lo, lo + chunks * 16 - 1];
    },
    // DayTime counts every tick since day one, so only the part inside the current day changes.
    atTimeOfDay: (dayTime, tick) => String(BigInt(dayTime || 0) / 24000n * 24000n + BigInt(tick)),
    readLevel(bytes) {
      const out = {};
      for (const [k, t] of Object.entries(root(N.read(bytes).tag).v))
        if ([1, 2, 3, 4, 5, 6, 8].includes(t.t)) out[k] = t.t === 4 ? String(t.v) : t.v;
      return out;
    },
    setLevel: (bytes, patch) => PSE.players.patch(bytes, top => {
      const v = root({ v: top }).v;
      const make = { 1: N.B, 2: N.S, 3: N.I, 4: N.L, 5: N.F, 6: N.D, 8: N.Str };
      for (const [k, x] of Object.entries(patch)) v[k] = make[v[k] ? v[k].t : 3](x);
    }),
    // Only ever bigger: a smaller world would cut off what is already built.
    grow(bytes, id) {
      const size = sizes.find(s => s.id === id), now = PSE.world.readLevel(bytes).XZSize;
      if (!size || !(size.chunks > now)) throw new Error('A world can only be made bigger');
      return PSE.world.setLevel(bytes, { XZSize: size.chunks, HellScale: size.nether, LFWorldSize: id });
    },
    mapColors: bytes => colorTag(N.read(bytes).tag.v).v,
    setMapPixels: (bytes, rgba) => PSE.players.patch(bytes, v => {
      const c = colorTag(v).v, d = (v.data || { v }).v;
      // The game draws terrain onto any map whose area a player walks through.
      lock(d, true);
      for (let p = 0; p < c.length; p++)
        c[p] = rgba[p * 4 + 3] < 128 ? 0 : nearest(rgba[p * 4], rgba[p * 4 + 1], rgba[p * 4 + 2]);
    }),
    // A blank map, locked so the game does not draw the land back onto it.
    emptyMap: bytes => PSE.players.patch(bytes, v => {
      colorTag(v).v.fill(0);
      lock((v.data || { v }).v, true);
    }),
    mapLocked(bytes) {
      const v = N.read(bytes).tag.v, d = (v.data || { v }).v;
      return !!d.locked?.v || d.xCenter?.v === FAR;
    },
    // Whether two copies of a map are the same to the game: an unlocked map may or may not spell out locked=0.
    sameMap(a, b) {
      const plain = x => {
        const r = N.read(x), d = (r.tag.v.data || r.tag).v;
        if (!d.locked?.v) delete d.locked;
        return N.write(r.name, r.tag);
      };
      const p = plain(a), q = plain(b);
      return p.length === q.length && p.every((x, i) => x === q[i]);
    },
    setMapLock: (bytes, on) => PSE.players.patch(bytes, v => lock((v.data || { v }).v, on)),
    mapToRgba(bytes) {
      const c = this.mapColors(bytes), out = new Uint8ClampedArray(c.length * 4), by = new Map(palette.map(x => [x.i, x.rgb]));
      c.forEach((v, p) => { const rgb = by.get(v); if (rgb) out.set([...rgb, 255], p * 4); });
      return out;
    },
  };
})();
