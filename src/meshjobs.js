// Builds the chunks of the 3D view, in Web Workers when the browser allows it and on the main thread when not.
// The world stays on the main thread: each job is a copy of one chunk's blocks, taken when a worker is free for it.
(() => {
  const PSE = (globalThis.PSE ||= {});
  const KEPT = /(skull|banner|bed|sign)$/i;
  // Everything a build needs, read from the world in one go. Signs are numbered here, because only this side knows the numbers.
  function snapshot(world, dim, c, sign, level = 0) {
    let top = 0;
    for (const t of c.tops) if (t > top) top = t;
    const x0 = c.x * 16, z0 = c.z * 16;
    const s = world.copy(dim, [x0 - 1, 0, z0 - 1], [x0 + 16, top + 1, z0 + 16]);
    // What chests hold is not drawn, so it is not sent along.
    // Flat blocks from far away have no signs or heads.
    s.tiles = level ? [] : (s.tiles || []).filter(t => KEPT.test(t.v.id?.v || ''));
    const signs = level ? [] : PSE.mesh.signsIn(s).map(lines => [lines.join('\n'), sign(lines)]);
    return { s, origin: [x0 - 1, 0, z0 - 1], signs, box: [x0, 0, z0, x0 + 16, top + 1, z0 + 16] };
  }
  // The build itself, the same code in a worker and in the fallback.
  function run({ s, origin, signs, level = 0 }) {
    if (level === 1) {
      const m = PSE.lod.blocks(s, { origin, color: PSE.lod.faceColor });
      return { split: m.count ? PSE.mesh.split(m.bytes) : null, count: m.count };
    }
    const layers = new Map(signs);
    const m = PSE.mesh.build(s, { origin, tex: PSE.blockTextures, color: PSE.blockColor, ground: true, sign: lines => layers.get(lines.join('\n')) ?? -1 });
    return { split: m.count ? PSE.mesh.split(m.bytes) : null, count: m.count };
  }

  // Said by take() when it has used up its time and has more to do.
  const LATER = {};

  // A few workers shared by every view. Each holds at most depth jobs, so copies of chunks never pile up.
  function pool({ spawn, size = 1, depth = 2, timeout = 10000, idle = 5000, hidden = () => false }) {
    const clients = new Set(), workers = [], building = new Set(), stats = { jobs: 0, ms: 0 };
    let off = !spawn, failures = 0, ids = 0, again = 0, resting = 0;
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
    function fill() {
      const end = performance.now() + 12;
      for (const client of [...clients].sort((a, b) => b.visible() - a.visible())) {
        while (client.waiting()) {
          const w = slot();
          if (!w) return;
          const job = client.take(end);
          if (job === LATER) { again = setTimeout(pump, 10); return; }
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
    let queue = [], urgent = [], alive = true, gathering = true, unsorted = true, sorted = null, done = 0, fresh = false, gatherTimer = 0, timer = 0;
    const signed = c => world.signature?.(dim, c.x, c.z);
    const keyOf = (sig, level) => (sig == null ? null : level ? sig + '#' + level : sig);
    // Built, and either on the screen or with nothing to show, at this level or a better one, for blocks as they are.
    const ok = (e, level, sig) => { for (let l = 0; l <= level; l++) if (e.have[l] === sig && (e.res[l] || e.nothing[l])) return true; return false; };
    function push(e, level) {
      // A mesh on screen being rebuilt goes ahead of the rest.
      if (e.res[level]) { if (e.urgent[level]) return; e.urgent[level] = true; urgent.push({ e, level }); } else if (auto) queue.push({ e, level });
      unsorted = true;
    }
    function note(c) {
      const key = c.x + ',' + c.z, e = chunks.get(key);
      let high = 0;
      for (const t of c.tops) if (t > high) high = t;
      if (e) { e.c = c; e.seen = signed(c); e.high = high; return; }
      const made = { c, key, x: c.x, z: c.z, high, seen: signed(c), rev: 0, have: [undefined, undefined], res: [false, false], nothing: [false, false], urgent: [false, false], flight: null, local: false, counted: false, index: chunks.size };
      chunks.set(key, made);
      push(made, 0);
    }
    // How high each column reaches, read again. Only chunks that changed are worked out anew.
    function reread() {
      clearTimeout(gatherTimer);
      for (const c of world.surfaces(dim)) note(c);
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
      e.have[level] = sig;
      if (!e.counted) { e.counted = true; done++; }
      if (value.split) {
        e.nothing[level] = false;
        // A better mesh is never swapped for a poorer one, and a better one makes the poorer one unneeded.
        if (!(level === 1 && e.res[0])) {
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
        value = { box: job.box, split: run({ ...job, level }).split };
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
        // Its answer is on the way and will be checked when it comes.
        if (e.flight) continue;
        let sig = signed(e.c);
        // Blocks changed since the heights were read, so a copy could cut off what is new.
        if (sig !== e.seen) { reread(); sig = signed(e.c); }
        if (ok(e, level, sig)) continue;
        const key = keyOf(sig, level), hit = PSE.mesh.peek(key);
        if (hit) { accept(e, level, sig, hit); continue; }
        if (inline || e.local) { e.local = false; build(e, level, sig); continue; }
        // Another view is building the very same thing: take it from the cache when it lands.
        if (key != null && pool.building.has(key)) { waiting.push(item); continue; }
        let copy;
        try { copy = snapshot(world, dim, e.c, sign, level); } catch (error) { failed(e, level, sig, error); continue; }
        const id = pool.id(), { s, origin, signs, box } = copy;
        e.flight = { sig, rev: e.rev, level };
        if (key != null) pool.building.add(key);
        job = { id, client, e, sig, key, level, rev: e.rev, box, message: { id, s, origin, signs, level }, transfer: [s.blocks.buffer, s.data.buffer] };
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
        e.flight = null;
        if (!alive) return;
        if (reply.error) { console.warn('A worker could not build a chunk: ' + reply.error); e.local = true; return push(e, job.level); }
        // Only an answer about the blocks as they are now is shown.
        if (e.rev !== job.rev || signed(e.c) !== job.sig) return push(e, job.level);
        fresh = true;
        const value = PSE.mesh.cached(job.key, () => ({ box: job.box, split: reply.split }));
        // A chunk the camera has left since asking keeps its answer in the cache, but is not drawn.
        if (keep(e, job.level)) accept(e, job.level, job.sig, value);
      },
      lost(job) {
        if (job.key != null) pool.building.delete(job.key);
        job.e.flight = null;
        if (alive) push(job.e, job.level);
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
          const sig = signed(e.c);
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
      get: key => chunks.get(key),
      stats: () => ({ chunks: chunks.size, queued: queue.length + urgent.length, inFlight: [...chunks.values()].filter(e => e.flight).length, done }),
      progress: () => ({ done, total: chunks.size, waiting: left(), fresh }),
      drop() {
        alive = false;
        clearTimeout(gatherTimer);
        clearTimeout(timer);
        pool.remove(client);
      },
    };
  }
  PSE.meshJobs = { snapshot, run, pool, view };
})();
