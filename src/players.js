(() => {
  const PSE = (globalThis.PSE ||= {}), N = PSE.nbt;
  const num = (g, d = 0) => (g ? Number(g.v) : d);
  // The most each number can be before it risks crashing the game or breaking the save. Applied where values are written.
  const fit = (x, lo, hi) => Math.min(hi, Math.max(lo, Number.isFinite(+x) ? +x : 0));
  const AMOUNT = {
    'generic.movementSpeed': [-.9, 10], 'generic.maxHealth': [-18, 1000], 'generic.attackDamage': [0, 2048], 'generic.attackSpeed': [-.9, 10],
    'generic.knockbackResistance': [0, 1], 'generic.armor': [0, 30], 'generic.armorToughness': [0, 20], 'generic.luck': [-1024, 1024],
  };
  // The console stores each attribute as a number, not by the Java edition's name.
  const ATTR = { 'generic.maxHealth': 0, 'generic.knockbackResistance': 2, 'generic.movementSpeed': 3, 'generic.attackDamage': 4, 'generic.attackSpeed': 7, 'generic.armor': 8, 'generic.armorToughness': 9, 'generic.luck': 10 };
  const attrName = v => (v.ID ? Object.keys(ATTR).find(k => ATTR[k] === num(v.ID)) || 'id:' + num(v.ID) : v.AttributeName?.v || v.Name?.v || '');
  const attrId = name => ATTR[name] ?? +String(name).replace('id:', '');
  // A sword or tool hits for its own damage through a built-in attribute. The game drops that built-in value as soon as the item
  // carries attributes of its own, so the damage is written back as an attribute of the item, marked by this id.
  const BASE_UUID = 7;
  const TIER = { wooden: 0, stone: 1, iron: 2, golden: 0, diamond: 3 };
  const KIND = { sword: 4, pickaxe: 2, shovel: 1, axe: 3 };
  const NUMBERS = { 268: 'wooden_sword', 272: 'stone_sword', 267: 'iron_sword', 283: 'golden_sword', 276: 'diamond_sword', 270: 'wooden_pickaxe', 274: 'stone_pickaxe', 257: 'iron_pickaxe', 285: 'golden_pickaxe', 278: 'diamond_pickaxe',
    269: 'wooden_shovel', 273: 'stone_shovel', 256: 'iron_shovel', 284: 'golden_shovel', 277: 'diamond_shovel', 271: 'wooden_axe', 275: 'stone_axe', 258: 'iron_axe', 286: 'golden_axe', 279: 'diamond_axe' };
  function baseAttrs(id) {
    const key = String(id).trim().replace('minecraft:', ''), name = NUMBERS[key] || key, [tier, kind] = name.split('_');
    return Object.hasOwn(TIER, tier) && Object.hasOwn(KIND, kind) ? [{ attr: 'generic.attackDamage', amount: KIND[kind] + TIER[tier], op: 0, slot: 'mainhand', base: true }] : [];
  }
  const limits = PSE.limits = {
    fit, amounts: AMOUNT,
    amount: (attr, x) => fit(x, ...(AMOUNT[attr] || [-2048, 2048])),
    // Frost walker freezes a circle that grows with the level.
    level: (id, x) => Math.round(fit(x, 1, id === 9 ? 16 : 255)),
    health: x => fit(x, 1, 1024),
    pos: p => [fit(p[0], -2560, 2560), fit(p[1], 0, 320), fit(p[2], -2560, 2560)],
  };
  // Compares what the editor shows. The tag an item was read from is left out: it can hold numbers JSON cannot write.
  const same = (a, b) => { const plain = x => JSON.stringify(x, (k, v) => (k === 'raw' ? undefined : v)); return plain(a) === plain(b); };
  function itemFromTag(c) {
    const tag = c.v.tag?.v || {}, disp = tag.display?.v || {};
    return {
      slot: num(c.v.Slot), id: c.v.id?.t === 8 ? c.v.id.v : String(num(c.v.id)),
      count: num(c.v.Count, 1), damage: num(c.v.Damage),
      name: disp.Name?.v || '', lore: (disp.Lore?.v || []).map(x => x.v),
      ench: (tag.ench?.v || []).map(e => ({ id: num(e.v.id), lvl: num(e.v.lvl) })),
      unbreakable: !!num(tag.Unbreakable),
      potion: (tag.CustomPotionEffects?.v || []).map(fxFromTag),
      attrs: (tag.AttributeModifiers?.v || []).map(a => ({ attr: attrName(a.v), amount: num(a.v.Amount), op: num(a.v.Operation), slot: a.v.Slot?.v || '', base: num(a.v.UUID) === BASE_UUID, raw: a })),
      inside: (tag.BlockEntityTag?.v.Items?.v || []).map(itemFromTag),
      // A mob spawner block item remembers which mob it makes.
      spawns: tag.BlockEntityTag?.v.SpawnData?.v.id?.v || '',
      // What is in a bottle or on an arrow, and the mob in a spawn egg.
      brew: tag.Potion?.v || '', tint: tag.CustomPotionColor ? num(tag.CustomPotionColor) & 0xffffff : null, mob: tag.EntityTag?.v.id?.v || '',
      // A monster spawner that is an item generator, with its settings.
      ...generator(tag.BlockEntityTag?.v),
      raw: c,
    };
  }
  const generator = be => { const gen = be?.SpawnData?.v.NoAI && !be.SpawnData.v.Pos && PSE.generators?.read(be, null); return gen ? { gen } : null; };
  function itemToTag(it, withSlot = true) {
    const old = it.raw ? itemFromTag(it.raw) : null;
    let full = { slot: 0, count: 1, damage: 0, name: '', lore: [], ench: [], unbreakable: false, potion: [], attrs: [], inside: [], spawns: '', brew: '', tint: null, mob: '', ...it };
    const c = it.raw ? structuredClone(it.raw) : N.C({});
    const changed = k => !old || !same(old[k], full[k]);
    if (withSlot && changed('slot')) c.v.Slot = N.B(full.slot);
    if (changed('id')) c.v.id = N.Str(full.id);
    if (changed('count')) c.v.Count = N.B(fit(full.count, 1, 127));
    if (changed('damage')) c.v.Damage = N.S(full.damage);
    const tag = c.v.tag || N.C({}), disp = tag.v.display || N.C({});
    const put = (o, k, keep, make) => { if (keep) o.v[k] = make(); else delete o.v[k]; };
    if (changed('name')) put(disp, 'Name', full.name, () => N.Str(full.name));
    if (changed('lore')) put(disp, 'Lore', full.lore.length, () => N.List(8, full.lore.map(N.Str)));
    if (changed('name') || changed('lore')) put(tag, 'display', Object.keys(disp.v).length, () => disp);
    if (changed('ench')) put(tag, 'ench', full.ench.length, () => N.List(10, full.ench.map(e => N.C({ id: N.S(e.id), lvl: N.S(limits.level(e.id, e.lvl)) }))));
    if (changed('unbreakable')) put(tag, 'Unbreakable', full.unbreakable, () => N.B(1));
    if (changed('potion')) put(tag, 'CustomPotionEffects', full.potion.length, () => N.List(10, full.potion.map(fxToTag)));
    // Attributes written by name do nothing in the game, so they are rewritten even when untouched.
    // An item that already deals damage keeps it: its own value goes back in beside the attributes that were added.
    const withBase = list => (list.length && !list.some(a => a.base) ? [...list, ...baseAttrs(full.id)] : list);
    if (changed('attrs') || tag.v.AttributeModifiers?.v.some(a => !a.v.ID)) { const list = withBase(full.attrs); put(tag, 'AttributeModifiers', list.length, () => N.List(10, list.map(attrToTag))); }
    if (!/(potion|tipped_arrow)$/.test(full.id)) { full.brew = ''; full.tint = null; }
    else if (PSE.potions && (!old || changed('potion') || changed('brew'))) full = PSE.potions.tinted(full, old);
    if (changed('tint')) put(tag, 'CustomPotionColor', full.tint != null, () => N.I(full.tint));
    if (!/spawn_egg$/.test(full.id)) full.mob = '';
    if (changed('brew')) put(tag, 'Potion', full.brew, () => N.Str(full.brew));
    if (changed('mob')) { const e = tag.v.EntityTag || N.C({}); if (full.mob) e.v.id = N.Str(full.mob); put(tag, 'EntityTag', full.mob, () => e); }
    // Given another mob to make, it is no generator any more.
    const gen = /mob_spawner$/.test(full.id) && /^(minecraft:villager)?$/.test(full.spawns) && changed('gen') && full.gen;
    if (changed('inside') || changed('spawns') || gen) {
      const be = tag.v.BlockEntityTag || N.C({});
      if (changed('inside')) put(be, 'Items', full.inside.length, () => N.List(10, full.inside.map(i => itemToTag(i))));
      if (changed('spawns')) put(be, 'SpawnData', full.spawns, () => N.C({ id: N.Str(full.spawns) }));
      if (gen) Object.assign(be.v, PSE.generators.fields(gen, null));
      put(tag, 'BlockEntityTag', Object.keys(be.v).length, () => be);
    }
    if (Object.keys(tag.v).length) c.v.tag = tag; else if (!it.raw || !it.raw.v.tag) delete c.v.tag;
    return c;
  }
  // The game tells modifiers apart by their UUID, so a new one gets random numbers.
  const randomId = () => (crypto.getRandomValues(new Uint32Array(1))[0] >>> 2) + 1000;
  function attrToTag(a) {
    const c = a.raw ? structuredClone(a.raw) : N.C({});
    for (const k of ['AttributeName', 'Name', 'UUIDMost', 'UUIDLeast']) delete c.v[k];
    c.v.UUID = a.base ? N.I(BASE_UUID) : c.v.UUID || N.I(randomId());
    Object.assign(c.v, { ID: N.I(attrId(a.attr)), Amount: N.D(limits.amount(a.attr, a.amount)), Operation: N.I(a.op) });
    if (a.slot) c.v.Slot = N.Str(a.slot); else delete c.v.Slot;
    return c;
  }
  function fxFromTag(c) { return { id: num(c.v.Id), amp: num(c.v.Amplifier) & 255, ticks: num(c.v.Duration), ...(c.v.ShowParticles && !num(c.v.ShowParticles) && { quiet: true }) }; }
  function fxToTag(e) {
    return N.C({ Id: N.B(e.id), Amplifier: N.B(((fit(e.amp, 0, 254) + 128) & 255) - 128), Duration: N.I(fit(e.ticks, 20, 2147483647)), Ambient: N.B(0), ShowParticles: N.B(e.quiet ? 0 : 1) });
  }
  function patch(bytes, fn) {
    const r = N.read(bytes);
    fn(r.tag.v);
    const head = N.write(r.name, r.tag), tail = bytes.subarray(r.end), out = new Uint8Array(head.length + tail.length);
    out.set(head); out.set(tail, head.length);
    return out;
  }
  // GamePrivileges bits. A negative number is a "cannot" bit: set means the player is not allowed.
  const PRIV = {
    mine: -1, build: -2, mobs: -3, pvp: -4, animals: -11,
    moderator: 4, fly: 5, noHunger: 6, invisible: 7, invulnerable: 8, creative: 9,
    doors: 11, chests: 12, canInvisible: 13, canFly: 14, canNoHunger: 15, teleport: 16,
  };
  const bitOf = k => (PRIV[k] < 0 ? -PRIV[k] - 1 : PRIV[k]);
  const readPriv = n => Object.fromEntries(Object.keys(PRIV).map(k => [k, !!((n >> bitOf(k)) & 1) !== (PRIV[k] < 0)]));
  const attr = (v, name) => v.Attributes?.v.find(a => num(a.v.ID, -1) === ATTR[name]);
  // Sets the most hearts an entity or player can have. Entries the game cannot read are dropped.
  function setMaxHealth(v, hp) {
    const list = (v.Attributes ||= N.List(10, []));
    list.it = 10; list.v = list.v.filter(a => a.v.ID);
    let a = attr(v, 'generic.maxHealth');
    if (!a) list.v.push(a = N.C({ ID: N.I(ATTR['generic.maxHealth']) }));
    a.v.Base = N.D(hp);
  }
  const maxHealth = v => num(attr(v, 'generic.maxHealth')?.v.Base, null);
  PSE.players = {
    maxHealth,
    itemFromTag, itemToTag, fxToTag, fxFromTag, patch, setMaxHealth, baseAttrs,
    // Player files with the host's first. The save does not say who that is, so the name comes from the person using the site.
    // The game writes the players who are in the world when it saves it, next to level.dat in [file, time].
    // The game names a file P_ only for the first user of the console that is saving; joined and split-screen players get N_.
    // So the P_ file written with the world is the host's.
    guessHost(times) {
      const world = times.find(([n]) => n === 'level.dat')?.[1];
      const near = times.filter(([n, t]) => /^[PN]_.*\.dat$/.test(n) && Math.abs(t - world) < 60000).map(([n]) => n);
      const local = near.filter(n => n[0] === 'P');
      const names = new Set((local.length ? local : near).map(n => n.replace(/^[PN]_[0-9a-f]+_\d+_/, '').replace(/\.dat$/, '')));
      return names.size === 1 ? [...names][0] : null;
    },
    // One file per name: the one the game wrote last. A save keeps an older file for a player who joined from another console or account slot.
    latest(files, time) {
      const best = new Map();
      for (const f of files) {
        const name = f.replace(/^[PN]_[0-9a-f]+_\d+_/, '').replace(/\.dat$/, '');
        if (!best.has(name) || time(f) > time(best.get(name))) best.set(name, f);
      }
      const keep = new Set(best.values());
      return new Set(files.filter(f => keep.has(f)));
    },
    older(files, time) {
      const keep = this.latest(files, time);
      return files.filter(f => !keep.has(f));
    },
    hostFirst(files, host, time = () => 0) {
      const mine = f => f.replace(/^[PN]_[0-9a-f]+_\d+_/, '').replace(/\.dat$/, '') === host;
      return [...files.filter(mine).sort((a, b) => time(b) - time(a)), ...files.filter(f => !mine(f))];
    },
    // Makes `to` the host in place of `from`: they get the host's file, and the old host joins as new. Returns the new file's name.
    // The game gives a new host the P_ file it finds, whoever's it is. Left with the old host's name in it, the old host is matched
    // to the same file on joining, and two players with one name freeze the game.
    giveHost(a, from, to) {
      to = String(to).trim();
      if (!/^[a-z][\w-]{2,15}$/i.test(to)) throw new Error('That is not a PSN name. It has 3 to 16 letters, numbers, - or _, and starts with a letter.');
      if (to.toLowerCase() === from.toLowerCase()) throw new Error(`${from} is already the host`);
      const parts = f => /^[PN]_([0-9a-f]+_\d+)_(.*)\.dat$/.exec(f) || [], who = f => parts(f)[2];
      const all = a.names().filter(f => who(f)), newest = list => list.sort((x, y) => a.time(y) - a.time(x))[0];
      const mine = all.filter(f => who(f) === from), theirs = all.filter(f => who(f).toLowerCase() === to.toLowerCase());
      if (!mine.length) throw new Error(`${from} is not in this save`);
      const known = newest(theirs), bytes = patch(a.get(newest(mine)), v => { v.UUID = N.Str(known ? who(known) : to); });
      // Made-up console and user numbers for someone new to the map: the old host's own could match them to the file again.
      const [r, q, u] = crypto.getRandomValues(new Uint32Array(3));
      const ids = known ? parts(known)[1] : `${(r.toString(16) + q.toString(16).padStart(8, '0')).padStart(12, '0').slice(-12)}_${1e8 + u % 9e8}`;
      const made = `P_${ids}_${known ? who(known) : to}.dat`;
      for (const f of [...mine, ...theirs]) a.remove(f);
      // Only the host has a P_ file. The others keep theirs under the name of someone who joins.
      for (const f of all.filter(f => f[0] === 'P' && a.has(f))) {
        const as = f.replace('P', 'N'), taken = a.has(as);
        if (!taken || a.time(f) > a.time(as)) { if (taken) a.remove(as); a.add(as, a.get(f), f); }
        a.remove(f);
      }
      a.add(made, bytes, 'level.dat');
      return made;
    },
    read(bytes) {
      const v = N.read(bytes).tag.v;
      return {
        hasInventory: !!v.Inventory, hasEnder: !!v.EnderItems,
        items: (v.Inventory?.v || []).map(itemFromTag), ender: (v.EnderItems?.v || []).map(itemFromTag),
        pos: (v.Pos?.v || []).map(x => x.v), health: num(v.Health, 20),
        maxHealth: num(attr(v, 'generic.maxHealth')?.v.Base, 20), xp: num(v.XpLevel),
        effects: (v.ActiveEffects?.v || []).map(fxFromTag),
        priv: readPriv(num(v.GamePrivileges)), dim: num(v.Dimension),
      };
    },
    setPrivileges: (bytes, changes) => patch(bytes, v => {
      let n = num(v.GamePrivileges);
      const before = readPriv(n);
      for (const [k, on] of Object.entries(changes)) {
        if (!(k in PRIV) || before[k] === !!on) continue;
        n = (!!on !== (PRIV[k] < 0)) ? n | (1 << bitOf(k)) : n & ~(1 << bitOf(k));
      }
      // The abilities say the same thing a second time. Creative flies and cannot be hurt whatever the other switches say.
      const ab = v.abilities?.v, after = readPriv(n), moved = (...keys) => keys.some(k => after[k] !== before[k]);
      if (ab) {
        const set = (name, on) => { ab[name] = N.B(on ? 1 : 0); };
        if (moved('build')) set('mayBuild', after.build);
        if (moved('creative')) set('instabuild', after.creative);
        if (moved('creative', 'fly')) set('mayfly', after.creative || after.fly);
        if (moved('creative', 'invulnerable')) set('invulnerable', after.creative || after.invulnerable);
      }
      v.GamePrivileges = N.I(n);
    }),
    hasMap: (bytes, map) => (N.read(bytes).tag.v.Inventory?.v || []).map(itemFromTag).some(i => (i.id === 'minecraft:filled_map' || i.id === '358') && i.damage === map),
    // The player's file with that map in their first free slot, or null when there is no room.
    giveMap(bytes, map) {
      const items = (N.read(bytes).tag.v.Inventory?.v || []).map(itemFromTag), used = new Set(items.map(i => i.slot));
      const slot = Array.from({ length: 36 }, (_, i) => i).find(i => !used.has(i));
      return slot === undefined ? null : this.setItems(bytes, 'Inventory', [...items, { slot, id: 'minecraft:filled_map', damage: map }]);
    },
    setItems: (bytes, key, items) => patch(bytes, v => {
      const tags = items.map(i => itemToTag(i));
      v[key] = N.List(tags.length ? 10 : (v[key]?.v.length ? 0 : v[key]?.it ?? 0), tags);
    }),
    setPos: (bytes, xyz) => patch(bytes, v => { v.Pos = N.List(6, limits.pos(xyz).map(N.D)); }),
    setEffects: (bytes, list) => patch(bytes, v => {
      if (list.length) v.ActiveEffects = N.List(10, list.map(fxToTag)); else delete v.ActiveEffects;
    }),
    setStats: (bytes, s) => patch(bytes, v => {
      if (s.health != null) { const hp = fit(s.health, 2, 1024); v.Health = v.Health?.t === 2 ? N.S(hp) : N.F(hp); }
      if (s.xp != null) v.XpLevel = N.I(fit(s.xp, 0, 21863));
      if (s.maxHealth != null) setMaxHealth(v, fit(s.maxHealth, 2, 1024));
    }),
    clear: (bytes, { ender }) => patch(bytes, v => {
      v.Inventory = N.List(0, []);
      if (ender) v.EnderItems = N.List(0, []);
    }),
  };
})();
