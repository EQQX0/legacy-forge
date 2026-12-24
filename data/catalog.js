(() => {
  const PSE = (globalThis.PSE ||= {});
  const words = s => s.trim().split(/\s+/);
  const tiers = ['wooden', 'stone', 'iron', 'golden', 'diamond'];
  const colors = words('white orange magenta light_blue yellow lime pink gray silver cyan purple blue brown green red black');
  const items = [
    ...tiers.flatMap(t => ['sword', 'pickaxe', 'axe', 'shovel', 'hoe'].map(k => t + '_' + k)),
    ...['leather', 'chainmail', 'iron', 'golden', 'diamond'].flatMap(t => ['helmet', 'chestplate', 'leggings', 'boots'].map(k => t + '_' + k)),
    ...colors.map(c => c + '_shulker_box'),
    ...words(`undyed_shulker_box bow arrow crossbow trident shield elytra totem_of_undying ender_pearl ender_eye fishing_rod flint_and_steel shears compass clock filled_map map lead name_tag saddle stick
      golden_apple apple bread cooked_beef cooked_porkchop cooked_chicken golden_carrot cake cookie melon sweet_berries chorus_fruit
      potion splash_potion lingering_potion experience_bottle milk_bucket water_bucket lava_bucket bucket snowball egg fire_charge fireworks
      diamond emerald gold_ingot iron_ingot coal redstone quartz nether_star blaze_rod ghast_tear slime_ball gunpowder bone string feather leather
      barrier command_block water lava bedrock mob_spawner end_portal_frame dragon_egg structure_block beacon
      dirt grass stone cobblestone planks log glass stained_glass stained_glass_pane glass_pane wool sand gravel obsidian tnt pumpkin lit_pumpkin melon_block
      glowstone sea_lantern sponge slime bookshelf crafting_table furnace chest ender_chest trapped_chest anvil enchanting_table brewing_stand
      ladder torch redstone_torch lever stone_button stone_pressure_plate piston sticky_piston dispenser dropper hopper observer noteblock jukebox
      rail golden_rail minecart boat sign bed painting item_frame armor_stand skull spawn_egg web cactus ice packed_ice snow netherrack soul_sand
      diamond_block gold_block iron_block emerald_block lapis_block redstone_block coal_block brick_block stonebrick end_stone purpur_block prismarine`),
    // The rest of what the edition has.
    ...words(`bowl mushroom_stew wheat_seeds wheat flint porkchop wooden_door iron_door brick clay_ball reeds paper book chest_minecart furnace_minecart glowstone_dust sugar repeater
      pumpkin_seeds melon_seeds beef chicken rotten_flesh gold_nugget nether_wart glass_bottle spider_eye fermented_spider_eye blaze_powder magma_cream cauldron speckled_melon
      writable_book written_book flower_pot carrot potato baked_potato poisonous_potato carrot_on_a_stick pumpkin_pie firework_charge enchanted_book comparator netherbrick
      tnt_minecart hopper_minecart prismarine_shard prismarine_crystals rabbit cooked_rabbit rabbit_stew rabbit_foot rabbit_hide iron_horse_armor golden_horse_armor
      diamond_horse_armor command_block_minecart mutton cooked_mutton end_crystal spruce_door birch_door jungle_door acacia_door dark_oak_door chorus_fruit_popped beetroot
      beetroot_seeds beetroot_soup dragon_breath spectral_arrow tipped_arrow spruce_boat birch_boat jungle_boat acacia_boat dark_oak_boat shulker_shell iron_nugget
      leather_horse_armor turtle_shell_piece turtle_helmet kelp dried_kelp fish_bucket salmon_bucket puffer_bucket tropical_bucket nautilus_core nautilus phantom_membrane
      sign_spruce sign_birch sign_acacia sign_jungle sign_dark_oak banner_pattern record_13 record_cat record_blocks record_chirp record_far record_mall record_mellohi
      record_stal record_strad record_ward record_11 record_wait`),
    // Blocks that can be held, by the names their numbers have.
    ...words(`gold_ore iron_ore coal_ore lapis_ore diamond_ore redstone_ore emerald_ore quartz_ore mossy_cobblestone clay mycelium grass_path hardened_clay hay_block bone_block magma
      nether_brick red_nether_brick nether_wart_block end_bricks purpur_pillar brown_mushroom_block red_mushroom_block deadbush yellow_flower brown_mushroom red_mushroom vine waterlily
      snow_layer chorus_plant chorus_flower end_rod iron_bars stone_slab_3 stone_slab_4 oak_stairs spruce_stairs birch_stairs jungle_stairs acacia_stairs dark_oak_stairs stone_stairs
      brick_stairs stone_brick_stairs nether_brick_stairs sandstone_stairs red_sandstone_stairs quartz_stairs purpur_stairs fence spruce_fence birch_fence jungle_fence acacia_fence
      dark_oak_fence nether_brick_fence fence_gate spruce_fence_gate birch_fence_gate jungle_fence_gate acacia_fence_gate dark_oak_fence_gate trapdoor iron_trapdoor
      wooden_pressure_plate light_weighted_pressure_plate heavy_weighted_pressure_plate wooden_button tripwire_hook daylight_detector redstone_lamp detector_rail activator_rail
      repeating_command_block chain_command_block`),
    ...colors.map(c => c + '_glazed_terracotta'),
  ];
  const e = s => s.trim().split(',').map(x => { const [id, ...n] = x.trim().split(' '); return { id: +id, name: n.join(' ') }; });
  PSE.catalog = {
    items: [...new Set(items)].map(i => 'minecraft:' + i).sort(),
    enchants: e(`16 Sharpness,17 Smite,18 Bane of Arthropods,19 Knockback,20 Fire Aspect,21 Looting,0 Protection,1 Fire Protection,2 Feather Falling,3 Blast Protection,4 Projectile Protection,5 Respiration,6 Aqua Affinity,7 Thorns,8 Depth Strider,9 Frost Walker,10 Curse of Binding,32 Efficiency,33 Silk Touch,34 Unbreaking,35 Fortune,48 Power,49 Punch,50 Flame,51 Infinity,61 Luck of the Sea,62 Lure,70 Mending,71 Curse of Vanishing,80 Impaling,81 Riptide,82 Loyalty,83 Channeling`),
    effects: e(`1 Speed,2 Slowness,3 Haste,4 Mining Fatigue,5 Strength,6 Instant Health,7 Instant Damage,8 Jump Boost,9 Nausea,10 Regeneration,11 Resistance,12 Fire Resistance,13 Water Breathing,14 Invisibility,15 Blindness,16 Night Vision,17 Hunger,18 Weakness,19 Poison,20 Wither,21 Health Boost,22 Absorption,23 Saturation,24 Glowing,25 Levitation,26 Luck,27 Bad Luck,28 Slow Falling,29 Conduit Power,31 Bad Omen,32 Hero of the Village`),
    mobs: words(`bat blaze cave_spider chicken cow creeper donkey elder_guardian ender_dragon enderman endermite evocation_illager ghast giant guardian horse husk llama magma_cube mooshroom mule ocelot parrot pig polar_bear rabbit sheep shulker silverfish skeleton skeleton_horse slime snowman spider squid stray vex villager villager_golem vindication_illager witch wither wither_skeleton wolf zombie zombie_horse zombie_pigman zombie_villager armor_stand ender_crystal`).map(i => 'minecraft:' + i),
    colorCodes: words('000000 0000AA 00AA00 00AAAA AA0000 AA00AA FFAA00 AAAAAA 555555 5555FF 55FF55 55FFFF FF5555 FF55FF FFFF55 FFFFFF').map((hex, i) => ({ code: '§' + i.toString(16), hex: '#' + hex })),
  };
})();
