// What a player carries, taken from any world and put in any other.
// Java and Bedrock keep the one who plays alone without a name, so the items go straight to them. A console knows its players
// by their account, which a world from elsewhere cannot name, so there the items wait in chests at the spawn.
(() => {
  const PSE = (globalThis.PSE ||= {});
  const N = () => PSE.nbt;
  const FILE = /^(?:players\/.+|[PN]_.+)\.dat$/;
  const nameIn = f => f.replace(/^players\//, '').replace(/^[PN]_[0-9a-f]+_\d+_/, '').replace(/\.dat$/, '');
  const num = v => (v === undefined || v === null || Number.isNaN(+v) ? undefined : Number(v));
  const has = p => p.items.length + p.ender.length > 0;

  // ---- Reading: { name, main, items, ender, pos, dim, rot, xp, health, food }, the items as the PS4 keeps them ----
  // values: a player's tag as plain values. turn: makes a PS4 item of one of theirs.
  // lost: Map of what this edition has no item for.
  function plain(v, name, turn) {
    const lost = new Map();
    return { ...PSE.javachunk.losing(lost, () => held(v, name, turn)), lost };
  }
  function held(v, name, turn) {
    const make = l => (l || []).map(turn).filter(Boolean), items = make(v.Inventory);
    // Since 1.21.5 what is worn is kept apart.
    for (const [k, slot] of [['feet', 100], ['legs', 101], ['chest', 102], ['head', 103], ['offhand', -106]]) if (v.equipment?.[k]?.id) items.push(...make([{ ...v.equipment[k], Slot: slot }]));
    const dim = typeof v.Dimension === 'string' ? (/nether/.test(v.Dimension) ? -1 : /end$/.test(v.Dimension) ? 1 : 0) : v.Dimension || 0;
    return { name, items, ender: make(v.EnderItems), pos: v.Pos?.length === 3 ? v.Pos.map(Number) : null, rot: v.Rotation?.length === 2 ? v.Rotation.map(Number) : [0, 0], dim, xp: num(v.XpLevel) || 0, xpPart: num(v.XpP) || 0, health: num(v.HealF ?? v.Health) ?? 20, food: num(v.foodLevel) ?? 20 };
  }
  // Saves from the first years number their items. Those are read as an old Java world's are, or stay as they are.
  const named = i => (i.v.id.t === 8 ? i : PSE.javachunk.item(PSE.javaworld.nbt(N().write('', i))) || i);
  function fromConsole(bytes, name) {
    const v = N().read(bytes).tag.v, n = k => num(v[k]?.v), list = k => (v[k]?.v || []).filter(i => i.v?.id && i.v.Slot).map(named);
    return { name, items: list('Inventory'), ender: list('EnderItems'), pos: v.Pos?.v.length === 3 ? v.Pos.v.map(x => x.v) : null, rot: v.Rotation?.v.length === 2 ? v.Rotation.v.map(x => x.v) : [0, 0], dim: n('Dimension') || 0, xp: n('XpLevel') || 0, xpPart: n('XpP') || 0, health: n('Health') ?? 20, food: n('foodLevel') ?? 20 };
  }
  const fromJava = (tag, name = 'Player') => plain(tag, name, PSE.javachunk.item);
  const fromBedrock = v => { const lost = new Map(); return PSE.javachunk.losing(lost, () => { const p = rock(v); return { ...p, lost }; }); };
  function rock(v) {
    const I = PSE.items, turn = (j, slot) => { const i = j?.Name && j.Count ? I.fromBedrock({ ...j, Slot: slot }) : null; return i && PSE.javachunk.item(i); };
    const each = (l, at) => (l || []).map((j, i) => turn(j, at(j.Slot ?? i, i))).filter(Boolean);
    // What is worn is listed from the head down, and what stands in for an empty place has no name.
    const items = [...each(v.Inventory, s => s), ...each(v.Armor?.slice(0, 4), (s, i) => 103 - i), ...each(v.Offhand?.slice(0, 1), () => -106)];
    return { name: 'Player', main: true, items, ender: each(v.EnderChestInventory, s => s), pos: v.Pos?.length === 3 ? [v.Pos[0], v.Pos[1] - 1.62001, v.Pos[2]] : null, rot: v.Rotation?.length === 2 ? v.Rotation : [0, 0], dim: v.DimensionId === 1 ? -1 : v.DimensionId === 2 ? 1 : 0, xp: v.PlayerLevel || 0, xpPart: v.PlayerLevelProgress || 0, health: 20, food: 20 };
  }
  // Everyone in a console save who has something, the host first. times: [[file, when it was written]].
  function console_(files, times = []) {
    const when = new Map(times), names = [...files.keys()].filter(n => FILE.test(n)), last = [...PSE.players.latest(names, f => when.get(f) || 0)];
    const all = [];
    for (const f of last) { try { all.push({ ...fromConsole(files.get(f), nameIn(f)), own: /^P_/.test(f), at: when.get(f) || 0 }); } catch { /* a damaged player file is left out */ } }
    const sure = PSE.players.guessHost(times), rank = p => (p.name === sure ? 2 : p.own ? 1 : 0);
    return all.filter(has).sort((a, b) => rank(b) - rank(a) || b.at - a.at || b.items.length - a.items.length).map((p, i) => ({ ...p, main: i === 0 }));
  }

  // ---- Writing ----
  const empty = l => N().List(l.length ? 10 : 0, l);
  const place = (p, spawn) => p.pos ? { pos: p.pos, dim: p.dim } : { pos: [spawn[0] + .5, spawn[1], spawn[2] + .5], dim: 0 };
  // The player of an old Java world.
  function toJava(p, version, spawn, lost) {
    const Nn = N(), I = PSE.items, v = +version.split('.')[1], at = place(p, spawn), turn = l => empty(l.map(i => I.toJava(i, version, lost)).filter(i => i && (v >= 9 || i.v.Slot?.v !== -106)));
    const hp = Math.max(1, Math.min(20, p.health));
    return Nn.C({
      ...(v >= 9 ? { DataVersion: Nn.I(PSE.javawrite.STAMP[version][0]) } : {}),
      Pos: Nn.List(6, at.pos.map(Nn.D)), Motion: Nn.List(6, [0, 0, 0].map(Nn.D)), Rotation: Nn.List(5, p.rot.map(Nn.F)), Dimension: Nn.I(at.dim),
      Health: v >= 9 ? Nn.F(hp) : Nn.S(Math.ceil(hp)), ...(v < 9 ? { HealF: Nn.F(hp) } : {}), foodLevel: Nn.I(p.food), foodSaturationLevel: Nn.F(5),
      XpLevel: Nn.I(p.xp), XpP: Nn.F(p.xpPart), playerGameType: Nn.I(1), SelectedItemSlot: Nn.I(0), OnGround: Nn.B(1), Air: Nn.S(300), Fire: Nn.S(-20), FallDistance: Nn.F(0),
      Inventory: turn(p.items), EnderItems: turn(p.ender),
    });
  }
  function toBedrock(p, spawn) {
    const Nn = N(), I = PSE.items, at = place(p, spawn), air = () => Nn.C({ Name: Nn.Str(''), Count: Nn.B(0), Damage: Nn.S(0), WasPickedUp: Nn.B(0) });
    const by = new Map(p.items.map(i => [i.v.Slot.v, i])), one = slot => { const i = by.has(slot) && I.toBedrock(by.get(slot)); if (!i) return air(); delete i.v.Slot; return i; };
    const attr = (name, base, max) => Nn.C({ Name: Nn.Str('minecraft:' + name), Base: Nn.F(base), Current: Nn.F(base), DefaultMax: Nn.F(max), DefaultMin: Nn.F(0), Max: Nn.F(max), Min: Nn.F(0) });
    return Nn.C({
      Pos: Nn.List(5, [at.pos[0], at.pos[1] + 1.62001, at.pos[2]].map(Nn.F)), Motion: Nn.List(5, [0, 0, 0].map(Nn.F)), Rotation: Nn.List(5, p.rot.map(Nn.F)),
      Inventory: empty(p.items.filter(i => i.v.Slot.v >= 0 && i.v.Slot.v < 36).map(I.toBedrock).filter(Boolean)), Armor: Nn.List(10, [103, 102, 101, 100].map(one)), Offhand: Nn.List(10, [one(-106)]),
      EnderChestInventory: empty(p.ender.map(I.toBedrock).filter(Boolean)), DimensionId: Nn.I(at.dim === -1 ? 1 : at.dim === 1 ? 2 : 0), PlayerGameMode: Nn.I(1), PlayerLevel: Nn.I(p.xp), PlayerLevelProgress: Nn.F(p.xpPart),
      // Without a speed of its own the game makes the player run seven times too fast.
      Attributes: Nn.List(10, [attr('movement', .1, 3.4028234663852886e38)]),
    });
  }
  // Puts what the player had in chests by the spawn. chunks: the overworld's list, changed in place. Returns how many chests, or 0 when there is no ground to put them on.
  function chests(p, chunks, spawn) {
    const Nn = N(), L = PSE.legacychunk, lists = [];
    const slot = (i, s) => Nn.C({ ...i.v, Slot: Nn.B(s) });
    // A double chest: the pack on top, then the bar, what was worn and the off hand. What was in the ender chest gets one of its own.
    if (p.items.length) {
      const two = [[], []], spare = [];
      for (const i of p.items) {
        const s = i.v.Slot.v, to = s >= 9 && s < 36 ? [0, s - 9] : s >= 0 && s < 9 ? [1, s] : s >= 100 && s <= 103 ? [1, 9 + 103 - s] : s === -106 ? [1, 13] : null;
        if (to) two[to[0]].push(slot(i, to[1])); else spare.push(i);
      }
      spare.slice(0, 13).forEach((i, k) => two[1].push(slot(i, 14 + k)));
      lists.push([0, 0, two[0]], [1, 0, two[1]]);
    }
    if (p.ender.length) lists.push([0, 2, p.ender.slice(0, 27).map((i, k) => slot(i, i.v.Slot.v >= 0 && i.v.Slot.v < 27 ? i.v.Slot.v : k))]);
    if (!lists.length || !chunks.length) return 0;
    const [sx, sy, sz] = spawn, near = c => Math.max(Math.abs(c.x * 16 + 8 - sx), Math.abs(c.z * 16 + 8 - sz));
    // The spawn's own chunk, then the ones round it, until one has the room.
    for (const c of [...chunks].sort((a, b) => near(a) - near(b)).slice(0, 9)) {
      // Not on leaves, and not on a chest or shulker box, which could not open under it.
      const d = L.decode(c.raw), at = (x, y, z) => d.blocks[y * 256 + z * 16 + x], soft = w => !w || [31, 32, 37, 38, 39, 40, 78, 175].includes(w >> 4), firm = w => w && !soft(w) && !(w >> 4 >= 8 && w >> 4 <= 11) && ![18, 161, 54, 146, 260].includes(w >> 4) && !(w >> 4 >= 219 && w >> 4 <= 234);
      const spots = [];
      for (let x = 0; x < 15; x++) for (let z = 0; z < 14; z++) for (let y = Math.max(1, Math.min(250, sy) - 6); y <= Math.min(252, sy + 6); y++) {
        const far = Math.abs(c.x * 16 + x - sx) + Math.abs(c.z * 16 + z - sz) + Math.abs(y - sy) * 2;
        if (far >= 2) spots.push([far, x, y, z]);
      }
      spots.sort((a, b) => a[0] - b[0]);
      const sides = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      const fits = (x, y, z) => lists.every(([dx, dz]) => soft(at(x + dx, y, z + dz)) && !d.liquid[y * 256 + (z + dz) * 16 + x + dx] && !at(x + dx, y + 1, z + dz) && firm(at(x + dx, y - 1, z + dz))
        && !(c.x * 16 + x + dx === sx && c.z * 16 + z + dz === sz) && sides.every(([ax, az]) => { const px = x + dx + ax, pz = z + dz + az; return px < 0 || pz < 0 || px > 15 || pz > 15 || ![54, 146].includes(at(px, y, pz) >> 4); }));
      const spot = spots.find(([, x, y, z]) => fits(x, y, z));
      if (!spot) continue;
      const [, x, y, z] = spot, tiles = PSE.items.tiles(d);
      for (const [dx, dz, items] of lists) {
        d.blocks[y * 256 + (z + dz) * 16 + x + dx] = (54 << 4) | 2;
        tiles.push(Nn.C({ id: Nn.Str('minecraft:chest'), x: Nn.I(c.x * 16 + x + dx), y: Nn.I(y), z: Nn.I(c.z * 16 + z + dz), Lock: Nn.Str(''), Items: empty(items) }));
      }
      const v = new DataView(c.raw.buffer, c.raw.byteOffset);
      chunks[chunks.indexOf(c)] = { ...c, raw: L.encode({ ...d, heights: L.heights(d.blocks), tiles, time: v.getBigInt64(12) }) };
      return lists.length;
    }
    return 0;
  }
  PSE.carry = { has, fromJava, fromBedrock, fromConsole, console: console_, toJava, toBedrock, chests };
})();
