// An item generator: a mob spawner that makes a baby chicken holding the item, with no AI and no sound.
// The chicken takes an instant-damage effect and dies, and the game always drops what a mob holds when its
// drop chance is above 1. Spawners themselves cannot make items: the game crashes when they make anything but a mob.
(() => {
  const N = PSE.nbt;
  const LIMITS = {
    perSecond: [0.1, 20],   // drops per second
    count: [1, 64],         // items in each drop
    range: [1, 64],         // how close a player must be, in blocks
    side: 8, below: 8, above: 16, // how far the drop spot may be from the spawner, in blocks
  };
  const clamp = (v, [lo, hi], fallback) => (Number.isFinite(+v) ? Math.min(hi, Math.max(lo, +v)) : fallback);
  const whole = (v, [lo, hi], fallback) => Math.round(clamp(v, [lo, hi], fallback));
  const DEFAULTS = () => ({ item: { id: 'minecraft:diamond', count: 1, damage: 0 }, perSecond: 1, range: 8, drop: [0, 0, 0] });

  // Settings made safe: every number inside what the game accepts.
  function clean(s) {
    const d = DEFAULTS(), it = s?.item || d.item, drop = s?.drop || d.drop;
    return {
      item: { ...it, count: whole(it.count, LIMITS.count, 1) },
      perSecond: Math.round(clamp(s?.perSecond, LIMITS.perSecond, d.perSecond) * 100) / 100,
      range: whole(s?.range, LIMITS.range, d.range),
      drop: [whole(drop[0], [-LIMITS.side, LIMITS.side], 0), whole(drop[1], [-LIMITS.below, LIMITS.above], 0), whole(drop[2], [-LIMITS.side, LIMITS.side], 0)],
    };
  }
  // Game ticks between two drops. The game counts 20 ticks to a second.
  const ticks = perSecond => Math.max(1, Math.round(20 / perSecond));

  // The fields a spawner block needs, for a spawner standing at pos.
  function fields(settings, pos) {
    const s = clean(settings), t = ticks(s.perSecond), item = PSE.players.itemToTag({ ...s.item, slot: 0 }, false);
    const chicken = N.C({
      id: N.Str('minecraft:chicken'), Age: N.I(-2000000), Silent: N.B(1), NoAI: N.B(1), Invisible: N.B(1),
      HandItems: N.List(10, [item, N.C({})]), HandDropChances: N.List(5, [2, 0.085].map(N.F)),
      ActiveEffects: N.List(10, [N.C({ Id: N.B(7), Amplifier: N.B(10), Duration: N.I(20), Ambient: N.B(0), ShowParticles: N.B(0) })]),
    });
    // Anywhere but straight above the spawner, the chicken carries the spot it appears at.
    if (s.drop.some(Boolean)) chicken.v.Pos = N.List(6, [pos[0] + s.drop[0] + .5, pos[1] + s.drop[1], pos[2] + s.drop[2] + .5].map(N.D));
    return {
      EntityId: N.Str('minecraft:chicken'), SpawnData: chicken, Delay: N.S(Math.min(t, 20)), MinSpawnDelay: N.S(t), MaxSpawnDelay: N.S(t), SpawnCount: N.S(1),
      MaxNearbyEntities: N.S(8), RequiredPlayerRange: N.S(s.range), SpawnRange: N.S(0),
    };
  }

  // The settings of a spawner made here, or null for any other spawner.
  function read(tile, pos) {
    const data = tile?.SpawnData?.v, hand = data?.HandItems?.v?.[0];
    if (data?.id?.v !== 'minecraft:chicken' || !data.NoAI?.v || !hand?.v.id || !(data.HandDropChances?.v?.[0]?.v > 1)) return null;
    const at = data.Pos?.v?.map(n => n.v), min = tile.MinSpawnDelay?.v || 20;
    return clean({
      item: PSE.players.itemFromTag(hand), perSecond: 20 / min, range: tile.RequiredPlayerRange?.v,
      drop: at ? [Math.floor(at[0]) - pos[0], Math.round(at[1]) - pos[1], Math.floor(at[2]) - pos[2]] : [0, 0, 0],
    });
  }

  PSE.generators = { LIMITS, DEFAULTS, clean, ticks, fields, read };
})();
