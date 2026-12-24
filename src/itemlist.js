// Every item there is to choose, in the tabs and the order of the PS4's creative inventory: { id, damage, name, tab }.
// The tabs, their contents and the order come from the game itself (the PS4 program's own creative lists).
(() => {
  const PSE = (globalThis.PSE ||= {});
  const words = s => s.trim().split(/\s+/), bare = id => String(id).trim().replace('minecraft:', '');
  // Name of the tab, its picture and what is in it. id:1-3 are several kinds of one item, id:* all sixteen colors in the game's order.
  // EGGS, ARROWS and BREWS stand for the lists further down. What the game's menu leaves out goes in the last one.
  const MENU = [
    ['Building Blocks', 'planks', `stone grass grass_path dirt cobblestone smoothstone sand sandstone:0,3,1,2 sand:1 red_sandstone:0,3,1,2 stone:1,2,5,6,3,4 coal_block dried_kelp_block gold_block iron_block lapis_block diamond_block emerald_block quartz_block
      coal_ore lapis_ore diamond_ore redstone_ore iron_ore gold_ore emerald_ore quartz_ore nether_wart_block bedrock planks:0-5 log:0-3 log2:0,1 stripped_log_oak stripped_log_spruce stripped_log_birch stripped_log_jungle
      stripped_log_acacia stripped_log_dark_oak wood:0,1,2,3,4,5,8,9,10,11,12,13 gravel brick_block mossy_cobblestone obsidian clay ice packed_ice blue_ice snow netherrack soul_sand glowstone magma sea_lantern prismarine:0-2 slime
      scaffolding fence spruce_fence birch_fence jungle_fence acacia_fence dark_oak_fence nether_brick_fence iron_bars stonebrick:0-3 monster_egg:0-5 mycelium dirt:1,2 nether_brick red_nether_brick end_stone end_bricks quartz_block:1-3
      purpur_block purpur_pillar trapdoor spruce_trapdoor birch_trapdoor jungle_trapdoor acacia_trapdoor dark_oak_trapdoor iron_trapdoor fence_gate spruce_fence_gate birch_fence_gate jungle_fence_gate acacia_fence_gate
      dark_oak_fence_gate wooden_door iron_door spruce_door birch_door jungle_door acacia_door dark_oak_door stone_slab stone_slab_4:3 stone_slab:3 stone_slab_2:3 stone_slab:5 stone_slab_4:1 wooden_slab:0-5 stone_slab:1 stone_slab_4:4
      stone_slab_2:4 stone_slab_3 stone_slab_4:5 stone_slab_3:1,6,7,4,5,3,2 stone_slab:4,6 stone_slab_2:5 stone_slab_4:6 stone_slab:7 stone_slab_4:2,0 stone_slab_2:0,2,1 stone_stairs cobblestone_stairs mossy_cobblestone_stairs
      stone_brick_stairs mossy_stone_brick_stairs oak_stairs spruce_stairs birch_stairs jungle_stairs acacia_stairs dark_oak_stairs sandstone_stairs smooth_sandstone_stairs red_sandstone_stairs smooth_red_sandstone_stairs granite_stairs
      smooth_granite_stairs diorite_stairs smooth_diorite_stairs andesite_stairs smooth_andesite_stairs brick_stairs nether_brick_stairs red_nether_brick_stairs end_brick_stairs quartz_stairs smooth_quartz_stairs purpur_stairs
      prismarine_stairs dark_prismarine_stairs prismarine_bricks_stairs hardened_clay stained_hardened_clay:*`],
    ['Decorations', 'item_frame', `skull:0-5 sponge:0,1 melon_block pumpkin carved_pumpkin lit_pumpkin bamboo sapling:0-5 leaves:0-3 leaves2:0,1 vine waterlily torch lantern tallgrass:0-2 deadbush flower_pot yellow_flower red_flower:0-10 double_plant:0-5
      brown_mushroom red_mushroom cactus snow_layer web glass_pane glass painting item_frame sign sign_spruce sign_birch sign_acacia sign_jungle sign_dark_oak bookshelf hay_block bone_block chorus_flower chorus_plant end_rod
      cobblestone_wall:0,1,7,6,5,8,9,3,4,2,10,11,12,13 concrete:* concrete_powder:* black_glazed_terracotta blue_glazed_terracotta light_blue_glazed_terracotta cyan_glazed_terracotta green_glazed_terracotta lime_glazed_terracotta
      pink_glazed_terracotta magenta_glazed_terracotta purple_glazed_terracotta red_glazed_terracotta brown_glazed_terracotta orange_glazed_terracotta yellow_glazed_terracotta white_glazed_terracotta silver_glazed_terracotta
      gray_glazed_terracotta banner_pattern:0-5 banner:1,14,11,10,12,6,4,5,13,9,15,8,7,0,2,3 wool:* carpet:* stained_glass:* stained_glass_pane:* red_mushroom_block brown_mushroom_block sea_pickle kelp sea_grass coral:0-4 coral_fan:0-4
      coral_fan_dead:0-4 coral_block:0,1,2,3,4,8,9,10,11,12`],
    ['Redstone & Transportation', 'redstone', `rail golden_rail detector_rail activator_rail ladder minecart chest_minecart furnace_minecart hopper_minecart tnt_minecart elytra saddle boat spruce_boat birch_boat jungle_boat acacia_boat dark_oak_boat dispenser noteblock piston
      sticky_piston tnt lever stone_button wooden_button spruce_button birch_button jungle_button acacia_button dark_oak_button stone_pressure_plate wooden_pressure_plate spruce_pressure_plate birch_pressure_plate jungle_pressure_plate
      acacia_pressure_plate dark_oak_pressure_plate redstone redstone_block redstone_torch repeater redstone_lamp tripwire_hook daylight_detector dropper hopper comparator trapped_chest heavy_weighted_pressure_plate
      light_weighted_pressure_plate observer`],
    ['Materials', 'stick', `coal:0,1 diamond emerald iron_ingot gold_ingot quartz brick netherbrick stick bowl bone string feather flint leather rabbit_hide gunpowder clay_ball glowstone_dust prismarine_crystals prismarine_shard nautilus nautilus_core
      wheat_seeds melon_seeds pumpkin_seeds beetroot_seeds wheat reeds egg sugar slime_ball blaze_rod gold_nugget iron_nugget shulker_shell nether_wart chorus_fruit_popped turtle_shell_piece
      dye:0,4,12,6,2,10,9,13,5,1,3,14,11,15,7,8,16,17,18,19`],
    ['Food', 'cooked_mutton', `apple golden_apple:0,1 melon mushroom_stew rabbit_stew beetroot_soup bread cake cookie cooked_fish fish cooked_fish:1 fish:1-3 cooked_porkchop porkchop cooked_beef beef cooked_chicken chicken cooked_mutton mutton cooked_rabbit
      rabbit rotten_flesh spider_eye potato baked_potato poisonous_potato carrot golden_carrot pumpkin_pie beetroot chorus_fruit dried_kelp sweet_berries`],
    ['Tools, Weapons & Armor', 'iron_sword', `compass leather_helmet leather_chestplate leather_leggings leather_boots wooden_sword wooden_shovel wooden_pickaxe wooden_axe wooden_hoe map chainmail_helmet chainmail_chestplate chainmail_leggings chainmail_boots stone_sword
      stone_shovel stone_pickaxe stone_axe stone_hoe bow iron_helmet iron_chestplate iron_leggings iron_boots iron_sword iron_shovel iron_pickaxe iron_axe iron_hoe arrow golden_helmet golden_chestplate golden_leggings golden_boots
      golden_sword golden_shovel golden_pickaxe golden_axe golden_hoe flint_and_steel diamond_helmet diamond_chestplate diamond_leggings diamond_boots diamond_sword diamond_shovel diamond_pickaxe diamond_axe diamond_hoe shield
      fire_charge clock shears fishing_rod carrot_on_a_stick lead totem_of_undying diamond_horse_armor golden_horse_armor iron_horse_armor leather_horse_armor armor_stand turtle_helmet trident crossbow ARROWS enchanted_book`],
    ['Brewing', 'potion', `experience_bottle dragon_breath ghast_tear fermented_spider_eye blaze_powder magma_cream speckled_melon rabbit_foot phantom_membrane glass_bottle BREWS`],
    ['Miscellaneous', 'lava_bucket', `chest ender_chest crafting_table furnace brewing_stand enchanting_table beacon conduit barrel cartography_table loom lectern blastfurnace smoker campfire composter grindstone stonecutter2 fletching_table smithing_table bell
      undyed_shulker_box black_shulker_box blue_shulker_box light_blue_shulker_box cyan_shulker_box green_shulker_box lime_shulker_box pink_shulker_box magenta_shulker_box purple_shulker_box red_shulker_box brown_shulker_box
      orange_shulker_box yellow_shulker_box white_shulker_box silver_shulker_box gray_shulker_box bed:* end_portal_frame end_crystal jukebox anvil bucket lava_bucket water_bucket milk_bucket fish_bucket salmon_bucket puffer_bucket
      tropical_bucket cauldron snowball paper book writable_book ender_pearl ender_eye name_tag nether_star mob_spawner turtle_egg EGGS record_13 record_cat record_blocks record_chirp record_far record_mall record_mellohi record_stal
      record_strad record_ward record_11 record_wait fireworks`],
    ['Other', 'command_block', ''],
  ];
  const TABS = MENU.map(([text, icon]) => [text, icon]), OTHER = MENU.length - 1;
  const COLORS = [15, 11, 3, 9, 13, 5, 6, 2, 10, 14, 12, 1, 4, 0, 8, 7];
  const EGGS = words(`creeper skeleton wither_skeleton stray spider cave_spider zombie zombie_villager husk drowned slime magma_cube witch silverfish ghast zombie_pigman blaze enderman endermite shulker phantom guardian elder_guardian
    evocation_illager vex vindication_illager pillager ravager villager wandering_trader bat pig sheep cow mooshroom chicken rabbit squid fish salmon pufferfish tropicalfish parrot wolf ocelot cat polar_bear panda horse donkey mule skeleton_horse zombie_horse llama turtle dolphin`);
  // Potions: the plain ones, those that last longer and the stronger ones, each to drink, to throw and to linger.
  const PLAIN = words('night_vision invisibility leaping fire_resistance swiftness slowness water_breathing healing harming poison regeneration strength weakness luck turtle_master slow_falling');
  const LONG = words('night_vision invisibility leaping fire_resistance swiftness slowness water_breathing poison regeneration strength weakness wither turtle_master slow_falling').map(n => (n === 'wither' ? n : 'long_' + n));
  const STRONG = words('leaping swiftness healing harming poison regeneration strength turtle_master').map(n => 'strong_' + n);
  const MOBS = { evocation_illager: 'Evoker', vindication_illager: 'Vindicator', fish: 'Cod', tropicalfish: 'Tropical fish', zombie_pigman: 'Zombie pigman', villager_golem: 'Iron golem' };
  // The blocks numbered past 255, and those the game names in its own way.
  const NUMBERS = new Map(words(`cobblestone_stairs:67 carved_pumpkin:86 melon_block:103 stone_slab_3:182 stone_slab_4:205 purple_shulker_box:260 conduit:256 pumpkin:257 coral_block:259 coral:263 coral_fan:264 coral_fan_dead:265 dried_kelp_block:269 sea_grass:270 sea_pickle:271 blue_ice:273 spruce_trapdoor:274 birch_trapdoor:275 jungle_trapdoor:276 acacia_trapdoor:277 dark_oak_trapdoor:278 turtle_egg:279 prismarine_stairs:291 prismarine_bricks_stairs:292 dark_prismarine_stairs:293 stripped_log_spruce:295 stripped_log_birch:296 stripped_log_jungle:297 stripped_log_acacia:298 stripped_log_dark_oak:299 stripped_log_oak:300 acacia_pressure_plate:301 birch_pressure_plate:302 dark_oak_pressure_plate:303 jungle_pressure_plate:304 spruce_pressure_plate:305 acacia_button:306 birch_button:307 dark_oak_button:308 jungle_button:309 spruce_button:310 stone_slab_2:312 wood:313 bamboo:319 scaffolding:320 smoothstone:322 stone_stairs:323 mossy_cobblestone_stairs:324 andesite_stairs:325 diorite_stairs:326 granite_stairs:327 smooth_andesite_stairs:328 smooth_diorite_stairs:329 smooth_granite_stairs:330 smooth_quartz_stairs:331 mossy_stone_brick_stairs:332 smooth_sandstone_stairs:333 smooth_red_sandstone_stairs:334 red_nether_brick_stairs:335 end_brick_stairs:336 lectern:348 lantern:349 loom:350 composter:351 blastfurnace:352 bell:354 smoker:355 fletching_table:357 smithing_table:358 grindstone:359 stonecutter2:360 campfire:361 barrel:362 cartography_table:364`).map(p => p.split(':')).map(([n, id]) => [n, +id]));
  // Names the game shows that the id does not say.
  const NAMES = { reeds: 'Sugar cane', web: 'Cobweb', melon: 'Melon slice', speckled_melon: 'Glistering melon', netherbrick: 'Nether brick', wooden_door: 'Oak door', boat: 'Oak boat', sign: 'Oak sign', noteblock: 'Note block', mob_spawner: 'Monster spawner',
    fireworks: 'Firework rocket', firework_charge: 'Firework star', turtle_shell_piece: 'Scute', nautilus_core: 'Heart of the sea', nautilus: 'Nautilus shell', chorus_fruit_popped: 'Popped chorus fruit', fish_bucket: 'Bucket of cod', salmon_bucket: 'Bucket of salmon',
    puffer_bucket: 'Bucket of pufferfish', tropical_bucket: 'Bucket of tropical fish', undyed_shulker_box: 'Shulker box', silver_shulker_box: 'Light gray shulker box', experience_bottle: "Bottle o' enchanting", ender_eye: 'Eye of ender', writable_book: 'Book and quill',
    beef: 'Raw beef', porkchop: 'Raw porkchop', chicken: 'Raw chicken', mutton: 'Raw mutton', rabbit: 'Raw rabbit', cooked_beef: 'Steak', chest_minecart: 'Minecart with chest', furnace_minecart: 'Minecart with furnace', tnt_minecart: 'Minecart with TNT',
    hopper_minecart: 'Minecart with hopper', command_block_minecart: 'Minecart with command block', map: 'Empty map', filled_map: 'Map', quartz: 'Nether quartz', structure_block: 'Structure block', water: 'Water block', lava: 'Lava block', barrier: 'Barrier', clay_ball: 'Clay ball', grass: 'Grass block', slime_ball: 'Slimeball', slime: 'Slime block', totem_of_undying: 'Totem of undying' };
  for (const w of ['spruce', 'birch', 'acacia', 'jungle', 'dark_oak']) NAMES['sign_' + w] = w.charAt(0).toUpperCase() + w.slice(1).replace('_', ' ') + ' sign';
  for (const r of '11 13 blocks cat chirp far mall mellohi stal strad wait ward'.split(' ')) NAMES['record_' + r] = `Music disc (${r})`;
  // The variants whose names are more than "variant, then item".
  const WHOLE = { smoothstone: ['Smooth stone'], wood: { 8: 'Stripped oak wood', 9: 'Stripped spruce wood', 10: 'Stripped birch wood', 11: 'Stripped jungle wood', 12: 'Stripped acacia wood', 13: 'Stripped dark oak wood' }, stone_slab: ['Smooth stone slab'], stone_slab_4: { 3: 'Stone slab' }, sandstone: { 2: 'Cut sandstone', 3: 'Smooth sandstone' }, red_sandstone: { 2: 'Cut red sandstone', 3: 'Smooth red sandstone' }, quartz_block: { 3: 'Smooth quartz' },
    banner_pattern: ['Creeper banner pattern', 'Skull banner pattern', 'Flower banner pattern', 'Mojang banner pattern', 'Bricks banner pattern', 'Bordure banner pattern'],
    coal: ['Coal', 'Charcoal'], golden_apple: ['Golden apple', 'Enchanted golden apple'], fish: ['Raw cod', 'Raw salmon', 'Clownfish', 'Pufferfish'], cooked_fish: ['Cooked cod', 'Cooked salmon'],
    skull: ['Skeleton skull', 'Wither skeleton skull', 'Zombie head', 'Player head', 'Creeper head', 'Dragon head'], anvil: ['Anvil', 'Chipped anvil', 'Damaged anvil'], tallgrass: [, 'Grass', 'Fern'], double_plant: [, , 'Tall grass'],
    leaves2: ['Acacia leaves', 'Dark oak leaves'], sponge: ['Sponge', 'Wet sponge'], bed: ['White bed'],
    dye: { 0: 'Ink sac', 3: 'Cocoa beans', 4: 'Lapis lazuli', 15: 'Bone meal', 16: 'Black dye', 17: 'Blue dye', 18: 'Brown dye', 19: 'White dye' } };
  // Where the pictures of variants are kept under a name of their own.
  const PICTURES = { deadbush: 'dead_bush', yellow_flower: 'dandelion', fence_gate: 'oak_fence_gate' };
  const each = (id, list, from = 0) => words(list).forEach((n, i) => { PICTURES[id + ':' + (i + from)] = n; });
  each('sapling', 'oak_sapling spruce_sapling birch_sapling jungle_sapling acacia_sapling dark_oak_sapling');
  each('leaves2', 'acacia_leaves dark_oak_leaves'); each('tallgrass', 'tall_grass fern', 1);
  each('double_plant', 'sunflower syringa double_grass double_fern double_rose paeonia');
  each('fish', 'cod salmon clownfish pufferfish'); each('cooked_fish', 'cooked_cod cooked_salmon');
  each('monster_egg', 'stone_monster_egg cobblestone_monster_egg stone_brick_monster_egg mossy_brick_monster_egg cracked_brick_monster_egg chiseled_brick_monster_egg');
  each('stone', 'granite granite_smooth diorite diorite_smooth andesite andesite_smooth', 1); each('dirt', 'coarse_dirt podzol', 1); each('sand', 'red_sand', 1); each('sponge', 'sponge_wet', 1);
  each('leaves', 'oak_leaves spruce_leaves birch_leaves jungle_leaves'); each('sandstone', 'chiseled_sandstone smooth_sandstone', 1); each('red_sandstone', 'chiseled_red_sandstone smooth_red_sandstone', 1);
  each('stonebrick', 'mossy_stonebrick cracked_stonebrick chiseled_stonebrick', 1); each('cobblestone_wall', 'mossy_cobblestone_wall', 1); each('quartz_block', 'chiseled_quartz_block quartz_column', 1);
  each('prismarine', 'prismarine_bricks dark_prismarine', 1); each('anvil', 'anvil_slightly_damaged anvil_very_damaged', 1); each('skull', 'mob/ender_dragon', 5);
  each('dye', 'dye_black dye_blue dye_brown dye_white', 16);
  // Blocks that look like another one than their number says.
  const LOOKS = { 'sandstone:3': 'top', 'red_sandstone:3': 'top', 'quartz_block:3': 'top' };
  // The key of an item's picture, or undefined when there is none.
  function picture(id, damage = 0) {
    const I = PSE.textures.icons, k = bare(id);
    return [k + ':' + damage, PICTURES[k + ':' + damage], k, PICTURES[k]].find(n => n && I[n]);
  }
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const mobName = m => MOBS[m] || cap(m.replace(/_/g, ' '));
  // Names of filled bottles and tipped arrows: "Splash potion of leaping II".
  function brewName(id, brew) {
    const [, more, kind] = /^(?:(long|strong)_)?(.+)$/.exec(brew), what = { potion: 'Potion', splash_potion: 'Splash potion', lingering_potion: 'Lingering potion', tipped_arrow: 'Arrow' }[id];
    if (kind === 'water') return { potion: 'Water bottle', splash_potion: 'Splash water bottle', lingering_potion: 'Lingering water bottle' }[id] || what;
    if (['awkward', 'mundane', 'thick'].includes(kind)) return `${cap(kind)} ${what.toLowerCase()}`;
    return `${what} of ${kind === 'turtle_master' ? 'the turtle master' : kind.replace(/_/g, ' ')}${more === 'strong' ? ' II' : more === 'long' ? ' (long)' : ''}`;
  }
  // Reads "id:0-3,5" into [id, damage] pairs, and the three stand-ins into items of their own.
  function read(text) {
    const brewed = (ids, brews) => ids.flatMap(id => brews.map(brew => ({ id, damage: 0, brew }))), bottles = ['potion', 'splash_potion', 'lingering_potion'];
    return words(text).flatMap(w => {
      if (w === 'EGGS') return EGGS.map(mob => ({ id: 'spawn_egg', damage: 0, mob }));
      if (w === 'ARROWS') return brewed(['tipped_arrow'], [...PLAIN, ...LONG, ...STRONG]);
      if (w === 'BREWS') return [...brewed(['potion'], ['water', 'awkward', ...PLAIN]), ...brewed(bottles.slice(1), ['water', ...PLAIN]), ...brewed(bottles, LONG), ...brewed(bottles, STRONG)];
      const [id, kinds = '0'] = w.split(':');
      const list = kinds === '*' ? COLORS : kinds.split(',').flatMap(k => { const [a, b = a] = k.split('-').map(Number); return Array.from({ length: b - a + 1 }, (_, i) => a + i); });
      return list.map(damage => ({ id, damage }));
    });
  }
  let made = null, generic = null, blocks = null;
  const number = id => { blocks ||= new Map(PSE.items.BLOCKS.map((n, i) => [n, i])); return NUMBERS.get(id) ?? blocks.get(id); };
  // The block an item places, as { id, data, name, look }, for a picture of it.
  function block(id, damage = 0) {
    const k = bare(id), n = number(k);
    return n ? { id: n, data: damage, name: nameOf(k, damage), look: LOOKS[k + ':' + damage] } : null;
  }
  let family = null;
  function nameOf(id, damage) {
    if (!family) { family = new Map(); for (const f of PSE.blockInfo.families) for (const v of f.variants) { family.set(v.id + ':' + v.data, v); if (!family.has(v.id)) family.set(v.id, v); } }
    const n = number(id), list = PSE.variants.of(id)?.list || [[0, '']], label = list.find(e => e[0] === damage)?.[1], v = n != null && (family.get(n + ':' + damage) || family.get(n)), plain = cap(id.replace(/_/g, ' '));
    return WHOLE[id]?.[damage] || NAMES[id] || (v && (list.length < 2 || v.data === damage) ? v.name : label ? `${label} ${plain.toLowerCase()}` : plain);
  }
  function all() {
    if (made) return made;
    const out = [], had = new Set(), V = PSE.variants;
    const add = ({ id, damage, brew, mob, spawns }, tab) => {
      had.add(id + ':' + damage);
      out.push({ id: 'minecraft:' + id, damage, name: mob ? mobName(mob) + ' spawn egg' : spawns ? mobName(spawns) + ' spawner' : brew ? brewName(id, brew) : nameOf(id, damage), tab, ...(brew && { brew: 'minecraft:' + brew }), ...(mob && { mob: 'minecraft:' + mob }), ...(spawns && { spawns: 'minecraft:' + spawns }) });
    };
    MENU.forEach(([, , text], tab) => { if (text) read(text).forEach(x => add(x, tab)); });
    // Bottles and arrows without a brew are there for effects of one's own, so they are not in the game's menu.
    for (const id of ['potion', 'splash_potion', 'lingering_potion', 'tipped_arrow']) had.delete(id + ':0');
    generic = new Map();
    for (const id of new Set([...PSE.catalog.items.map(bare), ...V.ids])) for (const [damage] of V.of(id)?.list || [[0]]) {
      if (had.has(id + ':' + damage)) continue;
      add({ id, damage }, OTHER);
    }
    // The PS4 refuses an egg of a mob that has none in its menu. Only the iron golem's is let through, so the dragon comes in a spawner.
    add({ id: 'spawn_egg', damage: 0, mob: 'villager_golem' }, OTHER);
    add({ id: 'mob_spawner', damage: 0, spawns: 'ender_dragon' }, OTHER);
    generic.set('spawn_egg', { id: 'minecraft:spawn_egg', damage: 0, name: 'Spawn egg', tab: 7 });
    return (made = out);
  }
  // of: the item itself, for the mob in an egg and the brew in a bottle.
  const find = (id, damage = 0, of = null) => {
    const k = 'minecraft:' + bare(id), same = all().filter(x => x.id === k), full = n => 'minecraft:' + bare(n);
    if (of?.brew && PSE.variants.isPotion(k)) return same.find(x => x.brew === full(of.brew)) || { id: k, damage, name: brewName(bare(id), bare(of.brew)), tab: 6, brew: full(of.brew) };
    if (of?.mob && k.endsWith(':spawn_egg')) return same.find(x => x.mob === full(of.mob)) || { id: k, damage, name: mobName(bare(of.mob)) + ' spawn egg', tab: 7, mob: full(of.mob) };
    if (of?.spawns && k.endsWith(':mob_spawner')) return same.find(x => x.spawns === full(of.spawns)) || { id: k, damage, name: mobName(bare(of.spawns)) + ' spawner', tab: 7, spawns: full(of.spawns) };
    const plain = same.filter(x => !x.brew && !x.mob && !x.spawns);
    return plain.find(x => x.damage === damage) || (plain.length === 1 ? plain[0] : plain.length ? null : generic.get(bare(id)) || null);
  };
  // Seeds, buckets and the like become a block under another name when they are used.
  const PLACES = { redstone: 55, string: 132, wheat_seeds: 59, melon_seeds: 105, pumpkin_seeds: 104, beetroot_seeds: 207, carrot: 141, potato: 142, sweet_berries: 363, water_bucket: 9, lava_bucket: 11 };
  // Named like a block, but not put down. Of smooth quartz it is not known which block the game makes of it.
  // Water and lava are put down with their buckets here.
  const HELD = new Set(['wheat', 'beetroot', 'quartz_block:3', 'water', 'lava']);
  // Beds, heads and banners keep their color or their sort beside the block: "kind".
  const KINDS = { bed: [26, 0], skull: [144, 1], banner: [176, 0] };
  // The block an item becomes in the world, as { id, data, kind }, or null for one that cannot be placed.
  function placed(x) {
    const B = PSE.blockInfo, k = bare(x.id), key = k + ':' + x.damage, of = id => B.list.find(v => v.id === id), as = v => (v ? { id: v.id, data: v.data } : null);
    if (x.brew || x.mob || x.spawns || HELD.has(k) || HELD.has(key)) return null;
    if (KINDS[k]) return { id: KINDS[k][0], data: KINDS[k][1], kind: x.damage };
    if (PLACES[k] || key === 'dye:3') return as(of(PLACES[k] || 127));
    const n = number(k);
    return as(B.list.find(v => v.id === n && v.data === x.damage) || B.list.find(v => v.name.toLowerCase() === x.name.toLowerCase()));
  }
  // Blocks that are not offered, though a world may have them: double slabs, wall signs, dead corals and the coral fans on walls.
  const UNLISTED = new Set([43, 125, 181, 204, 311, 68, 342, 343, 344, 345, 346, 266, 267, 268]);
  const unlisted = v => UNLISTED.has(v.id) || (v.id === 263 && v.data >= 8);
  PSE.itemList = { TABS, OTHER, all, find, picture, block, placed, unlisted };
})();
