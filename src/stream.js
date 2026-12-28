// Which chunks of the 3D view get detail and which stay a flat overview, and what the graphics card may hold. Nothing here draws, so it can be tested.
//
// Every chunk is in one of three levels. 0 is the full mesh (textures, shapes, shading). 1 is flat-coloured blocks, joined into large faces
// (src/lod.js). 2 is no mesh of its own: the chunk is part of an overview tile, which always stays.
(() => {
  const PSE = (globalThis.PSE ||= {});
  // Distances are in blocks from the camera eye. Detail is not given up for distance alone: every chunk the fog lets you see gets the full mesh
  // while the budget has room, nearest first. Only what does not fit falls back to flat blocks (level 1) and then to the overview (level 2).
  // budget and overview are bytes of vertex buffers on the graphics card; share of the budget goes to full meshes at most, and near of it at least when the whole map is shown. hold is how much
  // farther a chunk may drift before it gives its level up, and a chunk already drawn in detail ranks a little nearer, so a camera standing on
  // the line does not make chunks trade places. guess0 and guess1 are the sizes assumed for a mesh before any has been built.
  const config = { reach: 1500, hold: 1.15, budget: 128e6, share: .75, near: .4, guess0: 100e3, guess1: 30e3, overview: 40e6, tile: 8, queue: 160, evict: .85 };

  // What to build next, most wanted first, and the level every chunk in reach is meant to have (the list's .levels, by chunk key).
  // entries have x, z, key and high (the highest block); have(entry) is the level drawn now (2 for none); inView(entry) says whether the camera
  // can see it; hasFlat(entry) whether a flat mesh is there. ctx can give reach (how far the fog lets anything show) and avg0 and avg1, the
  // average size of meshes built so far, and size(entry, level) the real size of one that has been built, or -1. What is planned stays under what
  // trim() goes down to: aiming at the limit itself would throw chunks out and put them back on every look. The order is: near and in view, in view farther out, near but not in view (so turning is smooth), the
  // rest, then flat meshes for detail that has been pushed out by the budget. Gives at most c.queue.
  function plan(entries, eye, have, inView, c = config, hasFlat = () => false, ctx = {}) {
    const reach = ctx.reach || c.reach, avg0 = Math.max(ctx.avg0 || c.guess0, 500), avg1 = Math.max(ctx.avg1 || c.guess1, 300), cand = [], sizeOf = ctx.size || (() => -1), all = c.budget * c.evict;
    for (const e of entries) {
      const dx = e.x * 16 + 8 - eye[0], dz = e.z * 16 + 8 - eye[2], dy = (e.high || 0) / 2 - eye[1], dist = Math.hypot(dx, dy, dz), had = have(e);
      if (dist > reach * (had < 2 ? c.hold : 1)) continue;
      cand.push({ e, dist, had, rank: dist * (had === 0 ? .9 : had === 1 ? .95 : 1) });
    }
    cand.sort((a, b) => a.rank - b.rank);
    const levels = new Map(), out = [], flat = it => { const b = sizeOf(it.e, 1); return b < 0 ? avg1 : b; };
    // With whole, full meshes leave room for flat blocks on every chunk behind them, but always get a part of it, so what is near is never flat.
    // When flat blocks do not fit everywhere either, it is the share again: more chunks than that would only make every frame slower.
    let left = c.whole ? cand.reduce((n, it) => n + flat(it), 0) : 0;
    const cap0 = all * (c.whole && left <= all ? c.near : c.share);
    let s0 = 0, s1 = 0, full0 = false, full1 = false;
    for (const it of cand) {
      // Everything from here on is the overview, and a chunk without a level is that too.
      if (full1) break;
      let level = 2, b0 = sizeOf(it.e, 0);
      const b1 = flat(it);
      if (b0 < 0) b0 = avg0;
      left -= b1;
      // Once one does not fit, nothing farther gets that level either, so there is one edge and not a scatter of small chunks past it.
      if (!full0 && (s0 + b0 <= cap0 || (c.whole && s0 + b0 + left <= all))) { level = 0; s0 += b0; } else { full0 = true; if (!full1 && s0 + s1 + b1 <= all) { level = 1; s1 += b1; } else full1 = true; }
      levels.set(it.e.key, level);
      const { e, dist, had } = it;
      // Wanted better than drawn, or detail pushed out by the budget that has no flat mesh yet.
      if (level > 1 || !(had > level || (had === 0 && level === 1 && !hasFlat(e)))) continue;
      const seen = inView(e), down = had < level, near = dist < reach * .4;
      out.push({ e, level, dist, rank: (down ? 4 : (seen ? (near ? 0 : 1) : near ? 2 : 3)) * 1e7 + dist });
    }
    out.sort((a, b) => a.rank - b.rank);
    if (out.length > c.queue) out.length = c.queue;
    out.levels = levels;
    return out;
  }

  // The bytes handed to the graphics card, owner by owner and piece by piece. When the total is over the limit the pieces its owners rank as most
  // expendable are let go, down to a little under the limit so it does not trim on every upload.
  // An owner has rank(id) (higher is let go first, null or -Infinity never) and release(id), which must call remove().
  class Ledger {
    constructor(limit) { this.limit = limit; this.entries = new Map(); this.total = 0; this.peak = 0; this.released = 0; }
    key(owner, id) { return owner.uid + ':' + id; }
    add(owner, id, bytes) {
      const k = this.key(owner, id), old = this.entries.get(k);
      if (old) this.total -= old.bytes;
      this.entries.set(k, { owner, id, bytes });
      this.total += bytes;
      this.peak = Math.max(this.peak, this.total);
    }
    remove(owner, id) {
      const k = this.key(owner, id), old = this.entries.get(k);
      if (!old) return;
      this.entries.delete(k);
      this.total -= old.bytes;
    }
    bytesOf(owner, id) { return this.entries.get(this.key(owner, id))?.bytes || 0; }
    // Bytes held by one owner.
    held(owner) { let n = 0; for (const e of this.entries.values()) if (e.owner === owner) n += e.bytes; return n; }
    // Lets pieces go until the total is under the limit. Gives how many.
    trim(c = config) {
      if (this.total <= this.limit) return 0;
      const ranked = [];
      for (const e of this.entries.values()) { const r = e.owner.rank(e.id); if (r != null && r > -Infinity) ranked.push([r, e]); }
      ranked.sort((a, b) => b[0] - a[0]);
      let n = 0;
      for (const [, e] of ranked) {
        if (this.total <= this.limit * c.evict) break;
        e.owner.release(e.id);
        // An owner that forgot to say so is not asked again.
        if (this.entries.has(this.key(e.owner, e.id))) this.remove(e.owner, e.id);
        n++;
      }
      this.released += n;
      return n;
    }
    stats() { return { total: this.total, peak: this.peak, pieces: this.entries.size, limit: this.limit, released: this.released }; }
  }
  let uids = 0;

  // The order corners are drawn in is the same for every mesh, so each graphics context has one list of it, as long as its largest mesh needs.
  const orders = new WeakMap();
  function order(gl, faces) {
    let o = orders.get(gl);
    if (!o) orders.set(gl, o = { buf: gl.createBuffer(), faces: 0 });
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, o.buf);
    if (o.faces < faces) { o.faces = Math.max(8192, o.faces * 2, faces); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, PSE.mesh.corners(o.faces), gl.STATIC_DRAW); }
  }
  // Meshes share large buffers, so that many chunks are drawn with one call. A buffer holds PAGE faces, all counted from the same base (see
  // mesh.split), and a list of the stretches in it that are free, as [first face, how many], in order. A larger mesh gets a buffer of its own.
  const PAGE = 65536, FACE = 64;
  function shelf(gl) {
    const pages = [];
    let total = 0, used = 0, changes = 0, stuck = -1;
    function open(base, faces) {
      const vao = gl.createVertexArray(), buf = gl.createBuffer();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, faces * FACE, gl.STATIC_DRAW);
      order(gl, faces);
      for (let i = 0; i < 4; i++) gl.enableVertexAttribArray(i);
      // The tile is read along as a fourth number: three shorts are no format of the card, and the browser would make a copy of everything.
      gl.vertexAttribPointer(0, 4, gl.SHORT, false, 16, 0);
      gl.vertexAttribIPointer(1, 1, gl.UNSIGNED_SHORT, 16, 6);
      gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, false, 16, 8);
      gl.vertexAttribPointer(3, 4, gl.UNSIGNED_BYTE, false, 16, 12);
      gl.bindVertexArray(null);
      const page = { vao, buf, base, faces, left: faces, free: [[0, faces]], n: 0, counts: new Int32Array(64), offsets: new Int32Array(64), meshes: new Set() };
      pages.push(page); total += faces;
      return page;
    }
    // The fullest buffer with a stretch of need faces free, so the emptier ones can run out. With than, only one fuller than that.
    function find(need, base, than = null) {
      let page = null, spot = -1;
      for (const p of pages) {
        if (p.left < need || p.base[0] !== base[0] || p.base[1] !== base[1] || (page && p.left >= page.left) || (than && (p === than || p.left > than.left))) continue;
        const i = p.free.findIndex(f => f[1] >= need);
        if (i >= 0) { page = p; spot = i; }
      }
      return page && { page, spot };
    }
    // Gives m its place in a buffer: m.page, m.first and m.faces.
    function place(m, { page, spot }, need) {
      const hole = page.free[spot], first = hole[0];
      hole[0] += need; hole[1] -= need; page.left -= need; used += need; changes++;
      if (!hole[1]) page.free.splice(spot, 1);
      page.meshes.add(m);
      return Object.assign(m, { page, first, faces: need });
    }
    const self = {
      pages,
      put(bytes, base, m = {}) {
        const need = bytes.byteLength / FACE;
        place(m, find(need, base) || { page: open(base, Math.max(PAGE, need)), spot: 0 }, need);
        gl.bindBuffer(gl.ARRAY_BUFFER, m.page.buf); gl.bufferSubData(gl.ARRAY_BUFFER, m.first * FACE, bytes);
        return m;
      },
      // When much of the buffers is empty, moves the meshes of one that is mostly empty into fuller ones. Says whether it moved anything, so there
      // may be more to do. The card copies them itself. Not for the middle of drawing.
      tidy() {
        if (total - used <= Math.max(PAGE, used * .25) || stuck === changes) return false;
        for (const from of [...pages].sort((a, b) => b.left - a.left)) {
          let moved = false;
          for (const m of [...from.meshes]) {
            const to = find(m.faces, from.base, from);
            if (!to) continue;
            const old = { page: from, first: m.first, faces: m.faces };
            place(m, to, m.faces);
            gl.bindBuffer(gl.COPY_READ_BUFFER, from.buf); gl.bindBuffer(gl.COPY_WRITE_BUFFER, m.page.buf);
            gl.copyBufferSubData(gl.COPY_READ_BUFFER, gl.COPY_WRITE_BUFFER, old.first * FACE, m.first * FACE, m.faces * FACE);
            from.meshes.delete(m); self.drop(old);
            moved = true;
          }
          if (moved) return true;
        }
        stuck = changes;
        return false;
      },
      drop(m) {
        const { page, first, faces } = m;
        page.meshes.delete(m);
        page.left += faces; used -= faces; changes++;
        if (page.left === page.faces) { total -= page.faces; pages.splice(pages.indexOf(page), 1); gl.deleteVertexArray(page.vao); gl.deleteBuffer(page.buf); return; }
        const { free } = page;
        let i = free.findIndex(f => f[0] > first);
        if (i < 0) i = free.length;
        const before = free[i - 1], after = free[i], joins = before && before[0] + before[1] === first, meets = after && first + faces === after[0];
        if (joins && meets) { before[1] += faces + after[1]; free.splice(i, 1); }
        else if (joins) before[1] += faces;
        else if (meets) { after[0] = first; after[1] += faces; }
        else free.splice(i, 0, [first, faces]);
      },
      dispose() { total = used = 0; for (const p of pages.splice(0)) { gl.deleteVertexArray(p.vao); gl.deleteBuffer(p.buf); } },
    };
    return self;
  }
  // The pieces of one 3D view that live on the graphics card: for each chunk key, its mesh at level 0 and at level 1, and one flat list in
  // drawing order. gl is that view's own context (contexts cannot share buffers, so two views hold two copies). ledger keeps the books.
  function residency(gl, ledger, { name = 'view', rank = () => 0, lost = () => {} } = {}) {
    const self = { uid: ++uids + name, list: [], byKey: new Map(), gl, lostKeys: [], version: 0, opened: 0 };
    const id = (key, level) => key + '#' + level;
    let store = shelf(gl);
    // Both say which cubes are open inside, in the same way (see caves.links).
    const sameLinks = (a, b) => a === b || (!!a && !!b && a.length === b.length && a.every((v, i) => v === b[i]));
    // Puts a mesh on the card. The one it replaces is let go after, so nothing is missing from the screen in between.
    self.put = (key, level, split, box, extra = {}) => {
      if (PSE.caves) for (const p of split.parts) p.span ??= PSE.caves.span(p);
      const m = store.put(split.bytes, split.base || [0, 0], { ...extra, key, level, parts: split.parts, box, bytes: split.bytes.byteLength, glass: split.parts.some(p => p.glass), seen: false });
      const was = self.byKey.get(key), before = was && (was[0] || was[1]), opened = self.opened;
      self.drop(key, level);
      // opened counts the changes that can bring something hidden into sight. A chunk that is new, or built again as it was, is not one.
      self.opened = opened + (before && !sameLinks(before.links, m.links) ? 1 : 0);
      self.version++;
      let slots = self.byKey.get(key);
      if (!slots) self.byKey.set(key, slots = [null, null]);
      slots[level] = m;
      self.list.push(m);
      ledger.add(self, id(key, level), m.bytes);
      return m;
    };
    self.get = (key, level) => self.byKey.get(key)?.[level] || null;
    // The best level drawn for a chunk, 2 for none.
    self.level = key => { const s = self.byKey.get(key); return s ? (s[0] ? 0 : s[1] ? 1 : 2) : 2; };
    self.drop = (key, level) => {
      const slots = self.byKey.get(key), m = slots?.[level];
      if (!m) return false;
      slots[level] = null;
      m.gone = true;
      self.version++;
      if (!slots[0] && !slots[1]) { self.byKey.delete(key); if (m.links) self.opened++; }
      self.list.splice(self.list.indexOf(m), 1);
      if (!self.gone) store.drop(m);
      ledger.remove(self, id(key, level));
      return true;
    };
    self.rank = pieceId => { const [key, level] = pieceId.split('#'); const m = self.get(key, +level); return m ? rank(m) : null; };
    self.release = pieceId => { const [key, level] = pieceId.split('#'); if (self.drop(key, +level)) lost(key, +level); };
    self.count = () => self.list.length;
    self.bytes = () => ledger.held(self);
    self.pages = () => store.pages.length;
    self.tidy = () => !self.gone && store.tidy();
    // The context is gone: nothing on the card is valid any more and nothing is deleted. The keys are kept so they can be built again.
    self.lose = () => {
      self.gone = true;
      self.lostKeys = self.list.map(m => ({ key: m.key, level: m.level }));
      for (const m of self.list) { m.gone = true; ledger.remove(self, id(m.key, m.level)); }
      self.list.length = 0; self.byKey.clear(); self.version++; self.opened++;
      return self.lostKeys;
    };
    // A new context: pieces are put on it again by the caller, from what lose() listed.
    self.restore = newGl => { gl = newGl; if (self.gone) orders.delete(gl); self.gl = newGl; self.gone = false; store = shelf(newGl); const keys = self.lostKeys; self.lostKeys = []; return keys; };
    // Lets everything go, with the card.
    self.dispose = () => {
      if (!self.gone) store.dispose();
      for (const m of self.list) ledger.remove(self, id(m.key, m.level));
      self.list.length = 0; self.byKey.clear();
    };
    return self;
  }

  // Barriers and structure voids cannot be seen in the game.
  const unseen = id => id === 166 || id === 217;
  // The surface of a chunk as it is seen: where such a block is on top, the first block below it that can be seen.
  function seenThrough(world, dim, c) {
    if (!c.ids.some(unseen)) return c;
    const out = { ...c, ids: c.ids.slice(), tops: c.tops.slice(), datas: c.datas ? c.datas.slice() : new Uint8Array(256), deep: c.deep?.slice() };
    let high = 0;
    for (let i = 0; i < 256; i++) if (unseen(c.ids[i]) && c.tops[i] > high) high = c.tops[i];
    const s = world.copy(dim, [c.x * 16, 0, c.z * 16], [c.x * 16 + 15, high, c.z * 16 + 15]), wet = id => id === 8 || id === 9;
    for (let i = 0; i < 256; i++) {
      if (!unseen(c.ids[i])) continue;
      let y = c.tops[i];
      while (y >= 0 && (!s.blocks[y * 256 + i] || unseen(s.blocks[y * 256 + i]))) y--;
      const id = y < 0 ? 0 : s.blocks[y * 256 + i];
      out.tops[i] = y; out.ids[i] = id; out.datas[i] = id ? s.data[y * 256 + i] : 0;
      // The kind of a tall plant is in its lower half.
      if (id === 175 && out.datas[i] & 8 && y > 0 && s.blocks[(y - 1) * 256 + i] === 175) out.datas[i] = 8 | (s.data[(y - 1) * 256 + i] & 7);
      if (wet(id)) { let n = 1; while (n < 7 && y >= n && wet(s.blocks[(y - n) * 256 + i])) n++; (out.deep ||= new Uint8Array(256))[i] = n; }
    }
    return out;
  }

  // The overview: the world cut into tiles of tile by tile chunks, each one mesh of land from lod.ground(), nearest first. A tile is built again when
  // a chunk in it changed. The ground of chunks that have no detail yet is the only thing drawn for them.
  function overview(world, dim, { color, tile = config.tile, step = 1, signature = null } = {}) {
    const chunks = new Map(), tiles = new Map();
    // Worked out when a tile is built, and once for each surface.
    let looked = new WeakMap();
    const look = c => { let v = looked.get(c); if (!v) looked.set(c, v = seenThrough(world, dim, c)); return v; };
    const sigOf = c => (signature ? signature(c) : null);
    let emptied = [];
    const tileKey = (tx, tz) => tx + ',' + tz;
    // next: the world as it is now, when it is another one than before.
    function read(next) {
      biomes.clear();
      if (next) { world = next; looked = new WeakMap(); }
      let changed = 0;
      nx = NaN;
      const seen = new Set();
      for (const c of world.surfaces(dim)) {
        const k = c.x + ',' + c.z, tx = Math.floor(c.x / tile), tz = Math.floor(c.z / tile), tk = tileKey(tx, tz);
        seen.add(k);
        const old = chunks.get(k);
        chunks.set(k, c);
        let t = tiles.get(tk);
        if (!t) tiles.set(tk, t = { key: tk, tx, tz, chunks: new Set(), have: null, sigs: new Map() });
        t.chunks.add(k);
        const sig = sigOf(c);
        if (!old || old !== c || (sig != null && t.sigs.get(k) !== sig)) { t.sigs.set(k, sig); if (t.have !== null) { t.have = null; changed++; } }
      }
      for (const k of [...chunks.keys()]) if (!seen.has(k)) {
        chunks.delete(k);
        const c = k.split(',').map(Number), t = tiles.get(tileKey(Math.floor(c[0] / tile), Math.floor(c[1] / tile)));
        if (t) { t.chunks.delete(k); t.sigs.delete(k); t.have = null; if (!t.chunks.size) { tiles.delete(t.key); emptied.push(t.key); } }
      }
      return changed;
    }
    // Columns are asked for side by side, so the chunk is nearly always the one of the time before.
    let nx = NaN, nz = NaN, near = null;
    const at = (x, z) => { const cx = x >> 4, cz = z >> 4; if (cx !== nx || cz !== nz) { nx = cx; nz = cz; near = chunks.get(cx + ',' + cz); if (near) near = look(near); } return near; };
    const heightAt = (x, z) => { const c = at(x, z); return c ? c.tops[(z & 15) * 16 + (x & 15)] : -1; };
    const idAt = (x, z) => { const c = at(x, z); return c ? c.ids[(z & 15) * 16 + (x & 15)] : 0; };
    const dataAt = (x, z) => at(x, z)?.datas?.[(z & 15) * 16 + (x & 15)] || 0;
    // For the biome colours and water shading of the far land.
    const depthAt = (x, z) => at(x, z)?.deep?.[(z & 15) * 16 + (x & 15)] || 1;
    // Each chunk's biomes are fetched once, with the one biome it is all of (-1 for several), until the world is read again.
    const biomes = new Map(), NONE = { grid: null, one: 255 };
    const biomesOf = (cx, cz) => {
      const k = cx * 1048576 + cz;
      let b = biomes.get(k);
      if (!b) { const grid = world.biomes(dim, cx, cz); biomes.set(k, b = grid ? { grid, one: PSE.mesh.only(grid) } : NONE); }
      return b;
    };
    const biomeAt = world.biomes && ((x, z) => { const { grid } = biomesOf(x >> 4, z >> 4); return grid ? grid[(z & 15) * 16 + (x & 15)] : 255; });
    // The biome a column and the two around it are all in, or -1 when they are not.
    const aloneAt = world.biomes && ((x, z) => {
      const x0 = (x - 2) >> 4, x1 = (x + 2) >> 4, z0 = (z - 2) >> 4, z1 = (z + 2) >> 4;
      let one = 255;
      for (let cz = z0; cz <= z1; cz++) for (let cx = x0; cx <= x1; cx++) {
        const v = biomesOf(cx, cz).one;
        if (v === 255 || v === one) continue;
        if (v < 0 || one !== 255) return -1;
        one = v;
      }
      return one;
    });
    read();
    const o = {
      tiles, chunks, step, size: tile * 16,
      read,
      // The tiles that have no chunks left since last asked: their meshes are still on the card.
      emptied: () => emptied.splice(0),
      // The tile that covers a chunk.
      tileOf: c => tiles.get(tileKey(Math.floor(c.x / tile), Math.floor(c.z / tile))),
      // Tiles with no mesh or an old one, nearest to (x, z) first.
      pending(x, z) {
        const out = [];
        for (const t of tiles.values()) if (t.have === null) out.push(t);
        const mid = t => Math.hypot((t.tx + .5) * tile * 16 - x, (t.tz + .5) * tile * 16 - z);
        return out.sort((a, b) => mid(a) - mid(b));
      },
      build(t) {
        const m = PSE.lod.ground({ ...o.landOf(t), color });
        return o.finish(t, m.count ? PSE.mesh.split(m.bytes, t.tx * tile * 16, t.tz * tile * 16) : null);
      },
      // The land of a tile, to be made into a mesh here or in a worker, and what to do with the mesh.
      landOf(t) { const size = tile * 16, at = { x0: t.tx * size, z0: t.tz * size, size, step: o.step }; return { ...at, ...PSE.lod.columns({ ...at, heightAt, idAt, dataAt, biomeAt, depthAt, aloneAt }) }; },
      finish(t, split) {
        const size = tile * 16;
        t.have = true;
        if (!split) return null;
        let top = 0;
        for (const k of t.chunks) { const c = look(chunks.get(k)); for (const v of c.tops) if (v > top) top = v; }
        return { box: [t.tx * size, 0, t.tz * size, (t.tx + 1) * size, top + 2, (t.tz + 1) * size], split };
      },
      // Another size of cell, bigger or smaller. The tiles that are up stay until each is built again.
      resize(to) { o.step = to; for (const t of tiles.values()) t.have = null; },
      // Every cell takes in twice as many blocks across, so the tiles are about a quarter the size. Tiles are built again as they come up.
      coarser() { if (o.step >= 16) return false; o.step *= 2; for (const t of tiles.values()) t.have = null; return true; },
    };
    return o;
  }
  PSE.stream = { config, plan, Ledger, residency, overview, shelf };
})();
