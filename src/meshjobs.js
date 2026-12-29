// Builds the chunks of the 3D view, in Web Workers when the browser allows it and on the main thread when not.
// The world stays on the main thread: each job is a copy of one chunk's blocks, taken when a worker is free for it.
(() => {
  const PSE = (globalThis.PSE ||= {});
  const KEPT = /(skull|banner|bed|sign|pot)$/i;
  // The biome of every column of a chunk's copy and two further out, for mixing colors at borders. Null when the world has none, or only plains.
  function biomesAround(world, dim, x0, z0, w, l) {
    if (!world.biomes) return null;
    const out = new Uint8Array((w + 4) * (l + 4)).fill(255);
    let any = false;
    for (let cz = (z0 - 2) >> 4; cz <= (z0 + l + 1) >> 4; cz++) for (let cx = (x0 - 2) >> 4; cx <= (x0 + w + 1) >> 4; cx++) {
      const b = world.biomes(dim, cx, cz);
      if (!b) continue;
      for (let z = Math.max(z0 - 2, cz * 16); z < Math.min(z0 + l + 2, cz * 16 + 16); z++) for (let x = Math.max(x0 - 2, cx * 16); x < Math.min(x0 + w + 2, cx * 16 + 16); x++) {
        const v = b[(z & 15) * 16 + (x & 15)];
        out[(z - z0 + 2) * (w + 4) + x - x0 + 2] = v;
        if (v !== 1 && v !== 255) any = true;
      }
    }
    return any ? out : null;
  }
  // Everything a build needs, read from the world in one go. Signs are numbered here, because only this side knows the numbers.
  function snapshot(world, dim, c, sign, level = 0) {
    let top = 0;
    for (const t of c.tops) if (t > top) top = t;
    const x0 = c.x * 16, z0 = c.z * 16;
    const s = world.copy(dim, [x0 - 1, 0, z0 - 1], [x0 + 16, top + 1, z0 + 16]);
    // What chests hold is not drawn, so it is not sent along.
    // Flat blocks from far away have no signs or heads.
    s.tiles = level ? [] : (s.tiles || []).filter(t => KEPT.test(t.v.id?.v || ''));
    s.biomes = biomesAround(world, dim, x0 - 1, z0 - 1, s.w, s.l);
    const signs = level ? [] : PSE.mesh.signsIn(s).map(lines => [lines.join('\n'), sign(lines)]);
    return { s, origin: [x0 - 1, 0, z0 - 1], signs, box: [x0, 0, z0, x0 + 16, top + 1, z0 + 16] };
  }
  // 16 by 16 columns of a building that is not in the world yet, from x0, z0 of it, with one more column around them. What the world has already
  // at that spot is left out. Null when there is nothing to draw. at is where the building's low corner would be.
  function piece(world, dim, s, at, x0, z0, sign) {
    const w = 18, l = 18, blocks = new Uint16Array(w * s.h * l), data = new Uint8Array(w * s.h * l), y0 = Math.max(0, -at[1]), y1 = Math.min(s.h, 256 - at[1]);
    if (y1 <= y0) return null;
    const there = world.copy(dim, [at[0] + x0 - 1, at[1] + y0, at[2] + z0 - 1], [at[0] + x0 + 16, at[1] + y1 - 1, at[2] + z0 + 16]);
    const xa = Math.max(0, 1 - x0), xb = Math.min(w, s.w - x0 + 1), za = Math.max(0, 1 - z0), zb = Math.min(l, s.l - z0 + 1), from = s.blocks, kinds = s.data;
    let any = false;
    for (let y = y0; y < y1; y++) for (let z = za; z < zb; z++) {
      let o = (y * s.l + z0 + z - 1) * s.w + x0 + xa - 1, to = (y * l + z) * w + xa, q = to - y0 * l * w;
      for (let x = xa; x < xb; x++, o++, to++, q++) {
        const id = from[o];
        if (!id || id > 511 || (there.blocks[q] === id && there.data[q] === kinds[o])) continue;
        blocks[to] = id; data[to] = kinds[o]; any = true;
      }
    }
    if (!any) return null;
    const I = PSE.nbt.I, tiles = (s.tiles || []).filter(({ v }) => KEPT.test(v.id?.v || '') && v.x?.v >= x0 - 1 && v.x.v <= x0 + 16 && v.z?.v >= z0 - 1 && v.z.v <= z0 + 16)
      .map(t => PSE.nbt.C({ ...t.v, x: I(t.v.x.v - x0 + 1), z: I(t.v.z.v - z0 + 1) }));
    const part = { w, h: s.h, l, blocks, data, tiles };
    return { s: part, origin: [x0 - 1, 0, z0 - 1], signs: PSE.mesh.signsIn(part).map(lines => [lines.join('\n'), sign(lines)]), loose: true };
  }
  // The build itself, the same code in a worker and in the fallback. loose: not part of the world, so nothing is under it and no cave is looked for.
  function run({ s, origin, signs, level = 0, land = null, loose = false }) {
    if (land) { const m = PSE.lod.ground({ ...land, color: PSE.lod.faceColor }); return { split: m.count ? PSE.mesh.split(m.bytes, land.x0, land.z0) : null, count: m.count }; }
    const links = PSE.caves && !loose ? PSE.caves.links(s) : undefined;
    if (level === 1) {
      const m = PSE.lod.blocks(s, { origin, color: PSE.lod.faceColor });
      return { split: m.count ? PSE.mesh.split(m.bytes, origin[0], origin[2]) : null, count: m.count, links };
    }
    const layers = new Map(signs);
    const m = PSE.mesh.build(s, { origin, tex: PSE.blockTextures, color: PSE.blockColor, ground: !loose, sign: lines => layers.get(lines.join('\n')) ?? -1 });
    return { split: m.count ? PSE.mesh.split(m.bytes, origin[0], origin[2]) : null, count: m.count, links };
  }

  // Said by take() when it has used up its time and has more to do.
  const LATER = {};

  // A few workers shared by every view. Each holds at most depth jobs, so copies of chunks never pile up.
  function pool({ spawn, size = 1, depth = 2, timeout = 10000, idle = 5000, hidden = () => false, share = () => 12 }) {
    const clients = new Set(), workers = [], building = new Set(), stats = { jobs: 0, ms: 0 };
    let off = !spawn, failures = 0, ids = 0, again = 0, resting = 0, since = -1e9, used = 0;
    function stop(w) {
      clearTimeout(w.timer);
      for (const job of w.jobs.values()) job.client.lost(job);
      w.jobs.clear();
      w.thread.terminate();
    }
    function stopAll() { clearTimeout(resting); for (const w of workers.splice(0)) stop(w); }
    // A hidden or frozen tab is slow, not broken, so the wait starts over.
    function arm(w) {
      clearTimeout(w.timer);
      w.timer = w.jobs.size ? setTimeout(() => (hidden() ? arm(w) : fail(w)), timeout) : 0;
    }
    function disable() {
      if (off) return;
      off = true;
      clearTimeout(again);
      stopAll();
      for (const c of clients) c.local();
    }
    // A worker that never started means they will not work here. One that broke later gets one replacement.
    function fail(w) {
      const i = workers.indexOf(w);
      if (i < 0) return;
      workers.splice(i, 1);
      stop(w);
      if (!w.ready || ++failures >= 2) disable(); else pump();
    }
    function start() {
      let thread;
      try { thread = spawn(); } catch { disable(); return null; }
      const w = { thread, jobs: new Map(), ready: false, timer: 0 };
      thread.onmessage = ({ data }) => {
        if (!workers.includes(w)) return;
        w.ready = true;
        const job = w.jobs.get(data.id);
        if (!job) return;
        w.jobs.delete(data.id);
        arm(w);
        stats.jobs++; stats.ms += data.ms || 0;
        job.client.done(job, data);
        pump();
      };
      thread.onerror = thread.onmessageerror = e => { e?.preventDefault?.(); fail(w); };
      workers.push(w);
      return w;
    }
    // The least busy worker with room, starting another while there are fewer than size.
    function slot() {
      let best = null;
      for (const w of workers) if (w.jobs.size < depth && (!best || w.jobs.size < best.jobs.size)) best = w;
      return (!best || best.jobs.size) && workers.length < size ? start() : best;
    }
    // Answers of several workers can come right after each other. What they set off shares one stretch of time, about as long as a frame, in which
    // copying may take share() ms, so that a frame is never held up by all of them together.
    const FRAME = 16;
    function fill() {
      const now = performance.now();
      if (now - since >= FRAME) { since = now; used = 0; }
      if (used >= share()) { if ([...clients].some(c => c.waiting())) again = setTimeout(pump, Math.max(1, FRAME - (now - since))); return; }
      try { deal(now + share() - used); } finally { used += performance.now() - now; }
    }
    function deal(end) {
      for (const client of [...clients].sort((a, b) => b.visible() - a.visible())) {
        while (client.waiting()) {
          const w = slot();
          if (!w) return;
          const job = client.take(end);
          if (job === LATER) { again = setTimeout(pump, Math.max(1, FRAME - (performance.now() - since))); return; }
          if (!job) break;
          w.jobs.set(job.id, job);
          try { w.thread.postMessage(job.message, job.transfer); } catch { fail(w); return; }
          if (!w.timer) arm(w);
        }
      }
    }
    function pump() {
      clearTimeout(again);
      clearTimeout(resting);
      if (off) return;
      fill();
      // Workers with nothing left to do are let go, with their memory.
      if (!off && workers.length && workers.every(w => !w.jobs.size) && ![...clients].some(c => c.waiting())) resting = setTimeout(stopAll, idle);
    }
    return {
      building, stats, pump,
      id: () => ++ids,
      get off() { return off; },
      get size() { return workers.length; },
      get inFlight() { return workers.reduce((n, w) => n + w.jobs.size, 0); },
      // Workers start while the first view is still reading the world, so they are ready when it is.
      add(client) {
        clients.add(client);
        while (!off && workers.length < size) start();
      },
      // A view being replaced by another keeps the workers. With none left, they end.
      remove(client) {
        clients.delete(client);
        queueMicrotask(() => { if (!clients.size) { clearTimeout(again); stopAll(); } });
      },
      rearm: () => workers.forEach(arm),
    };
  }

  // The chunks of one view: what has to be built, at which level, in what order, and whether an answer is still wanted.
  // show(chunk, { box, split }, index, level) and remove(chunk, level) change the screen; index is the chunk's place among world.surfaces().
  // With auto (the default) every chunk is built at level 0, nearest first to focus(). Without it the view builds what want() lists, best first,
  // and only keeps an answer that keep(entry) still wants. evicted(chunk, level) says the screen let a mesh go.
  function view(pool, { world, dim, sign, focus, visible = () => true, keep = () => true, show, remove, progress, auto = true }) {
    const chunks = new Map();
    let out = 0, taken = 0, queue = [], urgent = [], alive = true, gathering = true, unsorted = true, sorted = null, done = 0, fresh = false, gatherTimer = 0, timer = 0;
    const signed = c => world.signature?.(dim, c.x, c.z);
    const keyOf = (sig, level) => (sig == null ? null : level ? sig + '#' + level : sig);
    // Built, and either on the screen or with nothing to show, at this level or a better one, for blocks as they are.
    // Detail that is to make room does not count: then the flat mesh is what is wanted.
    const swap = (e, level) => level === 1 && e.res[0] && !keep(e, 0);
    const ok = (e, level, sig) => { for (let l = swap(e, level) ? 1 : 0; l <= level; l++) if (e.have[l] === sig && (e.res[l] || e.nothing[l])) return true; return false; };
    function push(e, level) {
      // A mesh on screen being rebuilt goes ahead of the rest.
      if (e.res[level]) { if (e.urgent[level]) return; e.urgent[level] = true; urgent.push({ e, level }); } else if (auto) queue.push({ e, level });
      unsorted = true;
    }
    // Asks again for a chunk whose answer was of no use, or was for another level than the camera has come to want meanwhile.
    function retry(e, level) {
      const next = e.again ?? level, sig = signed(e.c);
      e.again = null;
      // What is on screen of it may be of before an edit that came while the other level was being built.
      for (const l of [0, 1]) if (l !== next && e.res[l] && (sig == null || e.have[l] !== sig)) push(e, l);
      if (auto || e.res[next]) push(e, next); else if (keep(e, next)) queue.push({ e, level: next });
    }
    function note(c) {
      const key = c.x + ',' + c.z, e = chunks.get(key);
      // A chunk that did not change is as high as it was, but what is next to it may look different.
      if (e && e.c === c) { e.seen = signed(c); return; }
      let high = 0;
      for (const t of c.tops) if (t > high) high = t;
      if (e) { e.c = c; e.seen = signed(c); e.high = high; return; }
      const made = { c, key, x: c.x, z: c.z, high, seen: signed(c), rev: 0, have: [undefined, undefined], bytes: [-1, -1], res: [false, false], nothing: [false, false], urgent: [false, false], flight: null, again: null, local: false, counted: false, index: chunks.size };
      chunks.set(key, made);
      push(made, 0);
    }
    // How high each column reaches, read again. Only chunks that changed are worked out anew.
    function reread() {
      clearTimeout(gatherTimer);
      const there = new Set();
      for (const c of world.surfaces(dim)) { there.add(c.x + ',' + c.z); note(c); }
      // Another building in the same view may be smaller: what is no longer there leaves the screen, and answers for it are not wanted.
      for (const [key, e] of chunks) if (!there.has(key)) {
        chunks.delete(key); e.gone = true;
        if (e.counted) done--;
        if (e.res[0] || e.res[1]) remove(e.c);
      }
      gathering = false;
    }
    // Both lists run farthest first, so the next one to build comes off the end.
    function order() {
      if (!auto) return;
      const f = focus();
      if (!unsorted && sorted && Math.hypot(f.x - sorted.x, f.z - sorted.z) <= 32) return;
      sorted = { x: f.x, z: f.z };
      const far = i => Math.hypot(i.e.x * 16 - sorted.x, i.e.z * 16 - sorted.z);
      const last = (a, b) => far(b) - far(a) || b.e.index - a.e.index;
      queue.sort(last);
      urgent.sort(last);
      unsorted = false;
    }
    function accept(e, level, sig, value) {
      taken++;
      e.bytes[level] = value.split ? value.split.bytes.byteLength : 0;
      e.have[level] = sig;
      if (!e.counted) { e.counted = true; done++; }
      if (value.split) {
        e.nothing[level] = false;
        // A better mesh is only swapped for a poorer one when it is to make room, and a better one makes the poorer one unneeded.
        if (!(level === 1 && e.res[0]) || swap(e, level)) {
          show(e.c, value, e.index, level);
          e.res[level] = true;
          if (level === 0 && e.res[1]) { remove(e.c, 1); e.res[1] = false; }
        }
      } else {
        e.nothing[level] = true;
        if (e.res[level]) { remove(e.c, level); e.res[level] = false; }
      }
      progress?.(done, chunks.size, fresh);
    }
    function failed(e, level, sig, error) {
      console.error('Could not draw the chunk at ' + e.c.x + ', ' + e.c.z, error);
      accept(e, level, sig, { split: null });
    }
    function build(e, level, sig) {
      let value;
      try {
        const job = snapshot(world, dim, e.c, sign, level);
        const { split, links } = run({ ...job, level });
        value = { box: job.box, split, links };
      } catch (error) { return failed(e, level, sig, error); }
      fresh = true;
      accept(e, level, sig, PSE.mesh.cached(keyOf(sig, level), () => value));
    }
    // Works through the lists until there is a job for a worker. Chunks built before, and inline ones, are done on the way.
    function take(end, inline = false, onlyUrgent = false) {
      if (!alive) return null;
      order();
      const waiting = [];
      let job = null;
      while (!job) {
        const list = urgent.length ? urgent : onlyUrgent ? [] : queue;
        if (!list.length) break;
        if (performance.now() >= end) { job = LATER; break; }
        const item = list.pop(), { e, level } = item;
        if (list === urgent) e.urgent[level] = false;
        if (e.gone) continue;
        // Its answer is on the way and will be checked when it comes.
        if (e.flight) { if (!auto) e.again = level === e.flight.level ? null : level; continue; }
        let sig = signed(e.c);
        // Blocks changed since the heights were read, so a copy could cut off what is new.
        if (sig !== e.seen) { reread(); if (e.gone) continue; sig = signed(e.c); }
        if (ok(e, level, sig)) continue;
        const key = keyOf(sig, level), hit = PSE.mesh.peek(key);
        if (hit) { accept(e, level, sig, hit); continue; }
        if (inline || e.local) { e.local = false; build(e, level, sig); continue; }
        // Another view is building the very same thing: take it from the cache when it lands.
        if (key != null && pool.building.has(key)) { waiting.push(item); continue; }
        let copy;
        try { copy = snapshot(world, dim, e.c, sign, level); } catch (error) { failed(e, level, sig, error); continue; }
        const id = pool.id(), { s, origin, signs, box } = copy;
        e.flight = { sig, rev: e.rev, level }; out++;
        if (key != null) pool.building.add(key);
        job = { id, client, e, sig, key, level, rev: e.rev, box, message: { id, s, origin, signs, level }, transfer: [s.blocks.buffer, s.data.buffer, ...[s.biomes, s.wet].filter(Boolean).map(a => a.buffer)] };
      }
      for (const item of waiting.reverse()) { if (item.e.res[item.level]) urgent.push(item); else queue.push(item); }
      return job;
    }
    const left = () => (gathering && auto ? 0 : queue.length + urgent.length);
    // Without workers: short bursts with the page in between.
    function local() {
      if (timer || !alive || (gathering && auto)) return;
      const open = visible();
      take(performance.now() + (open ? 40 : 30), true);
      if (left()) timer = setTimeout(() => { timer = 0; local(); }, open ? 10 : 8);
    }
    const kick = () => (pool.off ? local() : pool.pump());
    const client = {
      visible: () => !!visible(),
      waiting: left,
      take,
      local,
      done(job, reply) {
        const e = job.e;
        if (job.key != null) pool.building.delete(job.key);
        if (e.flight) out--;
        e.flight = null;
        if (!alive || e.gone) return;
        if (reply.error) { console.warn('A worker could not build a chunk: ' + reply.error); e.local = true; return retry(e, job.level); }
        // Only an answer about the blocks as they are now is shown.
        if (e.rev !== job.rev || signed(e.c) !== job.sig) return retry(e, job.level);
        fresh = true;
        const value = PSE.mesh.cached(job.key, () => ({ box: job.box, split: reply.split, links: reply.links }));
        // A chunk the camera has left since asking keeps its answer in the cache, but is not drawn.
        if (keep(e, job.level)) accept(e, job.level, job.sig, value);
        if (e.again != null) retry(e, e.again);
      },
      lost(job) {
        if (job.key != null) pool.building.delete(job.key);
        if (job.e.flight) out--;
        job.e.flight = null;
        if (alive && !job.e.gone) retry(job.e, job.level);
      },
    };
    pool.add(client);
    // Reading every column of a big world takes a while, so it is done in slices.
    const found = world.surfaces(dim)[Symbol.iterator]();
    (function gather() {
      const end = performance.now() + 12;
      do {
        const next = found.next();
        if (next.done) { gathering = false; return kick(); }
        note(next.value);
      } while (performance.now() < end);
      gatherTimer = setTimeout(gather, 0);
    })();
    return {
      // The blocks changed: queue again what looks different. The old picture stays until the new one arrives.
      refresh(nextWorld) {
        world = nextWorld;
        reread();
        for (const e of chunks.values()) {
          const sig = e.seen;
          if (e.flight && e.flight.sig !== sig) e.rev++;
          for (const level of [0, 1]) if (!e.flight && e.res[level] && (sig == null || e.have[level] !== sig)) { e.rev++; push(e, level); }
        }
        if (pool.off) take(Infinity, true, true);
        kick();
      },
      // What the camera wants built, best first: a list of { e, level }. It replaces what was waiting, so chunks it left behind are not built.
      want(list) {
        queue = [];
        for (let i = list.length - 1; i >= 0; i--) queue.push({ e: list[i].e, level: list[i].level });
        unsorted = false;
        kick();
      },
      // The screen let a mesh go to make room.
      evicted(key, level) { const e = chunks.get(key); if (e) e.res[level] = false; },
      // A new graphics context: nothing was on screen, so everything is built again, from the cache where it is.
      lostScreen() { for (const e of chunks.values()) { e.res[0] = e.res[1] = false; e.nothing[0] = e.nothing[1] = false; } },
      entries: () => chunks.values(),
      // Built, and there is nothing in it to show: as good as drawn.
      empty: e => e.nothing[0] && e.have[0] === e.seen,
      get: key => chunks.get(key),
      stats: () => ({ chunks: chunks.size, queued: queue.length + urgent.length, inFlight: out, done, taken }),
      progress: () => ({ done, total: chunks.size, waiting: left(), fresh }),
      drop() {
        alive = false;
        clearTimeout(gatherTimer);
        clearTimeout(timer);
        pool.remove(client);
      },
    };
  }
  // The far land, a tile at a time in the same workers. One tile is out at once and goes ahead of the chunks: there are few, and they are what
  // the whole view shows first. next() gives { tile, land } or nothing; done(tile, split, land) gets the mesh; failed(tile) puts it back.
  function land(pool, { ready, next, done, failed, local }) {
    let out = null, alive = true, broken = false;
    const client = {
      visible: () => 2,
      waiting: () => (alive && !out && !broken && ready() ? 1 : 0),
      take() {
        if (out || broken) return null;
        const item = next();
        if (!item) return null;
        const id = pool.id();
        return (out = { id, client, item, message: { id, land: item.land }, transfer: [item.land.H.buffer, item.land.ID.buffer, ...(item.land.T ? [item.land.T.buffer] : [])] });
      },
      done(job, reply) {
        out = null;
        if (!alive) return;
        if (!reply.error) return done(job.item.tile, reply.split, job.item);
        console.warn('A worker could not build the land: ' + reply.error);
        broken = true; failed(job.item.tile, job.item); local();
      },
      lost(job) { out = null; if (alive) failed(job.item.tile, job.item); },
      local: () => { if (alive) local(); },
    };
    pool.add(client);
    return { pump: () => pool.pump(), get off() { return pool.off || broken; }, drop() { alive = false; pool.remove(client); } };
  }
  // The pieces of a building being held, ahead of all else: it is what the user is looking at. take(item) gives what piece() gives,
  // show(item, split) gets the mesh, or null when there is nothing to show, and finished() is called when the last one is there.
  function pieces(pool, { take, show, finished }) {
    let todo = [], out = 0, round = 0, alive = true, timer = 0;
    const end = () => { if (!todo.length && !out) finished(); };
    const here = (item, job) => { const { split } = run(job); show(item, split); };
    const client = {
      visible: () => 3,
      waiting: () => (alive ? todo.length : 0),
      take(until) {
        while (todo.length) {
          if (performance.now() >= until) return LATER;
          const item = todo.shift(), job = take(item);
          if (!job) { show(item, null); end(); continue; }
          out++;
          const id = pool.id(), { s } = job;
          return { id, client, item, round, message: { id, ...job }, transfer: [s.blocks.buffer, s.data.buffer] };
        }
        return null;
      },
      done(job, reply) {
        if (!alive || job.round !== round) return;
        out--;
        if (reply.error) { console.warn('A worker could not build a part of the building: ' + reply.error); const again = take(job.item); if (again) here(job.item, again); else show(job.item, null); } else show(job.item, reply.split);
        end();
      },
      lost(job) { if (alive && job.round === round) { out--; todo.unshift(job.item); } },
      // Without workers: short bursts with the page in between.
      local() {
        clearTimeout(timer);
        if (!alive || !todo.length) return;
        for (const until = performance.now() + 30; todo.length && performance.now() < until;) { const item = todo.shift(), job = take(item); if (job) here(item, job); else show(item, null); }
        if (todo.length) timer = setTimeout(client.local, 0); else end();
      },
    };
    pool.add(client);
    return {
      // Starts over with these: answers about the ones before are thrown away.
      start(items) { round++; out = 0; todo = items; clearTimeout(timer); if (pool.off) client.local(); else pool.pump(); },
      drop() { alive = false; todo = []; clearTimeout(timer); pool.remove(client); },
    };
  }
  PSE.meshJobs = { snapshot, run, pool, view, land, piece, pieces };
})();
