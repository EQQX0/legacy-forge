// Shapes that fit a box, and mixes of blocks to make them of. Cells are in the order of a .schematic: (y * l + z) * w + x.
(() => {
  const PSE = (globalThis.PSE ||= {});
  const BLOCK = 1, EDGE = 2, EMPTY = 3;
  // How far a cell is from the middle, as a part of the way to the side of the box.
  const mid = (v, n) => Math.abs(2 * v + 1 - n) / n;
  // The same, but reaching 1 at the last cell and 0 at the middle one or two.
  const tip = (v, n) => (n % 2 ? Math.abs(2 * v + 1 - n) / (n - 1 || 1) : (Math.abs(2 * v + 1 - n) - 1) / (n - 2 || 1));
  // The outline of an arch: upright sides with half a circle on top.
  const arched = (v, y, across, tall) => {
    if (v < 0 || v >= across || y < 0 || y >= tall) return false;
    const round = Math.min(tall, Math.ceil(across / 2)), up = (y - (tall - round)) / round;
    return up <= 0 || mid(v, across) ** 2 + up * up <= 1;
  };
  // Whether a cell is part of the filled shape.
  function solid(shape, [w, h, l], dir) {
    // For shapes that can be turned: "a" goes along the shape, "b" and "c" across it.
    const turn = f => (dir === 'x' ? (x, y, z) => f(x, y, z, w, h, l) : dir === 'z' ? (x, y, z) => f(z, x, y, l, w, h) : (x, y, z) => f(y, x, z, h, w, l));
    switch (shape) {
      case 'sphere': return (x, y, z) => mid(x, w) ** 2 + mid(y, h) ** 2 + mid(z, l) ** 2 <= 1;
      case 'dome': return (x, y, z) => mid(x, w) ** 2 + (y / h) ** 2 + mid(z, l) ** 2 <= 1;
      case 'cylinder': return turn((a, b, c, an, bn, cn) => mid(b, bn) ** 2 + mid(c, cn) ** 2 <= 1);
      case 'cone': return (x, y, z) => Math.hypot(mid(x, w), mid(z, l)) <= 1 - y / h;
      case 'pyramid': return (x, y, z) => Math.max(mid(x, w), mid(z, l)) <= 1 - y / h;
      case 'diamond': return (x, y, z) => tip(x, w) + tip(y, h) + tip(z, l) <= 1 + 1e-9;
      case 'torus': return turn((a, b, c, an, bn, cn) => {
        const tube = Math.min(.4, an / Math.min(bn, cn));
        return ((Math.hypot(mid(b, bn), mid(c, cn)) - 1 + tube) / tube) ** 2 + mid(a, an) ** 2 <= 1;
      });
      default: return () => true;
    }
  }
  // 0 leaves a cell alone, 1 is a block of the mix, 2 is an edge of the box, 3 is made air. noTop and noBottom leave a hollow shape open there.
  function mask(shape, size, { hollow = false, thick = 1, dir = 'y', empty = false, edge = false, noTop = false, noBottom = false } = {}) {
    const [w, h, l] = size, out = new Uint8Array(w * h * l), t = Math.max(1, thick), gap = empty ? EMPTY : 0;
    const each = fn => { for (let y = 0, i = 0; y < h; y++) for (let z = 0; z < l; z++) for (let x = 0; x < w; x++, i++) out[i] = fn(x, y, z); };
    const side = (x, z, n) => x < n || z < n || x >= w - n || z >= l - n;
    if (shape === 'walls') each((x, y, z) => (side(x, z, t) ? BLOCK : gap));
    else if (shape === 'open') each((x, y, z) => (y < t || side(x, z, t) ? BLOCK : gap));
    else if (shape === 'floor') each((x, y) => (y === 0 ? BLOCK : 0));
    else if (shape === 'top') each((x, y) => (y === h - 1 ? BLOCK : 0));
    else if (shape === 'inside') each((x, y, z) => (side(x, z, 1) || y === 0 || y === h - 1 ? 0 : BLOCK));
    else if (shape === 'arch') {
      const across = dir === 'x' ? l : w;
      each((x, y, z) => { const v = dir === 'x' ? z : x; return !arched(v, y, across, h) ? 0 : arched(v - t, y, across - 2 * t, h - t) ? gap : BLOCK; });
    } else {
      const has = solid(shape, size, dir);
      let n = 0;
      each((x, y, z) => { const v = has(x, y, z) ? BLOCK : 0; n += v; return v; });
      if (!n) out.fill(BLOCK); // too small a box to round off
      if (hollow) hollowOut(out, size, t, gap, noTop, noBottom);
    }
    if (edge && (shape === 'box' || shape === 'open')) {
      let i = 0;
      for (let y = 0; y < h; y++) for (let z = 0; z < l; z++) for (let x = 0; x < w; x++, i++)
        if (out[i] === BLOCK && (x === 0 || x === w - 1) + (y === 0 || y === h - 1) + (z === 0 || z === l - 1) > 1) out[i] = EDGE;
    }
    return out;
  }
  // Keeps the outer layers: first the cells that touch the outside, then those that touch them, and so on.
  // Where it is open, the shape is taken to go on past the end of the box, so nothing closes it there.
  function hollowOut(out, [w, h, l], thick, gap, noTop, noBottom) {
    const depth = new Uint8Array(out.length), steps = [1, -1, w, -w, w * l, -w * l];
    let layer = [];
    for (let y = 0, i = 0; y < h; y++) for (let z = 0; z < l; z++) for (let x = 0; x < w; x++, i++) {
      if (!out[i]) continue;
      const down = y === 0, up = y === h - 1;
      if (x === 0 || z === 0 || x === w - 1 || z === l - 1 || (down && !noBottom) || (up && !noTop) || steps.some((s, k) => !((k === 4 && up) || (k === 5 && down)) && !out[i + s])) { depth[i] = 1; layer.push(i); }
    }
    for (let d = 2; d <= thick && layer.length; d++) {
      const next = [];
      for (const i of layer) {
        const x = i % w, z = Math.floor(i / w) % l, y = Math.floor(i / (w * l));
        const open = [x < w - 1, x > 0, z < l - 1, z > 0, y < h - 1, y > 0];
        for (let k = 0; k < 6; k++) { const j = i + steps[k]; if (open[k] && out[j] && !depth[j]) { depth[j] = d; next.push(j); } }
      }
      layer = next;
    }
    for (let i = 0; i < out.length; i++) if (out[i] && !depth[i]) out[i] = gap;
  }

  // The same numbers every time for the same seed.
  function random(seed) {
    let a = seed >>> 0;
    return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const filled = v => v === BLOCK || v === EDGE;
  // Lines of cells that get the same block. "way" says which way each cell's line goes: 0 x, 1 y, 2 z.
  function streaks(m, [w, h, l], length, axis, rnd, group, way) {
    const step = [1, w * l, w], len = [w, h, l], main = 'xyz'.indexOf(axis), other = main === 0 ? 2 : 0;
    // How far the shape goes on through each cell, along one axis.
    const lines = (k, fn) => {
      const [p, q] = [0, 1, 2].filter(v => v !== k);
      for (let a = 0; a < len[p]; a++) for (let b = 0; b < len[q]; b++) fn(a * step[p] + b * step[q], step[k], len[k]);
    };
    const reach = k => {
      const out = new Uint16Array(m.length);
      lines(k, (at, s, n) => {
        for (let i = 0; i < n;) {
          if (!filled(m[at + i * s])) { i++; continue; }
          let j = i;
          while (j < n && filled(m[at + j * s])) j++;
          for (let c = i; c < j; c++) out[at + c * s] = j - i;
          i = j;
        }
      });
      return out;
    };
    // A wall across the streaks is too thin for them, so there they follow the wall.
    const r1 = reach(main), r2 = reach(other);
    for (let i = 0; i < m.length; i++) way[i] = r1[i] >= length || r1[i] >= r2[i] ? main : other;
    let groups = 0;
    for (const k of [main, other]) lines(k, (at, s, n) => {
      let left = 0, on = false;
      for (let i = 0; i < n; i++) {
        const c = at + i * s;
        if (m[c] !== BLOCK || way[c] !== k) { on = false; continue; }
        if (!on || !left) {
          const full = Math.max(1, Math.round(length * (.5 + rnd())));
          left = on ? full : 1 + Math.floor(rnd() * full); // a line starts part of the way into a streak
          groups++; on = true;
        }
        group[c] = groups - 1; left--;
      }
    });
    return groups;
  }
  // Blobs: each cell belongs to the nearest of a loose grid of points.
  function patches(m, [w, h, l], size, rnd, group) {
    const s = Math.max(1, size), nx = Math.ceil(w / s) + 2, ny = Math.ceil(h / s) + 2, nz = Math.ceil(l / s) + 2, pts = new Float32Array(nx * ny * nz * 3);
    for (let y = 0, i = 0; y < ny; y++) for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) { pts[i++] = (x - 1 + rnd()) * s; pts[i++] = (y - 1 + rnd()) * s; pts[i++] = (z - 1 + rnd()) * s; }
    for (let y = 0, i = 0; y < h; y++) for (let z = 0; z < l; z++) for (let x = 0; x < w; x++, i++) {
      if (m[i] !== BLOCK) continue;
      const gx = Math.floor(x / s) + 1, gy = Math.floor(y / s) + 1, gz = Math.floor(z / s) + 1;
      let best = Infinity, who = 0;
      for (let b = gy - 1; b <= gy + 1; b++) for (let c = gz - 1; c <= gz + 1; c++) for (let a = gx - 1; a <= gx + 1; a++) {
        const p = (b * nz + c) * nx + a, d = (pts[p * 3] - x) ** 2 + (pts[p * 3 + 1] - y) ** 2 + (pts[p * 3 + 2] - z) ** 2;
        if (d < best) { best = d; who = p; }
      }
      group[i] = who;
    }
    return nx * ny * nz;
  }
  // Which block of the mix each group gets. A block is as likely as the number of cells it still has to fill, so the shares come out right.
  function deal(sizes, shares, total, rnd) {
    const owed = shares.map(s => s * total), out = new Uint8Array(sizes.length);
    const order = Uint32Array.from(sizes, (_, i) => i);
    // The small groups come last and even out what the big ones left.
    if (sizes.some(n => n !== sizes[0])) order.sort((a, b) => sizes[b] - sizes[a]);
    for (const g of order) {
      const n = sizes[g];
      if (!n) continue;
      let sum = 0, pick = -1;
      for (const o of owed) if (o >= n / 2) sum += o;
      let r = rnd() * sum;
      if (sum) for (let k = 0; k < owed.length; k++) { if (owed[k] < n / 2) continue; pick = k; if ((r -= owed[k]) < 0) break; }
      if (pick < 0) pick = owed.indexOf(Math.max(...owed));
      out[g] = pick; owed[pick] -= n;
    }
    return out;
  }
  // Blocks that lie down with 4 or 8 added to their data.
  const LIES = new Set([17, 162, 170, 202, 216, 295, 296, 297, 298, 299, 300]);
  // The shape as a building, with the blocks of the mix, [{ id, data, pct }], spread over it.
  function build(m, [w, h, l], mix, { pattern = 'streaks', length = 5, axis = pattern === 'gradient' ? 'y' : 'x', seed = 1, edge = null } = {}) {
    const n = m.length, blocks = new Uint16Array(n), data = new Uint8Array(n), out = { w, h, l, blocks, data, tiles: [], mask: m };
    const put = (i, b) => { blocks[i] = b.id; data[i] = b.data; };
    let list = mix.filter(b => b.pct > 0), total = 0;
    if (!list.length) list = mix.slice(0, 1);
    for (let i = 0; i < n; i++) if (m[i] === BLOCK) total++; else if (m[i] === EDGE) put(i, edge || list[0]);
    if (list.length === 1) { for (let i = 0; i < n; i++) if (m[i] === BLOCK) put(i, list[0]); return out; }
    const sum = list.reduce((t, b) => t + b.pct, 0), shares = list.map(b => b.pct / sum), rnd = random(seed);
    if (pattern === 'gradient') {
      const len = { x: w, y: h, z: l }[axis], score = new Float32Array(total), sorted = [];
      let c = 0;
      for (let y = 0, i = 0; y < h; y++) for (let z = 0; z < l; z++) for (let x = 0; x < w; x++, i++)
        if (m[i] === BLOCK) score[c++] = (axis === 'x' ? x : axis === 'z' ? z : y) / len + rnd() * .25;
      const order = score.slice().sort();
      let part = 0;
      for (const s of shares) sorted.push(order[Math.min(total - 1, Math.round((part += s) * total) - 1)] ?? Infinity);
      sorted[sorted.length - 1] = Infinity;
      c = 0;
      for (let i = 0; i < n; i++) if (m[i] === BLOCK) { const v = score[c++]; put(i, list[sorted.findIndex(s => v <= s)]); }
      return out;
    }
    const group = new Uint32Array(n), way = pattern === 'streaks' ? new Uint8Array(n) : null;
    let groups = 0;
    if (pattern === 'streaks') groups = streaks(m, [w, h, l], length, axis, rnd, group, way);
    else if (pattern === 'patches') groups = patches(m, [w, h, l], length, rnd, group);
    else for (let i = 0; i < n; i++) if (m[i] === BLOCK) group[i] = groups++;
    const sizes = new Uint32Array(groups);
    for (let i = 0; i < n; i++) if (m[i] === BLOCK) sizes[group[i]]++;
    const given = deal(sizes, shares, total, rnd);
    for (let i = 0; i < n; i++) {
      if (m[i] !== BLOCK) continue;
      const b = list[given[group[i]]];
      put(i, b);
      if (way && LIES.has(b.id) && !(b.data & 12)) data[i] |= [4, 0, 8][way[i]];
    }
    return out;
  }
  // The mix a piece of the world is made of: its most common blocks and their percentages. "as" names the kind a block counts as, or null to skip it.
  function shares({ blocks, data }, as, most = 8) {
    const seen = new Map(), n = new Map();
    for (let i = 0; i < blocks.length; i++) if (blocks[i]) { const k = blocks[i] * 16 + data[i]; seen.set(k, (seen.get(k) || 0) + 1); }
    for (const [k, c] of seen) {
      const b = as(k >> 4, k & 15);
      if (!b) continue;
      const key = b.id + ':' + b.data, old = n.get(key);
      n.set(key, { id: b.id, data: b.data, c: (old?.c || 0) + c });
    }
    const top = [...n.values()].sort((a, b) => b.c - a.c).slice(0, most), sum = top.reduce((t, b) => t + b.c, 0);
    const out = top.map(b => ({ id: b.id, data: b.data, pct: Math.floor(b.c / sum * 100), rest: b.c / sum * 100 % 1 }));
    let left = 100 - out.reduce((t, b) => t + b.pct, 0);
    for (const b of [...out].sort((a, c) => c.rest - a.rest)) if (left-- > 0) b.pct++;
    return out.filter(b => b.pct).map(({ id, data: d, pct }) => ({ id, data: d, pct }));
  }
  // The list with one thing taken to another place; what is between makes room. Past the end is the end.
  const moved = (list, from, to) => { const out = [...list], [one] = out.splice(from, 1); out.splice(to, 0, one); return out; };
  PSE.shapes = { mask, build, shares, moved };
})();
