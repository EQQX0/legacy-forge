// Every block of every Java version as a block of this edition: a name and its properties in, [id, data, wet] out. After that comes true when it only became stone, or 'like' when it was picked by the sound of its name.
// This edition has the blocks up to Village & Pillage. Newer Java blocks become the closest older block.
(() => {
  const PSE = (globalThis.PSE ||= {});
  const colors = 'white orange magenta light_blue yellow lime pink gray light_gray cyan purple blue brown green red black'.split(' ');
  // The six old kinds of wood, and the newer woods drawn as the nearest one.
  const woods = { oak: 0, spruce: 1, birch: 2, jungle: 3, acacia: 4, dark_oak: 5, mangrove: 4, cherry: 2, bamboo: 2, crimson: 5, warped: 1, pale_oak: 2 };
  const wood = name => Object.keys(woods).sort((a, b) => b.length - a.length).find(k => name === k || name.startsWith(k + '_') || name.startsWith('stripped_' + k + '_'));
  const byWood = {
    stairs: [53, 134, 135, 136, 163, 164], fence: [85, 188, 189, 190, 192, 191], gate: [107, 183, 184, 185, 187, 186], door: [64, 193, 194, 195, 196, 197],
    trapdoor: [96, 274, 275, 276, 277, 278], plate: [72, 305, 302, 304, 301, 303], button: [143, 310, 307, 309, 306, 308], sign: [63, 337, 338, 340, 339, 341],
    wallsign: [68, 342, 343, 345, 344, 346], stripped: [300, 295, 296, 297, 298, 299],
  };
  const stairs = { cobblestone: 67, brick: 108, stone_brick: 109, nether_brick: 114, sandstone: 128, quartz: 156, red_sandstone: 180, purpur: 203, prismarine: 291, prismarine_brick: 292,
    dark_prismarine: 293, stone: 323, mossy_cobblestone: 324, andesite: 325, diorite: 326, granite: 327, polished_andesite: 328, polished_diorite: 329, polished_granite: 330,
    smooth_quartz: 331, mossy_stone_brick: 332, smooth_sandstone: 333, smooth_red_sandstone: 334, red_nether_brick: 335, end_stone_brick: 336 };
  // Slabs: [single id, data]. A double slab is the id one family over.
  const slabs = { stone: [44, 0], smooth_stone: [44, 0], sandstone: [44, 1], petrified_oak: [44, 2], cobblestone: [44, 3], brick: [44, 4], stone_brick: [44, 5], nether_brick: [44, 6], quartz: [44, 7],
    red_sandstone: [182, 0], smooth_red_sandstone: [182, 1], polished_andesite: [182, 2], andesite: [182, 3], diorite: [182, 4], polished_diorite: [182, 5], granite: [182, 6], polished_granite: [182, 7],
    purpur: [205, 0], mossy_stone_brick: [205, 1], smooth_quartz: [205, 2], cut_sandstone: [205, 4], cut_red_sandstone: [205, 5], end_stone_brick: [205, 6],
    prismarine: [312, 0], prismarine_brick: [312, 1], dark_prismarine: [312, 2], mossy_cobblestone: [312, 3], smooth_sandstone: [312, 4], red_nether_brick: [312, 5] };
  const doubled = { 44: 43, 126: 125, 182: 181, 205: 204, 312: 311 };
  const walls = { cobblestone: 0, mossy_cobblestone: 1, brick: 2, stone_brick: 3, mossy_stone_brick: 4, andesite: 5, diorite: 6, granite: 7, sandstone: 8, red_sandstone: 9, nether_brick: 10, red_nether_brick: 11, end_stone_brick: 12, prismarine: 13 };
  // Blocks that have no wood or colour in their name.
  const plain = {
    air: [0, 0], cave_air: [0, 0], void_air: [0, 0], stone: [1, 0], granite: [1, 1], polished_granite: [1, 2], diorite: [1, 3], polished_diorite: [1, 4], andesite: [1, 5], polished_andesite: [1, 6],
    grass_block: [2, 0], dirt: [3, 0], coarse_dirt: [3, 1], podzol: [3, 2], cobblestone: [4, 0], bedrock: [7, 0], sand: [12, 0], red_sand: [12, 1], gravel: [13, 0],
    gold_ore: [14, 0], iron_ore: [15, 0], coal_ore: [16, 0], sponge: [19, 0], wet_sponge: [19, 1], glass: [20, 0], lapis_ore: [21, 0], lapis_block: [22, 0], sandstone: [24, 0],
    chiseled_sandstone: [24, 1], cut_sandstone: [24, 2], smooth_sandstone: [24, 2], note_block: [25, 0], cobweb: [30, 0], dead_bush: [32, 0], dandelion: [37, 0],
    poppy: [38, 0], blue_orchid: [38, 1], allium: [38, 2], azure_bluet: [38, 3], red_tulip: [38, 4], orange_tulip: [38, 5], white_tulip: [38, 6], pink_tulip: [38, 7], oxeye_daisy: [38, 8],
    cornflower: [38, 9], lily_of_the_valley: [38, 10], wither_rose: [38, 0], brown_mushroom: [39, 0], red_mushroom: [40, 0], gold_block: [41, 0], iron_block: [42, 0],
    bricks: [45, 0], tnt: [46, 0], bookshelf: [47, 0], mossy_cobblestone: [48, 0], obsidian: [49, 0], spawner: [52, 0], diamond_ore: [56, 0], diamond_block: [57, 0],
    crafting_table: [58, 0], redstone_ore: [73, 0], ice: [79, 0], snow_block: [80, 0], clay: [82, 0], jukebox: [84, 0], netherrack: [87, 0], soul_sand: [88, 0], glowstone: [89, 0],
    stone_bricks: [98, 0], mossy_stone_bricks: [98, 1], cracked_stone_bricks: [98, 2], chiseled_stone_bricks: [98, 3], iron_bars: [101, 0], glass_pane: [102, 0], melon: [103, 0],
    mycelium: [110, 0], lily_pad: [111, 0], nether_bricks: [112, 0], enchanting_table: [116, 0], end_portal: [119, 0], end_stone: [121, 0], dragon_egg: [122, 0], emerald_ore: [129, 0],
    emerald_block: [133, 0], command_block: [137, 0], beacon: [138, 0], cobblestone_wall: [139, 0], mossy_cobblestone_wall: [139, 1], nether_quartz_ore: [153, 0],
    redstone_block: [152, 0], quartz_block: [155, 0], chiseled_quartz_block: [155, 1], dropper: [158, 0], terracotta: [172, 0], slime_block: [165, 0], barrier: [166, 0],
    prismarine: [168, 0], prismarine_bricks: [168, 1], dark_prismarine: [168, 2], sea_lantern: [169, 0], hay_block: [170, 0], coal_block: [173, 0], packed_ice: [174, 0],
    red_sandstone: [179, 0], chiseled_red_sandstone: [179, 1], cut_red_sandstone: [179, 2], smooth_red_sandstone: [179, 2], end_rod: [198, 0], chorus_plant: [199, 0], purpur_block: [201, 0],
    end_stone_bricks: [206, 0], dirt_path: [208, 0], grass_path: [208, 0], end_gateway: [209, 0], repeating_command_block: [210, 0], chain_command_block: [211, 0], frosted_ice: [212, 0],
    magma_block: [213, 0], nether_wart_block: [214, 0], red_nether_bricks: [215, 0], structure_void: [217, 0], observer: [218, 0], structure_block: [255, 0],
    conduit: [256, 0], carved_pumpkin: [86, 0], pumpkin: [257, 0], jack_o_lantern: [91, 0], dried_kelp_block: [269, 0], sea_pickle: [271, 0], blue_ice: [273, 0], turtle_egg: [279, 0],
    bamboo: [319, 0], bamboo_sapling: [321, 0], scaffolding: [320, 0], lectern: [348, 0], lantern: [349, 0], soul_lantern: [349, 0], loom: [350, 0], composter: [351, 0], blast_furnace: [352, 0],
    bell: [354, 0], smoker: [355, 0], fletching_table: [357, 0], smithing_table: [358, 0], grindstone: [359, 0], stonecutter: [360, 0], campfire: [361, 0], soul_campfire: [361, 0],
    barrel: [362, 0], sweet_berry_bush: [363, 0], cartography_table: [364, 0], tube_coral_block: [259, 0], brain_coral_block: [259, 1], bubble_coral_block: [259, 2], fire_coral_block: [259, 3],
    horn_coral_block: [259, 4], dead_tube_coral_block: [259, 8], dead_brain_coral_block: [259, 9], dead_bubble_coral_block: [259, 10], dead_fire_coral_block: [259, 11], dead_horn_coral_block: [259, 12],
    concrete_powder: [252, 0], shulker_box: [229, 0], tinted_glass: [95, 15], seagrass: [270, 0], tall_seagrass: [270, 0], kelp: [258, 0], kelp_plant: [258, 0], bubble_column: [9, 0],
    cauldron: [118, 0], water_cauldron: [118, 0], lava_cauldron: [118, 0], powder_snow_cauldron: [118, 0], powder_snow: [80, 0], honey_block: [159, 4], honeycomb_block: [159, 4], slime: [165, 0],
    flower_pot: [140, 0], fire: [51, 0], soul_fire: [51, 0], nether_portal: [90, 0], redstone_lamp: [123, 0], furnace: [61, 2], dispenser: [23, 2], daylight_detector: [151, 0],
    // Newer ground and stone, as the nearest old ones.
    deepslate: [1, 5], cobbled_deepslate: [4, 0], polished_deepslate: [1, 6], deepslate_bricks: [98, 0], cracked_deepslate_bricks: [98, 2], deepslate_tiles: [98, 0], cracked_deepslate_tiles: [98, 2],
    chiseled_deepslate: [98, 3], reinforced_deepslate: [49, 0], tuff: [1, 5], polished_tuff: [1, 6], tuff_bricks: [98, 0], chiseled_tuff: [98, 3], chiseled_tuff_bricks: [98, 3], calcite: [155, 0],
    smooth_basalt: [1, 5], basalt: [1, 5], polished_basalt: [1, 6], blackstone: [251, 15], polished_blackstone: [251, 15], chiseled_polished_blackstone: [251, 15], gilded_blackstone: [251, 15],
    polished_blackstone_bricks: [251, 15], cracked_polished_blackstone_bricks: [251, 15], crying_obsidian: [49, 0], ancient_debris: [159, 12], netherite_block: [251, 15], lodestone: [42, 0],
    smooth_quartz: [155, 0], quartz_bricks: [155, 0], quartz_pillar: [155, 2], soul_soil: [88, 0], crimson_nylium: [87, 0], warped_nylium: [87, 0], nether_gold_ore: [87, 0],
    shroomlight: [89, 0], crimson_roots: [32, 0], warped_roots: [32, 0], nether_sprouts: [31, 1], weeping_vines: [106, 0], twisting_vines: [106, 0], respawn_anchor: [49, 0],
    copper_ore: [15, 0], deepslate_copper_ore: [15, 0], deepslate_coal_ore: [16, 0], deepslate_iron_ore: [15, 0], deepslate_gold_ore: [14, 0], deepslate_lapis_ore: [21, 0], deepslate_diamond_ore: [56, 0],
    deepslate_redstone_ore: [73, 0], deepslate_emerald_ore: [129, 0], raw_iron_block: [42, 0], raw_gold_block: [41, 0], raw_copper_block: [159, 1], amethyst_block: [201, 0], budding_amethyst: [201, 0],
    dripstone_block: [159, 12], pointed_dripstone: [0, 0], moss_block: [35, 13], moss_carpet: [171, 13], rooted_dirt: [3, 1], mud: [159, 7], packed_mud: [159, 12], mud_bricks: [159, 8],
    muddy_mangrove_roots: [3, 1], mangrove_roots: [17, 0], clay_ball: [82, 0], sculk: [251, 15], sculk_catalyst: [251, 15], sculk_shrieker: [251, 15], sculk_sensor: [251, 15], ochre_froglight: [89, 0],
    verdant_froglight: [169, 0], pearlescent_froglight: [169, 0], glow_lichen: [0, 0], big_dripleaf: [111, 0], small_dripleaf: [31, 1], spore_blossom: [38, 0], azalea: [6, 0], flowering_azalea: [6, 0],
    azalea_leaves: [18, 4], flowering_azalea_leaves: [18, 4], hanging_roots: [0, 0], cave_vines: [106, 0], cave_vines_plant: [106, 0], suspicious_sand: [12, 0], suspicious_gravel: [13, 0],
    crafter: [158, 0], trial_spawner: [52, 0], vault: [49, 0], heavy_core: [42, 0], copper_grate: [101, 0], copper_bulb: [123, 0], resin_block: [159, 1], resin_bricks: [45, 0],
    creaking_heart: [17, 0], pale_moss_block: [35, 13], pale_moss_carpet: [171, 13], open_eyeblossom: [38, 0], closed_eyeblossom: [38, 0], bush: [31, 1], firefly_bush: [31, 1], cactus_flower: [81, 0],
    dried_ghast: [0, 0], leaf_litter: [0, 0], wildflowers: [38, 0], short_dry_grass: [32, 0], tall_dry_grass: [32, 0], test_block: [1, 0], test_instance_block: [1, 0], moving_piston: [0, 0],
    infested_deepslate: [97, 0], chiseled_bookshelf: [47, 0], big_dripleaf_stem: [0, 0], target: [170, 0], light: [0, 0], jigsaw: [255, 0], hay: [170, 0], chain: [101, 0], candle: [0, 0], candle_cake: [92, 0], cake: [92, 0],
  };
  const dir6 = { down: 0, up: 1, north: 2, south: 3, west: 4, east: 5 };
  const side = { north: 2, south: 3, west: 4, east: 5 };
  const hz = { south: 0, west: 1, north: 2, east: 3 };
  const bool = v => v === 'true';
  const num = (v, d = 0) => (v === undefined ? d : +v || 0);
  const upper = p => p.half === 'upper';
  const dyed = { wool: 35, stained_glass: 95, stained_glass_pane: 160, terracotta: 159, carpet: 171, concrete: 251, concrete_powder: 252 };

  function convert(name, p = {}) {
    name = name.replace(/^minecraft:/, '');
    if (name.includes(':')) return null;
    const wet = bool(p.waterlogged);
    let r = special(name, p);
    if (!r) r = fallback(name, p);
    if (!r) return null;
    return [r[0], r[1] || 0, wet || r[2] === true || /(^|_)(seagrass|kelp|kelp_plant|bubble_column)$/.test(name), ...(r[3] ? [r[3]] : [])];
  }
  // What a block this file knows nothing about most likely is: something solid, or something small that can go.
  function fallback(name, p) {
    const to = PSE.schem?.block(name, p);
    // Likely only by the sound of the name, which will do for a block that stands somewhere but not for an item.
    if (to) return [...to.slice(0, 2), false, to[0] === 1 && !to[1] ? true : 'like'];
    return /(block|bricks?|planks|ore|stone|concrete|terracotta|wool|log|wood|stem|leaves|tiles|slab|stairs|glass|ice|lamp|lantern|table|box|chest|bars|wall|fence|gate|door|trapdoor)$/.test(name) ? [1, 0, false, true] : null;
  }
  function special(name, p) {
    let m;
    if (name === 'water') { const l = num(p.level); return l === 0 ? [9, 0] : [8, l >= 8 ? (l - 8) | 8 : l]; }
    if (name === 'lava') { const l = num(p.level); return l === 0 ? [11, 0] : [10, l >= 8 ? (l - 8) | 8 : l]; }
    // Colours.
    if ((m = /^(.+?)_(wool|stained_glass_pane|stained_glass|terracotta|carpet|concrete_powder|concrete)$/.exec(name)) && colors.includes(m[1]) && m[2] !== 'glazed_terracotta') return [dyed[m[2]], colors.indexOf(m[1])];
    if ((m = /^(.+)_glazed_terracotta$/.exec(name)) && colors.includes(m[1])) return [235 + colors.indexOf(m[1]), hz[p.facing] ?? 0];
    if ((m = /^(.+)_shulker_box$/.exec(name))) return [m[1] === 'purple' ? 260 : colors.includes(m[1]) ? 219 + colors.indexOf(m[1]) : 229, dir6[p.facing] ?? 1];
    if ((m = /^(.+)_bed$/.exec(name)) && colors.includes(m[1])) return [26, (hz[p.facing] ?? 0) | (p.part === 'head' ? 8 : 0) | (bool(p.occupied) ? 4 : 0)];
    if ((m = /^(.+)_banner$/.exec(name)) && colors.includes(m[1])) return [176, num(p.rotation)];
    if ((m = /^(.+)_wall_banner$/.exec(name)) && colors.includes(m[1])) return [177, side[p.facing] ?? 2];
    if ((m = /^(.+)_candle(_cake)?$/.exec(name)) && colors.includes(m[1])) return m[2] ? [92, 0] : [0, 0];
    // Corals.
    if ((m = /^(dead_)?(tube|brain|bubble|fire|horn)_coral(_fan|_wall_fan)?$/.exec(name))) {
      const t = ['tube', 'brain', 'bubble', 'fire', 'horn'].indexOf(m[2]);
      if (m[3]) return m[1] ? [265, t] : [264, t];
      return [263, t + (m[1] ? 8 : 0)];
    }
    // Wood.
    const w = wood(name), k = w === undefined ? null : woods[w];
    if (w !== undefined) {
      const rest = name.replace(/^stripped_/, '').slice(w.length + 1), strip = name.startsWith('stripped_');
      const axis = { x: 4, z: 8 }[p.axis] || 0;
      if (rest === 'planks') return [5, k];
      if (rest === 'log' || rest === 'stem' || rest === 'block') return strip ? [byWood.stripped[k], axis] : k < 4 ? [17, k | axis] : [162, (k - 4) | axis];
      if (rest === 'wood' || rest === 'hyphae') return strip ? [byWood.stripped[k], 0] : [313, k];
      if (rest === 'leaves') return k < 4 ? [18, k | (bool(p.persistent) ? 4 : 0)] : [161, (k - 4) | (bool(p.persistent) ? 4 : 0)];
      if (rest === 'sapling' || rest === 'propagule') return [6, k | (num(p.stage) ? 8 : 0)];
      if (rest === 'slab') return p.type === 'double' ? [125, k] : [126, k | (p.type === 'top' ? 8 : 0)];
      if (rest === 'stairs') return [byWood.stairs[k], stairData(p)];
      if (rest === 'fence') return [byWood.fence[k], 0];
      if (rest === 'fence_gate') return [byWood.gate[k], gateData(p)];
      if (rest === 'door') return [byWood.door[k], doorData(p)];
      if (rest === 'trapdoor') return [byWood.trapdoor[k], trapData(p)];
      if (rest === 'pressure_plate') return [byWood.plate[k], bool(p.powered) ? 1 : 0];
      if (rest === 'button') return [byWood.button[k], buttonData(p)];
      if (rest === 'sign' || rest === 'hanging_sign') return [byWood.sign[k], num(p.rotation)];
      if (rest === 'wall_sign' || rest === 'wall_hanging_sign') return [byWood.wallsign[k], side[p.facing] ?? 2];
      if (rest === 'roots' || rest === 'fungus') return [31, 1];
      if (rest === 'wart_block' || rest === 'mosaic') return [5, k];
      if (rest === 'mosaic_slab') return p.type === 'double' ? [125, k] : [126, k | (p.type === 'top' ? 8 : 0)];
      if (rest === 'mosaic_stairs') return [byWood.stairs[k], stairData(p)];
      if (rest === 'chest' || rest === 'shelf') return null;
    }
    // Stone shapes.
    if ((m = /^(.+)_stairs$/.exec(name))) {
      return [stairs[m[1]] ?? stairsLike(m[1]), stairData(p)];
    }
    if ((m = /^(.+)_slab$/.exec(name))) {
      const s = slabs[m[1]] || slabs[slabLike(m[1])] || [44, 3], dbl = p.type === 'double';
      return [dbl ? doubled[s[0]] : s[0], s[1] | (p.type === 'top' ? 8 : 0)];
    }
    if ((m = /^(.+)_wall$/.exec(name))) return [139, walls[m[1]] ?? 3];
    if (name === 'stone_pressure_plate' || name === 'polished_blackstone_pressure_plate') return [70, bool(p.powered) ? 1 : 0];
    if (name === 'light_weighted_pressure_plate') return [147, num(p.power)];
    if (name === 'heavy_weighted_pressure_plate') return [148, num(p.power)];
    if (name === 'stone_button' || name === 'polished_blackstone_button') return [77, buttonData(p)];
    if (name === 'iron_door') return [71, doorData(p)];
    if (name === 'iron_trapdoor') return [167, trapData(p)];
    if (name === 'nether_brick_fence') return [113, 0];
    if (/_door$/.test(name)) return [/copper|iron/.test(name) ? 71 : 64, doorData(p)];
    if (/_trapdoor$/.test(name)) return [/copper|iron/.test(name) ? 167 : 96, trapData(p)];
    if (/_fence$/.test(name)) return [85, 0];
    if (/_fence_gate$/.test(name)) return [107, gateData(p)];
    // Plants and ground.
    if (name === 'grass' || name === 'short_grass') return [31, 1];
    if (name === 'fern') return [31, 2];
    if (name === 'tall_grass') return [175, 2 | (upper(p) ? 8 : 0)];
    if (name === 'large_fern') return [175, 3 | (upper(p) ? 8 : 0)];
    if (name === 'sunflower') return [175, upper(p) ? 8 : 0];
    if (name === 'lilac') return [175, 1 | (upper(p) ? 8 : 0)];
    if (name === 'rose_bush') return [175, 4 | (upper(p) ? 8 : 0)];
    if (name === 'peony') return [175, 5 | (upper(p) ? 8 : 0)];
    if (name === 'torch') return [50, 5];
    if (name === 'wall_torch') return [50, { east: 1, west: 2, south: 3, north: 4 }[p.facing] || 5];
    if (name === 'soul_torch') return [50, 5];
    if (name === 'soul_wall_torch') return [50, { east: 1, west: 2, south: 3, north: 4 }[p.facing] || 5];
    if (name === 'redstone_torch') return [bool(p.lit) ? 76 : 75, 5];
    if (name === 'redstone_wall_torch') return [bool(p.lit) ? 76 : 75, { east: 1, west: 2, south: 3, north: 4 }[p.facing] || 5];
    if (name === 'ladder') return [65, side[p.facing] ?? 2];
    if (name === 'chest' || name === 'trapped_chest' || name === 'ender_chest') return [{ chest: 54, trapped_chest: 146, ender_chest: 130 }[name], side[p.facing] ?? 2];
    if (name === 'furnace' || name === 'blast_furnace' || name === 'smoker') return [name === 'furnace' ? (bool(p.lit) ? 62 : 61) : name === 'blast_furnace' ? 352 : 355, side[p.facing] ?? 2];
    if (name === 'dispenser' || name === 'dropper') return [name === 'dispenser' ? 23 : 158, (dir6[p.facing] ?? 2) | (bool(p.triggered) ? 8 : 0)];
    if (name === 'observer') return [218, (dir6[p.facing] ?? 2) | (bool(p.powered) ? 8 : 0)];
    if (name === 'hopper') return [154, (({ down: 0, north: 2, south: 3, west: 4, east: 5 })[p.facing] ?? 0) | (p.enabled === 'false' ? 8 : 0)];
    if (name === 'piston' || name === 'sticky_piston') return [name === 'piston' ? 33 : 29, (dir6[p.facing] ?? 0) | (bool(p.extended) ? 8 : 0)];
    if (name === 'piston_head') return [34, (dir6[p.facing] ?? 0) | (p.type === 'sticky' ? 8 : 0)];
    if (name === 'barrel') return [362, (dir6[p.facing] ?? 1) | (bool(p.open) ? 8 : 0)];
    if (name === 'lantern') return [349, bool(p.hanging) ? 1 : 0];
    if (name === 'campfire') return [361, (hz[p.facing] ?? 0) | (bool(p.lit) ? 4 : 0)];
    if (name === 'bell') return [354, hz[p.facing] ?? 0];
    if (name === 'lectern') return [348, hz[p.facing] ?? 0];
    if (name === 'loom') return [350, hz[p.facing] ?? 0];
    if (name === 'grindstone') return [359, hz[p.facing] ?? 0];
    if (name === 'stonecutter') return [360, hz[p.facing] ?? 0];
    if (name === 'composter') return [351, num(p.level)];
    if (name === 'sweet_berry_bush') return [363, num(p.age)];
    if (name === 'scaffolding') return [320, num(p.distance)];
    if (name === 'sea_pickle') return [271, num(p.pickles, 1) - 1];
    if (name === 'turtle_egg') return [279, num(p.eggs, 1) - 1];
    if (name === 'bamboo') return [319, num(p.age)];
    if (name === 'kelp') return [258, Math.min(15, num(p.age)), true];
    if (name === 'pumpkin') return [257, 0];
    if (name === 'carved_pumpkin') return [86, hz[p.facing] ?? 0];
    if (name === 'jack_o_lantern') return [91, hz[p.facing] ?? 0];
    if (name === 'snow') return [78, Math.max(0, num(p.layers, 1) - 1)];
    if (name === 'cactus') return [81, num(p.age)];
    if (name === 'sugar_cane') return [83, num(p.age)];
    if (name === 'wheat') return [59, num(p.age)];
    if (name === 'carrots') return [141, num(p.age)];
    if (name === 'potatoes') return [142, num(p.age)];
    if (name === 'beetroots') return [207, num(p.age)];
    if (name === 'nether_wart') return [115, num(p.age)];
    if (name === 'melon_stem' || name === 'attached_melon_stem') return [105, name.startsWith('attached') ? 7 : num(p.age)];
    if (name === 'pumpkin_stem' || name === 'attached_pumpkin_stem') return [104, name.startsWith('attached') ? 7 : num(p.age)];
    if (name === 'cocoa') return [127, (hz[p.facing] ?? 0) | (num(p.age) << 2)];
    if (name === 'farmland') return [60, num(p.moisture)];
    if (name === 'fire') return [51, num(p.age)];
    if (name === 'vine') return [106, (bool(p.south) ? 1 : 0) | (bool(p.west) ? 2 : 0) | (bool(p.north) ? 4 : 0) | (bool(p.east) ? 8 : 0)];
    if (name === 'lily_pad') return [111, 0];
    if (name === 'chorus_flower') return [200, num(p.age)];
    if (name === 'end_rod') return [198, dir6[p.facing] ?? 0];
    if (name === 'end_portal_frame') return [120, (hz[p.facing] ?? 0) | (bool(p.eye) ? 4 : 0)];
    if (name === 'nether_portal') return [90, p.axis === 'z' ? 2 : 1];
    if (name === 'anvil' || name === 'chipped_anvil' || name === 'damaged_anvil') return [145, (hz[p.facing] ?? 0) | (name === 'chipped_anvil' ? 4 : name === 'damaged_anvil' ? 8 : 0)];
    if (name === 'brewing_stand') return [117, (bool(p.has_bottle_0) ? 1 : 0) | (bool(p.has_bottle_1) ? 2 : 0) | (bool(p.has_bottle_2) ? 4 : 0)];
    if (name === 'cauldron') return [118, Math.min(3, num(p.level))];
    // Java 1.13 had one sign.
    if (name === 'sign') return [63, num(p.rotation)];
    if (name === 'wall_sign') return [68, side[p.facing] ?? 2];
    if (name === 'redstone_wire') return [55, num(p.power)];
    if (name === 'repeater') return [bool(p.powered) ? 94 : 93, (hz[p.facing] ?? 0) | ((num(p.delay, 1) - 1) << 2)];
    if (name === 'comparator') return [bool(p.powered) ? 150 : 149, (hz[p.facing] ?? 0) | (p.mode === 'subtract' ? 4 : 0) | (bool(p.powered) ? 8 : 0)];
    if (name === 'lever') return [69, leverData(p)];
    if (name === 'tripwire_hook') return [131, (hz[p.facing] ?? 0) | (bool(p.attached) ? 4 : 0) | (bool(p.powered) ? 8 : 0)];
    if (name === 'tripwire') return [132, (bool(p.powered) ? 1 : 0) | (bool(p.attached) ? 4 : 0) | (bool(p.disarmed) ? 8 : 0)];
    if (name === 'daylight_detector') return [bool(p.inverted) ? 178 : 151, num(p.power)];
    if (name === 'note_block') return [25, 0];
    if (name === 'rail') return [66, railShape(p.shape)];
    if (name === 'powered_rail') return [27, railShape(p.shape) | (bool(p.powered) ? 8 : 0)];
    if (name === 'detector_rail') return [28, railShape(p.shape) | (bool(p.powered) ? 8 : 0)];
    if (name === 'activator_rail') return [157, railShape(p.shape) | (bool(p.powered) ? 8 : 0)];
    if (name === 'bone_block') return [216, { x: 4, z: 8 }[p.axis] || 0];
    if (name === 'purpur_pillar') return [202, { x: 4, z: 8 }[p.axis] || 0];
    if (name === 'hay_block') return [170, { x: 4, z: 8 }[p.axis] || 0];
    if (name === 'quartz_pillar') return [155, { x: 3, z: 4 }[p.axis] || 2];
    if (/_(skull|head)$/.test(name)) return [144, /wall_/.test(name) ? side[p.facing] ?? 2 : 1];
    if (name === 'infested_stone') return [97, 0];
    if (name === 'infested_cobblestone') return [97, 1];
    if (name === 'infested_stone_bricks') return [97, 2];
    if (name === 'infested_mossy_stone_bricks') return [97, 3];
    if (name === 'infested_cracked_stone_bricks') return [97, 4];
    if (name === 'infested_chiseled_stone_bricks') return [97, 5];
    if (name === 'brown_mushroom_block') return [99, mushroom(p)];
    if (name === 'red_mushroom_block') return [100, mushroom(p)];
    if (name === 'mushroom_stem') return [99, bool(p.up) ? 15 : 10];
    if (name === 'jukebox') return [84, 0];
    if (name === 'cake') return [92, num(p.bites)];
    if (name === 'redstone_lamp') return [bool(p.lit) ? 124 : 123, 0];
    if (name === 'redstone_ore') return [bool(p.lit) ? 74 : 73, 0];
    if (name === 'command_block') return [137, (dir6[p.facing] ?? 0) | (bool(p.conditional) ? 8 : 0)];
    if (name === 'chain_command_block') return [211, (dir6[p.facing] ?? 0) | (bool(p.conditional) ? 8 : 0)];
    if (name === 'repeating_command_block') return [210, (dir6[p.facing] ?? 0) | (bool(p.conditional) ? 8 : 0)];
    if (name === 'lava_cauldron') return [118, 3];
    if (name === 'water_cauldron') return [118, num(p.level, 3)];
    if (plain[name]) return plain[name];
    if (/^potted_/.test(name)) return [140, 0];
    // Ores of the newer kinds and blocks made of one material.
    if ((m = /^(?:waxed_)?(?:(exposed|weathered|oxidized)_)?(?:cut_|chiseled_)?copper(?:_(block|chest|bulb|grate|bars|chain|lantern|torch|wall_torch))?$/.exec(name))) {
      if (m[2] === 'chest') return [54, side[p.facing] ?? 2];
      if (m[2] === 'bulb') return [bool(p.lit) ? 124 : 123, 0];
      if (/^(grate|bars|chain)$/.test(m[2])) return [101, 0];
      if (/^(lantern|torch|wall_torch)$/.test(m[2])) return special(m[2], p);
      return copperTo(m[1]);
    }
    return null;
  }
  const copperTo = stage => (stage === 'oxidized' || stage === 'weathered' ? [168, 1] : stage === 'exposed' ? [159, 12] : [159, 1]);
  const stairData = p => Math.max(0, ['east', 'west', 'south', 'north'].indexOf(p.facing)) | (p.half === 'top' ? 4 : 0);
  const gateData = p => (hz[p.facing] ?? 0) | (bool(p.open) ? 4 : 0);
  const doorData = p => (upper(p) ? 8 | (p.hinge === 'right' ? 1 : 0) | (bool(p.powered) ? 2 : 0) : Math.max(0, ['east', 'south', 'west', 'north'].indexOf(p.facing)) | (bool(p.open) ? 4 : 0));
  const trapData = p => Math.max(0, ['north', 'south', 'west', 'east'].indexOf(p.facing)) | (bool(p.open) ? 4 : 0) | (p.half === 'top' ? 8 : 0);
  const stairsLike = m => (/brick|tile/.test(m) ? 109 : /sand/.test(m) ? 128 : /quartz/.test(m) ? 156 : /nether|crimson|warped/.test(m) ? 114 : /copper/.test(m) ? 108 : /mud/.test(m) ? 108 : 67);
  const slabLike = m => (/brick|tile/.test(m) ? 'stone_brick' : /sand/.test(m) ? 'sandstone' : /quartz/.test(m) ? 'quartz' : /nether/.test(m) ? 'nether_brick' : /mud/.test(m) ? 'brick' : 'cobblestone');
  function buttonData(p) {
    const d = p.face === 'floor' ? 5 : p.face === 'ceiling' ? 0 : { east: 1, west: 2, south: 3, north: 4 }[p.facing] || 5;
    return d | (bool(p.powered) ? 8 : 0);
  }
  function leverData(p) {
    let d;
    if (p.face === 'floor') d = p.facing === 'east' || p.facing === 'west' ? 6 : 5;
    else if (p.face === 'ceiling') d = p.facing === 'east' || p.facing === 'west' ? 0 : 7;
    else d = { east: 1, west: 2, south: 3, north: 4 }[p.facing] || 1;
    return d | (bool(p.powered) ? 8 : 0);
  }
  const shapes = { north_south: 0, east_west: 1, ascending_east: 2, ascending_west: 3, ascending_north: 4, ascending_south: 5, south_east: 6, south_west: 7, north_west: 8, north_east: 9 };
  const railShape = s => shapes[s] ?? 0;
  // Mushroom blocks: 1 to 9 are the cap's top in a three by three, 14 is cap on every side, 0 is pores.
  function mushroom(p) {
    const n = bool(p.north), s = bool(p.south), e = bool(p.east), w = bool(p.west);
    if (n && s && e && w) return 14;
    if (!bool(p.up) && !(n || s || e || w)) return 0;
    return (n ? 0 : s ? 6 : 3) + (w ? 1 : e ? 3 : 2);
  }

  // Blocks as the old numbers (1.12 and before). This edition numbers them the same way, so only what it does not have changes.
  function old(id, data) {
    if (id === 36 || id === 253 || id === 254) return [0, 0];
    // A number this edition has no block for is stone.
    if (id > 255) return [1, 0];
    // Java's 229 is the purple shulker box, and here it is the plain one.
    if (id === 229) return [260, data & 15];
    return [id, data & 15];
  }

  // The same answers for the same block, found once.
  const cache = new Map();
  function lookup(name, props) {
    // Names every object has are no blocks.
    if (name.replace(/^minecraft:/, '') in Object.prototype) return null;
    const key = name + (props ? '|' + Object.entries(props).map(([k, v]) => k + '=' + v).join(',') : '');
    let r = cache.get(key);
    if (r === undefined) { r = convert(name, props); cache.set(key, r); }
    return r;
  }
  // Names the old blocks go by when written in the new style: not needed, the old ones are plain numbers.
  PSE.javablocks = { convert, lookup, old, woods };
})();
