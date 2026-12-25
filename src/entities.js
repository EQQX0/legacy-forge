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
  // The file with old emojis written the way the game reads them, or the same bytes when there are none.
  function mend(b) {
    if (N.four(b, 0, b.length) < 0) return b;
    const count = new DataView(b.buffer, b.byteOffset, b.byteLength).getUint32(0);
    let out = b, p = 4;
    for (let i = 0; i < count; i++) { const end = { p: 0 }; out = N.mend(out, p + 8, end); if (!end.p) return b; p = end.p; }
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
  const id = s => 'minecraft:(' + s.trim().split(/\s+/).join('|') + ')';
  const IS_BABY = new RegExp('^' + id('zombie husk zombie_villager zombie_pigman') + '$');
  const AGE_BABY = new RegExp('^' + id('pig cow sheep chicken horse donkey mule wolf ocelot rabbit llama mooshroom polar_bear villager skeleton_horse zombie_horse') + '$');
  const usesIsBaby = x => IS_BABY.test(x);
  const canBaby = x => IS_BABY.test(x) || AGE_BABY.test(x);
  function setBaby(v, on) {
    if (usesIsBaby(v.id?.v || '')) v.IsBaby = N.B(on ? 1 : 0);
    else if (on || v.Age) v.Age = N.I(on ? -2000000 : 0);
  }
  // The Invisible flag is for armor stands. A giant needs the effect: then only its armor shows. Seen on a PS4 on 2026-12-25.
  const isUnseen = e => Number(e.v.Id?.v) === 14;
  function setUnseen(v, on) {
    const rest = (v.ActiveEffects?.v || []).filter(e => !isUnseen(e));
    if (on) rest.push(N.C({ Id: N.B(14), Amplifier: N.B(0), Duration: N.I(2000000000), Ambient: N.B(0), ShowParticles: N.B(0) }));
    if (rest.length) v.ActiveEffects = N.List(10, rest); else delete v.ActiveEffects;
  }
  const canGiant = x => /^minecraft:(zombie|giant)$/.test(x);
  // A giant is a mob of its own and no big zombie. What a mob has by nature goes, so that the game gives it that of the other one. Hearts set by hand stay.
  function setGiant(v, on) {
    if (!on) setUnseen(v, false);
    const own = PSE.players.maxHealth(v), hp = v.Health, mine = own != null && own !== normalHealth(v.id.v);
    v.id = N.Str(on ? 'minecraft:giant' : 'minecraft:zombie');
    delete v.Attributes; delete v.Health; delete v.IsBaby;
    if (mine) { PSE.players.setMaxHealth(v, own); if (hp) v.Health = hp; }
  }
  const ARMOR = ['feet', 'legs', 'chest', 'head'], HANDS = ['hand', 'offhand'];
  function gear(ref) {
    const out = {}, get = (list, i) => { const c = list?.v[i]; return c?.v.id ? PSE.players.itemFromTag(c) : null; };
    ARMOR.forEach((k, i) => { out[k] = get(ref.v.ArmorItems, i); });
    HANDS.forEach((k, i) => { out[k] = get(ref.v.HandItems, i); });
    return out;
  }
  function setGear(ref, g) {
    const v = ref.v, slot = x => (x ? stack(x) : N.C({}));
    delete v.Equipment;
    for (const [key, names] of [['ArmorItems', ARMOR], ['HandItems', HANDS]]) {
      if (names.some(k => g[k]) || v[key]) v[key] = N.List(10, names.map(k => slot(g[k])));
    }
    v.PersistenceRequired = N.B(1);
  }
  function add(c, s) {
    s = { ...s, pos: PSE.limits.pos(s.pos), health: s.health && PSE.limits.health(s.health) };
    const v = {
      id: N.Str(s.hologram ? 'minecraft:area_effect_cloud' : s.id), Pos: N.List(6, s.pos.map(N.D)), Motion: N.List(6, [0, 0, 0].map(N.D)),
      Rotation: N.List(5, [0, 0].map(N.F)), PersistenceRequired: N.B(1),
    };
    if (s.name) { v.CustomName = N.Str(s.name); v.CustomNameVisible = N.B(1); }
    // A hologram is an area effect cloud with no size and no particle. It carries the name, which the PS4 game shows all the time.
    // The cloud lives 2 billion ticks, about 3 years of play, and nothing can hit it. Armor stands, mobs and potions do not show their name unless aimed at.
    if (s.hologram) {
      v.CustomNameVisible = v.NoGravity = v.Invulnerable = N.B(1);
      v.Particle = N.Str(''); v.Radius = N.F(0); v.RadiusOnUse = N.F(0); v.RadiusPerTick = N.F(0);
      v.Duration = N.I(2000000000); v.Age = N.I(0); v.WaitTime = N.I(0); v.ReapplicationDelay = N.I(20);
    }
    if (s.health) {
      v.Health = N.F(s.health);
      PSE.players.setMaxHealth(v, s.health);
    }
    if (s.size != null && /slime|magma_cube/.test(s.id)) v.Size = N.I(PSE.limits.fit(s.size, 0, 16));
    if (s.gear) setGear({ v }, s.gear);
    if (s.baby && canBaby(s.id)) setBaby(v, true);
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
  // Every hologram: a cloud that carries a name.
  const holograms = c => list(c).filter(e => e.id === 'minecraft:area_effect_cloud' && e.name).map(({ ref, pos, name }) => ({ ref, pos, name }));
  // Changes one hologram: was and now are { pos, name }. Without was it is new, and without now it is taken away.
  function setHologram(c, was, now) {
    const old = was && holograms(c).find(e => e.name === was.name && e.pos.every((n, i) => Math.abs(n - was.pos[i]) < .01));
    if (was && !old) throw new Error('That hologram is no longer in the save');
    if (!was) add(c, { id: 'minecraft:area_effect_cloud', pos: now.pos, name: now.name, hologram: true });
    else if (!now) remove(c, old.ref);
    else { move(c, old.ref, now.pos); setOptions(old.ref, { name: now.name }); }
  }
  // Takes holograms along to other places, in the same world or in another. a is the save, spots is [[where one is, where it goes], ...].
  // Into a world whose file the save does not have they cannot go, and there the text is lost.
  function moveHolograms(a, from, to, spots) {
    const c = read(a.get(from)), there = from === to ? c : a.has(to) && read(a.get(to));
    const found = spots.map(([at, pos]) => [holograms(c).find(e => e.pos.every((n, i) => Math.abs(n - at[i]) < .01)), pos]).filter(([e]) => e);
    for (const [e] of found) remove(c, e.ref);
    if (there) for (const [e, pos] of found) { e.ref.v.Pos = N.List(6, pos.map(N.D)); listFor(there, pos).push(e.ref); }
    if (!found.length) return 0;
    a.set(from, write(c));
    if (there && there !== c) a.set(to, write(there));
    return found.length;
  }
  // The comments of teleport blocks: gone are the spots of those to take away, more are { pos, name } of those to put there.
  function comments(a, file, gone, more = []) {
    const c = read(a.get(file)), found = gone.map(at => holograms(c).find(e => e.pos.every((n, i) => Math.abs(n - at[i]) < .01))).filter(Boolean);
    for (const e of found) remove(c, e.ref);
    for (const { pos, name } of more) add(c, { id: 'minecraft:area_effect_cloud', pos, name, hologram: true });
    a.set(file, write(c));
  }
  function move(c, ref, pos) {
    pos = PSE.limits.pos(pos);
    remove(c, ref);
    // Paintings and item frames are placed by the block they hang on; Pos alone does not move them.
    const old = (ref.v.Pos?.v || []).map(x => x.v);
    ['TileX', 'TileY', 'TileZ'].forEach((k, i) => { if (ref.v[k]) ref.v[k].v += Math.round(pos[i] - old[i]); });
    ref.v.Pos = N.List(6, pos.map(N.D));
    listFor(c, pos).push(ref);
  }
  const FLAGS = ['Invulnerable', 'NoAI', 'Silent', 'NoGravity', 'CustomNameVisible', 'Invisible', 'Small'];
  // The health the game gives a mob, two to a heart. Horses, donkeys, mules and llamas each get their own, so they are not here.
  const NORMAL = {};
  for (const [hp, names] of Object.entries({ 3: 'rabbit fish cod salmon pufferfish tropicalfish', 4: 'chicken snowman', 6: 'bat parrot', 8: 'endermite sheep silverfish wolf', 10: 'cat cow dolphin ghast mooshroom ocelot pig squid', 12: 'cave_spider', 14: 'vex',
    15: 'skeleton_horse zombie_horse', 16: 'spider', 20: 'armor_stand blaze creeper drowned husk panda phantom skeleton stray villager wandering_trader wither_skeleton zombie zombie_pigman zombie_villager', 24: 'evocation_illager pillager vindication_illager',
    26: 'witch', 30: 'guardian polar_bear shulker turtle', 40: 'enderman', 80: 'elder_guardian', 100: 'giant ravager villager_golem', 200: 'ender_dragon', 300: 'wither' })) for (const n of names.split(' ')) NORMAL[n] = +hp;
  // size: of a slime or magma cube, as it is saved.
  const normalHealth = (id, size = null) => { const k = String(id).replace('minecraft:', ''); return /^(slime|magma_cube)$/.test(k) ? (size == null ? null : (size + 1) ** 2) : NORMAL[k] ?? null; };
  function options(ref) {
    const v = ref.v, o = { name: v.CustomName?.v || '', health: v.Health ? Number(v.Health.v) : null };
    for (const k of FLAGS) o[k] = !!v[k]?.v;
    // The most it can have. Null when it is not known, and "alive" tells whether it has health at all.
    const normal = normalHealth(v.id?.v || '', v.Size ? Number(v.Size.v) : null), most = PSE.players.maxHealth(v);
    o.maxHealth = most ?? (o.health == null || o.health <= normal ? normal : null);
    o.alive = most != null || normal != null || /(slime|magma_cube|horse|donkey|mule|llama)$/.test(v.id?.v || '');
    o.baby = usesIsBaby(v.id?.v || '') ? !!v.IsBaby?.v : (v.Age ? Number(v.Age.v) < 0 : false);
    o.giant = v.id?.v === 'minecraft:giant';
    if (o.giant) o.Invisible = (v.ActiveEffects?.v || []).some(isUnseen);
    return o;
  }
  function setOptions(ref, changes) {
    const v = ref.v;
    for (let [k, x] of Object.entries(changes)) {
      if (k === 'Invisible' && v.id?.v === 'minecraft:giant') setUnseen(v, x);
      else if (FLAGS.includes(k)) { if (x || v[k]) v[k] = N.B(x ? 1 : 0); }
      else if (k === 'name') {
        if (x) { v.CustomName = N.Str(x); v.CustomNameVisible = N.B(1); } else { delete v.CustomName; delete v.CustomNameVisible; }
      } else if (k === 'baby') {
        setBaby(v, x);
      } else if (k === 'giant') {
        if (canGiant(v.id?.v || '')) setGiant(v, x);
      } else if (k === 'health' && x > 0) {
        x = PSE.limits.health(x);
        v.Health = N.F(x);
        PSE.players.setMaxHealth(v, x);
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
  PSE.entities = { mend, normalHealth, holograms, setHologram, moveHolograms, comments, read, write, add, remove, move, list, options, setOptions, duplicate, villager, setVillager, gear, setGear, canBaby, canGiant };
})();
