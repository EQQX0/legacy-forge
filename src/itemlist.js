// Every item there is to choose, in the groups and order of the PS4's creative inventory: { id, damage, name, tab }.
(() => {
  const PSE = (globalThis.PSE ||= {});
  const words = s => s.trim().split(/\s+/), bare = id => String(id).trim().replace('minecraft:', '');
  const TABS = [['Structures', 'brick_block'], ['Decorations', 'red_flower'], ['Redstone & Transportation', 'golden_rail'], ['Materials', 'coal'], ['Food', 'apple'],
    ['Tools, Weapons & Armor', 'iron_axe'], ['Brewing', 'potion'], ['Miscellaneous', 'lava_bucket']];
  // Items that are not blocks. What is in none of these is a material.
  const GROUPS = [[1, words('sign sign_spruce sign_birch sign_acacia sign_jungle sign_dark_oak painting item_frame armor_stand skull bed banner flower_pot banner_pattern undyed_shulker_box')],
    [1, words('leaves2')],
    [2, words('redstone redstone_torch wooden_button repeater comparator minecart chest_minecart furnace_minecart tnt_minecart hopper_minecart command_block_minecart boat spruce_boat birch_boat jungle_boat acacia_boat dark_oak_boat saddle hopper wooden_door iron_door spruce_door birch_door jungle_door acacia_door dark_oak_door')],
    [4, words('apple golden_apple bread beef cooked_beef porkchop cooked_porkchop chicken cooked_chicken mutton cooked_mutton rabbit cooked_rabbit rabbit_stew fish cooked_fish mushroom_stew beetroot beetroot_soup carrot potato baked_potato poisonous_potato pumpkin_pie cookie cake melon sweet_berries dried_kelp chorus_fruit rotten_flesh')],
    [5, words('bow crossbow arrow spectral_arrow tipped_arrow trident shield elytra totem_of_undying fishing_rod carrot_on_a_stick flint_and_steel shears compass clock map filled_map lead name_tag enchanted_book iron_horse_armor golden_horse_armor diamond_horse_armor leather_horse_armor')],
    [6, words('potion splash_potion lingering_potion glass_bottle brewing_stand cauldron ghast_tear blaze_powder magma_cream spider_eye fermented_spider_eye speckled_melon golden_carrot rabbit_foot dragon_breath nether_wart phantom_membrane')],
    [7, words('record_11 record_13 record_blocks record_cat record_chirp record_far record_mall record_mellohi record_stal record_strad record_wait record_ward bucket water_bucket lava_bucket milk_bucket fish_bucket salmon_bucket puffer_bucket tropical_bucket snowball egg ender_pearl ender_eye end_crystal experience_bottle fire_charge fireworks firework_charge book writable_book written_book spawn_egg structure_block barrier')]];
  const group = new Map(GROUPS.flatMap(([tab, ids]) => ids.map(id => [id, tab])));
  const GEAR = /_(sword|pickaxe|axe|shovel|hoe|helmet|chestplate|leggings|boots)$/;
  // What grows or lies in the ground goes with the building blocks, as in the game.
  const GROUND = new Set('Grass, Dirt, Sand, Gravel, Clay, Ice, Snow, Sponge, Gold ore, Iron ore, Coal ore, Lapis ore, Diamond ore, Redstone ore, Emerald ore, Quartz ore, Netherrack, Soul sand, Mycelium, Pumpkin, Melon, Concrete, Concrete powder, Terracotta, Glazed terracotta'.split(', '));
  // Names the game shows that the id does not say.
  const NAMES = { reeds: 'Sugar cane', web: 'Cobweb', melon: 'Melon slice', speckled_melon: 'Glistering melon', netherbrick: 'Nether brick', wooden_door: 'Oak door', boat: 'Oak boat', sign: 'Oak sign', noteblock: 'Note block', mob_spawner: 'Monster spawner',
    fireworks: 'Firework rocket', firework_charge: 'Firework star', turtle_shell_piece: 'Scute', nautilus_core: 'Heart of the sea', nautilus: 'Nautilus shell', chorus_fruit_popped: 'Popped chorus fruit', fish_bucket: 'Bucket of cod', salmon_bucket: 'Bucket of salmon',
    puffer_bucket: 'Bucket of pufferfish', tropical_bucket: 'Bucket of tropical fish', undyed_shulker_box: 'Shulker box', silver_shulker_box: 'Light gray shulker box', experience_bottle: "Bottle o' enchanting", ender_eye: 'Eye of ender', writable_book: 'Book and quill',
    beef: 'Raw beef', porkchop: 'Raw porkchop', chicken: 'Raw chicken', mutton: 'Raw mutton', rabbit: 'Raw rabbit', cooked_beef: 'Steak', chest_minecart: 'Minecart with chest', furnace_minecart: 'Minecart with furnace', tnt_minecart: 'Minecart with TNT',
    hopper_minecart: 'Minecart with hopper', command_block_minecart: 'Minecart with command block', map: 'Empty map', filled_map: 'Map', quartz: 'Nether quartz', structure_block: 'Structure block', barrier: 'Barrier', clay_ball: 'Clay ball', grass: 'Grass block', slime_ball: 'Slimeball', slime: 'Slime block', totem_of_undying: 'Totem of undying' };
  for (const w of ['spruce', 'birch', 'acacia', 'jungle', 'dark_oak']) NAMES['sign_' + w] = w.charAt(0).toUpperCase() + w.slice(1).replace('_', ' ') + ' sign';
  for (const r of '11 13 blocks cat chirp far mall mellohi stal strad wait ward'.split(' ')) NAMES['record_' + r] = `Music disc (${r})`;
  // The variants whose names are more than "variant, then item".
  const WHOLE = { coal: ['Coal', 'Charcoal'], golden_apple: ['Golden apple', 'Enchanted golden apple'], fish: ['Raw cod', 'Raw salmon', 'Clownfish', 'Pufferfish'], cooked_fish: ['Cooked cod', 'Cooked salmon'],
    skull: ['Skeleton skull', 'Wither skeleton skull', 'Zombie head', 'Player head', 'Creeper head', 'Dragon head'], anvil: ['Anvil', 'Chipped anvil', 'Damaged anvil'], tallgrass: [, 'Grass', 'Fern'], double_plant: [, , 'Tall grass'],
    leaves2: ['Acacia leaves', 'Dark oak leaves'], sponge: ['Sponge', 'Wet sponge'], bed: ['White bed'],
    dye: Object.assign([], { 0: 'Black dye (ink sac)', 3: 'Brown dye (cocoa beans)', 4: 'Blue dye (lapis lazuli)', 15: 'White dye (bone meal)' }) };
  // Where the pictures of variants are kept under a name of their own.
  const PICTURES = { deadbush: 'dead_bush', yellow_flower: 'dandelion', stone_slab2: 'red_sandstone_slab', fence_gate: 'oak_fence_gate' };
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
  // The key of an item's picture, or undefined when there is none.
  function picture(id, damage = 0) {
    const I = PSE.textures.icons, k = bare(id);
    return [k + ':' + damage, PICTURES[k + ':' + damage], k, PICTURES[k]].find(n => n && I[n]);
  }
  let made = null;
  function all() {
    if (made) return made;
    const B = PSE.blockInfo, V = PSE.variants, blocks = new Map(PSE.items.BLOCKS.map((n, i) => [n, i])), family = new Map();
    for (const f of B.families) for (const v of f.variants) family.set(v.id + ':' + v.data, [f, v]);
    const cap = s => s.charAt(0).toUpperCase() + s.slice(1), out = [];
    for (const id of new Set([...PSE.catalog.items.map(bare), ...V.ids])) {
      const number = blocks.get(id), list = V.of(id)?.list || [[0, '']];
      for (const [damage, label] of list) {
        const [f, v] = (number != null && (family.get(number + ':' + damage) || B.families.flatMap(f => (f.variants[0].id === number ? [[f, f.variants[0]]] : []))[0])) || [];
        const plain = cap(id.replace(/_/g, ' '));
        const name = WHOLE[id]?.[damage] || NAMES[id] || (v && (list.length < 2 || v.data === damage) ? v.name : label ? `${label} ${plain.toLowerCase()}` : plain);
        const tab = group.get(id) ?? (GEAR.test(id) ? 5 : f ? (GROUND.has(f.name) ? 0 : [0, 1, 1, 1, 2][B.tabOf(f)]) : 3);
        out.push({ id: 'minecraft:' + id, damage, name, tab, order: number ?? PSE.items.numberOf(id) ?? 9999 });
      }
    }
    // By number, the way the game lists them, with what belongs together side by side.
    return (made = out.sort((a, b) => a.order - b.order));
  }
  const find = (id, damage = 0) => { const k = 'minecraft:' + bare(id), same = all().filter(x => x.id === k); return same.find(x => x.damage === damage) || (same.length === 1 ? same[0] : null); };
  PSE.itemList = { TABS, all, find, picture };
})();
