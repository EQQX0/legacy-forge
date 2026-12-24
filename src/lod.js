// Cheaper pictures of the world for the 3D view. They are made in the same 16-byte vertex format as mesh.js, so the same shader draws them:
// blocks() gives flat-coloured blocks for medium distance, ground() gives the surface of a whole stretch of land for the far overview.
// A flat face carries tile FLAT, which the shader reads as plain white, so its colour is the vertex colour alone.
(() => {
  const PSE = (globalThis.PSE ||= {});
  const FLAT = 65535, GLASS = 150;

  // The colour a block face shows from far away: the average of its texture, as the full mesh would show it. face is 0 for a top, 1 for a side,
  // 2 for a bottom. Without texture data it falls back to the map colour of the block.
  let avg = null;
  const colors = new Map();
  function faceColor(id, data, face) {
    const key = (id * 16 + data) * 3 + face;
    let rgb = colors.get(key);
    if (rgb) return rgb;
    if (!avg && PSE.tileAvg) avg = typeof atob === 'function' ? Uint8Array.from(atob(PSE.tileAvg), ch => ch.charCodeAt(0)) : new Uint8Array(Buffer.from(PSE.tileAvg, 'base64'));
    const map = PSE.blockTextures?.map, set = map && (map[id + ':' + data] || map[id]), tile = set && set[PSE.mesh.lying(id, data) < 0 ? face : 1];
    // Water is the color the shader gives it near by, not the picture's own.
    if (id === 8 || id === 9) rgb = [63, 118, 228];
    else rgb = avg && tile != null && tile * 3 + 2 < avg.length ? [avg[tile * 3], avg[tile * 3 + 1], avg[tile * 3 + 2]] : PSE.blockColor(id, data);
    colors.set(key, rgb);
    return rgb;
  }

  // A face colour with a biome tint and water shading on it, both as PSE.mesh.blend packs them.
  const tinted = (rgb, t) => (t === PSE.mesh.PLAIN ? rgb : [Math.min(255, Math.round(rgb[0] * (t & 255) / 64)), Math.min(255, Math.round(rgb[1] * ((t >> 8) & 255) / 64)), Math.min(255, Math.round(rgb[2] * (t >> 16) / 64))]);
  // Which tint a face takes: none for the dirt side and bottom of a grass block.
  const TINTED = new Uint8Array(65536);
  for (const id of [2, 8, 9, 18, 31, 83, 106, 161, 175]) TINTED[id] = 1;
  const kindOf = (id, data, face) => (!TINTED[id] || (id === 2 && face !== 0) ? 0 : id === 8 || id === 9 ? 3 : PSE.biomes?.kind(id, data) || 0);
  // Vertices in sixteenths of a block, written the way mesh.js writes them.
  function writer() {
    let buf = new ArrayBuffer(16 * 6 * 512), i16 = new Int16Array(buf), u16 = new Uint16Array(buf), u8 = new Uint8Array(buf), n = 0;
    function vertex(px, py, pz, face, rgb, glass) {
      if ((n + 1) * 16 > buf.byteLength) {
        const bigger = new ArrayBuffer(buf.byteLength * 2);
        new Uint8Array(bigger).set(u8);
        buf = bigger; i16 = new Int16Array(buf); u16 = new Uint16Array(buf); u8 = new Uint8Array(buf);
      }
      i16[n * 8] = px; i16[n * 8 + 1] = py; i16[n * 8 + 2] = pz; u16[n * 8 + 3] = FLAT;
      const o = n * 16;
      u8[o + 8] = 0; u8[o + 9] = 0; u8[o + 10] = 255; u8[o + 11] = face;
      u8[o + 12] = rgb[0]; u8[o + 13] = rgb[1]; u8[o + 14] = rgb[2]; u8[o + 15] = glass;
      n++;
    }
    // One face of a box, as the two triangles mesh.js uses, so it turns the right way round.
    function quad(face, lo, hi, rgb, glass = 0) {
      const { FACES, QUAD } = PSE.mesh.faces, c = FACES[face].c;
      for (const k of QUAD) { const p = c[k]; vertex(p[0] ? hi[0] : lo[0], p[1] ? hi[1] : lo[1], p[2] ? hi[2] : lo[2], face, rgb, glass); }
    }
    return { quad, done: () => ({ bytes: u8.slice(0, n * 16), count: n }) };
  }

  // Covers the cells of a grid that share a key with as few rectangles as a greedy pass finds. emit(i, j, width, height, key).
  function merge(mask, na, nb, emit) {
    for (let j = 0; j < nb; j++) for (let i = 0; i < na; i++) {
      const key = mask[j * na + i];
      if (!key) continue;
      let w = 1, h = 1;
      while (i + w < na && mask[j * na + i + w] === key) w++;
      grow: while (j + h < nb) {
        for (let k = 0; k < w; k++) if (mask[(j + h) * na + i + k] !== key) break grow;
        h++;
      }
      for (let dj = 0; dj < h; dj++) for (let di = 0; di < w; di++) mask[(j + dj) * na + i + di] = 0;
      emit(i, j, w, h, key);
    }
  }

  // s: a copy of one chunk and a block of margin around it, as meshjobs.snapshot makes. Whole-coloured faces that can be seen, joined into
  // large rectangles. Small things (plants, fences, torches) are left out, and stairs and slabs count as whole blocks.
  function blocks(s, { origin, color }) {
    const { FACES, SPREAD } = PSE.mesh.faces, { mass, liquid, holds, blend, deep, PLAIN } = PSE.mesh, { w, h, l } = s, dims = [w, h, l], out = writer();
    // Blocks standing in water count as water from this far.
    // Worked out once for the whole box, as every cell is looked at from six ways.
    let ids = s.blocks;
    const wet = s.wet;
    for (let i = 0; i < ids.length; i++) {
      const id = s.blocks[i];
      if (id && ((id > 257 && holds[id]) || (wet !== undefined && wet[i] && !mass[id]))) { if (ids === s.blocks) ids = ids.slice(); ids[i] = 9; }
    }
    const idAt = (x, y, z) => (y < 0 ? 1 : x < 0 || z < 0 || y >= h || x >= w || z >= l ? 0 : ids[(y * l + z) * w + x]);
    // How far apart cells are in the box, along x, y and z.
    const apart = [1, l * w, w];
    const biomeAt = (x, z) => (s.biomes && x >= -2 && z >= -2 && x < w + 2 && z < l + 2 ? s.biomes[(z + 2) * (w + 4) + x + 2] : 255);
    // The different tints met, so that a face's key only needs a small number for its own.
    const tints = [PLAIN], number = new Map([[PLAIN, 0]]), known = new Map();
    const one = s.biomes ? PSE.mesh.only(s.biomes) : 255, around = one < 0 ? biomeAt : () => one;
    const tintOf = (kind, x, y, z) => {
      let shade = 1;
      if (kind === 3) { let n = 1; while (n < 7 && liquid[idAt(x, y - n, z)] === 1) n++; shade = deep(n).shade; }
      const key = ((one < 0 ? z * w + x : 0) * 4 + kind) * 100 + shade * 100;
      let n = known.get(key);
      if (n === undefined) {
        const t = s.biomes || shade < 1 ? blend(around, kind, x, z, shade) : PLAIN;
        n = number.get(t);
        if (n === undefined) { n = tints.length < 1024 ? tints.push(t) - 1 : 0; number.set(t, n); }
        known.set(key, n);
      }
      return n;
    };
    const at = [0, 0, 0];
    for (let fi = 0; fi < 6; fi++) {
      const f = FACES[fi], [a1, a2] = SPREAD[fi], axis = 3 - a1 - a2, step = f.n[axis], na = dims[a1], nb = dims[a2], mask = new Int32Array(na * nb);
      for (let q = 0; q < dims[axis]; q++) {
        // The ring of margin is only looked at.
        if (axis !== 1 && (q < 1 || q > dims[axis] - 2)) continue;
        let any = false;
        for (let j = 0; j < nb; j++) for (let i = 0; i < na; i++) {
          mask[j * na + i] = 0;
          if ((a1 !== 1 && (i < 1 || i > na - 2)) || (a2 !== 1 && (j < 1 || j > nb - 2))) continue;
          const cell = q * apart[axis] + i * apart[a1] + j * apart[a2], id = ids[cell], m = mass[id];
          if (!m) continue;
          // Only up and down can leave the box from here: the sides stop a block short of its edges.
          const next = q + step < 0 ? 1 : q + step >= dims[axis] ? 0 : ids[cell + step * apart[axis]], nm = mass[next];
          // Hidden by a block next to it, unless that one is glass and this one is not, or is a different glass.
          // Ground beside the surface of a liquid shows the sliver above it.
          if (nm && !(m === 1 && nm === 2) && !(m === 2 && nm === 2 && next !== id)) {
            if (axis === 1 || !liquid[next] || liquid[id]) continue;
            at[axis] = q + step; at[a1] = i; at[a2] = j;
            if (liquid[idAt(at[0], at[1] + 1, at[2])]) continue;
          }
          at[axis] = q; at[a1] = i; at[a2] = j;
          const data = s.data[(at[1] * l + at[2]) * w + at[0]], kind = TINTED[id] ? kindOf(id, data, FACES[fi].t) : 0, tint = kind ? tintOf(kind, at[0], at[1], at[2]) : 0;
          // A liquid's surface sits a little low.
          const low = fi === 0 && liquid[id] !== 0 && !liquid[idAt(at[0], at[1] + 1, at[2])];
          mask[j * na + i] = (((id << 4) | data) + 1 + (m === 2 ? 1 << 19 : 0) + (low ? 1 << 20 : 0)) | (tint << 21);
          any = true;
        }
        if (!any) continue;
        merge(mask, na, nb, (i, j, mw, mh, key) => {
          const lo = [0, 0, 0], hi = [0, 0, 0], v = (key & 0x7ffff) - 1;
          lo[axis] = (origin[axis] + q) * 16; hi[axis] = lo[axis] + 16;
          lo[a1] = (origin[a1] + i) * 16; hi[a1] = lo[a1] + mw * 16;
          lo[a2] = (origin[a2] + j) * 16; hi[a2] = lo[a2] + mh * 16;
          if (key & (1 << 20)) { lo[1] -= 2; hi[1] -= 2; }
          out.quad(fi, lo, hi, tinted(color(v >> 4, v & 15, FACES[fi].t), tints[key >>> 21]), key & (1 << 19) ? GLASS : 0);
        });
      }
    }
    return out.done();
  }

  // The ground of a square of the world, size blocks across with its corner at (x0, z0): the top of every column, joined where the height and
  // block are the same, and a wall wherever a column stands above its neighbour so hills and buildings keep their sides.
  // step is how many blocks one cell takes in; the highest column of the cell is the one drawn.
  // heightAt(x, z) is the top block's height or -1, idAt(x, z) its block number; both may be asked about the ring of columns just outside.
  // columns() reads what ground() needs from the world, so that ground() itself can run in a worker.
  // With biomeAt(x, z) and depthAt(x, z), for water, T gets each column's tint and shade, mixed as the near chunks mix them.
  function columns({ x0, z0, size, step = 1, heightAt, idAt, dataAt = null, biomeAt = null, depthAt = null, aloneAt = null }) {
    // Tints of columns with one biome all around, by kind, biome and depth: nearly all of them are.
    const known = new Map();
    const n = Math.ceil(size / step), m = n + 2, H = new Int16Array(m * m).fill(-1), ID = new Uint16Array(m * m), T = new Uint32Array(m * m), D = new Uint8Array(m * m);
    for (let j = -1; j <= n; j++) for (let i = -1; i <= n; i++) {
      let best = -1, id = 0, bx = 0, bz = 0;
      for (let dz = 0; dz < step; dz++) for (let dx = 0; dx < step; dx++) {
        const x = x0 + i * step + dx, z = z0 + j * step + dz, t = heightAt(x, z);
        if (t > best) { best = t; id = idAt(x, z); bx = x; bz = z; }
      }
      // Tall grass and ferns from this far are the grass they stand on, not a dead bush or a flower.
      if (best >= 0 && dataAt && (id === 31 || id === 175)) { const d = dataAt(bx, bz); if (id === 31 ? d : (d & 7) === 2 || (d & 7) === 3) id = 2; }
      const d = best >= 0 && dataAt && id !== 2 ? dataAt(bx, bz) & 15 : 0, k = (j + 1) * m + i + 1, kind = kindOf(id, d, 0);
      H[k] = best; ID[k] = id; D[k] = d;
      if (kind) {
        const depth = kind === 3 && depthAt ? depthAt(bx, bz) : 0, one = aloneAt ? aloneAt(bx, bz) : biomeAt ? -1 : 255, tag = one < 0 ? -1 : (depth * 256 + one) * 8 + kind;
        let t = tag < 0 ? undefined : known.get(tag);
        if (t === undefined) {
          const shade = depth ? PSE.mesh.deep(depth).shade : 1;
          t = biomeAt || shade < 1 ? PSE.mesh.blend(one < 0 ? biomeAt : () => one, kind, bx, bz, shade) : PSE.mesh.PLAIN;
          if (tag >= 0) known.set(tag, t);
        }
        T[k] = t;
      }
    }
    return { H, ID, T, D };
  }
  function ground({ x0, z0, size, step = 1, heightAt, idAt, biomeAt, depthAt, dataAt, color, H, ID, T, D }) {
    if (!H) ({ H, ID, T, D } = columns({ x0, z0, size, step, heightAt, idAt, dataAt, biomeAt, depthAt }));
    const n = Math.ceil(size / step), m = n + 2, out = writer(), { liquid, PLAIN } = PSE.mesh;
    const cell = (i, j) => (j + 1) * m + i + 1, px = v => v * 16;
    // The colour of a cell's top (0) or side (1). A grass block's side is mostly dirt, which takes no tint.
    const rgb = (id, face, [t, d]) => (t && !(face && id === 2) ? tinted(color(id, d, face), t) : color(id, d, face));
    // The data value of a column, where it gives another colour: wool has many, and the ways a log can lie only a few.
    const plain = new Map(), dataOf = k => {
      const d = D?.[k] || 0, key = ID[k] * 16 + d;
      if (!d) return 0;
      if (!plain.has(key)) plain.set(key, [0, 1].some(f => String(color(ID[k], d, f)) !== String(color(ID[k], 0, f))) ? d : 0);
      return plain.get(key);
    };
    // How far a liquid's surface sits below the top of its block.
    const sunk = id => (liquid[id] ? 2 : 0);
    const top = new Int32Array(n * n), tints = [[0, 0]], number = new Map([[0, 0]]);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const k = cell(i, j), t = T?.[k] || 0, d = dataOf(k), look = t * 16 + d;
      let at = number.get(look);
      if (at === undefined) { at = tints.length < 2048 ? tints.push([t, d]) - 1 : 0; number.set(look, at); }
      // Height, then tint, then block.
      top[j * n + i] = H[k] < 0 ? 0 : (H[k] + 1) * 4194304 + at * 2048 + ID[k] + 1;
    }
    merge(top, n, n, (i, j, w, h, key) => {
      const id = (key - 1) & 2047, y = px(Math.floor((key - 1) / 4194304)) - sunk(id);
      out.quad(0, [px(x0 + i * step), y, px(z0 + j * step)], [px(x0 + (i + w) * step), y, px(z0 + (j + h) * step)], rgb(id, 0, tints[((key - 1) >>> 11) & 2047]));
    });
    // Walls: for each of the four ways a column can face, runs of columns that stand the same height over the same neighbour.
    const SIDES = [[1, 1, 0], [2, -1, 0], [3, 0, 1], [4, 0, -1]];
    for (const [fi, dx, dz] of SIDES) {
      for (let line = 0; line < n; line++) {
        let run = null;
        const flush = () => {
          if (!run) return;
          const lo = run.bottom, hi = run.top, rgbv = rgb(run.id, 1, [run.tint, run.data]);
          if (dx) { const x = px(x0 + (run.at + (dx > 0 ? 1 : 0)) * step); out.quad(fi, [x, lo, px(z0 + run.from * step)], [x, hi, px(z0 + (run.to + 1) * step)], rgbv); }
          else { const z = px(z0 + (run.at + (dz > 0 ? 1 : 0)) * step); out.quad(fi, [px(x0 + run.from * step), lo, z], [px(x0 + (run.to + 1) * step), hi, z], rgbv); }
          run = null;
        };
        for (let along = 0; along < n; along++) {
          const i = dx ? line : along, j = dx ? along : line, k = cell(i, j), height = H[k];
          const next = cell(i + dx, j + dz), nh = H[next];
          // Where chunks meet, the other one can be drawn from near by, with gaps under its leaves. The wall there goes all the way down, also between two of one height, where it starts a little lower so that nobody sees it from above.
          const border = ((dx + dz > 0 ? line + 1 : line) * step) % 16 === 0 && !(liquid[ID[k]] && liquid[ID[next]]);
          const hi = px(height + 1) - sunk(ID[k]) - (border && nh === height ? 8 : 0), lo = border ? 0 : Math.max(0, px(nh + 1) - (nh < 0 ? 0 : sunk(ID[next])));
          if (!(height >= 0 && nh <= height && hi > lo)) { flush(); continue; }
          const tint = T?.[k] || 0, data = dataOf(k), same = run && run.top === hi && run.bottom === lo && run.id === ID[k] && run.tint === tint && run.data === data;
          if (same) { run.to = along; continue; }
          flush();
          run = { at: line, from: along, to: along, top: hi, bottom: lo, id: ID[k], tint, data };
        }
        flush();
      }
    }
    return out.done();
  }
  PSE.lod = { FLAT, blocks, ground, columns, merge, faceColor };
})();
