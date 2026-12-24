// An item generator: a mob spawner that makes a villager holding the item, with no AI and no sound.
// A villager drops nothing of its own and needs no darkness to spawn. It takes an instant-damage effect and dies,
// and the game always drops what a mob holds when its drop chance is above 1. A baby chicken does not spawn at all. Spawners themselves cannot make items: the game crashes when they make anything but a mob.
(() => {
  const N = PSE.nbt;
  const LIMITS = {
    perSecond: [0.1, 20],   // drops per second
    count: [1, 64],         // items of one kind in each drop
    kinds: 6,               // different items in one drop: two hands and four armor slots
    range: [1, 64],         // how close a player must be, in blocks
    side: 8, below: 8, above: 16, // how far the drop spot may be from the spawner, in blocks
  };
  const clamp = (v, [lo, hi], fallback) => (Number.isFinite(+v) ? Math.min(hi, Math.max(lo, +v)) : fallback);
  const whole = (v, [lo, hi], fallback) => Math.round(clamp(v, [lo, hi], fallback));
  const DEFAULTS = () => ({ items: [{ id: 'minecraft:diamond', count: 1, damage: 0, slot: 0 }], perSecond: 1, range: 8, drop: [0, 0, 0] });
  // The slots a villager can hold things in: main hand, off hand, then feet, legs, chest and head.
  const SLOTS = [0, 1, 2, 3, 4, 5];

  // Settings made safe: every number inside what the game accepts.
  function clean(s) {
    const d = DEFAULTS(), drop = s?.drop || d.drop, taken = new Set();
    // Each item keeps its slot when it has a free one, and takes the next free one otherwise.
    const given = (s?.items || (s?.item ? [s.item] : d.items)).filter(i => i?.id), items = [];
    for (const i of given) if (SLOTS.includes(i.slot) && !taken.has(i.slot)) { taken.add(i.slot); items.push(i); }
    for (const i of given) if (!items.includes(i)) { const free = SLOTS.find(k => !taken.has(k)); if (free != null) { taken.add(free); items.push({ ...i, slot: free }); } }
    return {
      items: (items.length ? items : d.items).map(i => ({ ...i, count: whole(i.count, LIMITS.count, 1) })).sort((a, b) => a.slot - b.slot),
      perSecond: Math.round(clamp(s?.perSecond, LIMITS.perSecond, d.perSecond) * 100) / 100,
      range: whole(s?.range, LIMITS.range, d.range),
      drop: [whole(drop[0], [-LIMITS.side, LIMITS.side], 0), whole(drop[1], [-LIMITS.below, LIMITS.above], 0), whole(drop[2], [-LIMITS.side, LIMITS.side], 0)],
    };
  }
  // Game ticks between two drops. The game counts 20 ticks to a second.
  const ticks = perSecond => Math.max(1, Math.round(20 / perSecond));

  // The fields a spawner block needs, for a spawner standing at pos.
  function fields(settings, pos) {
    const s = clean(settings), t = ticks(s.perSecond), by = k => s.items.find(i => i.slot === k);
    const slot = k => (by(k) ? PSE.players.itemToTag({ ...by(k), slot: 0 }, false) : N.C({}));
    // A drop chance above 1 means the item always drops. Empty slots keep the game's usual chance.
    const chance = k => (by(k) ? 2 : 0.085);
    const villager = N.C({
      // DeathTime 19 starts the death one tick from the end, so the body is gone almost at once instead of lying there for a second.
      id: N.Str('minecraft:villager'), Silent: N.B(1), NoAI: N.B(1), Invisible: N.B(1), DeathTime: N.S(19),
      HandItems: N.List(10, [slot(0), slot(1)]), HandDropChances: N.List(5, [chance(0), chance(1)].map(N.F)),
      ArmorItems: N.List(10, [slot(2), slot(3), slot(4), slot(5)]), ArmorDropChances: N.List(5, [chance(2), chance(3), chance(4), chance(5)].map(N.F)),
      ActiveEffects: N.List(10, [N.C({ Id: N.B(7), Amplifier: N.B(10), Duration: N.I(20), Ambient: N.B(0), ShowParticles: N.B(0) })]),
    });
    // Anywhere but straight above the spawner, the villager carries the spot it appears at.
    // A held spawner has no spot yet (pos is null), so it always drops on top of where it is placed.
    if (pos && s.drop.some(Boolean)) villager.v.Pos = N.List(6, [pos[0] + s.drop[0] + .5, pos[1] + s.drop[1], pos[2] + s.drop[2] + .5].map(N.D));
    return {
      EntityId: N.Str('minecraft:villager'), SpawnData: villager, Delay: N.S(Math.min(t, 20)), MinSpawnDelay: N.S(t), MaxSpawnDelay: N.S(t), SpawnCount: N.S(1),
      MaxNearbyEntities: N.S(8), RequiredPlayerRange: N.S(s.range), SpawnRange: N.S(0),
    };
  }

  // A spawner block as an item a player can hold and place, carrying the generator in its block tag.
  const held = (settings, slot) => PSE.players.itemToTag({ ...item(settings), slot });
  function item(settings) {
    const s = clean(settings), per = Math.round(s.perSecond * s.items.reduce((n, i) => n + i.count, 0) * 10) / 10, first = s.items[0];
    const name = s.items.length > 1 ? `Generator: ${s.items.length} items` : `Generator: ${first.count > 1 ? first.count + ' ' : ''}${first.id === 'minecraft:dye' && first.damage === 4 ? 'lapis lazuli' : first.id.replace('minecraft:', '').replace(/_/g, ' ')}`;
    return { id: 'minecraft:mob_spawner', count: 1, damage: 0, name, lore: [`${per} items per second, within ${s.range} blocks`], gen: s };
  }

  // The settings of a spawner made here, or null for any other spawner.
  function read(tile, pos) {
    const data = tile?.SpawnData?.v;
    if (!/^minecraft:(villager|chicken)$/.test(data?.id?.v) || !data.NoAI?.v) return null;
    // Held things that always drop are what a generator gives. Anything else the mob holds is not part of it.
    const worn = [...(data.HandItems?.v || []), ...(data.ArmorItems?.v || [])], chances = [...(data.HandDropChances?.v || []), ...(data.ArmorDropChances?.v || [])];
    const items = worn.map((t, k) => (t?.v.id && chances[k]?.v > 1 ? { ...PSE.players.itemFromTag(t), slot: k } : null)).filter(Boolean);
    if (!items.length) return null;
    const at = data.Pos?.v?.map(n => n.v), min = tile.MinSpawnDelay?.v || 20;
    return clean({
      items, perSecond: 20 / min, range: tile.RequiredPlayerRange?.v,
      drop: at ? [Math.floor(at[0]) - pos[0], Math.round(at[1]) - pos[1], Math.floor(at[2]) - pos[2]] : [0, 0, 0],
    });
  }

  // Ready-made generators, by what they give. The drop is right on top of the spawner.
  const READY = 'diamond emerald gold_ingot iron_ingot coal redstone dye:4 quartz obsidian glowstone_dust ender_pearl blaze_rod slime_ball gunpowder bone string leather golden_apple golden_carrot cooked_beef bread experience_bottle arrow tnt'
    .split(' ').map(t => { const [id, damage] = t.split(':'); return clean({ ...DEFAULTS(), items: [{ id: 'minecraft:' + id, count: 1, damage: +damage || 0, slot: 0 }], drop: [0, 1, 0] }); });
  // What a generator standing at pos does to the world around it: the block its items drop in, and the ball a player has to be in for it to work.
  const reach = (settings, pos) => { const s = clean(settings); return { pos: [...pos], drop: pos.map((n, i) => n + s.drop[i]), center: pos.map(n => n + .5), range: s.range }; };

  PSE.generators = { LIMITS, DEFAULTS, READY, clean, ticks, fields, item, held, read, reach };
})();
