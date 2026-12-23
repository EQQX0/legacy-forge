// The sums behind dragging a box about in the 3D view. A box is its lowest and highest block; it reaches one past the highest.
(() => {
  const PSE = (globalThis.PSE ||= {}), TOP = 255;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  // How far along a line through p, going one way of the axes, the pointer's ray comes closest to it. Null when the line is seen end on.
  function along(eye, dir, p, axis) {
    const w = p.map((n, i) => n - eye[i]), b = dir[axis], e = w[0] * dir[0] + w[1] * dir[1] + w[2] * dir[2], d = 1 - b * b;
    if (d < .01) return null;
    const s = (b * e - w[axis]) / d;
    return e + s * b > 0 ? s : null;
  }
  // Moves one side (1 the high one, -1 the low one) by n blocks.
  function resize(lo, hi, axis, side, n) {
    const a = lo.slice(), b = hi.slice();
    if (side > 0) b[axis] = Math.max(lo[axis], hi[axis] + n); else a[axis] = Math.min(hi[axis], lo[axis] + n);
    a[1] = Math.max(0, a[1]); b[1] = Math.min(TOP, b[1]);
    return [a, b];
  }
  function shift(lo, hi, axis, n) {
    if (axis === 1) n = clamp(n, -lo[1], Math.max(-lo[1], TOP - hi[1]));
    const go = v => v.map((c, i) => (i === axis ? c + n : c));
    return [go(lo), go(hi)];
  }
  // Closer (k under 1) or farther, with the point p staying where it is on the screen.
  function zoom(cam, p, k, near = 12, far = 2500) {
    const dist = clamp(cam.dist * k, near, far), r = dist / cam.dist;
    if (r === 1) return;
    ['x', 'y', 'z'].forEach((c, i) => { cam[c] = p[i] + (cam[c] - p[i]) * r; });
    cam.dist = dist;
  }
  // What can be grabbed: a knob outside each side, and an arrow past the high side of each axis that moves the whole box.
  function list(lo, hi, dist, sides) {
    const mid = lo.map((n, i) => (n + hi[i] + 1) / 2), out = [], gap = dist * .025;
    const put = (axis, v) => mid.map((n, i) => (i === axis ? v : n));
    for (let axis = 0; axis < 3; axis++) {
      if (sides) for (const side of [-1, 1]) out.push({ kind: 'side', axis, side, at: put(axis, side > 0 ? hi[axis] + 1 + gap : lo[axis] - gap) });
      out.push({ kind: 'move', axis, side: 1, from: put(axis, hi[axis] + 1 + gap * 2), at: put(axis, hi[axis] + 1 + gap * 5) });
    }
    return out;
  }
  // The axis and direction that right (1, 0) or away (0, 1) on the screen comes closest to.
  function heading(yaw, right, away) {
    const x = right * Math.cos(yaw) + away * Math.sin(yaw), z = right * Math.sin(yaw) - away * Math.cos(yaw);
    return Math.abs(x) >= Math.abs(z) ? [0, Math.sign(x)] : [2, Math.sign(z)];
  }
  // Whether two blocks are opposite corners of the box.
  const spans = (ends, box) => !!(ends && box) && [0, 1, 2].every(i => Math.min(ends[0][i], ends[1][i]) === box[0][i] && Math.max(ends[0][i], ends[1][i]) === box[1][i]);
  // The two blocks that were clicked, after one more click. The box only keeps its lowest and highest corner, so
  // they are remembered for as long as they still make that box: the other button must not move this one's block.
  function click(ends, box, at, second) {
    const [p, q] = spans(ends, box) ? ends : box || [at, at];
    return second ? [p, at] : [at, q];
  }
  // The height a box drawn on the map starts at. box: [x0, z0, x1, z1], lo and hi: the lowest and highest of the top blocks in it.
  // On the ground that is just above it. A build that floats has no ground under it: lo is its own floor, so it starts at its lowest block.
  // The land goes all the way down, so there is something at the bottom of the world there. A box under 16 wide is looked at as if it were, for a cave under a small one.
  // The End has no bottom, and what stands on an island there is taken to be on the ground.
  function start(world, dim, [x0, z0, x1, z1], lo, hi) {
    const some = (a, b) => world.copy(dim, a, b).blocks.some(Boolean), more = (a, b) => Math.max(0, Math.ceil((15 - b + a) / 2));
    if (dim === 1 || some([x0 - more(x0, x1), 0, z0 - more(z0, z1)], [x1 + more(x0, x1), 0, z1 + more(z0, z1)])) return Math.min(lo + 1, hi);
    for (let y = 1; y < lo; y++) if (some([x0, y, z0], [x1, y, z1])) return y;
    return lo;
  }
  // The lowest block of each column of a building, z * w + x, or -1.
  function lowest(s) {
    const low = new Int16Array(s.w * s.l).fill(-1);
    for (let c = 0; c < low.length; c++) for (let y = 0, o = c; y < s.h; y++, o += low.length) if (s.blocks[o]) { low[c] = y; break; }
    return low;
  }
  // How high a building put at "at" is. solid: whether the world has a block at x, y, z. top: the highest one of a column, or -1.
  // ground: the height most of the land under it has. high: how many blocks of air there are between that and its lowest block, below 0 when it is sunk in.
  // near: the least air there is under any part of it. Null when there is nothing under it. step: looks at one column in so many each way.
  function above(solid, top, { w, l }, low, at, step = 1) {
    const seen = new Map();
    let floor = 256, near = 256;
    for (let z = 0; z < l; z += step) for (let x = 0; x < w; x += step) {
      const under = low[z * w + x];
      if (under < 0) continue;
      const X = at[0] + x, Z = at[2] + z, y = at[1] + under;
      floor = Math.min(floor, y);
      let g = top(X, Z);
      if (g >= y) {
        // Something is as high as the building here: it is in the land, or that is a roof over it.
        let b = Math.min(y, 255);
        while (b >= 0 && !solid(X, b, Z)) b--;
        if (b < y) g = b;
      }
      if (g < 0) continue;
      near = Math.min(near, Math.max(0, y - 1 - g));
      seen.set(g, (seen.get(g) || 0) + 1);
    }
    if (!seen.size) return null;
    const ground = [...seen].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0][0];
    return { ground, high: floor - 1 - ground, near };
  }
  PSE.handles = { along, resize, shift, zoom, list, heading, spans, click, start, lowest, above };
})();
