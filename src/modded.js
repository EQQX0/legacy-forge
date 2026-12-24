// The Modded loadout: what the game does not give by itself, in one chest for each section.
(() => {
  const PSE = (globalThis.PSE ||= {});
  const item = (id, count = 1, extra = {}) => ({ id: 'minecraft:' + id, count, damage: 0, name: '', lore: [], ench: [], unbreakable: false, potion: [], attrs: [], inside: [], ...extra });
  // Potion strength tops out at 254 in the game (it is a signed byte). 1000 is more than the game takes, so it is 255.
  const MAX = 255, HALF_HOUR = 30 * 60 * 20;
  // Enchantment ids: 0 Protection, 2 Feather Falling, 5 Respiration, 6 Aqua Affinity, 7 Thorns, 8 Depth Strider, 16 Sharpness, 19 Knockback, 20 Fire Aspect, 21 Looting,
  // 32 Efficiency, 33 Silk Touch, 34 Unbreaking, 35 Fortune, 48 Power, 49 Punch, 50 Flame, 51 Infinity, 61 Luck of the Sea, 62 Lure.
  function gearAndFood() {
    const gear = (id, enchants, name = '') => item(id, 1, { name, unbreakable: true, ench: enchants.map(([id, lvl]) => ({ id, lvl })) });
    return [
      gear('diamond_sword', [[16, 5], [34, 3]], 'Sword Sharpness V'),
      gear('diamond_sword', [[16, MAX]], 'Sword Sharpness 1000'),
      gear('diamond_sword', [[19, MAX]], 'Sword Knockback 1000'),
      gear('diamond_sword', [[16, MAX], [19, MAX], [20, MAX], [21, MAX], [34, MAX]], 'Ultimate sword'),
      gear('stick', [[19, MAX]], 'Knockback stick'),
      gear('bow', [[48, MAX]], 'Bow Power 1000'),
      gear('bow', [[48, MAX], [49, MAX], [50, 1], [51, 1], [34, MAX]], 'Ultimate bow'),
      item('spectral_arrow', 64),
      gear('diamond_helmet', [[0, MAX], [5, MAX], [6, 1], [7, MAX], [34, MAX]]),
      gear('diamond_chestplate', [[0, MAX], [7, MAX], [34, MAX]]),
      gear('diamond_leggings', [[0, MAX], [7, MAX], [34, MAX]]),
      gear('diamond_boots', [[0, MAX], [2, MAX], [8, 3], [9, 16], [34, MAX]]),
      gear('diamond_pickaxe', [[32, MAX], [35, MAX], [34, MAX]]),
      gear('diamond_axe', [[32, MAX], [34, MAX]]),
      gear('diamond_shovel', [[32, MAX], [34, MAX]]),
      gear('diamond_pickaxe', [[32, MAX], [33, 1], [34, MAX]], 'Silk Touch pickaxe'),
      gear('fishing_rod', [[61, MAX], [62, MAX], [34, MAX]]),
      item('golden_apple', 64, { damage: 1 }),
      item('cooked_beef', 64),
      item('ender_pearl', 16),
      item('tnt', 64),
    ];
  }
  // Effect ids: 9 Nausea, 15 Blindness, 25 Levitation.
  function potions() {
    const fx = (list, ticks) => list.map(([id, amp]) => ({ id, amp, ticks }));
    return [
      item('splash_potion', 64, { name: 'Speed 2', potion: fx([[1, 1]], HALF_HOUR) }),
      item('potion', 1, { name: 'Strength', potion: fx([[5, 254]], HALF_HOUR) }),
      // One bottle with everything: Strength, Resistance, Regeneration, Haste, Jump Boost, Fire Resistance, Water Breathing, Night Vision, Absorption, Saturation. An hour.
      item('potion', 1, { name: 'Everything potion', potion: fx([[5, 254], [11, 254], [10, 4], [3, 4], [8, 2], [12, 0], [13, 0], [16, 0], [22, 254], [23, 0]], 2 * HALF_HOUR) }),
      item('splash_potion', 1, { name: 'Nausea and Blindness (throw)', potion: fx([[9, 0], [15, 0]], 6000) }),
      item('potion', 1, { name: 'Nausea and Blindness (drink)', potion: fx([[9, 0], [15, 0]], 6000) }),
      item('splash_potion', 1, { name: 'Levitation (throw)', potion: fx([[25, 2]], 600) }),
      item('potion', 1, { name: 'Levitation (drink)', potion: fx([[25, 2]], 600) }),
    ];
  }
  // Items that change the player while held or worn. Amounts are the stored ones: a speed of 1 is +100%, health is in half hearts.
  // op 0 adds the amount, op 1 adds a share of what the player already has.
  function powers() {
    const at = (attr, amount, op = 0, slot = '') => ({ attr: 'generic.' + attr, amount, op, slot });
    const ench = (...pairs) => pairs.map(([id, lvl]) => ({ id, lvl }));
    const thing = (id, name, attrs, extra = {}) => item(id, 1, { name, attrs, ...extra });
    return [
      thing('totem_of_undying', 'Totem of Power', [at('maxHealth', 40), at('movementSpeed', .5, 1), at('attackDamage', 10)]),
      thing('totem_of_undying', 'Totem of the Tank', [at('maxHealth', 100), at('armor', 30), at('knockbackResistance', 1)]),
      thing('nether_star', 'Heart', [at('maxHealth', 200)]),
      thing('emerald', 'Speed gem', [at('movementSpeed', 3, 1)]),
      thing('diamond', 'Strength gem', [at('attackDamage', 100)]),
      thing('shield', 'Wall', [at('knockbackResistance', 1), at('armor', 20)], { unbreakable: true }),
      thing('stick', 'Dash stick', [at('movementSpeed', 4, 1, 'mainhand')]),
      thing('diamond_sword', 'Glass cannon', [at('attackDamage', 200, 0, 'mainhand')], { unbreakable: true, ench: ench([16, MAX]) }),
      thing('diamond_helmet', 'Crown of health', [at('maxHealth', 100, 0, 'head'), at('armor', 10, 0, 'head')], { unbreakable: true }),
      thing('diamond_chestplate', 'Immovable chestplate', [at('knockbackResistance', 1, 0, 'chest'), at('armor', 20, 0, 'chest')], { unbreakable: true }),
      thing('diamond_leggings', 'Leggings of might', [at('attackDamage', 50, 0, 'legs'), at('maxHealth', 40, 0, 'legs')], { unbreakable: true }),
      thing('diamond_boots', 'Speed boots', [at('movementSpeed', 2, 1, 'feet')], { unbreakable: true, ench: ench([2, MAX]) }),
    ];
  }
  // Everything in the command block tab of the item picker.
  const commandBlocks = () => [
    ...['command_block', 'repeating_command_block', 'chain_command_block', 'structure_block', 'barrier', 'dragon_egg', 'spectral_arrow', 'tipped_arrow', 'firework_charge'].map(id => item(id, 64)),
    ...[1, 2].map(damage => item('anvil', 64, { damage })),
    ...['command_block_minecart', 'filled_map', 'written_book', 'potion', 'splash_potion', 'lingering_potion'].map(id => item(id)),
    item('spawn_egg', 64, { mob: 'minecraft:villager_golem' }),
    item('mob_spawner', 64, { name: 'Ender dragon spawner', spawns: 'minecraft:ender_dragon' }),
  ];
  const generators = () => PSE.generators.READY.map(PSE.generators.item);
  PSE.modded = {
    chests: () => Object.entries({ Gear: gearAndFood, Potions: potions, 'Items with powers': powers, 'Command blocks': commandBlocks, Generators: generators })
      .map(([name, items]) => item('chest', 1, { name, inside: items().map((it, slot) => ({ ...it, slot })) })),
  };
})();
