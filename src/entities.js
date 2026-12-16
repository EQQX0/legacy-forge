(() => {
  const PSE = (globalThis.PSE ||= {}), N = PSE.nbt;
  function read(b) {
    const d = new DataView(b.buffer, b.byteOffset, b.byteLength), count = d.getUint32(0), chunks = [];
    let p = 4;
    for (let i = 0; i < count; i++) {
      const x = d.getInt32(p), z = d.getInt32(p + 4), r = N.read(b.subarray(p + 8));
      chunks.push({ x, z, name: r.name, tag: r.tag });
      p += 8 + r.end;
    }
    return { chunks, tail: b.slice(p) };
  }
  function write(c) {
    const parts = c.chunks.map(k => N.write(k.name, k.tag));
    const out = new Uint8Array(4 + parts.reduce((s, x) => s + x.length + 8, 0) + c.tail.length), d = new DataView(out.buffer);
    d.setUint32(0, c.chunks.length);
    let p = 4;
    c.chunks.forEach((k, i) => { d.setInt32(p, k.x); d.setInt32(p + 4, k.z); out.set(parts[i], p + 8); p += 8 + parts[i].length; });
    out.set(c.tail, p);
    return out;
  }
  function listFor(c, pos) {
    const x = Math.floor(pos[0] / 16), z = Math.floor(pos[2] / 16);
    let k = c.chunks.find(k => k.x === x && k.z === z);
    if (!k) c.chunks.push(k = { x, z, name: '', tag: N.C({ Entities: N.List(10, []) }) });
    const l = (k.tag.v.Entities ||= N.List(10, []));
    l.it = 10;
    return l.v;
  }
  const stack = i => PSE.players.itemToTag(i, false);
  function add(c, s) {
    const v = {
      id: N.Str(s.id), Pos: N.List(6, s.pos.map(N.D)), Motion: N.List(6, [0, 0, 0].map(N.D)),
      Rotation: N.List(5, [0, 0].map(N.F)), PersistenceRequired: N.B(1),
    };
    if (s.name) { v.CustomName = N.Str(s.name); v.CustomNameVisible = N.B(1); }
    if (s.health) {
      v.Health = N.F(s.health);
      v.Attributes = N.List(10, [N.C({ Name: N.Str('generic.maxHealth'), Base: N.D(s.health) })]);
    }
    if (s.size != null && /slime|magma_cube/.test(s.id)) v.Size = N.I(s.size);
    const g = s.gear || {}, slot = x => (x ? stack(x) : N.C({}));
    if (g.head || g.chest || g.legs || g.feet) v.ArmorItems = N.List(10, [g.feet, g.legs, g.chest, g.head].map(slot));
    if (g.hand) v.HandItems = N.List(10, [g.hand, null].map(slot));
    if (s.trades?.length) {
      v.Profession = N.I(0); v.Career = N.I(1); v.CareerLevel = N.I(10);
      v.Offers = N.C({ Recipes: N.List(10, s.trades.map(t => N.C({
        buy: stack(t.buy), ...(t.buy2 ? { buyB: stack(t.buy2) } : {}), sell: stack(t.sell),
        uses: N.I(0), maxUses: N.I(2147483647), rewardExp: N.B(0),
      }))) });
    }
    const e = N.C(v);
    listFor(c, s.pos).push(e);
    return e;
  }
  function remove(c, ref) {
    for (const k of c.chunks) {
      const l = k.tag.v.Entities?.v, i = l ? l.indexOf(ref) : -1;
      if (i >= 0) { l.splice(i, 1); return; }
    }
    throw new Error('That mob is no longer in the save');
  }
  function move(c, ref, pos) {
    remove(c, ref);
    // Paintings and item frames are placed by the block they hang on; Pos alone does not move them.
    const old = (ref.v.Pos?.v || []).map(x => x.v);
    ['TileX', 'TileY', 'TileZ'].forEach((k, i) => { if (ref.v[k]) ref.v[k].v += Math.round(pos[i] - old[i]); });
    ref.v.Pos = N.List(6, pos.map(N.D));
    listFor(c, pos).push(ref);
  }
  const FLAGS = ['Invulnerable', 'NoAI', 'Silent', 'NoGravity', 'Glowing'];
  const usesIsBaby = id => /zombie|husk|drowned/.test(id);
  function options(ref) {
    const v = ref.v, o = { name: v.CustomName?.v || '', health: v.Health ? Number(v.Health.v) : null };
    for (const k of FLAGS) o[k] = !!v[k]?.v;
    o.baby = usesIsBaby(v.id?.v || '') ? !!v.IsBaby?.v : (v.Age ? Number(v.Age.v) < 0 : false);
    return o;
  }
  function setOptions(ref, changes) {
    const v = ref.v;
    for (const [k, x] of Object.entries(changes)) {
      if (FLAGS.includes(k)) { if (x || v[k]) v[k] = N.B(x ? 1 : 0); }
      else if (k === 'name') {
        if (x) { v.CustomName = N.Str(x); v.CustomNameVisible = N.B(1); } else { delete v.CustomName; delete v.CustomNameVisible; }
      } else if (k === 'baby') {
        if (usesIsBaby(v.id?.v || '')) v.IsBaby = N.B(x ? 1 : 0);
        else if (x || v.Age) v.Age = N.I(x ? -2000000 : 0);
      } else if (k === 'health' && x > 0) {
        v.Health = N.F(x);
        const list = (v.Attributes ||= N.List(10, [])), a = list.v.find(e => e.v.Name?.v === 'generic.maxHealth');
        list.it = 10;
        if (a) a.v.Base = N.D(x); else list.v.push(N.C({ Name: N.Str('generic.maxHealth'), Base: N.D(x) }));
      }
    }
  }
  function duplicate(c, ref) {
    const copy = structuredClone(ref);
    for (const k of ['UUID', 'UUIDMost', 'UUIDLeast']) delete copy.v[k];
    const pos = copy.v.Pos.v.map(x => x.v);
    pos[0] += 1;
    copy.v.Pos = N.List(6, pos.map(N.D));
    if (copy.v.TileX) copy.v.TileX.v += 1;
    listFor(c, pos).push(copy);
    return copy;
  }
  function villager(ref) {
    const item = c => (c ? PSE.players.itemFromTag(c) : null);
    return {
      profession: Number(ref.v.Profession?.v ?? 0),
      trades: (ref.v.Offers?.v.Recipes?.v || []).map(r => ({ buy: item(r.v.buy), buy2: item(r.v.buyB), sell: item(r.v.sell), raw: r })),
    };
  }
  function setVillager(ref, { profession, trades }) {
    const v = ref.v;
    if (profession !== Number(v.Profession?.v ?? 0) || !v.Profession) v.Profession = N.I(profession);
    // Without a career level the game treats the villager as new and rolls its own trades over these.
    if (trades.length) { v.Career ||= N.I(1); v.CareerLevel = N.I(10); }
    const offers = (v.Offers ||= N.C({}));
    offers.v.Recipes = N.List(10, trades.map(t => {
      const r = t.raw ? structuredClone(t.raw) : N.C({});
      r.v.buy = stack(t.buy);
      if (t.buy2) r.v.buyB = stack(t.buy2); else delete r.v.buyB;
      Object.assign(r.v, { sell: stack(t.sell), uses: N.I(0), maxUses: N.I(2147483647) });
      r.v.rewardExp ||= N.B(0);
      return r;
    }));
  }
  const list = c => c.chunks.flatMap(k => (k.tag.v.Entities?.v || []).map(e => ({
    ref: e, raw: e, id: e.v.id?.v || '?', name: e.v.CustomName?.v || '',
    pos: (e.v.Pos?.v || []).map(x => x.v), health: e.v.Health ? Number(e.v.Health.v) : null,
  })));
  PSE.entities = { read, write, add, remove, move, list, options, setOptions, duplicate, villager, setVillager };
})();
