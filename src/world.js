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
  PSE.world = {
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
    mapColors: bytes => colorTag(N.read(bytes).tag.v).v,
    setMapPixels: (bytes, rgba) => PSE.players.patch(bytes, v => {
      const c = colorTag(v).v, d = (v.data || { v }).v;
      // The game draws terrain onto any map whose area a player walks through.
      lock(d, true);
      for (let p = 0; p < c.length; p++)
        c[p] = rgba[p * 4 + 3] < 128 ? 0 : nearest(rgba[p * 4], rgba[p * 4 + 1], rgba[p * 4 + 2]);
    }),
    mapLocked(bytes) {
      const v = N.read(bytes).tag.v, d = (v.data || { v }).v;
      return !!d.locked?.v || d.xCenter?.v === FAR;
    },
    setMapLock: (bytes, on) => PSE.players.patch(bytes, v => lock((v.data || { v }).v, on)),
    mapToRgba(bytes) {
      const c = this.mapColors(bytes), out = new Uint8ClampedArray(c.length * 4), by = new Map(palette.map(x => [x.i, x.rgb]));
      c.forEach((v, p) => { const rgb = by.get(v); if (rgb) out.set([...rgb, 255], p * 4); });
      return out;
    },
  };
})();
