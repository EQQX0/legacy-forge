// Spawn loot that the game's rules cannot hold (names, lore, powers, potions, full boxes): a villager at spawn sells it for a ticket, and every new player starts with one.
// Seen working on a real PS4 on 2026-12-25. The ticket is a barrier, which nobody can make or find.
(() => {
  const PSE = (globalThis.PSE ||= {}), N = PSE.nbt;
  const FILE = 'entities.dat', TICKET = 'minecraft:barrier', ROOM = 27;
  const isTicket = i => i?.id === TICKET;
  const sales = ref => PSE.entities.villager(ref).trades.filter(t => isTicket(t.buy));
  // Ours stands still, cannot be hurt, and takes tickets.
  const mine = c => PSE.entities.list(c).find(e => e.id === 'minecraft:villager' && e.ref.v.NoAI?.v && e.ref.v.Invulnerable?.v && sales(e.ref).length) || null;
  const plain = ({ raw, ...i }) => ({ ...structuredClone(i), inside: (i.inside || []).map(plain) });

  // What goes straight into the pockets of a new player, and what the villager has. The ticket needs a place of its own.
  function split(items) {
    const { whole } = PSE.gamerules, direct = items.filter(whole), boxed = items.filter(i => !whole(i));
    if (!boxed.length) return { direct, boxed, slot: null };
    const free = () => Array.from({ length: 36 }, (_, i) => i).find(s => !direct.some(i => i.slot === s));
    if (free() == null) boxed.push(...direct.splice(direct.findLastIndex(i => i.slot >= 0 && i.slot < 36), 1));
    return { direct, boxed, slot: free() };
  }
  function goods(boxed, name) {
    if (boxed.length === 1) return boxed.map(plain);
    const out = [];
    for (let i = 0; i < boxed.length; i += ROOM) {
      const inside = boxed.slice(i, i + ROOM).map((x, slot) => ({ ...plain(x), slot }));
      // The game lets no shulker box into another one.
      out.push({ id: inside.some(x => /shulker_box$/.test(x.id)) ? 'minecraft:chest' : 'minecraft:red_shulker_box', count: 1, damage: 0, name, inside });
    }
    return out;
  }

  // Blocks with nothing to stand on or bump into, and what nobody should stand in.
  const OPEN = new Set([0, 6, 27, 28, 31, 32, 37, 38, 39, 40, 50, 55, 59, 63, 66, 68, 69, 70, 72, 75, 76, 77, 78, 83, 104, 105, 106, 115, 131, 132, 141, 142, 143, 147, 148, 157, 171, 175, 207]);
  const BAD = new Set([8, 9, 10, 11, 30, 51, 81, 90, 119, 209, 213]);
  // A place to stand 2 to 4 blocks from spawn, as near its height as there is one.
  function spot(world, [sx, sy, sz]) {
    let best = null;
    for (let dx = -4; world && dx <= 4; dx++) for (let dz = -4; dz <= 4; dz++) {
      const far = Math.max(Math.abs(dx), Math.abs(dz));
      if (far < 2) continue;
      const id = y => world.get(0, sx + dx, y, sz + dz)?.id;
      for (let up = 0; up <= 64; up++) {
        const y = [sy + up, sy - up].find(y => y > 0 && y < 255 && OPEN.has(id(y)) && OPEN.has(id(y + 1)) && id(y - 1) != null && !OPEN.has(id(y - 1)) && !BAD.has(id(y - 1)));
        if (y == null) continue;
        const cost = up * 2 + far;
        if (!best || cost < best.cost) best = { cost, pos: [sx + dx + .5, y, sz + dz + .5] };
        break;
      }
    }
    return best?.pos || [sx + 2.5, sy, sz + .5];
  }
  const face = (ref, [x, , z], [sx, , sz]) => { ref.v.Rotation = N.List(5, [Math.atan2(x - sx - .5, sz + .5 - z) * 180 / Math.PI, 0].map(N.F)); };

  function setVillager(a, sells, spawn, { world, name }) {
    const E = PSE.entities, has = a.has(FILE);
    if (!has && !sells.length) return;
    const c = E.read(has ? a.get(FILE) : new Uint8Array(4)), old = mine(c);
    if (!old && !sells.length) return;
    let ref = old?.ref;
    if (!ref) {
      const pos = spot(world, spawn);
      ref = E.add(c, { id: 'minecraft:villager', pos, name });
      for (const k of ['NoAI', 'Invulnerable', 'Silent']) ref.v[k] = N.B(1);
      face(ref, pos, spawn);
    }
    // Trades someone added to it by hand stay.
    const { profession, trades } = E.villager(ref), others = trades.filter(t => !isTicket(t.buy));
    if (!sells.length && !others.length) E.remove(c, ref);
    else E.setVillager(ref, { profession, trades: [...sells.map(sell => ({ buy: { id: TICKET, count: 1, damage: 0 }, buy2: null, sell })), ...others] });
    const bytes = E.write(c);
    if (has) a.set(FILE, bytes); else a.add(FILE, bytes, 'level.dat');
  }

  // Inside an edit: the rules file and the villager for this loot. Gives { boxed, skipped, plain } as gamerules.write does.
  function write(a, items, spawn, { on = true, world = null, name = '' } = {}) {
    const G = PSE.gamerules, { direct, boxed, slot } = on ? split(items) : { direct: items, boxed: [], slot: null }, sells = goods(boxed, name);
    const all = sells.length ? [...direct, { id: TICKET, count: sells.length, damage: 0, ench: [], slot }] : direct;
    const { bytes, skipped, plain } = G.write(all, spawn);
    if (skipped.length === all.length) { if (a.has(G.FILE)) a.remove(G.FILE); } else if (a.has(G.FILE)) a.set(G.FILE, bytes); else a.add(G.FILE, bytes, 'level.dat');
    setVillager(a, sells, spawn, { world, name });
    return { boxed, skipped, plain };
  }

  // What the villager of a save has for tickets, one by one. Read again only when the file changed.
  const known = new WeakMap();
  function stock(a) {
    if (!a.has(FILE)) return [];
    const b = a.get(FILE);
    if (!known.has(b)) {
      let list = [];
      try { const v = mine(PSE.entities.read(b)); if (v) list = sales(v.ref).flatMap(t => (t.sell?.inside?.length && (t.sell.id === 'minecraft:red_shulker_box' || t.sell.id === 'minecraft:chest') ? t.sell.inside : [t.sell])).filter(Boolean).map(i => ({ ...plain(i), slot: null })); } catch { /* a damaged file has none */ }
      known.set(b, list);
    }
    return known.get(b);
  }
  // Inside an edit: new players start somewhere else, and the villager goes along.
  function move(a, spawn, world = null) {
    const G = PSE.gamerules, E = PSE.entities;
    if (!a.has(G.FILE) || !G.ours(a.get(G.FILE))) return;
    a.set(G.FILE, G.respawn(a.get(G.FILE), spawn));
    if (!stock(a).length) return;
    const c = E.read(a.get(FILE)), { ref } = mine(c), pos = spot(world, spawn);
    E.move(c, ref, pos); face(ref, pos, spawn);
    a.set(FILE, E.write(c));
  }
  // For when all mobs of a save are replaced: takes the villager out first, and gives what puts it at the new spawn.
  function hold(a) {
    const v = a.has(FILE) && stock(a).length ? mine(PSE.entities.read(a.get(FILE))) : null;
    if (!v) return () => {};
    const sells = sales(v.ref).map(t => plain(t.sell)), { name } = v;
    return spawn => setVillager(a, sells, spawn, { name });
  }
  PSE.tickets = { TICKET, write, stock, move, spot, hold };
})();
