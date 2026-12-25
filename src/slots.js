// Moving items between slots, inside one grid or from one to another, and filling the free slots with one item. The lists given stay as they were.
(() => {
  const PSE = (globalThis.PSE ||= {});
  // The item in slot `at` of `from` goes to `slot` of `to`. What was there comes back the other way. Inside one grid, from and to are the same list.
  const move = (from, at, to, slot) => {
    const it = from.find(i => i.slot === at), there = to.find(i => i.slot === slot);
    if (from === to) { const list = from.map(i => (i === it ? { ...i, slot } : i === there ? { ...i, slot: at } : i)); return { from: list, to: list }; }
    return {
      from: [...from.filter(i => i !== it), ...(there ? [{ ...there, slot: at }] : [])],
      to: [...to.filter(i => i !== there), { ...it, slot }],
    };
  };
  const free = (list, places) => places.filter(s => !list.some(i => i.slot === s));
  const fill = (it, to, places) => {
    const empty = free(to, places);
    return { to: [...to, ...empty.map(slot => ({ ...structuredClone(it), slot }))], count: empty.length };
  };
  PSE.slots = { move, fill, free };
})();
