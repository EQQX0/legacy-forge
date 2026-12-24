// Ready-made loadouts for villagers: PvP kits. Each is one trade that gives a chest with the whole kit inside.
(() => {
  const PSE = (globalThis.PSE ||= {});
  const HALF_HOUR = 30 * 60 * 20;
  const item = (id, count = 1, extra = {}) => ({ id: 'minecraft:' + id, count, damage: 0, name: '', lore: [], ench: [], unbreakable: false, potion: [], attrs: [], inside: [], ...extra });
  // Gear that never breaks. Enchantment ids: 16 Sharpness, 51 Infinity.
  const gear = (id, ...enchants) => item(id, 1, { unbreakable: true, ench: enchants.map(([id, lvl]) => ({ id, lvl })) });
  // The same stack in n slots, for things that do not fit in one.
  const times = (n, make) => Array.from({ length: n }, make);
  // The items fill the chest in the order given. A chest has 27 slots. The price is one dirt until someone changes it in the editor.
  const kit = (name, items) => [{ buy: item('dirt'), buy2: null, sell: item('chest', 1, { name, inside: items.map((it, slot) => ({ ...it, slot })) }) }];
  const ready = {
    'Arabic UHC': kit('Arabic UHC', [
      gear('diamond_helmet'), gear('diamond_chestplate'), gear('diamond_leggings'), gear('iron_boots'),
      gear('diamond_sword'), gear('iron_sword', [16, 1]), gear('bow', [51, 1]), item('arrow'),
      ...times(2, () => item('golden_apple', 64)),
      ...times(2, () => item('cobblestone', 64)),
      ...times(6, () => item('lava_bucket')),
      ...times(8, () => item('water_bucket')),
      // Speed 2, to drink.
      item('potion', 64, { name: 'Speed 2', potion: [{ id: 1, amp: 1, ticks: HALF_HOUR }] }),
    ]),
  };
  PSE.villagerkits = { ready };
})();
