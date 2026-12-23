// The flat map seen from above: its colours for each block, and the block textures when it is close up.
(() => {
  const PSE = (globalThis.PSE ||= {});
  const R = 2; // biome colours are softened over 5 by 5 columns, as the game does
  const NONE = 255, GREEN = [34, 197, 94];
  const wet = id => id === 8 || id === 9;
  // A block that hides what is under it. Water does not, and neither do plants, glass, rails and the like.
  const hides = id => !wet(id) && PSE.mesh.mass[id] === 1;
  const joining = new Map();
  const joins = id => { let j = joining.get(id); if (j === undefined) joining.set(id, j = /fence|pane|bars|stairs|wall|wire|gate/i.test(PSE.blockInfo.name(id))); return j; };

  let atlas = null, version = 0;
  const sprites = new Map();
  // The pixels of the texture strip the 3D view uses, 16 wide. Without them the map is plain colours.
  function textures(pixels) { atlas = pixels; sprites.clear(); reaching.clear(); version++; }

  // A block as it looks from above: 16 by 16 pixels, their average colour and how much of the square they cover.
  // It is cut from the same faces the 3D view draws, so a log or a stair is turned the way it lies there.
  // ring is what stands north, east, south and west of it, as id * 16 + data.
  // The square a picture covers, in pixels: one block, or for a dragon head three by three with the head's own in the middle.
  const ONE = { size: 16, off: 0 }, NINE = { size: 48, off: 16 }, reaching = new Map();
  function wide(data, head) {
    const name = data + '/' + head.rot;
    if (!reaching.has(name)) {
      const px = new Uint8ClampedArray(48 * 48 * 4);
      if (atlas) draw(px, 144, data, null, PSE.blockTextures, head, NINE);
      reaching.set(name, px);
    }
    return reaching.get(name);
  }
  // head: { type, rot } of a head, which its number does not say.
  function sprite(key, ring, head) {
    const id = key >> 4, data = key & 15, name = head ? `${key}h${head.type}/${head.rot}` : ring && joins(id) ? key + ':' + ring : key;
    let s = sprites.get(name);
    if (s) return s;
    const px = new Uint8ClampedArray(1024), tex = PSE.blockTextures;
    if (atlas && tex) draw(px, id, data, !head && name !== key && ring, tex, head);
    let r = 0, g = 0, b = 0, a = 0;
    for (let i = 0; i < 1024; i += 4) { const k = px[i + 3]; r += px[i] * k; g += px[i + 1] * k; b += px[i + 2] * k; a += k; }
    let rgb, cover;
    if (a) { rgb = [r / a, g / a, b / a]; cover = a / (255 * 256); }
    else { rgb = PSE.blockColor(id, data); cover = hides(id) || wet(id) ? 1 : .35; }
    // Gaps in a block that hides the ground, as in leaves, are shade inside it.
    const gap = hides(id) ? .65 : 0;
    for (let i = 0; i < 1024; i += 4) {
      if (!a) { px.set(rgb, i); px[i + 3] = cover * 255; continue; }
      if (!gap || px[i + 3] === 255) continue;
      const k = px[i + 3] / 255;
      for (let c = 0; c < 3; c++) px[i + c] = px[i + c] * k + rgb[c] * gap * (1 - k);
      px[i + 3] = 255;
    }
    if (gap && a) {
      r = g = b = 0;
      for (let i = 0; i < 1024; i += 4) { r += px[i]; g += px[i + 1]; b += px[i + 2]; }
      rgb = [r / 256, g / 256, b / 256]; cover = 1;
    }
    sprites.set(name, s = { px, rgb, cover });
    return s;
  }
  function draw(px, id, data, ring, tex, head, area = ONE) {
    const blocks = new Uint16Array(9), datas = new Uint8Array(9);
    blocks[4] = id; datas[4] = data;
    if (ring) [1, 5, 7, 3].forEach((o, i) => { blocks[o] = ring[i] >> 4; datas[o] = ring[i] & 15; });
    const tiles = head ? [{ v: { id: { v: 'Skull' }, x: { v: 1 }, y: { v: 0 }, z: { v: 1 }, SkullType: { v: head.type }, Rot: { v: head.rot } } }] : [];
    const mesh = PSE.mesh.build({ w: 3, h: 1, l: 3, blocks, data: datas, tiles }, { origin: [-1, 0, -1], tex, color: PSE.blockColor, join: false });
    const view = new DataView(mesh.bytes.buffer), u8 = mesh.bytes, quads = [];
    let cross = null;
    for (let q = 0; q + 6 <= mesh.count; q += 6) {
      // The higher bits of the face byte mark tint and water.
      const at = q * 16, face = u8[at + 11] & 7;
      if (face === 6) cross = at;
      if (face === 0) quads.push({ at, y: view.getInt16(at + 2, true) });
    }
    // Flowers and the like are two upright pictures, which show nothing from above: their picture is laid flat.
    if (!quads.length && cross != null) return paste(px, view.getUint16(cross + 6, true), [1, 0, 0, 0, 1, 0], [0, 16, 0, 16], u8.subarray(cross + 12, cross + 15));
    for (const { at } of quads.sort((a, b) => a.y - b.y)) {
      const tile = view.getUint16(at + 6, true);
      if (tile >= tex.count) continue;
      const p = [0, 1, 2, 3, 4, 5].map(k => ({ x: view.getInt16(at + k * 16, true), z: view.getInt16(at + k * 16 + 4, true), u: u8[at + k * 16 + 8], v: u8[at + k * 16 + 9] }));
      const [a, b, c] = p, det = (b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z);
      if (!det) continue;
      // Where on the picture each point of the square is.
      const map = key => {
        const gx = ((b[key] - a[key]) * (c.z - a.z) - (c[key] - a[key]) * (b.z - a.z)) / det, gz = ((b.x - a.x) * (c[key] - a[key]) - (c.x - a.x) * (b[key] - a[key])) / det;
        return [gx, gz, a[key] - gx * a.x - gz * a.z];
      };
      const us = p.map(q => q.u), vs = p.map(q => q.v);
      paste(px, tile, [...map('u'), ...map('v')], [Math.min(...us), Math.max(...us), Math.min(...vs), Math.max(...vs)], u8.subarray(at + 12, at + 15), u8[at + 11] & 16, area);
    }
  }
  // Water as the 3D view's shader colors it: one blue, lit by the picture, and the tint bytes compared with 64.
  const WATER = [63, 118, 228];
  function paste(px, tile, m, [u0, u1, v0, v1], tint, water, { size, off } = ONE) {
    for (let z = 0; z < size; z++) for (let x = 0; x < size; x++) {
      const X = x + .5 - off, Z = z + .5 - off, u = m[0] * X + m[1] * Z + m[2], v = m[3] * X + m[4] * Z + m[5];
      if (u < u0 || u > u1 || v < v0 || v > v1) continue;
      const from = ((tile * 16 + Math.min(15, Math.floor(v))) * 16 + Math.min(15, Math.floor(u))) * 4, o = (z * size + x) * 4, a = atlas[from + 3] / 255;
      if (!a) continue;
      for (let c = 0; c < 3; c++) px[o + c] = (water ? WATER[c] * (atlas[from + 2] / 255 / .855) * tint[c] / 64 : atlas[from + c] * tint[c] / 255) * a + px[o + c] * (1 - a);
      px[o + 3] = 255 * a + px[o + 3] * (1 - a);
    }
  }

  // Lays out chunks, as terrain's columns() gives them, side by side.
  function layout(chunks) {
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    const at = new Map();
    for (const c of chunks) { x0 = Math.min(x0, c.x); z0 = Math.min(z0, c.z); x1 = Math.max(x1, c.x); z1 = Math.max(z1, c.z); at.set(c.x + ',' + c.z, c); }
    const w = (x1 - x0 + 1) * 16, h = (z1 - z0 + 1) * 16;
    const tops = new Int16Array(w * h).fill(-1), height = new Int16Array(w * h).fill(-1), biomes = new Uint8Array(w * h).fill(NONE);
    for (const c of chunks) for (let i = 0; i < 256; i++) {
      const o = ((c.z - z0) * 16 + (i >> 4)) * w + (c.x - x0) * 16 + (i & 15);
      if (c.biomes) biomes[o] = c.biomes[i];
      const t = c.tops[i];
      if (t < 0) continue;
      tops[o] = t;
      // The height slopes are shaded by: of the ground or the water, not of a tuft of grass on it.
      height[o] = hides(c.ids[i]) ? t : c.water[i] >= 0 ? c.water[i] : c.at[i] >= 0 ? c.at[i] : t;
    }
    return { x: x0 * 16, z: z0 * 16, w, h, at, tops, height, biomes };
  }
  const mixes = new Map();
  // How a biome changes the colour of a block at column o, or null where it does not.
  function tint(m, o, key) {
    const B = PSE.biomes, kind = B?.kind(key >> 4, key & 15), here = m.biomes[o];
    if (!kind || here === NONE) return null;
    const { w, h, biomes } = m, x = o % w, z = (o - x) / w;
    const same = (dx, dz) => { const nx = x + dx, nz = z + dz; if (nx < 0 || nz < 0 || nx >= w || nz >= h) return true; const b = biomes[nz * w + nx]; return b === here || b === NONE; };
    // Most columns are well inside one biome, and there nothing needs adding up.
    if (same(-R, -R) && same(R, -R) && same(-R, R) && same(R, R) && same(0, -R) && same(0, R) && same(-R, 0) && same(R, 0)) return B.factor(kind, here);
    const sum = [0, 0, 0];
    let n = 0;
    for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
      const nx = x + dx, nz = z + dz;
      if (nx < 0 || nz < 0 || nx >= w || nz >= h || biomes[nz * w + nx] === NONE) continue;
      const f = B.factor(kind, biomes[nz * w + nx]);
      sum[0] += f[0]; sum[1] += f[1]; sum[2] += f[2]; n++;
    }
    const mix = sum.map(v => Math.round(v / n * 64) / 64), id = mix.join();
    return mixes.get(id) || (mixes.set(id, mix), mix);
  }
  const PLAIN = [1, 1, 1];
  // A block in a biome is worked out once and used for every column like it: there are millions of columns.
  const layers = new WeakMap();
  function layer(m, o, key, ring, head) {
    const s = sprite(key, ring, head), f = tint(m, o, key) || PLAIN;
    let by = layers.get(s);
    if (!by) layers.set(s, by = new Map());
    let l = by.get(f);
    if (!l) by.set(f, l = { s, f });
    return l;
  }
  const over = { s: null, f: PLAIN, a: 1, light: 1 }, out = { bed: null, water: null, top: null, k: 1, made: false };
  // What column i of chunk c, at o in the picture, is made of and how it is lit. From the bottom: the ground, water over it, and
  // something that hides neither, such as a plant.
  function look(m, c, i, o, ring) {
    const top = c.ids[i] * 16 + c.datas[i], solid = hides(c.ids[i]), water = solid ? -1 : c.water[i];
    out.bed = out.water = out.top = null; out.k = 1; out.made = c.made;
    if (solid) out.bed = layer(m, o, top);
    else {
      if (c.at[i] >= 0) out.bed = layer(m, o, c.beds[i]);
      if (!wet(c.ids[i])) out.top = layer(m, o, top, ring, c.heads?.get(i));
    }
    if (water >= 0) {
      const depth = c.at[i] >= 0 ? water - c.at[i] : 14;
      // Shallow water shows more of the ground and is lighter, deep water is darker.
      const l = layer(m, o, 9 * 16);
      over.s = l.s; over.f = l.f; over.a = out.bed ? Math.min(.93, .45 + depth * .06) : 1; over.light = 1.14 - Math.min(depth, 14) * .025;
      out.water = over;
    } else {
      // Ground higher than what is north and west of it catches the light, lower is in shade.
      const t = m.height[o], north = o >= m.w ? m.height[o - m.w] : -1, west = o % m.w ? m.height[o - 1] : -1;
      const rise = (north < 0 ? 0 : t - north) + (west < 0 ? 0 : t - west);
      out.k = 1 + Math.max(-3, Math.min(3, rise)) * .055;
    }
    return out;
  }
  // The colour of one column, or of the pixel of its block that starts at "at".
  const rgb = [0, 0, 0];
  function colour({ bed, water, top, k, made }, at) {
    let r = 0, g = 0, b = 0;
    // With nothing under it a layer is all there is, however little of the square it covers.
    const under = bed || water || top;
    r = under.s.rgb[0]; g = under.s.rgb[1]; b = under.s.rgb[2];
    for (let n = 0; n < 3; n++) {
      const l = n === 0 ? bed : n === 1 ? water : top;
      if (!l) continue;
      const { s, f } = l;
      let a, c, d, e;
      if (at < 0) { a = s.cover; c = s.rgb[0]; d = s.rgb[1]; e = s.rgb[2]; }
      else { a = s.px[at + 3] / 255; c = s.px[at]; d = s.px[at + 1]; e = s.px[at + 2]; }
      if (n === 1) a = l.a;
      r += (Math.min(255, c * f[0]) - r) * a; g += (Math.min(255, d * f[1]) - g) * a; b += (Math.min(255, e * f[2]) - b) * a;
      if (n === 1) { r *= l.light; g *= l.light; b *= l.light; }
    }
    r *= k; g *= k; b *= k;
    // Chunks this site generated are tinted green, so they are not mistaken for the save's own.
    if (made) { r = r * .25 + GREEN[0] * .75; g = g * .25 + GREEN[1] * .75; b = b * .25 + GREEN[2] * .75; }
    rgb[0] = r; rgb[1] = g; rgb[2] = b;
  }

  // One pixel for each block.
  function paint(chunks) {
    const m = layout(chunks), pixels = new Uint8ClampedArray(m.w * m.h * 4);
    for (const c of m.at.values()) for (let i = 0; i < 256; i++) {
      const o = ((c.z * 16 - m.z) + (i >> 4)) * m.w + c.x * 16 - m.x + (i & 15);
      if (m.tops[o] < 0) continue;
      colour(look(m, c, i, o), -1);
      pixels[o * 4] = rgb[0]; pixels[o * 4 + 1] = rgb[1]; pixels[o * 4 + 2] = rgb[2]; pixels[o * 4 + 3] = 255;
    }
    return { ...m, pixels };
  }
  // One chunk with its textures, 16 pixels to a block: 256 by 256. get(x, y, z) says what stands beside a block that joins its neighbours.
  function detail(m, cx, cz, get) {
    const c = m.at.get(cx + ',' + cz);
    if (!c) return null;
    const pixels = new Uint8ClampedArray(256 * 256 * 4);
    for (let i = 0; i < 256; i++) {
      const o = ((cz * 16 - m.z) + (i >> 4)) * m.w + cx * 16 - m.x + (i & 15);
      if (m.tops[o] < 0) continue;
      const x = cx * 16 + (i & 15), z = cz * 16 + (i >> 4), y = c.tops[i];
      const ring = get && joins(c.ids[i]) ? [[0, -1], [1, 0], [0, 1], [-1, 0]].map(([dx, dz]) => { const b = get(x + dx, y, z + dz); return b.id * 16 + b.data; }) : null;
      const l = look(m, c, i, o, ring), from = ((i >> 4) * 16 * 256 + (i & 15) * 16) * 4;
      // Most columns are one whole block, which only needs its light and colour.
      const plain = l.bed && !l.water && !l.top && !l.made ? l.bed : null;
      const fr = plain && plain.f[0] * l.k, fg = plain && plain.f[1] * l.k, fb = plain && plain.f[2] * l.k, px = plain?.s.px;
      for (let v = 0, p = 0; v < 16; v++) for (let u = 0, q = from + v * 1024; u < 16; u++, p += 4, q += 4) {
        if (plain) { pixels[q] = px[p] * fr; pixels[q + 1] = px[p + 1] * fg; pixels[q + 2] = px[p + 2] * fb; }
        else { colour(l, p); pixels[q] = rgb[0]; pixels[q + 1] = rgb[1]; pixels[q + 2] = rgb[2]; }
        pixels[q + 3] = 255;
      }
    }
    snouts(m, cx, cz, pixels);
    return pixels;
  }
  // A dragon head reaches over the blocks beside it, also from the chunk next door, where nothing is as high as the head.
  function snouts(m, cx, cz, pixels) {
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const c = m.at.get(cx + dx + ',' + (cz + dz));
      if (c?.heads) for (const [i, head] of c.heads) {
        const left = dx * 16 + (i & 15) - 1, top = dz * 16 + (i >> 4) - 1;
        if (head.type !== 5 || left > 15 || top > 15 || left < -2 || top < -2) continue;
        const px = wide(c.datas[i], head);
        for (let z = 0; z < 48; z++) for (let x = 0; x < 48; x++) {
          const a = px[(z * 48 + x) * 4 + 3] / 255, X = left * 16 + x, Z = top * 16 + z;
          if (!a || X < 0 || Z < 0 || X > 255 || Z > 255 || (x >> 4 === 1 && z >> 4 === 1)) continue;
          if (m.tops[(cz * 16 - m.z + (Z >> 4)) * m.w + cx * 16 - m.x + (X >> 4)] >= c.tops[i]) continue;
          for (let q = (Z * 256 + X) * 4, p = (z * 48 + x) * 4, n = 0; n < 3; n++) pixels[q + n] += (px[p + n] - pixels[q + n]) * a;
          pixels[(Z * 256 + X) * 4 + 3] = 255;
        }
      }
    }
  }
  PSE.mappaint = { paint, detail, sprite, textures, hides, version: () => version };
})();
