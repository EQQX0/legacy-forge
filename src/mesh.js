// Turns a box of blocks into triangles for the 3D view: block shapes, only the faces that can be seen, and darker corners.
// Each vertex is 16 bytes: x y z in sixteenths (int16), tile (uint16), u, v, light, face (uint8), r g b and one spare byte.
(() => {
  const PSE = (globalThis.PSE ||= {});
  const FACES = [
    { n: [0, 1, 0], c: [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]], t: 0 },
    { n: [1, 0, 0], c: [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]], t: 1 },
    { n: [-1, 0, 0], c: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], t: 1 },
    { n: [0, 0, 1], c: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], t: 1 },
    { n: [0, 0, -1], c: [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]], t: 1 },
    { n: [0, -1, 0], c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], t: 2 },
  ];
  const set = s => new Set(s.split(' ').map(Number));
  const CROSS = set('6 30 31 32 37 38 39 40 59 83 104 105 115 141 142 175 207');
  const STAIRS = set('53 67 108 109 114 128 134 135 136 156 163 164 180 203');
  const SLABS = set('44 126 182 205');
  const TORCH = set('50 75 76 198');
  const FENCE = set('85 113 139 188 189 190 191 192');
  const PANE = set('101 102 160');
  const FLAT = set('27 28 55 66 70 72 93 94 111 132 147 148 149 150 157 171');
  const SEE = set('18 20 52 65 79 95 106 161');
  const FULL = [[0, 0, 0, 16, 16, 16]];
  const odd = id => CROSS.has(id) || STAIRS.has(id) || SLABS.has(id) || TORCH.has(id) || FENCE.has(id) || PANE.has(id) || FLAT.has(id) || id === 78 || id === 96 || id === 167;
  const opaque = id => id > 0 && !SEE.has(id) && !odd(id);
  function boxes(id, d, joins) {
    if (SLABS.has(id)) return [d & 8 ? [0, 8, 0, 16, 16, 16] : [0, 0, 0, 16, 8, 16]];
    if (STAIRS.has(id)) {
      const up = d & 4, y = up ? [0, 8] : [8, 16], half = [[8, 0, 16, 16], [0, 0, 8, 16], [0, 8, 16, 16], [0, 0, 16, 8]][d & 3];
      return [up ? [0, 8, 0, 16, 16, 16] : [0, 0, 0, 16, 8, 16], [half[0], y[0], half[1], half[2], y[1], half[3]]];
    }
    if (id === 78) return [[0, 0, 0, 16, ((d & 7) + 1) * 2, 16]];
    if (FLAT.has(id)) return [[0, 0, 0, 16, 1, 16]];
    if (TORCH.has(id)) return [[7, 0, 7, 9, 10, 9]];
    if ((id === 96 || id === 167) && !(d & 4)) return [d & 8 ? [0, 13, 0, 16, 16, 16] : [0, 0, 0, 16, 3, 16]];
    if (FENCE.has(id) || PANE.has(id)) {
      const pane = PANE.has(id), a = pane ? 7 : 6, b = pane ? 9 : 10, lo = pane ? 0 : 6, hi = pane ? 16 : 15, out = [[a, 0, a, b, 16, b]];
      if (joins(1, 0)) out.push([b, lo, 7, 16, hi, 9]);
      if (joins(-1, 0)) out.push([0, lo, 7, a, hi, 9]);
      if (joins(0, 1)) out.push([7, lo, b, 9, hi, 16]);
      if (joins(0, -1)) out.push([7, lo, 0, 9, hi, a]);
      return out;
    }
    return FULL;
  }
  const AO = [128, 176, 216, 255];
  // s: {w, h, l, blocks, data}. Its outer ring of columns is only looked at, so chunks join up without seams.
  function build(s, { origin, tex, color, ground = false }) {
    const id = (x, y, z) => (y < 0 ? (ground ? 1 : 0) : x < 0 || z < 0 || y >= s.h || x >= s.w || z >= s.l ? 0 : s.blocks[(y * s.l + z) * s.w + x]);
    let buf = new ArrayBuffer(16 * 6 * 2048), i16 = new Int16Array(buf), u16 = new Uint16Array(buf), u8 = new Uint8Array(buf), n = 0;
    const vertex = (p, tile, u, v, light, face, rgb) => {
      if ((n + 1) * 16 > buf.byteLength) {
        const bigger = new ArrayBuffer(buf.byteLength * 2);
        new Uint8Array(bigger).set(u8);
        buf = bigger; i16 = new Int16Array(buf); u16 = new Uint16Array(buf); u8 = new Uint8Array(buf);
      }
      i16[n * 8] = p[0]; i16[n * 8 + 1] = p[1]; i16[n * 8 + 2] = p[2]; u16[n * 8 + 3] = tile;
      u8.set([u, v, light, face, ...rgb, 0], n * 16 + 8);
      n++;
    };
    for (let y = 0; y < s.h; y++) for (let z = 1; z < s.l - 1; z++) for (let x = 1; x < s.w - 1; x++) {
      const b = id(x, y, z);
      if (!b) continue;
      const d = s.data[(y * s.l + z) * s.w + x];
      const t = tex.map[b + ':' + d] || tex.map[b], tiles = t || [0, 0, 0], rgb = t ? [255, 255, 255] : color(b, d);
      const base = [(origin[0] + x) * 16, (origin[1] + y) * 16, (origin[2] + z) * 16];
      if (CROSS.has(b)) {
        for (const q of [[[0, 0], [16, 16]], [[0, 16], [16, 0]]]) {
          const c = [[q[0], 0], [q[1], 0], [q[1], 16], [q[0], 16]];
          for (const k of [0, 1, 2, 0, 2, 3]) { const [[px, pz], py] = c[k]; vertex([base[0] + px, base[1] + py, base[2] + pz], tiles[1], k === 1 || k === 2 ? 16 : 0, 16 - py, 255, 6, rgb); }
        }
        continue;
      }
      const joins = (dx, dz) => { const o = id(x + dx, y, z + dz); return opaque(o) || FENCE.has(o) || PANE.has(o) || o === 20 || o === 95; };
      for (const box of boxes(b, d, joins)) FACES.forEach((f, fi) => {
        const axis = f.n[0] ? 0 : f.n[1] ? 1 : 2, edge = f.n[axis] > 0 ? box[axis + 3] === 16 : box[axis] === 0;
        const o = [x + f.n[0], y + f.n[1], z + f.n[2]];
        if (edge) { const other = id(...o); if (opaque(other) || (other === b && box === FULL[0])) return; }
        const lights = f.c.map(c => {
          if (!edge) return 255;
          const [a1, a2] = [0, 1, 2].filter(a => a !== axis), p = [...o], q = [...o], r = [...o];
          p[a1] += c[a1] ? 1 : -1; q[a2] += c[a2] ? 1 : -1; r[a1] = p[a1]; r[a2] = q[a2];
          const s1 = opaque(id(...p)), s2 = opaque(id(...q));
          return AO[s1 && s2 ? 0 : 3 - s1 - s2 - opaque(id(...r))];
        });
        const order = lights[0] + lights[2] < lights[1] + lights[3] ? [1, 2, 3, 1, 3, 0] : [0, 1, 2, 0, 2, 3];
        for (const k of order) {
          const c = f.c[k], p = [0, 1, 2].map(a => box[a + (c[a] ? 3 : 0)]);
          const u = axis === 0 ? p[2] : p[0], v = axis === 1 ? p[2] : 16 - p[1];
          vertex([base[0] + p[0], base[1] + p[1], base[2] + p[2]], tiles[f.t], u, v, lights[k], fi, rgb);
        }
      });
    }
    return { bytes: u8.slice(0, n * 16), count: n };
  }
  PSE.mesh = { build };
})();
