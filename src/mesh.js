// Turns a box of blocks into triangles for the 3D view: block shapes, only the faces that can be seen, and darker corners.
// Each vertex is 16 bytes: x y z in sixteenths (int16), tile (uint16), u, v, light, face (uint8), r g b,
// and one byte for glass: 0 solid, 1 clear glass, anything higher is how solid stained glass is, out of 255.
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
  const CROSS = set('6 30 31 32 37 38 39 40 83 175 258 263 270 321 363');
  const STAIRS = set('53 67 108 109 114 128 134 135 136 156 163 164 180 203 291 292 293 323 324 325 326 327 328 329 330 331 332 333 334 335 336');
  const SLABS = set('44 126 182 205 312');
  const TORCH = set('50 75 76');
  // The way a torch leans out of the wall it is on, by data value. Anything else stands on the floor.
  const LEAN = { 1: [1, 0], 2: [-1, 0], 3: [0, 1], 4: [0, -1] };
  // An open trapdoor, by the low two bits: against the south, north, east or west side.
  const OPEN = [[0, 0, 13, 16, 16, 16], [0, 0, 0, 16, 16, 3], [13, 0, 0, 16, 16, 16], [0, 0, 0, 3, 16, 16]];
  const FENCE = set('85 113 188 189 190 191 192');
  const STONE_WALL = 139, BED = 26;
  // Which way a bed points from foot to head, by the low two bits: south, west, north, east.
  const BED_DIR = [[0, 1], [-1, 0], [0, -1], [1, 0]];
  function bedBoxes(d) {
    const [dx, dz] = BED_DIR[d & 3], out = [[0, 3, 0, 16, 9, 16]], end = d & 8 ? 1 : -1;
    for (const side of [0, 13]) {
      const at = dx ? [dx * end > 0 ? 13 : 0, side] : [side, dz * end > 0 ? 13 : 0];
      out.push([at[0], 0, at[1], at[0] + 3, 3, at[1] + 3]);
    }
    return out;
  }
  // Tiles of one color, in order: head top, foot top, head side both ways round, foot side both ways round, head end, foot end.
  function bedFace(tiles, d, f, p) {
    const [dx, dz] = BED_DIR[d & 3], foot = d & 8 ? 0 : 1, [nx, ny, nz] = f.n;
    if (ny) {
      const [x, , z] = p, uv = dz < 0 ? [x, z] : dz > 0 ? [16 - x, 16 - z] : dx > 0 ? [z, 16 - x] : [16 - z, x];
      return [tiles[foot], ...uv];
    }
    const u = nx ? p[2] : p[0], v = 16 - p[1];
    if (nx * dx + nz * dz) return [tiles[6 + foot], u, v];
    return [tiles[2 + foot * 2 + ((nx ? dz : dx) < 0 ? 0 : 1)], u, v];
  }
  // The half of a block toward east, west, south, north, as [x0, z0, x1, z1]. Stairs save the way they rise in this order.
  const HALF = [[8, 0, 16, 16], [0, 0, 8, 16], [0, 8, 16, 16], [0, 0, 16, 8]], STEP = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const both = (a, b) => [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])];
  // A stair bends into a corner when a sideways stair of the same half is in front of it (outside) or behind it (inside), as in the game.
  function steps(d, at) {
    const f = d & 3, sideways = dir => { const [o, od] = at(dir); return STAIRS.has(o) && (od & 4) === (d & 4) && (od & 3) >> 1 !== f >> 1 ? od & 3 : null; };
    const free = dir => { const [o, od] = at(dir); return !STAIRS.has(o) || (od & 7) !== (d & 7); };
    const front = sideways(f);
    if (front != null && free(front ^ 1)) return [both(HALF[f], HALF[front])];
    const back = sideways(f ^ 1);
    if (back != null && free(back)) return [HALF[f], both(HALF[f ^ 1], HALF[back])];
    return [HALF[f]];
  }
  // Heads are built facing south, then turned. Each box names which part of the head's texture it wears.
  const HEAD_BOX = [[4, 0, 4, 12, 8, 12, 0]], HEAD_ON_WALL = [[4, 4, 0, 12, 12, 8, 0]];
  const DRAGON = [[2, 0, 0, 14, 12, 12, 0], [4, 3, 12, 12, 7, 24, 1], [4, 0, 12, 12, 3, 24, 2], [4, 12, 2, 6, 15, 7, 3], [10, 12, 2, 12, 15, 7, 3], [5, 7, 19, 7, 9, 22, 4], [9, 7, 19, 11, 9, 22, 4]];
  // How far to turn something built facing south so that it faces off a wall, by the face it should show.
  const TURN_TO = { 3: 0, 4: 8, 2: 4, 1: 12 };
  // Where a corner lands on a face's picture, as it looks from outside that face.
  const FACE_UV = [c => [c[0], c[2]], c => [1 - c[2], 1 - c[1]], c => [c[2], 1 - c[1]], c => [c[0], 1 - c[1]], c => [1 - c[0], 1 - c[1]], c => [c[0], 1 - c[2]]];
  const SIGN_WALL = set('68 342 343 344 345 346');
  const SIGN_ON_WALL = [[0, 4, 0, 16, 12, 2]], SIGN_STANDING = [[7, 0, 7, 9, 8, 9], [0, 8, 7, 16, 16, 9]];
  // One saved line of a sign. Newer saves wrap the words in JSON.
  function words(line) {
    if (!line || !/^[{"]/.test(line)) return line || '';
    try { const j = JSON.parse(line); return typeof j === 'string' ? j : (j.text || '') + (j.extra || []).map(e => e.text || e).join(''); } catch { return line; }
  }
  const signLines = t => [1, 2, 3, 4].map(k => words(t?.['Text' + k]?.v));
  const REPEATER = set('93 94'), COMPARATOR = set('149 150'), PISTON = set('29 33 34');
  const POWERED = set('55 69 75 76 77 131 143 149 150 151 152 178 218 306 307 308 309 310');
  // Which face of a block a saved direction points out of: down, up, north, south, west, east.
  const FACE_OF = [5, 0, 4, 3, 2, 1], OPPOSITE = [5, 2, 1, 4, 3, 0];
  // Turns something built pointing up so that it points down, north, south, west or east instead.
  const POINT = [p => [p[0], 16 - p[1], 16 - p[2]], p => p, p => [p[0], p[2], 16 - p[1]], p => [p[0], 16 - p[2], p[1]], p => [16 - p[1], p[0], p[2]], p => [p[1], 16 - p[0], p[2]]];
  const torchUv = (fi, c) => (fi === 0 || fi === 5 ? [7 + c[0] * 2, 6 + c[2] * 2] : [7 + c[fi < 3 ? 2 : 0] * 2, 6 + (1 - c[1]) * 5]);
  function parts(b, d, t, id, data) {
    if (b === 55) {
      let mask = 0;
      const out = [], open = !opaque(id(0, 1, 0));
      [[0, -1], [1, 0], [0, 1], [-1, 0]].forEach(([dx, dz], i) => {
        const o = id(dx, 0, dz), aligned = (data(dx, 0, dz) & 1) === (dx ? 1 : 0);
        const climbs = open && id(dx, 1, dz) === 55;
        if (POWERED.has(o) || (REPEATER.has(o) && aligned) || climbs || (!opaque(o) && id(dx, -1, dz) === 55)) mask |= 1 << i;
        if (climbs && opaque(o)) {
          const box = [[0, 0, 0, 16, 16, 1], [15, 0, 0, 16, 16, 16], [0, 0, 15, 16, 16, 16], [0, 0, 0, 1, 16, 16]][i], show = [3, 2, 4, 1][i];
          out.push({ box, tile: fi => (fi === show ? t.wire[5] : null) });
        }
      });
      out.unshift({ box: [0, 0, 0, 16, 1, 16], tile: fi => (fi === 0 ? t.wire[mask] : null) });
      return { list: out, rgb: [75 + d * 12, 0, 0] };
    }
    if (REPEATER.has(b) || COMPARATOR.has(b)) {
      const on = b === 94 || b === 150 ? 1 : 0, top = (COMPARATOR.has(b) ? t.comparator : t.repeater)[on], back = 6 + (d >> 2) * 2;
      const torches = COMPARATOR.has(b) ? [[4, 2, 11, 6, 7, 13], [10, 2, 11, 12, 7, 13], [7, 2, 2, 9, 7, 4]] : [[7, 2, 2, 9, 7, 4], [7, 2, back, 9, 7, back + 2]];
      return { turn: (d & 3) * 4, list: [{ box: [0, 0, 0, 16, 2, 16], tile: fi => (fi === 0 ? top : t.slab) }, ...torches.map(box => ({ box, tile: fi => (fi === 5 ? null : t.torch[on]), uv: torchUv }))] };
    }
    if (PISTON.has(b)) {
      const point = POINT[(d & 7) > 5 ? 1 : d & 7], p = t.piston;
      if (b === 34) {
        const face = d & 8 ? p.sticky : p.top;
        return { point, list: [{ box: [0, 12, 0, 16, 16, 16], tile: fi => (fi === 0 ? face : fi === 5 ? p.top : p.side) },
          { box: [6, -4, 6, 10, 12, 10], tile: fi => (fi === 0 || fi === 5 ? null : p.side), uv: (fi, c) => [c[1] * 16, c[fi < 3 ? 2 : 0] * 4] }] };
      }
      const out = d & 8, face = out ? p.inner : b === 29 ? p.sticky : p.top;
      return { point, list: [{ box: [0, 0, 0, 16, out ? 12 : 16, 16], tile: fi => (fi === 0 ? face : fi === 5 ? p.bottom : p.side) }] };
    }
    return null;
  }
  function gate(d, inWall) {
    const facing = d & 3, out = [[0, 5, 7, 2, 16, 9], [14, 5, 7, 16, 16, 9]];
    if (d & 4) {
      const front = facing === 0 || facing === 3, z = (a, b) => (front ? [a, b] : [16 - b, 16 - a]);
      for (const x of [0, 14]) for (const [y0, y1, a, b] of [[6, 9, 9, 13], [12, 15, 9, 13], [6, 15, 13, 15]]) { const [z0, z1] = z(a, b); out.push([x, y0, z0, x + 2, y1, z1]); }
    } else out.push([6, 6, 7, 8, 15, 9], [8, 6, 7, 10, 15, 9], [2, 6, 7, 6, 9, 9], [2, 12, 7, 6, 15, 9], [10, 6, 7, 14, 9, 9], [10, 12, 7, 14, 15, 9]);
    const drop = inWall ? 3 : 0;
    return out.map(q => (facing & 1 ? [q[2], q[1] - drop, q[0], q[5], q[4] - drop, q[3]] : [q[0], q[1] - drop, q[2], q[3], q[4] - drop, q[5]]));
  }
  const PANE = set('101 102 160');
  const FLAT = set('55 70 72 93 94 111 132 147 148 149 150 171 301 302 303 304 305');
  // Pressure plates stop a sixteenth short of their block's edges.
  const PLATES = set('70 72 147 148 301 302 303 304 305');
  const TRAPDOOR = set('96 167 274 275 276 277 278');
  const BUTTON = set('77 143 306 307 308 309 310');
  const WALL = set('65 68 342 343 344 345 346');
  const POST = set('63 337 338 339 340 341');
  const SEE = set('18 20 52 79 95 106 161 212 320');
  // Boxes against the block they hang on, by data value.
  const BUTTONS = [[5, 14, 6, 11, 16, 10], [0, 6, 5, 2, 10, 11], [14, 6, 5, 16, 10, 11], [5, 6, 0, 11, 10, 2], [5, 6, 14, 11, 10, 16], [5, 0, 6, 11, 2, 10]];
  const ON_WALL = { 2: [0, 0, 15, 16, 16, 16], 3: [0, 0, 0, 16, 16, 1], 4: [15, 0, 0, 16, 16, 16], 5: [0, 0, 0, 1, 16, 16] };
  const FULL = [[0, 0, 0, 16, 16, 16]];
  const DOORS = set('64 71 193 194 195 196 197');
  const GATES = set('107 183 184 185 186 187');
  // Blocks that are one box smaller than a full block.
  const SIZED = { 54: [1, 0, 1, 15, 14, 15], 130: [1, 0, 1, 15, 14, 15], 146: [1, 0, 1, 15, 14, 15], 140: [5, 0, 5, 11, 6, 11],
    151: [0, 0, 0, 16, 6, 16], 178: [0, 0, 0, 16, 6, 16], 120: [0, 0, 0, 16, 13, 16], 116: [0, 0, 0, 16, 12, 16], 208: [0, 0, 0, 16, 15, 16], 60: [0, 0, 0, 16, 15, 16],
    92: [1, 0, 1, 15, 8, 15], 119: [0, 6, 0, 16, 12, 16] };
  // A banner on a wall is a bar and the cloth hanging from it; a standing one is a pole, a bar and the cloth.
  const BANNERS = {
    2: [[1, 13, 14, 15, 15, 16], [1, -14, 13, 15, 15, 14]], 3: [[1, 13, 0, 15, 15, 2], [1, -14, 2, 15, 15, 3]],
    4: [[14, 13, 1, 16, 15, 15], [13, -14, 1, 14, 15, 15]], 5: [[0, 13, 1, 2, 15, 15], [2, -14, 1, 3, 15, 15]],
  };
  const STANDING = [[7, 0, 7, 9, 28, 9], [1, 28, 7, 15, 30, 9], [1, 2, 9, 15, 30, 10]];
  // A door panel by the side it is on: west, north, east, south.
  const PANELS = [[0, 0, 0, 3, 16, 16], [0, 0, 0, 16, 16, 3], [13, 0, 0, 16, 16, 16], [0, 0, 13, 16, 16, 16]];
  // Blocks built from parts of their own. A part is a box, one face of a box (face), or four loose corners (quad); tile is a picture number,
  // or one for each face. Sizes are sixteenths of the block, data means what it does in the save.
  // Turns a box clockwise, seen from above, by quarter turns: built facing south it then faces west, north or east.
  function spun(b, turns) {
    let [x0, y0, z0, x1, y1, z1] = b;
    for (let i = 0; i < (turns & 3); i++) [x0, z0, x1, z1] = [16 - z1, x0, 16 - z0, x1];
    return [x0, y0, z0, x1, y1, z1];
  }
  const CROPS = set('59 115 141 142 207');
  // The game's own models (tex.models, made by bench/blockmodels.py): elements [box, faces, tilt?]. A face is [picture, u0, v0, u1, v1, quarter turns]
  // in the order of FACES; tilt is [axis, degrees, x, y, z, rescale]. Gives loose faces, turned as the block's state turns them: x first, then y.
  const made = new WeakMap();
  function model3(models, name, x = 0, y = 0) {
    let cache = made.get(models);
    if (!cache) made.set(models, cache = new Map());
    const key = name + ' ' + x + ' ' + y;
    let out = cache.get(key);
    if (out) return out;
    out = [];
    for (const [box, faces, tilt] of models[name] || []) faces.forEach((face, fi) => {
      if (!face) return;
      const [tile, u0, v0, u1, v1, r = 0] = face, uv = [[u0, v0], [u0, v1], [u1, v1], [u1, v0]];
      const quad = corners3(box, fi).map(p => {
        if (tilt) {
          const [axis, angle, ox, oy, oz, rescale] = tilt, a = angle * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), k = rescale ? 1 / c : 1;
          const i = (axis + 1) % 3, j = (axis + 2) % 3, o = [ox, oy, oz], q = [...p];
          q[i] = o[i] + ((p[i] - o[i]) * c - (p[j] - o[j]) * s) * k;
          q[j] = o[j] + ((p[i] - o[i]) * s + (p[j] - o[j]) * c) * k;
          p = q;
        }
        for (let t = 0; t < x / 90; t++) p = [p[0], p[2], 16 - p[1]];
        for (let t = 0; t < y / 90; t++) p = [16 - p[2], p[1], p[0]];
        // A sheet a hair inside its block stays a sixteenth in, so it does not flicker against the neighbor's face.
        return p.map(v => (v > 0 && v < .5 ? 1 : v));
      });
      const [a, b, c] = quad, e = [0, 1, 2].map(i => b[i] - a[i]), g = [0, 1, 2].map(i => c[i] - a[i]);
      const n = [e[1] * g[2] - e[2] * g[1], e[2] * g[0] - e[0] * g[2], e[0] * g[1] - e[1] * g[0]], size = Math.hypot(...n);
      if (size < 1e-6) return;
      const way = FACES.findIndex(q => q.n[0] * n[0] + q.n[1] * n[1] + q.n[2] * n[2] > size * .999);
      // A face flat on the side of its block is not seen from behind a solid neighbor.
      const axis = way < 0 ? -1 : FACES[way].n.findIndex(v => v), edge = way >= 0 && quad.every(p => Math.abs(p[axis] - (FACES[way].n[axis] > 0 ? 16 : 0)) < .02);
      out.push({ quad, uvs: [0, 1, 2, 3].map(i => uv[(i + r) % 4]), tile, f: way < 0 ? 6 : way, cull: edge ? FACES[way].n : null });
    });
    cache.set(key, out);
    return out;
  }
  // The corners of one face of a box, top left first as seen from outside, then down and around.
  function corners3([x0, y0, z0, x1, y1, z1], fi) {
    const a = [x0, y1, z0], b = [x0, y1, z1], c = [x1, y1, z1], d = [x1, y1, z0], low = p => [p[0], y0, p[2]];
    return [[a, b, c, d], [c, low(c), low(d), d], [a, low(a), low(b), b], [b, low(b), low(c), c], [d, low(d), low(a), a], [low(b), low(a), low(d), low(c)]][fi];
  }
  // Which of the four sides of a block a plane stands on: south, west, north, east, the order vines keep their bits in.
  const SIDE_PLANE = [[0, 0, 15.2, 16, 16, 15.2], [0.8, 0, 0, 0.8, 16, 16], [0, 0, 0.8, 16, 16, 0.8], [15.2, 0, 0, 15.2, 16, 16]];
  const POTTED = { red_flower: 38, poppy: 38, yellow_flower: 37, dandelion: 37, sapling: 6, brown_mushroom: 39, red_mushroom: 40, deadbush: 32, tallgrass: 31, cactus: 81 };
  // Quarter turns in degrees for a model drawn facing north, by data 0 south, 1 west, 2 north, 3 east.
  const north = d => ((d + 2) & 3) * 90;
  // What holds a bell or a grindstone, which the save does not say: the floor, else the ceiling, else a wall.
  const hung = m => (OPAQUE[m.near(0, -1, 0)] ? 'floor' : OPAQUE[m.near(0, 1, 0)] ? 'ceiling' : 'wall');
  const CORAL = ['tube', 'brain', 'bubble', 'fire', 'horn'];
  // The four ways a side can face, turning clockwise from north.
  const SIDES = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  const MODELS = {
    // A lever by the way it is on: the floor (5 along z, 6 along x), the ceiling (7 and 0) or a wall. Off uses the game's lever_on.
    69: (d, t) => {
      const way = d & 7, name = d & 8 ? 'lever' : 'lever_on';
      if (way === 5 || way === 6) return t.model(name, 0, way === 6 ? 90 : 0);
      if (way === 7 || way === 0) return t.model(name, 180, way === 0 ? 90 : 0);
      return t.model(name, 90, { 1: 90, 2: 270, 3: 180, 4: 0 }[way] ?? 0);
    },
    // Cactus sides stand a sixteenth in, and keep their full width, so the spines meet at the corners.
    81: (d, t, m) => [0, 5, 1, 2, 3, 4].filter(fi => !((fi === 0 && m.near(0, 1, 0) === 81) || (fi === 5 && m.near(0, -1, 0) === 81)))
      .map(fi => ({ face: fi, box: fi === 1 || fi === 2 ? [1, 0, 0, 15, 16, 16] : fi > 2 && fi < 5 ? [0, 0, 1, 16, 16, 15] : [0, 0, 0, 16, 16, 16], tile: t.of(81)[FACES[fi].t] })),
    // Vines lie flat on the sides their bits name, and under a solid block above.
    106: (d, t, m) => {
      const tile = t.side(106), out = [];
      for (let i = 0; i < 4; i++) if (d & (1 << i)) out.push({ face: i === 0 ? 4 : i === 1 ? 1 : i === 2 ? 3 : 2, box: SIDE_PLANE[i], tile, both: true });
      if (!d || OPAQUE[m.near(0, 1, 0)]) out.push({ face: 5, box: [0, 15.2, 0, 16, 15.2, 16], tile, both: true });
      return out;
    },
    // A brewing stand, with each of its three arms holding a bottle or not.
    117: (d, t) => [...t.model('brewing_stand'), ...[0, 1, 2].flatMap(i => t.model('brewing_stand_' + (d & (1 << i) ? 'bottle' : 'empty') + i))],
    // Cocoa hangs against the log it grows on, bigger as it ripens.
    127: (d, t) => {
      const age = Math.min(2, d >> 2), w = 4 + age * 2, h = 5 + age * 2, tile = t.side(127, d);
      const box = [8 - w / 2, 12 - h, 15 - w, 8 + w / 2, 12, 15];
      return [{ box: spun(box, d & 3), tile, uv: (fi, p, c) => (fi === 0 || fi === 5 ? [c[0] * w, c[2] * w] : [15 - w + c[fi < 3 ? 2 : 0] * w, 4 + (1 - c[1]) * h]) },
        { box: spun([7, 12, 12, 9, 13, 16], d & 3), tile: t.side(17) }];
    },
    // A tripwire hook points away from the wall it is on. Data 4 is strung, 8 is pulled.
    131: (d, t) => t.model('tripwire_hook' + (d & 4 ? '_attached' : '') + (d & 8 ? '_on' : ''), 0, north(d & 3)),
    // The dragon egg narrows in steps toward the top.
    122: (d, t) => [[6, 15, 10, 16], [5, 14, 11, 15], [4, 13, 12, 14], [3, 11, 13, 13], [2, 8, 14, 11], [1, 3, 15, 8], [2, 1, 14, 3], [3, 0, 13, 1]].map(([a, y0, b, y1]) => ({ box: [a, y0, a, b, y1, b], tile: t.side(122) })),
    // Anvil: foot, waist and face. Data 1 and 3 lie east to west.
    145: (d, t) => [[2, 0, 2, 14, 4, 14], [4, 4, 3, 12, 5, 13], [6, 5, 4, 10, 10, 12], [3, 10, 0, 13, 16, 16]].map((box, i) => ({ box: spun(box, d & 1), tile: fi => t.of(145, d)[i === 3 && fi === 0 ? 0 : 1],
      uv: i === 3 && d & 1 ? (fi, p) => (fi === 0 || fi === 5 ? [p[2], 16 - p[0]] : [fi < 3 ? p[2] : p[0], 16 - p[1]]) : undefined })),
    // Turtle eggs, one to four; data adds 4 for each crack.
    279: (d, t) => t.model((['', 'slightly_cracked_', 'very_cracked_'][d >> 2] || '') + ['', 'two_', 'three_', 'four_'][d & 3] + 'turtle_egg' + (d & 3 ? 's' : '')),
    // A composter, filled as far as its level; 8 is ready.
    351: (d, t) => [...t.model('composter'), ...((d & 15) ? t.model('composter_contents' + ((d & 15) > 7 ? '_ready' : d & 15)) : [])],
    359: (d, t, m) => {
      const on = hung(m), ceiling = on === 'ceiling';
      return t.model('grindstone', on === 'floor' ? 0 : ceiling ? 180 : 90, ceiling ? (north(d & 3) + 180) % 360 : north(d & 3));
    },
    360: (d, t) => t.model('stonecutter', 0, north(d & 3)),
    // A campfire is lit when data has the 4.
    361: (d, t) => t.model(d & 4 ? 'campfire' : 'campfire_off', 0, (d & 3) * 90),
    // Sea pickles, one to four; data 4 is a dead one, out of water.
    271: (d, t) => t.model(['', 'two_', 'three_', 'four_'][d & 3] + (d & 4 ? 'dead_' : '') + 'sea_pickle' + (d & 3 ? 's' : '')),
    // Bamboo: a stalk, thicker once grown, with leaves on the top two of a tall one.
    319: (d, t, m) => {
      const leaves = m.near(0, -1, 0) !== 319 ? null : m.near(0, 1, 0) !== 319 ? 'large' : m.near(0, 2, 0) !== 319 ? 'small' : null;
      return [...t.model('bamboo1_age' + (d & 1)), ...(leaves ? t.model('bamboo_' + leaves + '_leaves') : [])];
    },
    // Scaffolding that stands out from its support has a floor of its own.
    320: (d, t, m) => t.model((d & 7) && !OPAQUE[m.near(0, -1, 0)] && m.near(0, -1, 0) !== 320 ? 'scaffolding_unstable' : 'scaffolding_stable'),
    348: (d, t) => t.model('lectern', 0, north(d & 3)),
    354: (d, t, m) => {
      const on = hung(m);
      if (on !== 'wall') return [...t.model('bell_' + on, 0, north(d & 3)), ...t.model('bell_body')];
      // A bar to one wall, or between two.
      const side = SIDES.findIndex(([x, z]) => OPAQUE[m.near(x, 0, z)]), dir = side < 0 ? north(d & 3) / 90 : side;
      const between = side >= 0 && OPAQUE[m.near(-SIDES[side][0], 0, -SIDES[side][1])];
      return [...t.model(between ? 'bell_between_walls' : 'bell_wall', 0, ((dir + 3) & 3) * 90), ...t.model('bell_body')];
    },
    349: (d, t) => t.model(d & 1 ? 'lantern_hanging' : 'lantern'),
    256: (d, t) => t.model('conduit'),
    // An end rod by the way it points: down, up, north, south, west, east.
    198: (d, t) => t.model('end_rod', ...([[180, 0], [0, 0], [90, 0], [90, 180], [90, 270], [90, 90]][d & 7] || [0, 0])),
    // A hopper's spout turns toward what it feeds: data 2 north, 3 south, 4 west, 5 east, else down.
    154: (d, t) => { const y = { 2: 0, 3: 180, 4: 270, 5: 90 }[d & 7]; return y === undefined ? t.model('hopper') : t.model('hopper_side', 0, y); },
    // A cauldron, with its water when it has some: data 1 to 3. The water takes the flat water color.
    118: (d, t) => {
      const list = t.model(d & 3 ? 'water_cauldron_' + ['level1', 'level2', 'full'][(d & 3) - 1] : 'cauldron');
      return d & 3 ? list.map(p => (p.tile === t.side(9) ? { ...p, water: true } : p)) : list;
    },
    // Coral fans lie on the floor, or stick out of a wall when there is nothing under them.
    264: (d, t, m) => fan(d & 7, false, null, t, m),
    265: (d, t, m) => fan(d & 7, true, null, t, m),
    // The wall fans: two kinds to a number; data 1 is the second kind, 2 is dead, then the way it faces: west, east, north, south.
    266: (d, t, m) => fan(d & 1, !!(d & 2), (d >> 2) & 3, t, m),
    267: (d, t, m) => fan(2 + (d & 1), !!(d & 2), (d >> 2) & 3, t, m),
    268: (d, t, m) => fan(4, !!(d & 2), (d >> 2) & 3, t, m),
    // Fire on the ground burns on all four sides of its block; over a drop it licks the solid sides.
    51: (d, t, m) => {
      const around = SIDES.map(([x, z]) => OPAQUE[m.near(x, 0, z)]), floor = OPAQUE[m.near(0, -1, 0)] || !around.includes(1);
      return [...(floor ? t.model('fire_floor0') : []), ...[0, 1, 2, 3].flatMap(i => (floor || around[i] ? t.model('fire_side0', 0, i * 90) : []))];
    },
    104: (d, t, m) => stem(104, d, t, m),
    105: (d, t, m) => stem(105, d, t, m),
    // A flower pot and what grows in it.
    140: (d, t, m) => {
      const pot = t.side(140), out = [[5, 0, 5, 11, 6, 6], [5, 0, 10, 11, 6, 11], [5, 0, 6, 6, 6, 10], [10, 0, 6, 11, 6, 10]].map(box => ({ box, tile: pot }));
      out.push({ face: 0, box: [6, 0, 6, 10, 4, 10], tile: t.side(3) });
      const item = m.tile?.Item?.v, plant = typeof item === 'string' ? POTTED[item.replace('minecraft:', '')] : item;
      if (plant > 0) for (const [a, b] of [[5, 11], [11, 5]]) out.push({ quad: [[5, 4, a], [11, 4, b], [11, 16, b], [5, 16, a]], uvs: [[0, 16], [16, 16], [16, 0], [0, 0]], tile: t.side(plant, m.tile.Data?.v || 0), both: true });
      return out;
    },
    // Chorus plant: a core with an arm to each thing it grows from or into.
    199: (d, t, m) => {
      const out = [{ box: [4, 4, 4, 12, 12, 12], tile: t.side(199) }];
      for (const [dx, dy, dz, box] of [[1, 0, 0, [12, 4, 4, 16, 12, 12]], [-1, 0, 0, [0, 4, 4, 4, 12, 12]], [0, 1, 0, [4, 12, 4, 12, 16, 12]], [0, -1, 0, [4, 0, 4, 12, 4, 12]], [0, 0, 1, [4, 4, 12, 12, 12, 16]], [0, 0, -1, [4, 4, 0, 12, 12, 4]]]) {
        const o = m.near(dx, dy, dz);
        if (o === 199 || o === 200 || (dy < 0 && o === 121)) out.push({ box, tile: t.side(199) });
      }
      return out;
    },
    // A nether portal is a thin sheet, along x or along z.
    90: (d, t, m) => {
      const x = d === 1 || (!d && (m.near(1, 0, 0) === 90 || m.near(-1, 0, 0) === 90));
      return (x ? [3, 4] : [1, 2]).map(face => ({ face, box: x ? [0, 0, 6, 16, 16, 10] : [6, 0, 0, 10, 16, 16], tile: t.side(90) }));
    },
  };
  // A coral fan: on the floor, or on a wall (way 0 west, 1 east, 2 north, 3 south; null to look for the wall).
  function fan(kind, dead, way, t, m) {
    const name = (dead ? 'dead_' : '') + (CORAL[kind] || 'tube') + '_coral';
    let y = way === null ? null : [270, 90, 0, 180][way];
    if (y === null && !OPAQUE[m.near(0, -1, 0)]) {
      const side = SIDES.findIndex(([x, z]) => OPAQUE[m.near(x, 0, z)]);
      if (side >= 0) y = ((side + 2) & 3) * 90;
    }
    return y === null ? t.model(name + '_fan') : t.model(name + '_wall_fan', 0, y);
  }
  // A stem: two crossed sheets, or, grown and beside its fruit (pumpkin or melon), bent over to it.
  function stem(id, d, t, m) {
    const fruit = id === 104 ? [86, 257] : [103];
    const side = d === 7 ? SIDES.findIndex(([x, z]) => fruit.includes(m.near(x, 0, z))) : -1;
    if (side >= 0) return t.model('attached_' + (id === 104 ? 'pumpkin' : 'melon') + '_stem', 0, ((side + 1) & 3) * 90);
    return [[[0, 0], [16, 16]], [[0, 16], [16, 0]]].map(([[x0, z0], [x1, z1]]) => ({ quad: [[x0, 16, z0], [x0, 0, z0], [x1, 0, z1], [x1, 16, z1]], uvs: [[0, 0], [0, 16], [16, 16], [16, 0]], tile: t.side(id, d), both: true }));
  }
  // A rail by its shape: 0 north-south, 1 east-west, 2 to 5 climbing east, west, north and south, 6 to 9 the four curves.
  function rail(shape, tile) {
    const ns = p => [p[0], p[2]], ew = p => [p[2], p[0]];
    const sheet = (points, uv) => ({ quad: points, uvs: points.map(uv), tile, both: true });
    if (shape >= 6) {
      // South-east, south-west, north-west, north-east: turns of the first, which is how the picture of a curve lies.
      return [{ quad: [[0, 1, 0], [0, 1, 16], [16, 1, 16], [16, 1, 0]].map(p => spun([...p, ...p], shape - 6).slice(0, 3)), uvs: [[0, 0], [0, 16], [16, 16], [16, 0]], tile, both: true }];
    }
    const high = (x, z) => 1 + [0, 0, x, 16 - x, 16 - z, z][shape];
    return [sheet([[0, 0], [0, 16], [16, 16], [16, 0]].map(([x, z]) => [x, high(x, z), z]), shape === 1 || shape === 2 || shape === 3 ? ew : ns)];
  }
  for (const id of [27, 28, 66, 157]) MODELS[id] = (d, t) => rail(id === 66 ? Math.min(d, 9) : Math.min(d & 7, 5), t.side(id, d));
  // The end portal's frame, with an eye in it when the data says so.
  MODELS[120] = (d, t) => [{ box: [0, 0, 0, 16, 13, 16], tile: fi => t.of(120)[fi === 0 ? 0 : fi === 5 ? 2 : 1] },
    ...(d & 4 ? [{ box: [4, 13, 4, 12, 16, 12], tile: t.of(120, d)[0] }] : [])];
  // Crops grow in four sheets, set a quarter in from each side, a sixteenth down into the farmland.
  for (const id of CROPS) MODELS[id] = (d, t) => [4, 12].flatMap(a => [
    { quad: [[0, -1, a], [16, -1, a], [16, 15, a], [0, 15, a]], uvs: [[0, 16], [16, 16], [16, 0], [0, 0]], tile: t.side(id, d), both: true },
    { quad: [[a, -1, 0], [a, -1, 16], [a, 15, 16], [a, 15, 0]], uvs: [[0, 16], [16, 16], [16, 0], [0, 0]], tile: t.side(id, d), both: true }]);
  const odd = id => id in MODELS || DOORS.has(id) || GATES.has(id) || id in SIZED || id === 176 || id === 177 || CROSS.has(id) || STAIRS.has(id) || SLABS.has(id) || TORCH.has(id) || FENCE.has(id) || PANE.has(id) || FLAT.has(id) || TRAPDOOR.has(id) || BUTTON.has(id) || WALL.has(id) || POST.has(id) || id === 78 || id === 144 || id === STONE_WALL || id === BED || REPEATER.has(id) || COMPARATOR.has(id) || PISTON.has(id);
  // The answers for every block number, so the loops over blocks look them up instead of asking a dozen lists each time.
  // ODD: not a plain whole block. OPAQUE: a whole block that nothing can be seen through.
  const ODD = new Uint8Array(65536), OPAQUE = new Uint8Array(65536);
  for (let id = 1; id < 65536; id++) { ODD[id] = odd(id) ? 1 : 0; OPAQUE[id] = !ODD[id] && !SEE.has(id) ? 1 : 0; }
  // Water (1) and lava (2) have shapes of their own: a surface that drops as they flow, and nothing against more of the same.
  const LIQUID = new Uint8Array(65536);
  for (const [id, kind] of [[8, 1], [9, 1], [10, 2], [11, 2]]) { LIQUID[id] = kind; OPAQUE[id] = 0; }
  // Kelp, seagrass and bubbles only ever stand in water, so their place is water too.
  const HOLDS = new Uint8Array(65536);
  for (const id of [258, 270, 272]) HOLDS[id] = 1;
  const opaque = id => OPAQUE[id] === 1;
  // Deeper water is a little darker and hides more of what is under it, in a few steps so that faces still join.
  const DEEP = [{ shade: 1, alpha: 168 }, { shade: .92, alpha: 188 }, { shade: .83, alpha: 208 }, { shade: .74, alpha: 226 }];
  const deep = n => DEEP[n > 6 ? 3 : n > 3 ? 2 : n > 1 ? 1 : 0];
  // A biome tint is three bytes in one number, 64 for unchanged, so it can go up to four times the picture's color.
  const PLAIN = 0x404040;
  // The one biome a grid is all of (255 marks columns not known), or -1 when it holds several. Then nothing needs mixing.
  function only(grid) {
    let one = 255;
    for (let i = 0; i < grid.length; i++) { const v = grid[i]; if (v === 255 || v === one) continue; if (one !== 255) return -1; one = v; }
    return one;
  }
  // The tint of one column, mixed with the columns around it so biomes run into each other. at(x, z) is the biome there, or 255.
  function blend(at, kind, x, z, shade = 1) {
    let r = 0, g = 0, b = 0, n = 0;
    for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
      const biome = at(x + dx, z + dz);
      if (biome === 255) continue;
      const f = PSE.biomes.factor(kind, biome);
      r += f[0]; g += f[1]; b += f[2]; n++;
    }
    if (!n) { r = g = b = n = 1; }
    const q = v => Math.min(252, Math.round(v / n * shade * 16) * 4);
    return q(r) | (q(g) << 8) | (q(b) << 16);
  }
  for (const id of [166, 217]) OPAQUE[id] = 0;
  // What a block is worth in a picture from far away: 0 nothing worth drawing, 1 a solid block, 2 glass or ice, which is seen through.
  const GLASSY = new Set([20, 79, 95, 212]), MASS = new Uint8Array(65536);
  for (let id = 1; id < 65536; id++) MASS[id] = GLASSY.has(id) ? 2 : OPAQUE[id] || id === 81 || id === 199 || id === 351 || id === 118 || id === 120 || (id >= 8 && id <= 11) || id === 18 || id === 161 || id === 52 || SLABS.has(id) || STAIRS.has(id) ? 1 : 0;
  // The ones parts() knows how to build.
  const BUILT = new Set([55, ...REPEATER, ...COMPARATOR, ...PISTON]);
  const WALL_FACE = { 2: 4, 3: 3, 4: 2, 5: 1 };
  function boxes(id, d, joins, door, at, above, at3) {
    if (id === BED) return bedBoxes(d);
    if (id === STONE_WALL) {
      const e = joins(1, 0), w = joins(-1, 0), so = joins(0, 1), no = joins(0, -1);
      if (!above && e && w && !so && !no) return [[0, 0, 5, 16, 14, 11]];
      if (!above && so && no && !e && !w) return [[5, 0, 0, 11, 14, 16]];
      const out = [[4, 0, 4, 12, 16, 12]];
      if (e) out.push([12, 0, 5, 16, 14, 11]);
      if (w) out.push([0, 0, 5, 4, 14, 11]);
      if (so) out.push([5, 0, 12, 11, 14, 16]);
      if (no) out.push([5, 0, 0, 11, 14, 4]);
      return out;
    }
    // A chest reaches over to the chest beside it, making one long box. Cake loses a slice at a time from the west.
    if (id === 54 || id === 146) {
      const box = [...SIZED[id]], along = d === 4 || d === 5 ? 2 : 0;
      for (const way of [-1, 1]) if (at3(along ? 0 : way, along ? way : 0) === id) box[along + (way > 0 ? 3 : 0)] = way > 0 ? 16 : 0;
      return [box];
    }
    if (id === 92) return [[1 + 2 * Math.min(6, d & 7), 0, 1, 15, 8, 15]];
    if (id in SIZED) return [SIZED[id]];
    if (DOORS.has(id)) { const [low, high] = door, f = low & 3; return [PANELS[low & 4 ? (f + (high & 1 ? 3 : 1)) & 3 : f]]; }
    if (GATES.has(id)) return gate(d, d & 1 ? joins(0, 1, STONE_WALL) || joins(0, -1, STONE_WALL) : joins(1, 0, STONE_WALL) || joins(-1, 0, STONE_WALL));
    if (id === 177) return BANNERS[d & 7] || BANNERS[2];
    if (id === 176) return STANDING;
    if (id === 144) return [[4, 0, 4, 12, 8, 12]];
    if (SLABS.has(id)) return [d & 8 ? [0, 8, 0, 16, 16, 16] : [0, 0, 0, 16, 8, 16]];
    if (STAIRS.has(id)) {
      const up = d & 4, y = up ? [0, 8] : [8, 16];
      return [up ? [0, 8, 0, 16, 16, 16] : [0, 0, 0, 16, 8, 16], ...steps(d, at).map(q => [q[0], y[0], q[1], q[2], y[1], q[3]])];
    }
    if (id === 78) return [[0, 0, 0, 16, ((d & 7) + 1) * 2, 16]];
    if (PLATES.has(id)) return [[1, 0, 1, 15, 1, 15]];
    if (FLAT.has(id)) return [[0, 0, 0, 16, 1, 16]];
    if (TORCH.has(id)) return [[7, 0, 7, 9, 10, 9]];
    if (BUTTON.has(id)) return [BUTTONS[d & 7] || BUTTONS[5]];
    if (WALL.has(id)) { const b = ON_WALL[d & 7] || ON_WALL[2]; return [id === 65 ? b : [b[0], 4, b[2], b[3], 12, b[5]]]; }
    if (POST.has(id)) return [[7, 0, 7, 9, 9, 9], [0, 9, 7, 16, 16, 9]];
    if (TRAPDOOR.has(id)) return [d & 4 ? OPEN[d & 3] : d & 8 ? [0, 13, 0, 16, 16, 16] : [0, 0, 0, 16, 3, 16]];
    if (FENCE.has(id) || PANE.has(id)) {
      const pane = PANE.has(id), a = pane ? 7 : 6, b = pane ? 9 : 10, out = [[a, 0, a, b, 16, b]];
      for (const [lo, hi] of pane ? [[0, 16]] : [[6, 9], [12, 15]]) {
        if (joins(1, 0)) out.push([b, lo, 7, 16, hi, 9]);
        if (joins(-1, 0)) out.push([0, lo, 7, a, hi, 9]);
        if (joins(0, 1)) out.push([7, lo, b, 9, hi, 16]);
        if (joins(0, -1)) out.push([7, lo, 0, 9, hi, a]);
      }
      return out;
    }
    return FULL;
  }
  const AO = [128, 176, 216, 255];
  // For each face and each of its corners: where the two blocks beside that corner and the one across it are.
  const AO_AT = FACES.map(f => {
    const axis = f.n[0] ? 0 : f.n[1] ? 1 : 2, [a1, a2] = [0, 1, 2].filter(a => a !== axis);
    return f.c.flatMap(c => {
      const p = [...f.n], q = [...f.n], r = [...f.n];
      p[a1] += c[a1] ? 1 : -1; q[a2] += c[a2] ? 1 : -1; r[a1] = p[a1]; r[a2] = q[a2];
      return [...p, ...q, ...r];
    });
  });
  // The two triangles of a face: along one diagonal, or along the other when the shading calls for it.
  const QUAD = [0, 1, 2, 0, 2, 3], FLIPPED = [1, 2, 3, 1, 3, 0], WHITE = [255, 255, 255];
  // The two directions a face spreads in, by face: x and z for top and bottom, z and y for east and west, x and y for south and north.
  // Which way a log or pillar lies: 0 along x, 2 along z, -1 for one that stands and for everything else.
  const LOGS = set('17 162 170 202 216 295 296 297 298 299 300');
  const lying = (b, d) => (LOGS.has(b) ? [-1, 0, 2, -1][(d >> 2) & 3] : b === 155 ? (d === 3 ? 0 : d === 4 ? 2 : -1) : -1);
  const SPREAD = [[0, 2], [2, 1], [2, 1], [0, 1], [0, 1], [0, 2]];
  // Covers the marked cells of a flat grid with as few rectangles as a greedy pass finds, none longer than 15 cells.
  function rectangles(cells, emit) {
    for (const key of [...cells].sort((a, b) => a - b)) {
      if (!cells.has(key)) continue;
      const a = key & 1023, b = key >> 10;
      let w = 1, h = 1;
      while (w < 15 && cells.has(key + w)) w++;
      grow: while (h < 15) {
        for (let i = 0; i < w; i++) if (!cells.has(key + h * 1024 + i)) break grow;
        h++;
      }
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) cells.delete(key + j * 1024 + i);
      emit(a, b, w, h);
    }
  }
  const GLASS = { 20: 1, 102: 1, 95: 140, 160: 140, 79: 170, 212: 170 };
  // s: {w, h, l, blocks, data, tiles?, wet?, biomes?}. wet marks blocks standing in water; biomes is a column of each, two further out. Its outer ring of columns is only looked at, so chunks join up without seams.
  // sign(lines) gives the number of the picture with that writing on it, or -1.
  function build(s, { origin, tex, color, ground = false, join = true, sign = () => -1 }) {
    const id = (x, y, z) => (y < 0 ? (ground ? 1 : 0) : x < 0 || z < 0 || y >= s.h || x >= s.w || z >= s.l ? 0 : s.blocks[(y * s.l + z) * s.w + x]);
    let buf = new ArrayBuffer(16 * 6 * 2048), i16 = new Int16Array(buf), u16 = new Uint16Array(buf), u8 = new Uint8Array(buf), n = 0;
    let glass = 0;
    const vertex = (px, py, pz, tile, u, v, light, face, rgb) => {
      if ((n + 1) * 16 > buf.byteLength) {
        const bigger = new ArrayBuffer(buf.byteLength * 2);
        new Uint8Array(bigger).set(u8);
        buf = bigger; i16 = new Int16Array(buf); u16 = new Uint16Array(buf); u8 = new Uint8Array(buf);
      }
      i16[n * 8] = px; i16[n * 8 + 1] = py; i16[n * 8 + 2] = pz; u16[n * 8 + 3] = tile;
      const o = n * 16;
      u8[o + 8] = u; u8[o + 9] = v; u8[o + 10] = light; u8[o + 11] = face;
      u8[o + 12] = rgb[0]; u8[o + 13] = rgb[1]; u8[o + 14] = rgb[2]; u8[o + 15] = glass;
      n++;
    };
    // The tint of each column, worked out when first asked for.
    const tints = new Map(), biomes = PSE.biomes && s.biomes, one = biomes ? only(biomes) : 255;
    const around = one < 0 ? (x, z) => biomeAt(x, z) : null, same = () => one;
    const biomeAt = (x, z) => (x < -2 || z < -2 || x >= s.w + 2 || z >= s.l + 2 ? 255 : biomes[(z + 2) * (s.w + 4) + x + 2]);
    const tintAt = (kind, x, z, shade = 1) => {
      const key = ((one < 0 ? z * s.w + x : 0) * 4 + kind) * 8 + DEEP.findIndex(d => d.shade === shade) + 1;
      let t = tints.get(key);
      if (t === undefined) tints.set(key, t = blend(around || same, kind, x, z, shade));
      return t;
    };
    const unpacked = t => [t & 255, (t >> 8) & 255, t >> 16];
    // The liquid in a cell: 1 water, 2 lava, 0 none. Waterlogged blocks count as water.
    const liquidAt = (x, y, z) => {
      const o = id(x, y, z);
      if (LIQUID[o]) return LIQUID[o];
      return o && (HOLDS[o] || s.wet?.[(y * s.l + z) * s.w + x]) ? 1 : 0;
    };
    // How high a liquid stands at one corner of its cell, in sixteenths: the average of the cells around the corner, as the game does it.
    const cornerAt = (kind, x, y, z) => {
      let sum = 0, n = 0;
      for (let dz = -1; dz <= 0; dz++) for (let dx = -1; dx <= 0; dx++) {
        if (liquidAt(x + dx, y + 1, z + dz) === kind) return 16;
        if (liquidAt(x + dx, y, z + dz) === kind) {
          const o = id(x + dx, y, z + dz), d = LIQUID[o] ? s.data[(y * s.l + z + dz) * s.w + x + dx] : 0, high = (8 - (d & 8 ? 0 : d)) / 9 * 16, weight = d === 0 || d & 8 ? 10 : 1;
          sum += high * weight; n += weight;
        } else if (!OPAQUE[id(x + dx, y, z + dz)]) n++;
      }
      return Math.round(sum / n);
    };
    // Water's top and flat sides, waiting to be joined like the faces of whole blocks.
    function liquid(kind, x, y, z) {
      const hidden = (dx, dy, dz) => {
        if (liquidAt(x + dx, y + dy, z + dz) === kind) return true;
        const o = id(x + dx, y + dy, z + dz);
        // Water is not drawn against ice or leaves, where the two faces would fight.
        return OPAQUE[o] === 1 || (kind === 1 && !dy && (o === 79 || o === 212 || o === 18 || o === 161));
      };
      const top = liquidAt(x, y + 1, z) !== kind;
      const show = [top, !hidden(1, 0, 0), !hidden(-1, 0, 0), !hidden(0, 0, 1), !hidden(0, 0, -1), !hidden(0, -1, 0)];
      if (!show.includes(true)) return;
      const high = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([cx, cz]) => (top ? cornerAt(kind, x + cx, y, z + cz) : 16));
      const tex2 = tex.map[kind === 1 ? 9 : 11] || [0, 0, 0];
      let rgb = WHITE, flags = 0, alpha = 0;
      if (kind === 1) {
        let n = 1;
        while (n < 7 && liquidAt(x, y - n, z) === 1) n++;
        const depth = deep(n);
        rgb = unpacked(tintAt(3, x, z, depth.shade)); flags = 24; alpha = depth.alpha;
      }
      const bx = (origin[0] + x) * 16, by = (origin[1] + y) * 16, bz = (origin[2] + z) * 16;
      // A still surface, seen from above, joins with its neighbours.
      const level = top && high[0] === high[1] && high[0] === high[2] && high[0] === high[3];
      const emit = (fi, order, face, tile) => {
        for (const k of order) {
          const c = FACES[fi].c[k], py = c[1] ? high[c[0] + c[2] * 2] : 0, axis = fi === 0 || fi === 5 ? 1 : fi < 3 ? 0 : 2;
          vertex(bx + c[0] * 16, by + py, bz + c[2] * 16, tile, (axis === 0 ? c[2] : c[0]) * 16, axis === 1 ? c[2] * 16 : 16 - py, 255, face | flags, rgb);
        }
      };
      glass = alpha;
      for (let fi = 0; fi < 6; fi++) {
        if (!show[fi]) continue;
        const tile = tex2[FACES[fi].t];
        if (fi === 0 && level && join) {
          const key = `w,${y},${high[0]},${tile},${rgb},${alpha},${flags}`;
          let g = flat.get(key);
          if (!g) flat.set(key, g = { fi, plane: y, tile, light: 255, rgb, glass: alpha, flags, top: high[0], cells: new Set() });
          g.cells.add(z * 1024 + x);
        } else emit(fi, QUAD, fi, tile);
      }
      // The surface is also seen from underneath, where there is air above it.
      if (top && kind === 1 && !id(x, y + 1, z)) {
        const under = [0, 3, 2, 0, 2, 1];
        if (!level || !join) return emit(0, under, 0, tex2[0]);
        const key = `u,${y},${high[0]},${rgb},${alpha}`;
        let g = flat.get(key);
        if (!g) flat.set(key, g = { fi: 0, plane: y, tile: tex2[0], light: 255, rgb, glass: alpha, flags, top: high[0], order: under, cells: new Set() });
        g.cells.add(z * 1024 + x);
      }
    }
    // What kind of head it is, and which way it is turned, is saved beside the blocks.
    const saved = { skull: new Map(), banner: new Map(), bed: new Map(), sign: new Map(), pot: new Map() }, skulls = saved.skull, banners = saved.banner;
    for (const t of s.tiles || []) {
      const kind = /(skull|banner|bed|sign|pot)$/i.exec(t.v.id?.v || '')?.[1].toLowerCase();
      if (kind) saved[kind].set(`${t.v.x.v},${t.v.y.v},${t.v.z.v}`, t.v);
    }
    // Faces of whole blocks that are lit evenly wait here, to be joined with their neighbours.
    const flat = new Map(), last = [[], [], [], [], [], []];
    // The block being worked on. The helpers below are made once and read these.
    let x = 0, y = 0, z = 0, b = 0, d = 0, tiles = null, facer = null, lean = null, turn = 0, sin = 0, cos = 1, lies = -1, own = null;
    const saidData = (dx, dy, dz) => (id(x + dx, y + dy, z + dz) ? s.data[((y + dy) * s.l + z + dz) * s.w + x + dx] : 0);
    const near = (dx, dy, dz) => id(x + dx, y + dy, z + dz);
    const leaned = p => { const out = Math.round(p[1] * 0.4) - 7; return [p[0] + lean[0] * out, p[1] + 3, p[2] + lean[1] * out]; };
    const turned = p => (turn ? [Math.round(8 + (p[0] - 8) * cos - (p[2] - 8) * sin), p[1], Math.round(8 + (p[0] - 8) * sin + (p[2] - 8) * cos)] : p);
    const lit = fi => {
      const n = FACES[fi].n;
      if (!turn || n[1]) return fi;
      const nx = n[0] * cos - n[2] * sin, nz = n[0] * sin + n[2] * cos;
      return Math.abs(nx) > Math.abs(nz) ? (nx > 0 ? 1 : 2) : (nz > 0 ? 3 : 4);
    };
    const joins = (dx, dz, only) => { const o = id(x + dx, y, z + dz); if (only) return o === only; return opaque(o) || (b === STONE_WALL ? o === STONE_WALL || GATES.has(o) : FENCE.has(o) || PANE.has(o) || o === 20 || o === 95); };
    // What a model may ask: a block's pictures.
    const pictures = {
      of: (id, data = 0) => tex.map[id + ':' + data] || tex.map[id] || [0, 0, 0],
      side: (id, data = 0) => pictures.of(id, data)[1],
      model: (name, x, y) => model3(tex.models || {}, name, x, y),
    };
    // Draws the parts of a block that has a model of its own.
    function model(list, bx, by, bz, rgb, face8) {
      const put = (p, tile, uv, face, color = rgb) => vertex(bx + Math.round(p[0]), by + Math.round(p[1]), bz + Math.round(p[2]), tile, Math.max(0, Math.round(uv[0])), Math.max(0, Math.round(uv[1])), 255, face | face8, color);
      const sheet = (points, uvs, tile, face, both, color) => {
        for (const k of QUAD) put(points[k], tile, uvs[k], face, color);
        if (both) for (const k of [0, 3, 2, 0, 2, 1]) put(points[k], tile, uvs[k], face);
      };
      for (const part of list) {
        if (part.quad) {
          if (part.cull && OPAQUE[near(part.cull[0], part.cull[1], part.cull[2])]) continue;
          // Water in a model takes the flat water color instead of the picture's.
          if (part.water) sheet(part.quad, part.uvs, part.tile, (part.f ?? 6) | 24, false, [64, 64, 64]);
          else sheet(part.quad, part.uvs, part.tile, part.f ?? 6, part.both);
          continue;
        }
        const box = part.box;
        for (let fi = 0; fi < 6; fi++) {
          if (part.face !== undefined && part.face !== fi) continue;
          const f = FACES[fi], axis = fi === 0 || fi === 5 ? 1 : fi < 3 ? 0 : 2;
          // A box with no thickness has only the two faces across it.
          if (part.face === undefined && [0, 1, 2].some(a => a !== axis && box[a] === box[a + 3])) continue;
          if ((f.n[axis] > 0 ? box[axis + 3] === 16 : box[axis] === 0) && OPAQUE[near(f.n[0], f.n[1], f.n[2])]) continue;
          const points = f.c.map(c => [box[c[0] ? 3 : 0], box[c[1] ? 4 : 1], box[c[2] ? 5 : 2]]);
          const uvs = points.map((p, k) => (part.uv ? part.uv(fi, p, f.c[k]) : [axis === 0 ? p[2] : p[0], axis === 1 ? p[2] : 16 - p[1]]));
          sheet(points, uvs, typeof part.tile === 'function' ? part.tile(fi) : part.tile, fi, part.both);
        }
      }
    }
    const beside = (dx, dz) => id(x + dx, y, z + dz);
    const at = dir => { const nx = x + STEP[dir][0], nz = z + STEP[dir][1], o = id(nx, y, nz); return [o, o ? s.data[(y * s.l + nz) * s.w + nx] : 0]; };
    const faceTile = (f, fi) => {
      if (lies >= 0) return tiles[f.n[lies] ? 0 : 1];
      // Some blocks have a picture for each face, by data: tex.six, in the order of FACES.
      if (own) return own[fi];
      if (!facer?.front) return tiles[f.t];
      const out = FACE_OF[d & 7] ?? 4;
      if (out === 0 || out === 5) return fi === out ? facer.up : facer.top;
      return fi === out ? facer.front : fi === OPPOSITE[out] ? facer.back : f.n[1] ? facer.top : facer.side;
    };
    const lights = [0, 0, 0, 0], p = [0, 0, 0], known = new Map();
    const blocks = s.blocks, row = s.w, layer = s.w * s.l;
    for (y = 0; y < s.h; y++) for (z = 1; z < s.l - 1; z++) for (x = 1; x < s.w - 1; x++) {
      const i = (y * s.l + z) * s.w + x;
      b = blocks[i];
      // Barriers and structure voids cannot be seen in the game.
      if (!b || b === 166 || b === 217) continue;
      // A whole block with nothing but opaque blocks, or more of itself, on all six sides shows no face,
      // so nothing about it is worked out. Anything with another shape is always looked at.
      if (!ODD[b]) {
        let o;
        if ((OPAQUE[o = blocks[i + 1]] || o === b) && (OPAQUE[o = blocks[i - 1]] || o === b) &&
          (OPAQUE[o = blocks[i + row]] || o === b) && (OPAQUE[o = blocks[i - row]] || o === b) &&
          y + 1 < s.h && (OPAQUE[o = blocks[i + layer]] || o === b) &&
          (OPAQUE[o = y ? blocks[i - layer] : ground ? 1 : 0] || o === b)) continue;
      }
      if (LIQUID[b]) { liquid(LIQUID[b], x, y, z); continue; }
      if (HOLDS[b] || s.wet?.[i]) liquid(1, x, y, z);
      glass = GLASS[b] || 0;
      d = s.data[i];
      let t = known.get(b * 256 + d);
      if (t === undefined) known.set(b * 256 + d, t = tex.map[b + ':' + d] || tex.map[b] || null);
      // A banner's color is saved beside the block and counts backwards, like dye. Without banner art it borrows wool.
      let cloth = null;
      if (b === 176 || b === 177) {
        const color = 15 - (banners.get(`${x},${y},${z}`)?.Base?.v ?? 15);
        t = tex.map['35:' + color] || tex.map[35] || t;
        cloth = tex.banners?.cloth[color];
      }
      if ((b === 119 || b === 209) && tex.portal) t = [tex.portal, tex.portal, tex.portal];
      // The upper half of a tall plant saves only that it is the upper half: the kind is in the block below.
      if (b === 175 && d & 8) {
        // With no lower half under it, as in the flat map's pictures, the data already names the kind.
        d = 8 | ((id(x, y - 1, z) === 175 ? s.data[((y - 1) * s.l + z) * s.w + x] : d) & 7);
        t = tex.map['175:' + (d & 7)] || t;
      }
      tiles = t || [0, 0, 0];
      own = tex.six?.[b]?.[d];
      let rgb = b === 55 ? [190 + d * 4, 20, 10] : t ? WHITE : color(b, d), tinted = 0;
      // Grass, leaves and vines take the color of their biome. The shader leaves the dirt on a grass block's side alone.
      const kind = biomes && t ? PSE.biomes.kind(b, d) : 0;
      if (kind) {
        const q = tintAt(kind, x, z);
        if (q !== PLAIN) { rgb = unpacked(q); tinted = 8; }
      }
      const bx = (origin[0] + x) * 16, by = (origin[1] + y) * 16, bz = (origin[2] + z) * 16;
      if (CROSS.has(b)) {
        for (const q of [[[0, 0], [16, 16]], [[0, 16], [16, 0]]]) {
          const c = [[q[0], 0], [q[1], 0], [q[1], 16], [q[0], 16]];
          for (const k of [0, 1, 2, 0, 2, 3, 0, 2, 1, 0, 3, 2]) { const [[px, pz], py] = c[k]; vertex(bx + px, by + py, bz + pz, own ? own[1] : tiles[1], k === 1 || k === 2 ? 16 : 0, 16 - py, 255, 6 | tinted, rgb); }
        }
        continue;
      }
      if (MODELS[b]) {
        lies = -1;
        model(MODELS[b](d, pictures, { near, tile: saved.pot.get(`${x},${y},${z}`) }), bx, by, bz, rgb, tinted);
        continue;
      }
      // front is the face that shows a face or writing; turn is how far a standing head or sign is rotated, in sixteenths of a circle.
      let head = null, shaped = null, writing = null;
      turn = 0;
      if (b === 144 && tex.skulls) {
        const t = skulls.get(`${x},${y},${z}`), type = t?.SkullType?.v || 0, wall = (d & 7) in WALL_FACE;
        head = tex.skulls[type] || tex.skulls[0];
        shaped = type !== 5 ? (wall ? HEAD_ON_WALL : HEAD_BOX) : wall ? DRAGON.map(q => [q[0], q[1] + 4, q[2], q[3], q[4] + 4, q[5], q[6]]) : DRAGON;
        turn = wall ? TURN_TO[WALL_FACE[d & 7]] : ((t?.Rot?.v || 0) + 8) & 15;
      }
      if (POST.has(b) || SIGN_WALL.has(b)) {
        const wall = SIGN_WALL.has(b), t = saved.sign.get(`${x},${y},${z}`), lines = signLines(t);
        shaped = wall ? SIGN_ON_WALL : SIGN_STANDING;
        turn = wall ? TURN_TO[WALL_FACE[d & 7] ?? 4] : d;
        const picture = lines.some(l => l.trim()) ? sign(lines) : -1;
        if (picture >= 0) writing = { layer: picture, z: wall ? 2 : 9, y: wall ? 4 : 8 };
      }
      if (b === 176) turn = d;
      const chest = tex.chests?.[b];
      const bedTiles = b === BED && tex.beds && (tex.beds.colors[saved.bed.get(`${x},${y},${z}`)?.color?.v ?? 14] || tex.beds.colors[14]);
      // Both halves of a door follow the bottom half for direction and the top half for the hinge.
      const door = DOORS.has(b) ? (d & 8 ? [id(x, y - 1, z) === b ? s.data[((y - 1) * s.l + z) * s.w + x] : 0, d] : [d, id(x, y + 1, z) === b ? s.data[((y + 1) * s.l + z) * s.w + x] : 0]) : null;
      lean = TORCH.has(b) && LEAN[d & 7];
      if (turn) { sin = Math.sin(turn * Math.PI / 8); cos = Math.cos(turn * Math.PI / 8); }
      const built = tex.parts && BUILT.has(b) && parts(b, d, tex.parts, near, saidData);
      if (built) {
        const a = (built.turn || 0) * Math.PI / 8, sa = Math.sin(a), ca = Math.cos(a);
        const place = built.point || (p => [Math.round(8 + (p[0] - 8) * ca - (p[2] - 8) * sa), p[1], Math.round(8 + (p[0] - 8) * sa + (p[2] - 8) * ca)]);
        for (const part of built.list) FACES.forEach((f, fi) => {
          const tile = part.tile(fi);
          if (tile == null) return;
          const o = place([8, 8, 8]), e = place(f.n.map(q => 8 + q * 8)), n = e.map((q, i) => Math.sign(q - o[i]));
          const face = FACES.findIndex(g => g.n.every((q, i) => q === n[i]));
          for (const k of QUAD) {
            const c = f.c[k], p = [0, 1, 2].map(i => part.box[i + (c[i] ? 3 : 0)]), axis = f.n[0] ? 0 : f.n[1] ? 1 : 2;
            const [u, v] = part.uv ? part.uv(fi, c) : [axis === 0 ? p[2] : p[0], axis === 1 ? p[2] : 16 - p[1]];
            const q = place(p);
            vertex(bx + q[0], by + q[1], bz + q[2], tile, u, v, 255, face < 0 ? 6 : face, built.rgb || rgb);
          }
        });
        continue;
      }
      facer = tex.parts?.[b];
      lies = lying(b, d);
      const shape = shaped || (ODD[b] ? boxes(b, d, joins, door, at, id(x, y + 1, z), beside) : FULL);
      for (let bi = 0; bi < shape.length; bi++) for (let fi = 0; fi < 6; fi++) {
        const box = shape[bi], f = FACES[fi];
        const axis = fi === 0 || fi === 5 ? 1 : fi < 3 ? 0 : 2;
        // The bark's grain runs up the picture, so on a lying log the picture is turned on its side where it would run across.
        const aside = lies === 0 ? axis !== 0 : lies === 2 && axis === 0;
        const edge = !lean && (!turn || axis === 1) && (f.n[axis] > 0 ? box[axis + 3] === 16 : box[axis] === 0);
        if (edge) {
          const other = id(x + f.n[0], y + f.n[1], z + f.n[2]);
          // Deep lava hides a face as stone does; its sunk surface does not.
          if (OPAQUE[other] || (other === b && box === FULL[0]) || (LIQUID[other] === 2 && (fi === 0 || liquidAt(x + f.n[0], y + f.n[1] + 1, z + f.n[2]) === 2))) continue;
        }
        const face = tinted && !(b === 2 && fi === 5) ? fi | 8 : fi, paint = tinted && face === fi ? WHITE : rgb;
        if (!edge) lights[0] = lights[1] = lights[2] = lights[3] = 255;
        else {
          const near4 = AO_AT[fi];
          for (let c = 0, o = 0; c < 4; c++, o += 9) {
            const s1 = opaque(id(x + near4[o], y + near4[o + 1], z + near4[o + 2])), s2 = opaque(id(x + near4[o + 3], y + near4[o + 4], z + near4[o + 5]));
            lights[c] = AO[s1 && s2 ? 0 : 3 - s1 - s2 - opaque(id(x + near4[o + 6], y + near4[o + 7], z + near4[o + 8]))];
          }
        }
        if (join && shape === FULL && lights[0] === lights[1] && lights[1] === lights[2] && lights[2] === lights[3]) {
          const [a1, a2] = SPREAD[fi], plane = axis === 0 ? x : axis === 1 ? y : z, tile = faceTile(f, fi);
          // Walls of blocks are not joined across a 16-block height, so sections can still be skipped on their own.
          const high = a2 === 1 ? (origin[1] + y) >> 4 : 0;
          // Mostly it joins the same faces as the last one in its plane, which is found without making a name.
          let g = last[fi][plane];
          if (!g || g.high !== high || g.tile !== tile || g.light !== lights[0] || g.rgb !== paint || g.glass !== glass || g.aside !== aside || g.flags !== face - fi) {
            const key = `${fi},${plane},${high},${tile},${lights[0]},${paint},${glass},${aside},${face}`;
            g = flat.get(key);
            if (!g) flat.set(key, g = { fi, plane, high, tile, light: lights[0], rgb: paint, glass, flags: face - fi, top: 16, aside, cells: new Set() });
            last[fi][plane] = g;
          }
          g.cells.add((a2 === 0 ? x : a2 === 1 ? y : z) * 1024 + (a1 === 0 ? x : a1 === 1 ? y : z));
          continue;
        }
        const order = lights[0] + lights[2] < lights[1] + lights[3] ? FLIPPED : QUAD;
        for (let j = 0; j < 6; j++) {
          const k = order[j], c = f.c[k];
          p[0] = box[c[0] ? 3 : 0]; p[1] = box[c[1] ? 4 : 1]; p[2] = box[c[2] ? 5 : 2];
          let u = axis === 0 ? p[2] : p[0], v = axis === 1 ? p[2] : 16 - p[1], tile = faceTile(f, fi);
          if (aside) [u, v] = [v, u];
          if (head) {
            [u, v] = FACE_UV[fi](c).map(q => q * 16);
            tile = head[box[6]][fi];
          }
          if (chest) {
            tile = chest[axis === 1 ? 0 : fi === (WALL_FACE[d] ?? 3) ? 1 : 2];
            // The pictures have a clear rim, which would show as a gap down the middle of a double chest.
            u = Math.max(1, Math.min(15, u)); if (axis === 1) v = Math.max(1, Math.min(15, v));
          }
          if (bedTiles) [tile, u, v] = bi || f.n[1] < 0 ? [tex.beds.leg, u, v] : bedFace(bedTiles, d, f, p);
          if (cloth != null) {
            const ua = axis === 0 ? 2 : 0, va = axis === 1 ? 2 : 1;
            u = c[ua] ? 16 : 0; v = (va === 1 ? !c[va] : c[va]) ? 16 : 0;
            tile = bi === (b === 176 ? 2 : 1) ? cloth : tex.banners.wood;
          }
          if (f.n[1] > 0 && TORCH.has(b)) v = p[2] - 1;
          const q = lean ? leaned(p) : turned(p);
          vertex(bx + q[0], by + q[1], bz + q[2], tile, u, v, lights[k], lit(fi) | (face - fi), paint);
        }
      }
      if (writing) for (const k of QUAD) {
        const c = FACES[3].c[k], q = turned([c[0] * 16, writing.y + c[1] * 8, writing.z]);
        vertex(bx + q[0], by + q[1], bz + q[2], 32768 + writing.layer, c[0] * 16, (1 - c[1]) * 16, 255, lit(3), WHITE);
      }
    }
    for (const g of flat.values()) {
      const f = FACES[g.fi], [a1, a2] = SPREAD[g.fi], axis = 3 - a1 - a2;
      glass = g.glass;
      rectangles(g.cells, (a, b, w, h) => {
        const from = [0, 0, 0], box = [0, 0, 0, 16, g.top, 16];
        from[a1] = a; from[a2] = b; from[axis] = g.plane;
        box[a1 + 3] = w * 16; box[a2 + 3] = h * 16;
        for (const k of g.order || QUAD) {
          const c = f.c[k], px = box[c[0] ? 3 : 0], py = box[c[1] ? 4 : 1], pz = box[c[2] ? 5 : 2], u = axis === 0 ? pz : px, v = axis === 1 ? pz : box[4] - py;
          vertex((origin[0] + from[0]) * 16 + px, (origin[1] + from[1]) * 16 + py, (origin[2] + from[2]) * 16 + pz,
            g.tile, g.aside ? v : u, g.aside ? u : v, g.light, g.fi | g.flags, g.rgb);
        }
      });
    }
    return { bytes: u8.slice(0, n * 16), count: n };
  }
  // What the signs in a box say, in the order build() asks sign() about them, so they can be numbered before it runs.
  function signsIn(s) {
    const found = new Map();
    for (const t of s.tiles || []) {
      if (!/sign$/i.test(t.v.id?.v || '')) continue;
      const x = t.v.x.v, y = t.v.y.v, z = t.v.z.v;
      if (x < 1 || x >= s.w - 1 || y < 0 || y >= s.h || z < 1 || z >= s.l - 1) continue;
      const i = (y * s.l + z) * s.w + x;
      if (POST.has(s.blocks[i]) || SIGN_WALL.has(s.blocks[i])) found.set(i, signLines(t.v));
    }
    return [...found.keys()].sort((a, b) => a - b).map(i => found.get(i)).filter(lines => lines.some(l => l.trim()));
  }
  // The six sides of what the camera matrix (column-major) can see, each as a, b, c, d: inside where ax + by + cz + d >= 0.
  // They are worked out once a frame and written over the same numbers every time.
  const frustum = new Float64Array(24);
  function planes(m, out = frustum) {
    let i = 0;
    for (let axis = 0; axis < 3; axis++) for (let side = 1; side >= -1; side -= 2) for (let k = 0; k < 4; k++) out[i++] = m[k * 4 + 3] + side * m[k * 4 + axis];
    return out;
  }
  // Is any part of box [x0, y0, z0, x1, y1, z1] inside all six?
  function seen(p, box) {
    for (let i = 0; i < 24; i += 4) {
      const a = p[i], b = p[i + 1], c = p[i + 2];
      if (a * box[a > 0 ? 3 : 0] + b * box[b > 0 ? 4 : 1] + c * box[c > 0 ? 5 : 2] + p[i + 3] < 0) return false;
    }
    return true;
  }
  const visible = (m, box) => seen(planes(m, new Float64Array(24)), box);
  // Moves a flying camera for dt seconds, by the keys that are held: WASD along the ground, Space up, Shift down.
  // Running goes to where the camera looks, up and down as well.
  function fly(cam, keys, dt, speed, run = false) {
    const on = k => (keys.has(k) ? 1 : 0), s = Math.sin(cam.yaw), c = Math.cos(cam.yaw);
    let ahead = on('KeyW') - on('KeyS'), rise = 0; const side = on('KeyD') - on('KeyA'), up = on('Space') - (on('ShiftLeft') || on('ShiftRight'));
    if (run) { rise = -ahead * Math.sin(cam.pitch); ahead *= Math.cos(cam.pitch); }
    cam.x += (ahead * s + side * c) * speed * dt;
    cam.z += (side * s - ahead * c) * speed * dt;
    cam.y += (up + rise) * speed * dt;
  }
  // Sorts a mesh's triangles into parts that can be skipped on their own: by 16 blocks of height, and by the way they face.
  // dir is 0 up, 1 east, 2 west, 3 south, 4 north, 5 down, and 6 for anything at an angle.
  // The faces come in as six corners each, a b c a c d, and are kept as the four different ones; corners() has the order to draw them in. A part's
  // first and count are still counted in the six.
  // x and z say where the mesh is, in blocks. A corner is a 16-bit number of sixteenths, which reaches 2,048 blocks from the middle of the world
  // and starts again past that. So the corners are kept from a base near the mesh, in steps of 2,048 blocks, and the view adds that base.
  // The bytes given are changed when the base is not the middle. The boxes are in blocks of the world.
  function split(bytes, x = 0, z = 0) {
    const p = new Int16Array(bytes.buffer, bytes.byteOffset, bytes.length / 2), groups = new Map(), faces = bytes.length / 96;
    const base = [Math.round(x / 2048) * 2048, Math.round(z / 2048) * 2048], add = [base[0], 0, base[1]];
    // 2,048 blocks is half of all the numbers there are, so moving by an odd count of them flips the highest bit.
    for (let k = 0; k < 3; k += 2) if (add[k] / 2048 & 1) for (let i = k; i < p.length; i += 8) p[i] ^= 0x8000;
    for (let f = 0; f < faces; f++) {
      const a = f * 48, b = a + 8, c = a + 16, d = a + 40;
      const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const dir = !nx && !nz && ny ? (ny > 0 ? 0 : 5) : !ny && !nz && nx ? (nx > 0 ? 1 : 2) : !nx && !ny && nz ? (nz > 0 ? 3 : 4) : 6;
      const glass = bytes[f * 96 + 15] > 0, key = (glass ? 1e6 : 0) + Math.floor(Math.min(p[a + 1], p[b + 1], p[c + 1], p[d + 1]) / 256) * 8 + dir;
      let g = groups.get(key);
      if (!g) groups.set(key, g = { dir, glass, faces: [], box: [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity] });
      g.faces.push(f);
      const box = g.box;
      for (let i = a; ; i = i === a ? b : i === b ? c : d) {
        for (let k = 0; k < 3; k++) {
          const v = p[i + k] / 16 + add[k];
          if (v < box[k]) box[k] = v;
          if (v > box[k + 3]) box[k + 3] = v;
        }
        if (i === d) break;
      }
    }
    const out = new Uint8Array(faces * 64), parts = [];
    let n = 0;
    for (const key of [...groups.keys()].sort((x, y) => x - y)) {
      const g = groups.get(key);
      parts.push({ dir: g.dir, glass: g.glass, box: g.box, first: n * 6, count: g.faces.length * 6 });
      for (const f of g.faces) { out.set(bytes.subarray(f * 96, f * 96 + 48), n * 64); out.set(bytes.subarray(f * 96 + 80, f * 96 + 96), n++ * 64 + 48); }
    }
    return { bytes: out, parts, base };
  }
  function corners(faces) {
    const out = new Uint32Array(faces * 6);
    for (let f = 0, i = 0, v = 0; f < faces; f++, v += 4) { out[i++] = v; out[i++] = v + 1; out[i++] = v + 2; out[i++] = v; out[i++] = v + 2; out[i++] = v + 3; }
    return out;
  }
  const FACING_AXIS = [1, 0, 0, 2, 2, 1], FACING_SIGN = [1, 1, -1, 1, -1, -1];
  // Is box all inside the six sides, and none of it past the fog? Then none of its parts has to be asked that.
  function whole(p, m, box, far) {
    for (let i = 0; i < 24; i += 4) {
      const a = p[i], b = p[i + 1], c = p[i + 2];
      if (a * box[a > 0 ? 0 : 3] + b * box[b > 0 ? 1 : 4] + c * box[c > 0 ? 2 : 5] + p[i + 3] < 0) return false;
    }
    const a = m[3], b = m[7], c = m[11];
    return a * box[a > 0 ? 3 : 0] + b * box[b > 0 ? 4 : 1] + c * box[c > 0 ? 5 : 2] + m[15] <= far;
  }
  // The ranges of a split mesh that can show up, seen from eye: written as first, count, first, count into mesh.drawn,
  // which is used again for every mesh. Gives how many there are. far is the depth at which fog hides everything.
  // all, when given, is a box around every part.
  function ranges(parts, p, m, eye, far, pass = false, sight = 65535, all = null) {
    if (parts.length * 2 > PSE.mesh.drawn.length) PSE.mesh.drawn = new Int32Array(parts.length * 4);
    const out = PSE.mesh.drawn;
    const inside = !!all && whole(p, m, all, far);
    let n = 0;
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i], dir = part.dir, box = part.box;
      if (!!part.glass !== pass || (part.span !== undefined && !(part.span & sight))) continue;
      if (dir < 6) {
        const axis = FACING_AXIS[dir];
        if (FACING_SIGN[dir] > 0 ? eye[axis] <= box[axis] : eye[axis] >= box[axis + 3]) continue;
      }
      if (!inside) {
        if (!seen(p, box)) continue;
        const a = m[3], b = m[7], c = m[11];
        if (a * box[a > 0 ? 0 : 3] + b * box[b > 0 ? 1 : 4] + c * box[c > 0 ? 2 : 5] + m[15] > far) continue;
      }
      if (n && out[n * 2 - 2] + out[n * 2 - 1] === part.first) out[n * 2 - 1] += part.count;
      else { out[n * 2] = part.first; out[n * 2 + 1] = part.count; n++; }
    }
    return n;
  }
  // The same as a list of [first, count].
  function draws(parts, m, eye, far, pass = false) {
    const n = ranges(parts, planes(m), m, eye, far, pass);
    return Array.from({ length: n }, (_, i) => [PSE.mesh.drawn[i * 2], PSE.mesh.drawn[i * 2 + 1]]);
  }
  // Where a click on the 3D view looks. nx and ny run from -1 to 1 across the screen, aspect is width over height.
  function ray(cam, nx, ny, aspect) {
    const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    const z = [-sy * cp, sp, cy * cp], x = [cy, 0, sy], y = [sy * sp, cp, -cy * sp], f = 1 / Math.tan(.5);
    const dir = [0, 1, 2].map(i => -z[i] + x[i] * nx * aspect / f + y[i] * ny / f), len = Math.hypot(...dir);
    return { eye: [cam.x, cam.y, cam.z].map((v, i) => v + z[i] * cam.dist), dir: dir.map(v => v / len) };
  }
  // Walks the ray one block at a time. Gives the first solid block and the side it was entered from.
  function pick(solid, eye, dir, max) {
    const at = eye.map(Math.floor), step = dir.map(Math.sign), face = [0, 0, 0];
    const gap = dir.map(d => (d ? Math.abs(1 / d) : Infinity));
    const next = dir.map((d, i) => (d ? (d > 0 ? at[i] + 1 - eye[i] : eye[i] - at[i]) * gap[i] : Infinity));
    for (let far = 0; far <= max;) {
      if (solid(...at)) return { at, face };
      const i = next[0] <= next[1] && next[0] <= next[2] ? 0 : next[1] <= next[2] ? 1 : 2;
      far = next[i]; next[i] += gap[i]; at[i] += step[i];
      face.fill(0); face[i] = -step[i] || 0;
    }
    return null;
  }
  // Built chunks, kept for every 3D view. The key says what is in the chunk and around it, so a change builds only that part again.
  const store = new Map(), size = v => (v.split?.bytes.byteLength || 0) + 200;
  let held = 0;
  // A chunk already built for this key, or nothing.
  function peek(key) {
    const v = key == null ? undefined : store.get(key);
    if (v) { store.delete(key); store.set(key, v); }
    return v;
  }
  function forget() { store.clear(); held = 0; }
  function cached(key, make) {
    if (key == null) return make();
    let v = store.get(key);
    if (v) { store.delete(key); store.set(key, v); return v; }
    store.set(key, v = make());
    held += size(v);
    // The one unused for longest goes first.
    for (const [k, old] of store) { if (held <= PSE.mesh.cacheLimit) break; store.delete(k); held -= size(old); }
    return v;
  }
  PSE.mesh = { lying, blend, only, deep, PLAIN, liquid: LIQUID, holds: HOLDS, mass: MASS, opaque: OPAQUE, faces: { FACES, QUAD, SPREAD }, build, visible, planes, seen, ranges, drawn: new Int32Array(512), fly, split, corners, draws, ray, pick, signsIn, peek, forget, cached, cacheLimit: 4e8 };
})();
