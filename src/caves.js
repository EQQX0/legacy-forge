// Which parts of the world can be seen from where the camera is, so that caves under the ground are not drawn from above.
// The world is looked at in cubes of 16 blocks. Of each cube it is known which of its sides are joined by open space inside it. From the
// camera's cube the view spreads through the open sides, only ever away from the camera, as a straight line of sight does. What it never
// reaches cannot be seen. When in doubt a cube counts as seen, so nothing that shows is ever left out.
// Sides are numbered as the faces in mesh.js: 0 up, 1 east, 2 west, 3 south, 4 north, 5 down.
(() => {
  const PSE = (globalThis.PSE ||= {});
  const STEP = [[0, 1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, -1, 0]], BACK = [5, 2, 1, 4, 3, 0];
  const mark = new Uint8Array(4096), stack = new Uint16Array(4096);

  // s: a copy of one chunk and a block of margin around it, as meshjobs.snapshot makes. Six numbers for each cube from the bottom up: for each side
  // the sides it is joined to, one bit each. Null when every cube is open all through.
  function links(s) {
    const OPAQUE = PSE.mesh.opaque, slices = Math.ceil(s.h / 16), out = new Uint8Array(slices * 6), row = s.w, layer = s.w * s.l, blocks = s.blocks;
    let closed = false;
    for (let q = 0; q < slices; q++) {
      let open = 0;
      for (let y = 0, i = 0; y < 16; y++) for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++, i++) {
        const wy = q * 16 + y, solid = wy < s.h && OPAQUE[blocks[wy * layer + (z + 1) * row + x + 1]];
        mark[i] = solid ? 1 : 0;
        if (!solid) open++;
      }
      // Too little in it to close anything off: a wall across takes a whole layer.
      if (open > 4096 - 256) { out.fill(63, q * 6, q * 6 + 6); continue; }
      closed = true;
      if (!open) continue;
      for (let from = 0; from < 4096; from++) {
        if (mark[from]) continue;
        let sides = 0, n = 0;
        stack[n++] = from; mark[from] = 1;
        while (n) {
          const i = stack[--n], x = i & 15, z = (i >> 4) & 15, y = i >> 8;
          if (y === 15) sides |= 1; else if (!mark[i + 256]) { mark[i + 256] = 1; stack[n++] = i + 256; }
          if (x === 15) sides |= 2; else if (!mark[i + 1]) { mark[i + 1] = 1; stack[n++] = i + 1; }
          if (x === 0) sides |= 4; else if (!mark[i - 1]) { mark[i - 1] = 1; stack[n++] = i - 1; }
          if (z === 15) sides |= 8; else if (!mark[i + 16]) { mark[i + 16] = 1; stack[n++] = i + 16; }
          if (z === 0) sides |= 16; else if (!mark[i - 16]) { mark[i - 16] = 1; stack[n++] = i - 16; }
          if (y === 0) sides |= 32; else if (!mark[i - 256]) { mark[i - 256] = 1; stack[n++] = i - 256; }
        }
        for (let k = 0; k < 6; k++) if (sides >> k & 1) out[q * 6 + k] |= sides;
      }
    }
    return closed ? out : null;
  }

  // list: chunks with x, z, links (undefined when not known yet) and slices, how many cubes high they are. Sets .sight on each: one bit for each
  // cube from the bottom up that can be seen from eye. Chunks not in the list are open space.
  let entered = new Uint8Array(0), index = new Int32Array(0), queue = new Int32Array(0);
  function look(list, eye) {
    if (!list.length) return;
    // There is no floor on the underside of the world, so from below it you look straight in, at faces no line from a cube reaches.
    if (eye[1] < 0) { for (const m of list) m.sight = 65535; return; }
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, high = 1;
    for (const m of list) { if (m.x < x0) x0 = m.x; if (m.x > x1) x1 = m.x; if (m.z < z0) z0 = m.z; if (m.z > z1) z1 = m.z; if (m.slices > high) high = m.slices; m.sight = 0; }
    // One cube of open space around everything, but not under it.
    x0--; z0--; x1++; z1++; high++;
    const w = x1 - x0 + 1, l = z1 - z0 + 1, area = w * l, total = area * high;
    if (index.length < area) index = new Int32Array(area);
    if (entered.length < total) { entered = new Uint8Array(total); queue = new Int32Array(total); }
    index.fill(-1, 0, area); entered.fill(0, 0, total);
    for (let i = 0; i < list.length; i++) index[(list[i].z - z0) * w + list[i].x - x0] = i;
    const inside = (v, n) => Math.max(0, Math.min(n - 1, v)), cx = inside(Math.floor(eye[0] / 16) - x0, w), cz = inside(Math.floor(eye[2] / 16) - z0, l), cy = inside(Math.floor(eye[1] / 16), high);
    let head = 0, tail = 0;
    queue[tail++] = (cy * l + cz) * w + cx; entered[queue[0]] = 64;
    while (head < tail) {
      const at = queue[head++], x = at % w, y = Math.floor(at / area), z = Math.floor((at - y * area) / w), i = index[z * w + x], m = i < 0 ? null : list[i], from = entered[at];
      let out = 63;
      if (m && y < m.slices) {
        m.sight |= 1 << y;
        if (from !== 64 && m.links) { out = 0; for (let k = 0; k < 6; k++) if (from >> k & 1) out |= m.links[y * 6 + k]; }
      }
      // Every step goes away from the camera, so by the time a cube comes up all ways into it are known.
      if (out & 1 && y >= cy && y + 1 < high) go(at + area, 5);
      if (out & 32 && y <= cy && y > 0) go(at - area, 0);
      if (out & 2 && x >= cx && x + 1 < w) go(at + 1, 2);
      if (out & 4 && x <= cx && x > 0) go(at - 1, 1);
      if (out & 8 && z >= cz && z + 1 < l) go(at + w, 4);
      if (out & 16 && z <= cz && z > 0) go(at - w, 3);
    }
    function go(to, side) { if (!entered[to]) queue[tail++] = to; entered[to] |= 1 << side; }
  }
  // The cubes that the blocks of a part of a mesh are in, as the bits of .sight. A face on the edge of two cubes belongs to the one its block is
  // in: for a top that is the lower one, for a bottom the upper one. dir is the side the part's faces are on; 6, any side, takes both.
  function span({ box, dir = 6 }) {
    if (!box) return 65535;
    const low = box[1] / 16, high = box[4] / 16, inside = v => Math.max(0, Math.min(15, v));
    const a = inside(dir === 0 || dir === 6 ? Math.ceil(low) - 1 : Math.floor(low)), b = Math.max(a, inside(dir === 5 || dir === 6 ? Math.floor(high) : Math.ceil(high) - 1));
    return ((2 << b) - 1) & ~((1 << a) - 1);
  }
  PSE.caves = { links, look, span };
})();
