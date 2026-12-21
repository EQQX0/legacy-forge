// Loadouts for the Spawn loot page: ready-made ones and the ones people keep in their own browser.
(() => {
  const PSE = (globalThis.PSE ||= {});
  const KEY = 'legacy-forge-loot-loadouts';
  const item = (id, slot, count = 1, extra = {}) => ({ slot, id: 'minecraft:' + id, count, damage: 0, name: '', lore: [], ench: [], unbreakable: false, potion: [], attrs: [], inside: [], ...extra });
  const ench = (...pairs) => pairs.map(([id, lvl]) => ({ id, lvl }));
  // Potion strength tops out at 254 in the game (it is a signed byte). Enchantment ids: 0 Protection, 16 Sharpness, 19 Knockback, 34 Unbreaking, 48 Power. 1000 is more than the game takes, so it is 255.
  const MAX = 255, HALF_HOUR = 30 * 60 * 20;
  const potion = (slot, name, fx) => item('potion', slot, 1, { name, potion: [fx] });
  // A chest to hand to a player, with the whole kit inside it. Every slot of the 27 is used.
  // More enchantment ids: 2 Feather Falling, 5 Respiration, 6 Aqua Affinity, 7 Thorns, 8 Depth Strider, 20 Fire Aspect, 21 Looting,
  // 32 Efficiency, 33 Silk Touch, 35 Fortune, 49 Punch, 50 Flame, 51 Infinity, 61 Luck of the Sea, 62 Lure.
  function opChest() {
    const gear = (id, slot, enchants, name = '') => item(id, slot, 1, { name, unbreakable: true, ench: ench(...enchants) });
    const inside = [
      item('splash_potion', 0, 64, { name: 'Speed 2', potion: [{ id: 1, amp: 1, ticks: HALF_HOUR }] }),
      potion(1, 'Strength', { id: 5, amp: 254, ticks: HALF_HOUR }),
      // One bottle with everything: Strength, Resistance, Regeneration, Haste, Jump Boost, Fire Resistance, Water Breathing, Night Vision, Absorption, Saturation. An hour.
      item('potion', 2, 1, { name: 'Everything potion', potion: [[5, 254], [11, 254], [10, 4], [3, 4], [8, 2], [12, 0], [13, 0], [16, 0], [22, 254], [23, 0]].map(([id, amp]) => ({ id, amp, ticks: 2 * HALF_HOUR })) }),
      gear('diamond_sword', 3, [[16, 5], [34, 3]], 'Sword Sharpness V'),
      gear('diamond_sword', 4, [[16, MAX]], 'Sword Sharpness 1000'),
      gear('diamond_sword', 5, [[19, MAX]], 'Sword Knockback 1000'),
      gear('diamond_sword', 6, [[16, MAX], [19, MAX], [20, MAX], [21, MAX], [34, MAX]], 'Ultimate sword'),
      gear('stick', 7, [[19, MAX]], 'Knockback stick'),
      gear('bow', 8, [[48, MAX]], 'Bow Power 1000'),
      gear('bow', 9, [[48, MAX], [49, MAX], [50, 1], [51, 1], [34, MAX]], 'Ultimate bow'),
      item('tipped_arrow', 10, 64, { name: 'Glowing arrows', potion: [{ id: 24, amp: 0, ticks: HALF_HOUR }] }),
      gear('diamond_helmet', 11, [[0, MAX], [5, MAX], [6, 1], [7, MAX], [34, MAX]]),
      gear('diamond_chestplate', 12, [[0, MAX], [7, MAX], [34, MAX]]),
      gear('diamond_leggings', 13, [[0, MAX], [7, MAX], [34, MAX]]),
      gear('diamond_boots', 14, [[0, MAX], [2, MAX], [8, 3], [9, 16], [34, MAX]]),
      gear('diamond_pickaxe', 15, [[32, MAX], [35, MAX], [34, MAX]]),
      gear('diamond_axe', 16, [[32, MAX], [34, MAX]]),
      gear('diamond_shovel', 17, [[32, MAX], [34, MAX]]),
      gear('diamond_pickaxe', 18, [[32, MAX], [33, 1], [34, MAX]], 'Silk Touch pickaxe'),
      gear('fishing_rod', 19, [[61, MAX], [62, MAX], [34, MAX]]),
      item('golden_apple', 20, 64, { damage: 1 }),
      item('cooked_beef', 21, 64),
      item('ender_pearl', 22, 16),
      item('command_block', 23, 64),
      item('barrier', 24, 64),
      item('tnt', 25, 64),
      item('mob_spawner', 26, 64, { name: 'Ender dragon spawner', spawns: 'minecraft:ender_dragon' }),
    ];
    return [item('chest', 0, 1, { name: 'OP chest', inside }), item('chest', 1, 1, { name: 'OP chest 2', inside: pranks() }), item('chest', 2, 1, { name: 'OP chest 3 (items with powers)', inside: powers() })];
  }
  // The third chest: items that change the player while held or worn. Amounts are the stored ones: a speed of 1 is +100%, health is in half hearts.
  // op 0 adds the amount, op 1 adds a share of what the player already has.
  function powers() {
    const at = (attr, amount, op = 0, slot = '') => ({ attr: 'generic.' + attr, amount, op, slot });
    const thing = (id, slot, name, attrs, extra = {}) => item(id, slot, 1, { name, attrs, ...extra });
    return [
      thing('totem_of_undying', 0, 'Totem of Power', [at('maxHealth', 40), at('movementSpeed', .5, 1), at('attackDamage', 10)]),
      thing('totem_of_undying', 1, 'Totem of the Tank', [at('maxHealth', 100), at('armor', 30), at('armorToughness', 20), at('knockbackResistance', 1)]),
      thing('nether_star', 2, 'Heart', [at('maxHealth', 200)]),
      thing('emerald', 3, 'Speed gem', [at('movementSpeed', 3, 1)]),
      thing('diamond', 4, 'Strength gem', [at('attackDamage', 100)]),
      thing('blaze_rod', 5, 'Hit speed wand', [at('attackSpeed', 5, 1)]),
      thing('rabbit_foot', 6, 'Luck charm', [at('luck', 100)]),
      thing('shield', 7, 'Wall', [at('knockbackResistance', 1), at('armor', 20), at('armorToughness', 20)], { unbreakable: true }),
      thing('stick', 8, 'Dash stick', [at('movementSpeed', 4, 1, 'mainhand')]),
      thing('diamond_sword', 9, 'Glass cannon', [at('attackDamage', 200, 0, 'mainhand'), at('attackSpeed', 3, 1, 'mainhand')], { unbreakable: true, ench: ench([16, MAX]) }),
      thing('diamond_helmet', 10, 'Crown of health', [at('maxHealth', 100, 0, 'head'), at('armor', 10, 0, 'head')], { unbreakable: true }),
      thing('diamond_chestplate', 11, 'Immovable chestplate', [at('knockbackResistance', 1, 0, 'chest'), at('armorToughness', 20, 0, 'chest')], { unbreakable: true }),
      thing('diamond_leggings', 12, 'Leggings of might', [at('attackDamage', 50, 0, 'legs'), at('maxHealth', 40, 0, 'legs')], { unbreakable: true }),
      thing('diamond_boots', 13, 'Speed boots', [at('movementSpeed', 2, 1, 'feet')], { unbreakable: true, ench: ench([2, MAX]) }),
    ];
  }
  // The second chest: glowing arrows, potions to throw or drink, and a command block on rails.
  // Effect ids: 9 Nausea, 15 Blindness, 24 Glowing, 25 Levitation.
  function pranks() {
    const fx = (list, ticks) => list.map(([id, amp]) => ({ id, amp, ticks }));
    return [
      item('tipped_arrow', 0, 64, { name: 'Glowing arrows', potion: fx([[24, 0]], 6000) }),
      item('splash_potion', 1, 1, { name: 'Nausea and Blindness (throw)', potion: fx([[9, 0], [15, 0]], 6000) }),
      item('potion', 2, 1, { name: 'Nausea and Blindness (drink)', potion: fx([[9, 0], [15, 0]], 6000) }),
      item('splash_potion', 3, 1, { name: 'Levitation (throw)', potion: fx([[25, 2]], 600) }),
      item('potion', 4, 1, { name: 'Levitation (drink)', potion: fx([[25, 2]], 600) }),
      item('command_block_minecart', 5, 1),
    ];
  }
  // One name for all three chests, and one for each.
  const ready = {
    'OP chests (all three)': opChest,
    'OP chest: gear and potions': () => [opChest()[0]],
    'OP chest 2: arrows and potions': () => [{ ...opChest()[1], slot: 0 }],
    'OP chest 3: items with powers': () => [{ ...opChest()[2], slot: 0 }],
  };
  const read = () => { try { const v = JSON.parse(localStorage.getItem(KEY)); return v && typeof v === 'object' ? v : {}; } catch { return {}; } };
  const write = v => { try { localStorage.setItem(KEY, JSON.stringify(v)); return true; } catch { return false; } };
  // What the editor shows of an item, without the tag it was read from. That tag can hold numbers JSON cannot write.
  const plain = ({ raw, inside, ...i }) => ({ ...structuredClone(i), inside: (inside || []).map(plain) });
  PSE.lootkits = {
    // [{ id, name, items }]: ready-made first, then the ones kept in this browser.
    list: () => [
      ...Object.entries(ready).map(([n, f]) => ({ id: 'r:' + n, name: n, items: f() })),
      ...Object.entries(read()).map(([n, items]) => ({ id: 'm:' + n, name: n + ' (yours)', items })),
    ],
    save: (name, items) => write({ ...read(), [name]: items.map(plain) }),
    opChest,
  };
})();
