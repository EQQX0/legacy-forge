// The Modded loadout: only things the normal game does not give (and spectral arrows for the bows), in one chest with a shulker box for each section.
// A chest is as heavy for the game as everything in it, however it is packed. So the generators, almost half of it all, are a loadout of their own.
(() => {
  const PSE = (globalThis.PSE ||= {});
  const item = (id, count = 1, extra = {}) => ({ id: 'minecraft:' + id, count, damage: 0, name: '', lore: [], ench: [], unbreakable: false, potion: [], attrs: [], inside: [], ...extra });
  // Potion strength tops out at 254 in the game (it is a signed byte). 1000 is more than the game takes, so it is 255.
  const MAX = 255, HALF_HOUR = 30 * 60 * 20;
  // Enchantment ids: 0 Protection, 2 Feather Falling, 5 Respiration, 6 Aqua Affinity, 7 Thorns, 8 Depth Strider, 16 Sharpness, 19 Knockback, 20 Fire Aspect, 21 Looting,
  // 32 Efficiency, 33 Silk Touch, 34 Unbreaking, 35 Fortune, 48 Power, 49 Punch, 50 Flame, 51 Infinity, 61 Luck of the Sea, 62 Lure, 80 Impaling, 81 Riptide, 82 Loyalty, 83 Channeling.
  function gearItems() {
    const gear = (id, enchants, about, name = '') => item(id, 1, { name, lore: [about], unbreakable: true, ench: enchants.map(([id, lvl]) => ({ id, lvl })) });
    return [
      gear('diamond_sword', [[16, MAX]], 'Kills almost anything in one hit', 'Sword Sharpness 1000'),
      gear('diamond_sword', [[19, MAX]], 'Sends them flying', 'Sword Knockback 1000'),
      gear('diamond_sword', [[20, MAX]], 'Burns for a very long time', 'Fire sword'),
      gear('diamond_sword', [[16, MAX], [19, MAX], [20, MAX], [21, MAX], [34, MAX]], 'All the swords in one', 'Ultimate sword'),
      gear('diamond_sword', [[21, MAX]], 'Mobs drop piles of loot', 'Looting sword'),
      gear('diamond_axe', [[16, MAX]], 'One hit, and it chops wood too', 'Battle axe Sharpness 1000'),
      gear('stick', [[19, MAX]], 'Sends them flying', 'Knockback stick'),
      gear('bow', [[48, MAX]], 'One arrow is enough', 'Bow Power 1000'),
      gear('bow', [[48, MAX], [49, MAX], [50, 1], [51, 1], [34, MAX]], 'Never runs out of arrows', 'Ultimate bow'),
      gear('bow', [[49, MAX], [51, 1]], 'Arrows push players far away', 'Punch bow'),
      item('spectral_arrow', 64, { lore: ['Who it hits glows through walls'] }),
      gear('trident', [[80, MAX], [82, 10], [83, 1]], 'Comes back, lightning in a storm', 'Ultimate trident'),
      gear('trident', [[81, 10]], 'Throw it in water or rain to fly', 'Riptide 10 trident'),
      gear('diamond_helmet', [[0, MAX], [5, MAX], [6, 1], [7, MAX], [34, MAX]], 'Hurts who hits you'),
      gear('diamond_chestplate', [[0, MAX], [7, MAX], [34, MAX]], 'Hurts who hits you'),
      gear('diamond_leggings', [[0, MAX], [7, MAX], [34, MAX]], 'Hurts who hits you'),
      gear('diamond_boots', [[0, MAX], [2, MAX], [8, 3], [9, 16], [34, MAX]], 'Walk on water, soft landings'),
      gear('turtle_helmet', [[0, MAX], [5, MAX], [6, 1]], 'Stay under water for ages', 'Diving helmet'),
      gear('diamond_pickaxe', [[32, MAX], [35, MAX], [34, MAX]], 'Digs at once, piles of ore'),
      gear('diamond_axe', [[32, MAX], [34, MAX]], 'Chops at once'),
      gear('diamond_shovel', [[32, MAX], [34, MAX]], 'Digs at once'),
      gear('diamond_pickaxe', [[32, MAX], [33, 1], [34, MAX]], 'Keeps the block as it is', 'Silk Touch pickaxe'),
      gear('fishing_rod', [[61, MAX], [62, MAX], [34, MAX]], 'Mostly treasure'),
      gear('shears', [[32, MAX]], 'Cuts wool and leaves at once', 'Shears Efficiency 1000'),
      gear('elytra', [[0, MAX]], 'Protects like armor', 'Elytra that never breaks'),
    ];
  }
  // Effect ids: 7 Instant Damage, 9 Nausea, 15 Blindness, 20 Wither, 25 Levitation.
  function potions() {
    const fx = (list, ticks) => list.map(([id, amp]) => ({ id, amp, ticks }));
    const brew = (id, count, name, about, list, ticks) => item(id, count, { name, lore: [about], potion: fx(list, ticks) });
    return [
      brew('splash_potion', 64, 'Speed 2', '30 minutes', [[1, 1]], HALF_HOUR),
      brew('potion', 1, 'Strength', 'Level 255 for 30 minutes', [[5, 254]], HALF_HOUR),
      // One bottle with everything: Strength, Resistance, Regeneration, Haste, Jump Boost, Fire Resistance, Water Breathing, Night Vision, Absorption, Saturation. An hour.
      brew('potion', 1, 'Everything potion', '10 good effects for an hour', [[5, 254], [11, 254], [10, 4], [3, 4], [8, 2], [12, 0], [13, 0], [16, 0], [22, 254], [23, 0]], 2 * HALF_HOUR),
      brew('splash_potion', 1, 'Nausea and Blindness (throw)', '5 minutes', [[9, 0], [15, 0]], 6000),
      brew('potion', 1, 'Nausea and Blindness (drink)', '5 minutes', [[9, 0], [15, 0]], 6000),
      brew('splash_potion', 1, 'Levitation (throw)', 'Floats them up for 30 seconds', [[25, 2]], 600),
      brew('potion', 1, 'Levitation (drink)', 'Floats you up for 30 seconds', [[25, 2]], 600),
      brew('tipped_arrow', 64, 'Instant kill arrow', 'Heals zombies and skeletons', [[7, 10]], 20),
      brew('tipped_arrow', 64, 'Levitation arrow', 'Floats them up, then they fall', [[25, 4]], 200),
      brew('tipped_arrow', 64, 'Nausea and Blindness arrow', 'They cannot see', [[9, 0], [15, 0]], 600),
      brew('tipped_arrow', 64, 'Wither arrow', 'Level 10, kills in seconds', [[20, 9]], 600),
      brew('potion', 1, 'Ghost potion', 'Invisible and fast for an hour', [[14, 0], [1, 3], [16, 0]], 2 * HALF_HOUR),
      brew('potion', 1, 'Moon jump potion', 'Jump high, fall slowly, 30 minutes', [[8, 7], [28, 0]], HALF_HOUR),
      brew('splash_potion', 64, 'Full heal', 'Heals everyone near it', [[6, 9]], 20),
      brew('splash_potion', 64, 'Freeze bomb', 'They cannot walk for a minute', [[2, 6], [18, 4]], 1200),
    ];
  }
  // Items that change the player while held or worn. Amounts are the stored ones: a speed of 1 is +100%, health is in half hearts.
  // op 0 adds the amount, op 1 adds a share of what the player already has.
  function powers() {
    const at = (attr, amount, op = 0, slot = '') => ({ attr: 'generic.' + attr, amount, op, slot });
    const ench = (...pairs) => pairs.map(([id, lvl]) => ({ id, lvl }));
    const thing = (id, name, about, attrs, extra = {}) => item(id, 1, { name, lore: [about], attrs, ...extra });
    return [
      thing('totem_of_undying', 'Totem of Power', 'Hold it: hearts, speed and damage', [at('maxHealth', 40), at('movementSpeed', .5, 1), at('attackDamage', 10)]),
      thing('totem_of_undying', 'Totem of the Tank', 'Hold it: 50 more hearts and armor', [at('maxHealth', 100), at('armor', 30), at('knockbackResistance', 1)]),
      thing('nether_star', 'Heart', 'Hold it: 100 more hearts', [at('maxHealth', 200)]),
      thing('emerald', 'Speed gem', 'Hold it: 4 times as fast', [at('movementSpeed', 3, 1)]),
      thing('diamond', 'Strength gem', 'Hold it: 100 more damage', [at('attackDamage', 100)]),
      thing('shield', 'Wall', 'Hold it: nothing pushes you', [at('knockbackResistance', 1), at('armor', 20)], { unbreakable: true }),
      thing('stick', 'Dash stick', 'Main hand: 5 times as fast', [at('movementSpeed', 4, 1, 'mainhand')]),
      thing('diamond_sword', 'Glass cannon', '200 more damage', [at('attackDamage', 200, 0, 'mainhand')], { unbreakable: true, ench: ench([16, MAX]) }),
      thing('diamond_helmet', 'Crown of health', 'Wear it: 50 more hearts', [at('maxHealth', 100, 0, 'head'), at('armor', 10, 0, 'head')], { unbreakable: true }),
      thing('diamond_chestplate', 'Immovable chestplate', 'Wear it: nothing pushes you', [at('knockbackResistance', 1, 0, 'chest'), at('armor', 20, 0, 'chest')], { unbreakable: true }),
      thing('diamond_leggings', 'Leggings of might', 'Wear them: 50 damage, 20 hearts', [at('attackDamage', 50, 0, 'legs'), at('maxHealth', 40, 0, 'legs')], { unbreakable: true }),
      thing('diamond_boots', 'Speed boots', 'Wear them: 3 times as fast', [at('movementSpeed', 2, 1, 'feet')], { unbreakable: true, ench: ench([2, MAX]) }),
      thing('golden_sword', 'Fast hands', 'No wait between hits', [at('attackSpeed', 10, 0, 'mainhand'), at('attackDamage', 20, 0, 'mainhand')], { unbreakable: true }),
      thing('rabbit_foot', 'Lucky charm', 'Hold it: better loot from chests', [at('luck', 1024)]),
    ];
  }
  // Blocks nobody can make, mine or trade for.
  const commandBlocks = () => [
    ...Object.entries({ command_block: 'Runs a command with redstone', repeating_command_block: 'Runs its command all the time', chain_command_block: 'Runs after the block before it',
      water: 'Put it down like any block', lava: 'Put it down like any block', bedrock: 'Nobody can break it', barrier: 'An invisible wall', structure_block: 'Copies buildings', end_portal_frame: '12 in a ring make an End portal',
    }).map(([id, about]) => item(id, 64, { lore: [about] })),
    item('command_block_minecart', 1, { lore: ['A command block on rails'] }),
    item('spawn_egg', 64, { mob: 'minecraft:villager_golem', lore: ['One iron golem each'] }),
  ];
  // Spawners of bosses and of mobs that never come out of one in the game.
  const SPAWNED = { ender_dragon: 'Ender dragon', wither: 'Wither', giant: 'Giant', villager_golem: 'Iron golem', snowman: 'Snow golem', elder_guardian: 'Elder guardian', evocation_illager: 'Evoker', vindication_illager: 'Vindicator', vex: 'Vex',
    shulker: 'Shulker', ghast: 'Ghast', wither_skeleton: 'Wither skeleton', witch: 'Witch', enderman: 'Enderman', creeper: 'Creeper', slime: 'Slime', zombie_horse: 'Zombie horse', skeleton_horse: 'Skeleton horse' };
  const spawners = () => Object.entries(SPAWNED).map(([mob, name]) => item('mob_spawner', 64, { name: name + ' spawner', spawns: 'minecraft:' + mob }));
  // All the ready ones but two of little use: each takes 650 bytes.
  const generators = () => PSE.generators.READY.filter(s => !/:(bread|leather)$/.test(s.items[0].id)).map(PSE.generators.item);
  PSE.modded = {
    boxes: () => [['Gear', 'red', gearItems], ['Potions and arrows', 'purple', potions], ['Items with powers', 'yellow', powers], ['Command blocks', 'orange', commandBlocks], ['Spawners', 'black', spawners]]
      .map(([name, color, items]) => item(color + '_shulker_box', 1, { name, inside: items().map((it, slot) => ({ ...it, slot })) })),
    generators,
  };
})();
