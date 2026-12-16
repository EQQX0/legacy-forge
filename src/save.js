(() => {
  const PSE = (globalThis.PSE ||= {});
  async function open(bytes) {
    const archive = await PSE.archive.open(bytes), history = [];
    return {
      archive,
      original: bytes.slice(),
      edit(label, fn) {
        const before = new Map();
        const tracked = { ...archive, set(n, b) { if (!before.has(n)) before.set(n, archive.get(n)); archive.set(n, b); } };
        try { fn(tracked); } catch (e) {
          for (const [n, b] of before) archive.set(n, b);
          throw e;
        }
        if (before.size) history.push({ label, before });
      },
      undo() {
        const h = history.pop();
        if (h) for (const [n, b] of h.before) archive.set(n, b);
        return h?.label;
      },
      changes: () => history.map(h => ({ label: h.label, files: [...h.before.keys()] })),
      export: () => archive.pack(),
    };
  }
  PSE.save = { open };
})();
