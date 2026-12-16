(() => {
  const PSE = (globalThis.PSE ||= {});
  async function open(bytes, saved) {
    const archive = await PSE.archive.open(saved ? saved.now : bytes), history = saved ? saved.history : [];
    let edits = 0;
    // A file that did not exist before the edit is remembered as null.
    const revert = before => { for (const [n, b] of before) if (b) archive.set(n, b); else archive.remove(n); };
    return {
      archive,
      original: bytes.slice(),
      edit(label, fn) {
        const before = new Map();
        const tracked = { ...archive,
          set(n, b) { if (!before.has(n)) before.set(n, archive.get(n)); archive.set(n, b); },
          add(n, b, like) { if (archive.has(n)) throw new Error('The save already has ' + n); archive.add(n, b, like); before.set(n, null); },
        };
        try { fn(tracked); } catch (e) {
          revert(before);
          throw e;
        }
        if (before.size) { history.push({ label, before }); edits++; }
      },
      undo() {
        const h = history.pop();
        if (h) { revert(h.before); edits++; }
        return h?.label;
      },
      // Goes up on every edit and undo, for anything that needs to notice.
      edits: () => edits,
      changes: () => history.map(h => ({ label: h.label, files: [...h.before.keys()] })),
      export: () => archive.pack(),
      // Everything needed to carry on after a refresh.
      dump: async () => ({ now: await archive.pack(), history }),
    };
  }
  PSE.save = { open, resume: open };
})();
