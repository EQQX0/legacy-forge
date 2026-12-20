// Builds the chunks of the 3D view, in Web Workers when the browser allows it and on the main thread when not.
// The world stays on the main thread: each job is a copy of one chunk's blocks, taken when a worker is free for it.
(() => {
  const PSE = (globalThis.PSE ||= {});
  const KEPT = /(skull|banner|bed|sign)$/i;
  // Everything a build needs, read from the world in one go. Signs are numbered here, because only this side knows the numbers.
  function snapshot(world, dim, c, sign) {
    let top = 0;
    for (const t of c.tops) if (t > top) top = t;
    const x0 = c.x * 16, z0 = c.z * 16;
    const s = world.copy(dim, [x0 - 1, 0, z0 - 1], [x0 + 16, top + 1, z0 + 16]);
    // What chests hold is not drawn, so it is not sent along.
    s.tiles = (s.tiles || []).filter(t => KEPT.test(t.v.id?.v || ''));
    const signs = PSE.mesh.signsIn(s).map(lines => [lines.join('\n'), sign(lines)]);
    return { s, origin: [x0 - 1, 0, z0 - 1], signs, box: [x0, 0, z0, x0 + 16, top + 1, z0 + 16] };
  }
  // The build itself, the same code in a worker and in the fallback.
  function run({ s, origin, signs }) {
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

  // The chunks of one view: what has to be built, in what order, and whether an answer is still wanted.
  // show(chunk, { box, split }, index) and remove(chunk) change the screen; index is the chunk's place among world.surfaces(). focus() is the point to build outward from.
  function view(pool, { world, dim, sign, focus, visible = () => true, show, remove, progress }) {
    const chunks = new Map();
    let queue = [], urgent = [], alive = true, gathering = true, unsorted = true, sorted = null, done = 0, fresh = false, gatherTimer = 0, timer = 0;
    const signed = c => world.signature?.(dim, c.x, c.z);
    function push(e) {
      if (e.queued) return;
      e.queued = true;
      (e.done ? urgent : queue).push(e);
      unsorted = true;
    }
    function note(c) {
      const key = c.x + ',' + c.z, e = chunks.get(key);
      if (e) { e.c = c; e.seen = signed(c); return; }
      const made = { c, seen: signed(c), rev: 0, have: undefined, done: false, flight: null, queued: false, local: false, index: chunks.size };
      chunks.set(key, made);
      push(made);
    }
    // How high each column reaches, read again. Only chunks that changed are worked out anew.
    function reread() {
      clearTimeout(gatherTimer);
      for (const c of world.surfaces(dim)) note(c);
      gathering = false;
    }
    // Both lists run farthest first, so the next one to build comes off the end.
    function order() {
      const f = focus();
      if (!unsorted && sorted && Math.hypot(f.x - sorted.x, f.z - sorted.z) <= 32) return;
      sorted = { x: f.x, z: f.z };
      const far = e => Math.hypot(e.c.x * 16 - sorted.x, e.c.z * 16 - sorted.z);
      const last = (a, b) => far(b) - far(a) || b.index - a.index;
      queue.sort(last);
      urgent.sort(last);
      unsorted = false;
    }
    function accept(e, sig, value) {
      e.have = sig;
      if (!e.done) { e.done = true; done++; }
      if (value.split) show(e.c, value, e.index); else remove(e.c);
      progress?.(done, chunks.size, fresh);
    }
    function failed(e, sig, error) {
      console.error('Could not draw the chunk at ' + e.c.x + ', ' + e.c.z, error);
      accept(e, sig, { split: null });
    }
    function build(e, sig) {
      let value;
      try {
        const job = snapshot(world, dim, e.c, sign);
        value = { box: job.box, split: run(job).split };
      } catch (error) { return failed(e, sig, error); }
      fresh = true;
      accept(e, sig, PSE.mesh.cached(sig, () => value));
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
        const e = list.pop();
        e.queued = false;
        // Its answer is on the way and will be checked when it comes.
        if (e.flight) continue;
        let sig = signed(e.c);
        // Blocks changed since the heights were read, so a copy could cut off what is new.
        if (sig !== e.seen) { reread(); sig = signed(e.c); }
        const hit = PSE.mesh.peek(sig);
        if (hit) { accept(e, sig, hit); continue; }
        if (inline || e.local) { e.local = false; build(e, sig); continue; }
        // Another view is building the very same thing: take it from the cache when it lands.
        if (sig != null && pool.building.has(sig)) { waiting.push(e); continue; }
        let copy;
        try { copy = snapshot(world, dim, e.c, sign); } catch (error) { failed(e, sig, error); continue; }
        const id = pool.id(), { s, origin, signs, box } = copy;
        e.flight = { sig, rev: e.rev };
        if (sig != null) pool.building.add(sig);
        job = { id, client, e, sig, rev: e.rev, box, message: { id, s, origin, signs }, transfer: [s.blocks.buffer, s.data.buffer] };
      }
      for (const e of waiting.reverse()) { e.queued = true; (e.done ? urgent : queue).push(e); }
      return job;
    }
    const left = () => (gathering ? 0 : queue.length + urgent.length);
    // Without workers: short bursts with the page in between.
    function local() {
      if (timer || !alive || gathering) return;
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
        pool.building.delete(job.sig);
        e.flight = null;
        if (!alive) return;
        if (reply.error) { console.warn('A worker could not build a chunk: ' + reply.error); e.local = true; return push(e); }
        // Only an answer about the blocks as they are now is shown.
        if (e.rev !== job.rev || signed(e.c) !== job.sig) return push(e);
        fresh = true;
        accept(e, job.sig, PSE.mesh.cached(job.sig, () => ({ box: job.box, split: reply.split })));
      },
      lost(job) {
        pool.building.delete(job.sig);
        job.e.flight = null;
        if (alive) push(job.e);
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
          if (e.flight) { if (e.flight.sig !== sig) e.rev++; } else if (e.done && (sig == null || e.have !== sig)) { e.rev++; push(e); }
        }
        if (pool.off) take(Infinity, true, true);
        kick();
      },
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
