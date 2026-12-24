// Keeps the open save and the edits to it in this browser, so a refresh or a crash loses nothing.
(() => {
  const UI = globalThis.PSE.ui;
  function store(mode, run) {
    return new Promise((ok, no) => {
      if (!globalThis.indexedDB) throw new DOMException('This browser keeps nothing');
      const req = indexedDB.open('legacy-forge', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('keep');
      req.onerror = () => no(req.error);
      req.onsuccess = () => {
        // Thrown in here it would reach nobody, and whoever waits would wait for ever.
        try {
          const tx = req.result.transaction('keep', mode), out = run(tx.objectStore('keep'));
          tx.oncomplete = () => { req.result.close(); ok(out.result); };
          tx.onerror = tx.onabort = () => { req.result.close(); no(tx.error); };
        } catch (e) { req.result.close(); no(e); }
      };
    });
  }
  // Every world that is open has a number of its own, and its zip and the work on it are kept under that, with its name and when it was last kept
  // under info. A tab remembers its number, so two tabs with different worlds never get each other's files. hold(id) claims a number for this tab,
  // and is false when another tab has it.
  const WEEK = 7 * 864e5;
  UI.keeper = ({ db, hold, free, letGo = async () => {}, memory, newId, now }) => {
    // A number this tab already has is not claimed twice: that would look like another tab.
    const mine = new Set(), leaveOthers = async id => { for (const m of [...mine]) if (m !== id) { mine.delete(m); await letGo(m); } }, claim = async id => mine.has(id) || (await hold(id) ? !!mine.add(id) : false);
    // Worlds that were closed for good here, so that a write still on its way does not bring one back.
    const gone = new Set();
    // The zip of the world in this tab, for when something else clears the storage.
    let here = null;
    const wrap = value => ({ at: now(), value });
    const value = async k => (await db.get(k))?.value;
    const basesOf = async id => (await db.keys()).filter(k => k.startsWith(`base:${id}:`));
    const drop = async id => { for (const k of ['zip:' + id, 'work:' + id, 'info:' + id, ...await basesOf(id)]) await db.remove(k); };
    const note = async (id, name) => db.set('info:' + id, { at: now(), name: name ?? (await db.get('info:' + id))?.name });
    // Every world that is kept, the newest first. A number starts with the time it was made, which settles a tie.
    async function all() {
      const keys = await db.keys(), out = [];
      for (const id of new Set(keys.map(k => /^(?:zip|work|base):([^:]+)/.exec(k)?.[1]).filter(Boolean))) {
        let info = await db.get('info:' + id);
        // Kept before there was a note of it.
        if (!info) await db.set('info:' + id, info = { at: Math.max(0, ...(await Promise.all(['zip:', 'work:'].map(k => db.get(k + id)))).map(x => x?.at || 0)) }).catch(() => {});
        out.push({ id, name: info.name, at: info.at, whole: keys.includes('zip:' + id) });
      }
      return out.sort((a, b) => b.at - a.at || (a.id < b.id ? 1 : -1));
    }
    // Worlds of tabs that were closed long ago. The newest is what a new tab opens.
    async function tidy() {
      for (const { id, at } of (await all()).slice(1)) if (id !== memory.get() && !mine.has(id) && await free(id) && now() - at > WEEK) await drop(id);
    }
    // The worlds that were converted into this one. They are big and never change, so each is written once, and before the work that needs it.
    async function putBases(id, bases) {
      const there = await basesOf(id), wanted = bases.map(b => `base:${id}:${b.n}`);
      for (const [i, k] of wanted.entries()) if (!there.includes(k)) await db.set(k, wrap(bases[i]));
      return there.filter(k => !wanted.includes(k));
    }
    async function put(id, zip, work, bases = [], name) {
      memory.set(id);
      here = { id, zip, name };
      // The world before this one is free for another tab.
      await leaveOthers(id);
      await claim(id);
      await db.set('zip:' + id, wrap(zip));
      await putBases(id, bases);
      if (work !== undefined) await db.set('work:' + id, wrap(work));
      await note(id, name);
      if (gone.has(id)) await drop(id);
    }
    async function read(id) {
      const zip = await value('zip:' + id), work = await value('work:' + id), bases = await Promise.all((await basesOf(id)).map(value));
      return zip && { id, zip, work, ...(bases.length && { bases }) };
    }
    // This tab goes on with that world.
    async function use({ id, zip }) {
      memory.set(id);
      here = { id, zip, name: (await db.get('info:' + id))?.name };
      await leaveOthers(id);
      // A full disk is no reason not to open it.
      await note(id).catch(() => {});
    }
    const others = async () => { const out = []; for (const w of await all()) if (w.whole && (mine.has(w.id) || await free(w.id))) out.push(w); return out; };
    return {
      id: () => memory.get(),
      // What this tab had open, or in a new tab the newest world that no other tab has. An empty number means that the world here was closed.
      // fits(zip, work) says whether work of an older version belongs to that zip. left: there was some that does not.
      async start(fits = () => true) {
        const own = memory.get();
        const overtaken = () => memory.get() !== own;
        await tidy().catch(() => {});
        // A zip that was opened in the meantime is this tab's world now.
        if (own === '' || overtaken()) return null;
        if (own == null) {
          // Kept by an older version, which had one place for all tabs: the work may be another world's. That is found out before anything is written.
          let zip = await db.get('zip'), work = await db.get('work'), left = false;
          if (zip) { if (work && !await fits(zip, work)) { work = undefined; left = true; } }
          else if (work) {
            // A tab of that version that stayed open went on writing after its zip was taken over.
            for (const { id } of await all()) { const z = await value('zip:' + id); if (z && await fits(z, work)) { zip = z; break; } }
            left = !zip;
          }
          if (overtaken()) return null;
          if (zip) await put(newId(), zip, work);
          if (zip || left) {
            await db.remove('zip'); await db.remove('work');
            return { ...(zip && { id: memory.get() }), zip, work, ...(left && { left }) };
          }
          for (const { id } of await others()) {
            if (!await claim(id)) continue;
            const found = overtaken() ? null : await read(id);
            if (overtaken()) return null;
            if (!found) continue;
            await use(found);
            return found;
          }
          return null;
        }
        const alone = await claim(own), found = overtaken() ? null : await read(own);
        if (!found || overtaken()) return null;
        // Another tab is at work on it, so this one goes on with a copy.
        if (!alone) return this.copy(found);
        await use(found);
        return found;
      },
      async copy({ id, ...found }) {
        await put(newId(), found.zip, found.work, found.bases, (await db.get('info:' + id))?.name);
        return { id: memory.get(), ...found };
      },
      // The number changes before anything is written, so work on the world before this one cannot land here. That world stays kept.
      open: (zip, name) => put(newId(), zip, undefined, [], name),
      // The kept worlds that can be opened here.
      list: async except => (await others()).filter(w => w.id !== except),
      // Another kept world for this tab, or null when it is gone or another tab has it. use() says that it is the open one now.
      take: async id => (await claim(id) ? read(id) : null),
      use,
      async remove(id) { if (!await claim(id)) return false; gone.add(id); await drop(id); return true; },
      async work(id, work, bases = [], name) {
        if (!id) return;
        const unused = await putBases(id, bases);
        await db.set('work:' + id, wrap(work));
        for (const k of unused) await db.remove(k);
        // A tab of an older version clears all there is when it opens a zip.
        if (here?.id === id && !(await db.keys()).includes('zip:' + id)) await db.set('zip:' + id, wrap(here.zip));
        await note(id, name ?? (here?.id === id ? here.name : undefined));
        if (gone.has(id)) await drop(id);
      },
      // Whether the world of this tab is still kept.
      there: async id => { const keys = await db.keys(); return keys.includes('zip:' + id) && keys.includes('work:' + id); },
      async close() { const id = memory.get(); memory.set(''); if (id) { gone.add(id); await drop(id); } },
    };
  };
  // Without a page this is a test. A browser without the storage says so on the first use.
  if (!globalThis.document) return;
  const KEY = 'legacy-forge-world', lock = id => 'legacy-forge-world:' + id, locks = globalThis.navigator?.locks;
  const letting = new Map();
  let here = null;
  UI.keep = UI.keeper({
    db: {
      get: key => store('readonly', s => s.get(key)),
      set: (key, value) => store('readwrite', s => s.put(value, key)),
      remove: key => store('readwrite', s => s.delete(key)),
      keys: () => store('readonly', s => s.getAllKeys()),
    },
    // Held until the tab is gone or lets go. A page that is being refreshed can take a moment to let go of it.
    hold: id => !locks ? Promise.resolve(true) : new Promise(done => {
      locks.request(lock(id), { signal: AbortSignal.timeout(800) }, () => { done(true); return new Promise(free => letting.set(id, free)); }).catch(() => done(false));
    }),
    letGo: async id => { letting.get(id)?.(); letting.delete(id); },
    free: async id => !locks || !(await locks.query()).held.some(l => l.name === lock(id)),
    memory: {
      get: () => { try { return here ?? sessionStorage.getItem(KEY); } catch { return here; } },
      set: id => { here = id; try { sessionStorage.setItem(KEY, id); } catch { /* the page itself still knows */ } },
    },
    newId: () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
    now: () => Date.now(),
  });
})();
