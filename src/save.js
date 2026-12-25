(() => {
  const PSE = (globalThis.PSE ||= {});
  const equal = (a, b) => (typeof a === 'string' ? a === b : a.length === b.length && a.every((x, i) => x === b[i]));
  async function open(bytes, saved) {
    const archive = await PSE.archive.open(saved ? saved.now : bytes), history = saved ? saved.history : [], undone = [];
    let edits = 0, fresh = () => {};
    // A file that did not exist before the edit is remembered as null, and a removed one as its whole entry.
    const revert = before => {
      // The last one first, so that each removed file finds its old place again.
      for (const [n, b] of [...before].reverse()) {
        if (!b) { if (archive.has(n)) archive.remove(n); }
        else if (b.body) { if (archive.has(n)) archive.remove(n); archive.restore(b); }
        else archive.set(n, b);
      }
    };
    // Looks at every NBT file that was changed once more, as the game will read it, before it leaves the site.
    async function check() {
      const { nbt: N, entities: E } = PSE, names = new Set(history.flatMap(h => [...h.before.keys()]));
      const rest = (n, b) => (/entities\.dat$/.test(n) ? E.read(b).tail : b[0] === 10 ? b.subarray(N.read(b).end) : b.subarray(b.length));
      let known = null;
      for (const n of names) {
        if (!archive.has(n)) continue;
        let good;
        try {
          // The game leaves old bytes after the end of many files, and an edit keeps them. Any that did not come with the save are a mistake of ours.
          const left = rest(n, archive.get(n));
          if (left.length && !known) {
            const first = await PSE.archive.open(bytes);
            known = first.names().map(m => { try { return rest(m, first.get(m)); } catch { return left.subarray(0, 0); } });
          }
          good = !left.length || known.some(x => equal(x, left));
        } catch { good = false; }
        if (!good) throw new Error(`${n} did not come out right, so nothing was exported. Undo your last change to it.`);
      }
    }
    // What an export puts right by itself: hosts who still have the name of the host before them.
    const repairs = () => PSE.players?.handed?.(archive, history.flatMap(h => [...h.before].filter(([, b]) => b).map(([n]) => n))) || [];
    return {
      archive, repairs,
      original: bytes.slice(),
      // Edits with the same key are one change, as long as nothing in between touched the same files.
      // A change that leaves every file the way it was (by `same`) is not a change at all.
      edit(label, fn, key, same = equal) {
        const before = new Map();
        const tracked = { ...archive,
          remove(n) {
            const was = before.get(n), e = archive.entry(n);
            archive.remove(n);
            // Made by this very edit: as if it never was. One that was only changed keeps what it held before.
            if (was === null) before.delete(n);
            else if (!was?.body) { before.delete(n); before.set(n, was ? { ...e, body: was } : e); }
          },
          set(n, b) { if (!before.has(n)) before.set(n, archive.get(n)); archive.set(n, b); },
          add(n, b, like) { if (archive.has(n)) throw new Error('The save already has ' + n); archive.add(n, b, like); if (!before.has(n)) before.set(n, null); },
        };
        try { fn(tracked); } catch (e) {
          revert(before);
          throw e;
        }
        if (!before.size) return;
        let i = key ? history.findLastIndex(h => h.key === key) : -1;
        if (i >= 0 && history.slice(i + 1).some(h => [...before.keys()].some(n => h.before.has(n)))) i = -1;
        const entry = i >= 0 ? history.splice(i, 1)[0] : { key, before: new Map() };
        for (const [n, b] of before) {
          const first = entry.before.get(n);
          if (first === undefined) entry.before.set(n, b);
          // An earlier part of this change made or changed the file, and now it is gone.
          else if (first === null && !archive.has(n)) entry.before.delete(n);
          else if (first && !first.body && b?.body) { entry.before.delete(n); entry.before.set(n, { ...b, body: first }); }
        }
        entry.label = label;
        entry.at = Date.now();
        if ([...entry.before].every(([n, b]) => b && !b.body && archive.has(n) && same(b, archive.get(n)))) revert(entry.before);
        else history.push(entry);
        edits++; undone.length = 0; fresh();
      },
      undo() {
        const h = history.pop();
        if (!h) return;
        // How the files are now, in the same form, for redo.
        const now = new Map([...h.before].map(([n, b]) => [n, !archive.has(n) ? null : b && !b.body ? archive.get(n) : archive.entry(n)]));
        undone.push({ h, now, order: archive.names(), at: performance.now() });
        revert(h.before); edits++;
        return h.label;
      },
      // Puts back what the last undo took away, until something new is changed.
      redo() {
        const last = undone.pop();
        if (!last) return;
        revert(last.now); archive.order(last.order); last.h.at = Date.now(); history.push(last.h); edits++;
        return last.h.label;
      },
      redos: () => undone.length,
      // As in terrain.js.
      onEdit(fn) { fresh = fn; },
      noRedo() { undone.length = 0; },
      lastUndo: () => undone.at(-1)?.at || 0,
      // Goes up on every edit and undo, for anything that needs to notice.
      edits: () => edits,
      lastEdit: () => (history.length ? history.at(-1).at || 1 : 0),
      changes: () => history.map(h => ({ label: h.label, files: [...h.before.keys()] })),
      export: async () => {
        await check();
        const { nbt: N, entities: E, players: P } = PSE, named = new Map(repairs());
        const own = (n, b) => (named.has(n) ? P.patch(b, v => { v.UUID = N.Str(named.get(n)); }) : b);
        return archive.pack((n, b) => own(n, /entities\.dat$/.test(n) ? E?.mend(b) ?? b : N.four(b, 0, b.length) < 0 ? b : N.mend(b)));
      },
      // Everything needed to carry on after a refresh.
      // The steps as they are now, also when something changes while the save is packed.
      dump: () => { const steps = history.map(h => ({ ...h, before: new Map(h.before) })); return archive.pack().then(now => ({ now, history: steps })); },
    };
  }
  // Whether kept work was made on this save: a world keeps its seed. A conversion brings the seed of the other world, so the oldest settings count.
  async function belongs(bytes, saved) {
    const level = async b => (await PSE.archive.open(b)).get('level.dat'), seed = b => PSE.world.readLevel(b).RandomSeed;
    const first = saved.history.map(h => h.before.get('level.dat')).find(Boolean);
    return seed(await level(bytes)) === seed(first ? first.body || first : await level(saved.now));
  }
  // The picture of the load menu as it goes out, or null when it is still the one of the save. chosen: another picture for it, or null.
  // The settings that were changed here (the LF tags) are written into it.
  function picture(thumb, L, chosen = null) {
    const menu = Object.fromEntries(['Difficulty', 'GameType', 'WorldSize'].filter(k => L['LF' + k] != null).map(k => [k, L['LF' + k]])), from = chosen || thumb;
    const out = from && Object.keys(menu).length && PSE.thumb.write(from, menu) || chosen;
    return out && !equal(out, thumb) ? out : null;
  }
  PSE.save = { open, resume: open, belongs, picture };
})();
