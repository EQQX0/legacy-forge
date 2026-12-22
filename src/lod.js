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
    rgb = avg && tile != null && tile * 3 + 2 < avg.length ? [avg[tile * 3], avg[tile * 3 + 1], avg[tile * 3 + 2]] : PSE.blockColor(id, data);
    colors.set(key, rgb);
    return rgb;
  }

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
    const { FACES, SPREAD } = PSE.mesh.faces, mass = PSE.mesh.mass, { w, h, l } = s, dims = [w, h, l], out = writer();
    const idAt = (x, y, z) => (y < 0 ? 1 : x < 0 || z < 0 || y >= h || x >= w || z >= l ? 0 : s.blocks[(y * l + z) * w + x]);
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
          at[axis] = q; at[a1] = i; at[a2] = j;
          const id = idAt(at[0], at[1], at[2]), m = mass[id];
          if (!m) continue;
          const data = s.data[(at[1] * l + at[2]) * w + at[0]];
          at[axis] = q + step;
          const next = idAt(at[0], at[1], at[2]), nm = mass[next];
          // Hidden by a block next to it, unless that one is glass and this one is not, or is a different glass.
          if (nm && !(m === 1 && nm === 2) && !(m === 2 && nm === 2 && next !== id)) continue;
          mask[j * na + i] = ((id << 4) | data) + 1 + (m === 2 ? 1 << 20 : 0);
          any = true;
        }
        if (!any) continue;
        merge(mask, na, nb, (i, j, mw, mh, key) => {
          const lo = [0, 0, 0], hi = [0, 0, 0], v = (key & 0xfffff) - 1;
          lo[axis] = (origin[axis] + q) * 16; hi[axis] = lo[axis] + 16;
          lo[a1] = (origin[a1] + i) * 16; hi[a1] = lo[a1] + mw * 16;
          lo[a2] = (origin[a2] + j) * 16; hi[a2] = lo[a2] + mh * 16;
          out.quad(fi, lo, hi, color(v >> 4, v & 15, FACES[fi].t), key >= 1 << 20 ? GLASS : 0);
        });
      }
    }
    return out.done();
  }

  // The ground of a square of the world, size blocks across with its corner at (x0, z0): the top of every column, joined where the height and
  // block are the same, and a wall wherever a column stands above its neighbour so hills and buildings keep their sides.
  // step is how many blocks one cell takes in; the highest column of the cell is the one drawn.
  // heightAt(x, z) is the top block's height or -1, idAt(x, z) its block number; both may be asked about the ring of columns just outside.
  function ground({ x0, z0, size, step = 1, heightAt, idAt, color }) {
    const n = Math.ceil(size / step), m = n + 2, H = new Int16Array(m * m).fill(-1), ID = new Uint16Array(m * m), out = writer();
    for (let j = -1; j <= n; j++) for (let i = -1; i <= n; i++) {
      let best = -1, id = 0;
      for (let dz = 0; dz < step; dz++) for (let dx = 0; dx < step; dx++) {
        const x = x0 + i * step + dx, z = z0 + j * step + dz, t = heightAt(x, z);
        if (t > best) { best = t; id = idAt(x, z); }
      }
      H[(j + 1) * m + i + 1] = best; ID[(j + 1) * m + i + 1] = id;
    }
    const cell = (i, j) => (j + 1) * m + i + 1, rgb = (id, face = 0) => color(id, 0, face), px = v => v * 16;
    const top = new Int32Array(n * n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = cell(i, j); top[j * n + i] = H[k] < 0 ? 0 : (H[k] + 1) * 65536 + ID[k] + 1; }
    merge(top, n, n, (i, j, w, h, key) => {
      const y = px(Math.floor((key - 1) / 65536)), id = (key - 1) & 65535;
      out.quad(0, [px(x0 + i * step), y, px(z0 + j * step)], [px(x0 + (i + w) * step), y, px(z0 + (j + h) * step)], rgb(id));
    });
    // Walls: for each of the four ways a column can face, runs of columns that stand the same height over the same neighbour.
    const SIDES = [[1, 1, 0], [2, -1, 0], [3, 0, 1], [4, 0, -1]];
    for (const [fi, dx, dz] of SIDES) {
      for (let line = 0; line < n; line++) {
        let run = null;
        const flush = () => {
          if (!run) return;
          const lo = px(run.bottom), hi = px(run.top), rgbv = rgb(run.id, 1);
          if (dx) { const x = px(x0 + (run.at + (dx > 0 ? 1 : 0)) * step); out.quad(fi, [x, lo, px(z0 + run.from * step)], [x, hi, px(z0 + (run.to + 1) * step)], rgbv); }
          else { const z = px(z0 + (run.at + (dz > 0 ? 1 : 0)) * step); out.quad(fi, [px(x0 + run.from * step), lo, z], [px(x0 + (run.to + 1) * step), hi, z], rgbv); }
          run = null;
        };
        for (let along = 0; along < n; along++) {
          const i = dx ? line : along, j = dx ? along : line, k = cell(i, j), height = H[k];
          const nh = H[cell(i + dx, j + dz)], wall = height >= 0 && nh < height;
          if (!wall) { flush(); continue; }
          const same = run && run.top === height + 1 && run.bottom === nh + 1 && run.id === ID[k];
          if (same) { run.to = along; continue; }
          flush();
          run = { at: line, from: along, to: along, top: height + 1, bottom: nh + 1, id: ID[k] };
        }
        flush();
      }
    }
    return out.done();
  }
  PSE.lod = { FLAT, blocks, ground, merge, faceColor };
})();
