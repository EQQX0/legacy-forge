// Which chunks of the 3D view get detail and which stay a flat overview, and what the graphics card may hold. Nothing here draws, so it can be tested.
//
// Every chunk is in one of three levels. 0 is the full mesh (textures, shapes, shading). 1 is flat-coloured blocks, joined into large faces
// (src/lod.js). 2 is no mesh of its own: the chunk is part of an overview tile, which always stays.
(() => {
  const PSE = (globalThis.PSE ||= {});
  // Distances are in blocks from the camera eye. Detail is not given up for distance alone: every chunk the fog lets you see gets the full mesh
  // while the budget has room, nearest first. Only what does not fit falls back to flat blocks (level 1) and then to the overview (level 2).
  // budget and overview are bytes of vertex buffers on the graphics card; share of the budget goes to full meshes at most. hold is how much
  // farther a chunk may drift before it gives its level up, and a chunk already drawn in detail ranks a little nearer, so a camera standing on
  // the line does not make chunks trade places. guess0 and guess1 are the sizes assumed for a mesh before any has been built.
  const config = { reach: 1500, hold: 1.15, budget: 128e6, share: .75, guess0: 100e3, guess1: 30e3, overview: 40e6, tile: 8, queue: 160, evict: .85 };

  // What to build next, most wanted first, and the level every chunk in reach is meant to have (the list's .levels, by chunk key).
  // entries have x, z, key and high (the highest block); have(entry) is the level drawn now (2 for none); inView(entry) says whether the camera
  // can see it; hasFlat(entry) whether a flat mesh is there. ctx can give reach (how far the fog lets anything show) and avg0 and avg1, the
  // average size of meshes built so far. The order is: near and in view, in view farther out, near but not in view (so turning is smooth), the
  // rest, then flat meshes for detail that has been pushed out by the budget. Gives at most c.queue.
  function plan(entries, eye, have, inView, c = config, hasFlat = () => false, ctx = {}) {
    const reach = ctx.reach || c.reach, avg0 = Math.max(ctx.avg0 || c.guess0, 500), avg1 = Math.max(ctx.avg1 || c.guess1, 300), cand = [];
    for (const e of entries) {
      const dx = e.x * 16 + 8 - eye[0], dz = e.z * 16 + 8 - eye[2], dy = (e.high || 0) / 2 - eye[1], dist = Math.hypot(dx, dy, dz), had = have(e);
      if (dist > reach * (had < 2 ? c.hold : 1)) continue;
      cand.push({ e, dist, had, rank: dist * (had === 0 ? .9 : had === 1 ? .95 : 1) });
    }
    cand.sort((a, b) => a.rank - b.rank);
    const levels = new Map(), cap0 = c.budget * c.share, out = [];
    let s0 = 0, s1 = 0;
    for (const it of cand) {
      let level = 2;
      if (s0 + avg0 <= cap0) { level = 0; s0 += avg0; } else if (s0 + s1 + avg1 <= c.budget) { level = 1; s1 += avg1; }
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
    constructor(limit) { this.limit = limit; this.entries = new Map(); this.total = 0; this.peak = 0; this.released = 0; this.owners = new Set(); }
    key(owner, id) { return owner.uid + ':' + id; }
    add(owner, id, bytes) {
      const k = this.key(owner, id), old = this.entries.get(k);
      if (old) this.total -= old.bytes;
      this.entries.set(k, { owner, id, bytes });
      this.owners.add(owner);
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

  // The pieces of one 3D view that live on the graphics card: for each chunk key, its mesh at level 0 and at level 1, and one flat list in
  // drawing order. gl is that view's own context (contexts cannot share buffers, so two views hold two copies). ledger keeps the books.
  function residency(gl, ledger, { name = 'view', rank = () => 0, lost = () => {} } = {}) {
    const self = { uid: ++uids + name, list: [], byKey: new Map(), gl, lostKeys: [], version: 0 };
    const id = (key, level) => key + '#' + level;
    function make(split) {
      const vao = gl.createVertexArray(), buf = gl.createBuffer();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, split.bytes, gl.STATIC_DRAW);
      for (let i = 0; i < 4; i++) gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(0, 3, gl.SHORT, false, 16, 0);
      gl.vertexAttribIPointer(1, 1, gl.UNSIGNED_SHORT, 16, 6);
      gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, false, 16, 8);
      gl.vertexAttribPointer(3, 4, gl.UNSIGNED_BYTE, false, 16, 12);
      gl.bindVertexArray(null);
      return { vao, buf };
    }
    // Puts a mesh on the card. The one it replaces is let go after, so nothing is missing from the screen in between.
    self.put = (key, level, split, box, extra = {}) => {
      const made = make(split), m = { ...extra, ...made, key, level, parts: split.parts, box, bytes: split.bytes.byteLength, glass: split.parts.some(p => p.glass), seen: false };
      self.drop(key, level);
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
      self.version++;
      if (!slots[0] && !slots[1]) self.byKey.delete(key);
      self.list.splice(self.list.indexOf(m), 1);
      if (!self.gone) { gl.deleteVertexArray(m.vao); gl.deleteBuffer(m.buf); }
      ledger.remove(self, id(key, level));
      return true;
    };
    self.rank = pieceId => { const [key, level] = pieceId.split('#'); const m = self.get(key, +level); return m ? rank(m) : null; };
    self.release = pieceId => { const [key, level] = pieceId.split('#'); if (self.drop(key, +level)) lost(key, +level); };
    self.count = () => self.list.length;
    self.bytes = () => ledger.held(self);
    // The context is gone: nothing on the card is valid any more and nothing is deleted. The keys are kept so they can be built again.
    self.lose = () => {
      self.gone = true;
      self.lostKeys = self.list.map(m => ({ key: m.key, level: m.level }));
      for (const m of self.list) ledger.remove(self, id(m.key, m.level));
      self.list.length = 0; self.byKey.clear(); self.version++;
      return self.lostKeys;
    };
    // A new context: pieces are put on it again by the caller, from what lose() listed.
    self.restore = newGl => { gl = newGl; self.gl = newGl; self.gone = false; const keys = self.lostKeys; self.lostKeys = []; return keys; };
    // Lets everything go, with the card.
    self.dispose = () => {
      if (!self.gone) for (const m of self.list) { gl.deleteVertexArray(m.vao); gl.deleteBuffer(m.buf); }
      for (const m of self.list) ledger.remove(self, id(m.key, m.level));
      self.list.length = 0; self.byKey.clear();
    };
    return self;
  }

  // The overview: the world cut into tiles of tile by tile chunks, each one mesh of land from lod.ground(), nearest first. A tile is built again when
  // a chunk in it changed. The ground of chunks that have no detail yet is the only thing drawn for them.
  function overview(world, dim, { color, tile = config.tile, step = 1, signature = null } = {}) {
    const chunks = new Map(), tiles = new Map();
    const sigOf = c => (signature ? signature(c) : null);
    const tileKey = (tx, tz) => tx + ',' + tz;
    function read() {
      let changed = 0;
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
        if (t) { t.chunks.delete(k); t.sigs.delete(k); t.have = null; if (!t.chunks.size) tiles.delete(t.key); }
      }
      return changed;
    }
    const heightAt = (x, z) => { const c = chunks.get((x >> 4) + ',' + (z >> 4)); return c ? c.tops[(z & 15) * 16 + (x & 15)] : -1; };
    const idAt = (x, z) => { const c = chunks.get((x >> 4) + ',' + (z >> 4)); return c ? c.ids[(z & 15) * 16 + (x & 15)] : 0; };
    read();
    const o = {
      tiles, chunks, step, size: tile * 16,
      read,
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
        const size = tile * 16, m = PSE.lod.ground({ x0: t.tx * size, z0: t.tz * size, size, step: o.step, heightAt, idAt, color });
        t.have = true;
        if (!m.count) return null;
        let top = 0;
        for (const k of t.chunks) { const c = chunks.get(k); for (const v of c.tops) if (v > top) top = v; }
        return { box: [t.tx * size, 0, t.tz * size, (t.tx + 1) * size, top + 2, (t.tz + 1) * size], split: PSE.mesh.split(m.bytes) };
      },
      // Every cell takes in twice as many blocks across, so the tiles are about a quarter the size. Tiles are built again as they come up.
      coarser() { if (o.step >= 16) return false; o.step *= 2; for (const t of tiles.values()) t.have = null; return true; },
    };
    return o;
  }
  PSE.stream = { config, plan, Ledger, residency, overview };
})();
