// The color of a bottle or a tipped arrow, worked out the way the game does it.
(() => {
  const PSE = (globalThis.PSE ||= {});
  // Each effect's color by its number, from the game's color table. The last eight are newer than the table and are Java's.
  const COLORS = { 1: 0x7cafc6, 2: 0x5a6c81, 3: 0xd9c043, 4: 0x4a4217, 5: 0x932423, 6: 0xf82423, 7: 0x430a09, 8: 0x22ff4c, 9: 0x551d4a, 10: 0xcd5cab, 11: 0x99453a, 12: 0xe49a3a, 13: 0x2e5299, 14: 0x7f8392, 15: 0x1f1f23, 16: 0x1f1fa1,
    17: 0x587653, 18: 0x484d48, 19: 0x4e9331, 20: 0x352a27, 21: 0xf87d23, 22: 0x2552a5, 23: 0xf82423, 24: 0x94a061, 25: 0xceffff, 26: 0x339900, 27: 0xc0a44d, 28: 0xffefd1, 29: 0x1dc2d1, 31: 0x0b6138, 32: 0x44ff44 };
  const WATER = 0x385dc6, NONE = 0xf800f8; // no effects, and no kind of potion at all
  const KINDS = { swiftness: 1, slowness: 2, strength: 5, healing: 6, harming: 7, leaping: 8, regeneration: 10, fire_resistance: 12, water_breathing: 13, invisibility: 14, night_vision: 16, weakness: 18, poison: 19, wither: 20, luck: 26, slow_falling: 28 };
  // How long each lasts in ticks, as in the game: plain, long, strong.
  const TIMES = { 7: [], 6: [], 2: [1800, 4800], 18: [1800, 4800], 28: [1800, 4800], 10: [900, 1800, 450], 19: [900, 2400, 450], 20: [800], 26: [6000] };
  // What a kind of potion does, before effects of its own.
  function effects(brew) {
    const [, more, kind] = /^(?:(long|strong)_)?(.*)$/.exec(String(brew).replace('minecraft:', '')), strong = more === 'strong';
    const at = strong ? 2 : more === 'long' ? 1 : 0, id = KINDS[kind], ticks = (TIMES[id] || [3600, 9600, 1800])[at] || 1;
    if (kind === 'turtle_master') return [{ id: 2, amp: strong ? 5 : 3, ticks: at === 1 ? 800 : 400 }, { id: 11, amp: strong ? 3 : 2, ticks: at === 1 ? 800 : 400 }];
    return id ? [{ id, amp: strong || kind === 'wither' ? 1 : 0, ticks }] : [];
  }
  // Every effect counts once for each of its levels. Those without particles do not count.
  function mix(list) {
    if (!list.length) return WATER;
    let n = 0, r = 0, g = 0, b = 0;
    for (const e of list) {
      if (e.quiet || !(e.id in COLORS)) continue;
      const c = COLORS[e.id], w = Math.max(0, e.amp || 0) + 1;
      r += (c >> 16) * w; g += (c >> 8 & 255) * w; b += (c & 255) * w; n += w;
    }
    return n ? (Math.floor(r / n) << 16) | (Math.floor(g / n) << 8) | Math.floor(b / n) : 0;
  }
  const color = it => it.tint ?? (it.brew ? mix([...effects(it.brew), ...(it.potion || [])]) : NONE);
  // The game shows a potion that is only effects of one's own in pink, so the mixed color is saved with it.
  // before: the item as it was, so that a color saved this way follows its effects and any other is left alone.
  function tinted(it, before = null) {
    const own = x => (x && PSE.variants.isPotion(x.id) && !x.brew && x.potion?.length ? mix(x.potion) : null);
    return it.tint == null || it.tint === own(before) ? { ...it, tint: own(it) } : it;
  }
  PSE.potions = { COLORS, effects, mix, color, tinted };
})();
