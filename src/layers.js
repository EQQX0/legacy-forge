// The block worlds of an open save: the one from the zip, and over it each world that was converted into its place.
// A layer is { world, pictures }, and one made by a conversion also has made: { n, files, blank } and before, the layer under it.
(() => {
  const PSE = (globalThis.PSE ||= {});
  const LABEL = 'Converted a world';
  const chain = top => { const out = []; for (let l = top; l; l = l.before) out.unshift(l); return out; };
  // The one that was put over a save with no blocks of its own.
  let overNothing = null;
  async function put(before, made) {
    const layer = { world: await PSE.terrain.open(made.files, { replace: true, blank: made.blank }), pictures: {}, made, before: before || null };
    if (before) before.after = layer; else overNothing = layer;
    return layer;
  }
  PSE.layers = {
    LABEL,
    over: (before, files) => put(before, { n: Date.now().toString(36) + Math.random().toString(36).slice(2, 8), files, blank: before?.world.names() }),
    // The layer to show after the step with this label was undone or redone, so the blocks always go with the settings of the save.
    undone: (top, label) => (label === LABEL && top?.made ? top.before : top),
    redone: (top, label) => (label === LABEL ? (top ? top.after : overNothing) || top : top),
    // What is kept for a refresh: the edits of every layer. The converted worlds themselves are big and never change, so they are kept apart.
    bases: top => chain(top).filter(l => l.made).map(l => l.made),
    dump(top) {
      if (!top) return undefined;
      const all = chain(top), over = all.filter(l => l.made).map(l => ({ n: l.made.n, ...l.world.dump() }));
      return { ...(all[0].made ? {} : all[0].world.dump()), ...(over.length && { over }) };
    },
    // kept: this world was opened here before, so what it was opened with is good enough now.
    async open(files, saved, bases = [], kept = !!saved) {
      const world = files.length ? await PSE.terrain.open(files, { trusted: kept }) : null;
      if (world && saved?.now) world.restore(saved);
      let top = world && { world, pictures: {} };
      for (const { n, ...edits } of saved?.over || []) {
        const made = bases.find(b => b.n === n);
        if (!made) throw new Error('This work belongs to another world');
        top = await put(top, made);
        top.world.restore(edits);
      }
      return top;
    },
    // An older version kept the settings of a converted world but not its blocks.
    half: work => !work.blocks?.over && !!work.session?.history.some(h => h.label === LABEL),
  };
})();
