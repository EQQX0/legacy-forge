// Keeps the open save and the edits to it in this browser, so a refresh or a crash loses nothing.
(() => {
  const UI = globalThis.PSE.ui;
  function store(mode, run) {
    return new Promise((ok, no) => {
      const req = indexedDB.open('legacy-forge', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('keep');
      req.onerror = () => no(req.error);
      req.onsuccess = () => {
        const tx = req.result.transaction('keep', mode), out = run(tx.objectStore('keep'));
        tx.oncomplete = () => { req.result.close(); ok(out.result); };
        tx.onerror = tx.onabort = () => { req.result.close(); no(tx.error); };
      };
    });
  }
  // Every world that is open has a number of its own, and its zip and the work on it are kept under that. A tab remembers its number, so two
  // tabs with different worlds never get each other's files. hold(id) claims a number for this tab, and is false when another tab has it.
  const WEEK = 7 * 864e5;
  UI.keeper = ({ db, hold, free, memory, newId, now }) => {
    // A number this tab already has is not claimed twice: that would look like another tab.
    const mine = new Set(), claim = async id => mine.has(id) || (await hold(id) ? !!mine.add(id) : false);
    const wrap = value => ({ at: now(), value });
    const basesOf = async id => (await db.keys()).filter(k => k.startsWith(`base:${id}:`));
    const drop = async id => { for (const k of ['zip:' + id, 'work:' + id, ...await basesOf(id)]) await db.remove(k); if (await db.get('last') === id) await db.remove('last'); };
    // Worlds of tabs that were closed long ago. The one that was last is what a new tab opens.
    async function tidy() {
      const last = await db.get('last'), ids = new Set((await db.keys()).map(k => /^(?:zip|work|base):([^:]+)/.exec(k)?.[1]).filter(Boolean));
      for (const id of ids) {
        if (id === last || id === memory.get() || !await free(id)) continue;
        const at = Math.max(0, ...(await Promise.all(['zip:', 'work:'].map(k => db.get(k + id)))).map(x => x?.at || 0));
        if (now() - at > WEEK) await drop(id);
      }
    }
    // The worlds that were converted into this one. They are big and never change, so each is written once, and before the work that needs it.
    async function putBases(id, bases) {
      const there = await basesOf(id), wanted = bases.map(b => `base:${id}:${b.n}`);
      for (const [i, k] of wanted.entries()) if (!there.includes(k)) await db.set(k, wrap(bases[i]));
      return there.filter(k => !wanted.includes(k));
    }
    async function put(id, zip, work, bases = []) {
      memory.set(id);
      await claim(id);
      await db.set('zip:' + id, wrap(zip));
      await putBases(id, bases);
      if (work !== undefined) await db.set('work:' + id, wrap(work));
      await db.set('last', id);
    }
    return {
      id: () => memory.get(),
      // What this tab had open, or in a new tab the world that was open last. An empty number means that the world here was closed.
      async start() {
        const own = memory.get(), overtaken = () => memory.get() !== own;
        await tidy().catch(() => {});
        // A zip that was opened in the meantime is this tab's world now.
        if (own === '' || overtaken()) return null;
        if (own == null) {
          // Kept by an older version, which had one place for all tabs: the work may be another world's.
          const zip = await db.get('zip'), work = await db.get('work');
          if (overtaken()) return null;
          if (zip) {
            await put(newId(), zip, work);
            await db.remove('zip'); await db.remove('work');
            return { zip, work, old: true };
          }
        }
        const id = own ?? await db.get('last');
        if (id == null) return null;
        const alone = await claim(id), zip = (await db.get('zip:' + id))?.value, work = (await db.get('work:' + id))?.value;
        const bases = await Promise.all((await basesOf(id)).map(async k => (await db.get(k)).value));
        if (!zip || overtaken()) return null;
        // Another tab is at work on it, so this one goes on with a copy.
        if (alone) memory.set(id); else await put(newId(), zip, work, bases);
        return { zip, work, ...(bases.length && { bases }) };
      },
      // The number changes before anything is written, so work on the world before this one cannot land here.
      async open(zip) {
        const before = memory.get(), id = newId();
        memory.set(id);
        if (before) await drop(before);
        await put(id, zip);
      },
      async work(id, value, bases = []) {
        if (!id) return;
        const unused = await putBases(id, bases);
        await db.set('work:' + id, wrap(value));
        for (const k of unused) await db.remove(k);
        if (id === memory.get()) await db.set('last', id);
      },
      async close() { const id = memory.get(); memory.set(''); if (id) await drop(id); },
    };
  };
  if (!globalThis.indexedDB) return;
  const KEY = 'legacy-forge-world', lock = id => 'legacy-forge-world:' + id, locks = globalThis.navigator?.locks;
  let here = null;
  UI.keep = UI.keeper({
    db: {
      get: key => store('readonly', s => s.get(key)),
      set: (key, value) => store('readwrite', s => s.put(value, key)),
      remove: key => store('readwrite', s => s.delete(key)),
      keys: () => store('readonly', s => s.getAllKeys()),
    },
    // Held until the tab is gone. A page that is being refreshed can take a moment to let go of it.
    hold: id => !locks ? Promise.resolve(true) : new Promise(done => {
      locks.request(lock(id), { signal: AbortSignal.timeout(800) }, () => { done(true); return new Promise(() => {}); }).catch(() => done(false));
    }),
    free: async id => !locks || !(await locks.query()).held.some(l => l.name === lock(id)),
    memory: {
      get: () => { try { return here ?? sessionStorage.getItem(KEY); } catch { return here; } },
      set: id => { here = id; try { sessionStorage.setItem(KEY, id); } catch { /* the page itself still knows */ } },
    },
    newId: () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
    now: () => Date.now(),
  });
})();
