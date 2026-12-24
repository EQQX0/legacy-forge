// Ready-made loadouts for villagers: PvP kits. Each is one trade that gives a chest with the whole kit inside.
(() => {
  const PSE = (globalThis.PSE ||= {});
  const HALF_HOUR = 30 * 60 * 20;
  const item = (id, count = 1, extra = {}) => ({ id: 'minecraft:' + id, count, damage: 0, name: '', lore: [], ench: [], unbreakable: false, potion: [], attrs: [], inside: [], ...extra });
  // Enchantment ids: 0 Protection, 4 Projectile Protection, 16 Sharpness, 32 Efficiency, 48 Power, 51 Infinity.
  const worn = (id, ...enchants) => item(id, 1, { ench: enchants.map(([id, lvl]) => ({ id, lvl })) });
  // Gear that never breaks.
  const gear = (id, ...enchants) => ({ ...worn(id, ...enchants), unbreakable: true });
  const ARMOR = ['diamond_helmet', 'diamond_chestplate', 'diamond_leggings', 'diamond_boots'];
  // Bottles to throw. Effect ids: 1 Speed, 5 Strength. The colors are the ones the game gives them.
  const splash = (name, id, amp, count) => item('splash_potion', count, { name, tint: { 1: 0x7cafc6, 5: 0x932423 }[id], potion: [{ id, amp, ticks: HALF_HOUR }] });
  const enchantedApples = () => item('golden_apple', 64, { damage: 1 });
  // The same stack in n slots, for things that do not fit in one.
  const times = (n, make) => Array.from({ length: n }, make);
  // The items fill the chest in the order given. A chest has 27 slots. The price is one dirt until someone changes it in the editor.
  const kit = (name, items) => [{ buy: item('dirt'), buy2: null, sell: item('chest', 1, { name, inside: items.map((it, slot) => ({ ...it, slot })) }) }];
  const kits = {
    'Arabic UHC': [
      gear('diamond_helmet'), gear('diamond_chestplate'), gear('diamond_leggings'), gear('iron_boots'),
      gear('diamond_sword'), gear('iron_sword', [16, 1]), gear('bow', [51, 1]), item('arrow'),
      splash('Speed 2', 1, 1, 64),
      ...times(2, () => item('golden_apple', 64)),
      ...times(2, () => item('cobblestone', 64)),
      ...times(6, () => item('lava_bucket')),
      ...times(8, () => item('water_bucket')),
    ],
    'Classic PvP': [
      ...ARMOR.map(id => worn(id)), gear('diamond_sword'), gear('bow'),
      item('spectral_arrow', 64), enchantedApples(),
    ],
    'Gapple': [
      ...ARMOR.map(id => worn(id, [0, 4])), gear('diamond_sword', [16, 5]),
      ...times(2, enchantedApples),
      splash('Strength', 5, 0, 64), splash('Speed 2', 1, 1, 64),
    ],
    'Build UHC': [
      gear('diamond_helmet', [0, 3]), gear('diamond_chestplate', [0, 3]), gear('diamond_leggings', [4, 3]), gear('diamond_boots', [0, 3]),
      gear('diamond_sword', [16, 2]), gear('bow', [48, 1]), item('spectral_arrow', 64), gear('diamond_pickaxe', [32, 2]),
      item('golden_apple', 16),
      ...times(2, () => item('cobblestone')),
      ...times(2, () => item('lava_bucket')),
      ...times(2, () => item('water_bucket')),
    ],
    'Pot PvP': [
      ...ARMOR.map(id => gear(id, [0, 4])), gear('diamond_sword', [16, 5]),
      item('cooked_beef', 64), ...times(2, () => item('ender_pearl', 16)),
      splash('Speed 2', 1, 1, 1),
      ...times(18, () => item('splash_potion', 1, { brew: 'minecraft:strong_healing' })),
    ],
  };
  PSE.villagerkits = { ready: Object.fromEntries(Object.entries(kits).map(([name, items]) => [name, kit(name, items)])) };
})();
