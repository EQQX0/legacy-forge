// What is inside a world's blocks (chests, signs, pots, heads) and the items in them, as each edition keeps them.
// The PS4 form is the middle: PSE.javachunk turns the others into it, and this file turns it into Java and Bedrock.
(() => {
  const PSE = (globalThis.PSE ||= {});
  const N = () => PSE.nbt;
  const bare = s => String(s).replace(/^minecraft:/, '');
  const COLORS = 'white orange magenta light_blue yellow lime pink gray light_gray cyan purple blue brown green red black'.split(' ');
  // Java's names for block numbers 0 to 255, as 1.8 to 1.12 use them.
  const BLOCKS = ('air stone grass dirt cobblestone planks sapling bedrock flowing_water water flowing_lava lava sand gravel gold_ore iron_ore coal_ore log leaves sponge glass lapis_ore lapis_block dispenser sandstone noteblock bed golden_rail detector_rail sticky_piston web tallgrass deadbush piston piston_head wool piston_extension yellow_flower red_flower brown_mushroom red_mushroom gold_block iron_block double_stone_slab stone_slab brick_block tnt bookshelf mossy_cobblestone obsidian torch fire mob_spawner oak_stairs chest redstone_wire diamond_ore diamond_block crafting_table wheat farmland furnace lit_furnace standing_sign wooden_door ladder rail stone_stairs wall_sign lever stone_pressure_plate iron_door wooden_pressure_plate redstone_ore lit_redstone_ore unlit_redstone_torch redstone_torch stone_button snow_layer ice snow cactus clay reeds jukebox fence pumpkin netherrack soul_sand glowstone portal lit_pumpkin cake unpowered_repeater powered_repeater stained_glass trapdoor monster_egg stonebrick brown_mushroom_block red_mushroom_block iron_bars glass_pane melon_block pumpkin_stem melon_stem vine fence_gate brick_stairs stone_brick_stairs mycelium waterlily nether_brick nether_brick_fence nether_brick_stairs nether_wart enchanting_table brewing_stand cauldron end_portal end_portal_frame end_stone dragon_egg redstone_lamp lit_redstone_lamp double_wooden_slab wooden_slab cocoa sandstone_stairs emerald_ore ender_chest tripwire_hook tripwire emerald_block spruce_stairs birch_stairs jungle_stairs command_block beacon cobblestone_wall flower_pot carrots potatoes wooden_button skull anvil trapped_chest light_weighted_pressure_plate heavy_weighted_pressure_plate unpowered_comparator powered_comparator daylight_detector redstone_block quartz_ore hopper quartz_block quartz_stairs activator_rail dropper stained_hardened_clay stained_glass_pane leaves2 log2 acacia_stairs dark_oak_stairs slime barrier iron_trapdoor prismarine sea_lantern hay_block carpet hardened_clay coal_block packed_ice double_plant standing_banner wall_banner daylight_detector_inverted red_sandstone red_sandstone_stairs double_stone_slab_3 stone_slab_3 spruce_fence_gate birch_fence_gate jungle_fence_gate dark_oak_fence_gate acacia_fence_gate spruce_fence birch_fence jungle_fence dark_oak_fence acacia_fence spruce_door birch_door jungle_door acacia_door dark_oak_door end_rod chorus_plant chorus_flower purpur_block purpur_pillar purpur_stairs double_stone_slab_4 stone_slab_4 end_bricks beetroots grass_path end_gateway repeating_command_block chain_command_block frosted_ice magma nether_wart_block red_nether_brick bone_block structure_void observer white_shulker_box orange_shulker_box magenta_shulker_box light_blue_shulker_box yellow_shulker_box lime_shulker_box pink_shulker_box gray_shulker_box silver_shulker_box cyan_shulker_box undyed_shulker_box blue_shulker_box brown_shulker_box green_shulker_box red_shulker_box black_shulker_box white_glazed_terracotta orange_glazed_terracotta magenta_glazed_terracotta light_blue_glazed_terracotta yellow_glazed_terracotta lime_glazed_terracotta pink_glazed_terracotta gray_glazed_terracotta silver_glazed_terracotta cyan_glazed_terracotta purple_glazed_terracotta blue_glazed_terracotta brown_glazed_terracotta green_glazed_terracotta red_glazed_terracotta black_glazed_terracotta concrete concrete_powder - - structure_block').split(' ');
  const BLOCK = new Map(BLOCKS.map((n, i) => [n, i]).filter(([n]) => n !== '-'));

  // ---- Names: Java 1.13 and up on the left, the older name and data value the PS4 has on the right ----
  const FLAT = new Map();
  for (const pair of `bone_meal=dye:15 lapis_lazuli=dye:4 cocoa_beans=dye:3 ink_sac=dye:0 cod=fish salmon=fish:1 tropical_fish=fish:2 pufferfish=fish:3 cooked_cod=cooked_fish cooked_salmon=cooked_fish:1
    charcoal=coal:1 enchanted_golden_apple=golden_apple:1 melon_slice=melon glistering_melon_slice=speckled_melon sugar_cane=reeds nether_brick=netherbrick firework_rocket=fireworks firework_star=firework_charge
    popped_chorus_fruit=chorus_fruit_popped oak_boat=boat oak_door=wooden_door oak_sign=sign spruce_sign=sign_spruce birch_sign=sign_birch jungle_sign=sign_jungle acacia_sign=sign_acacia dark_oak_sign=sign_dark_oak
    scute=turtle_shell_piece turtle_scute=turtle_shell_piece nautilus_shell=nautilus heart_of_the_sea=nautilus_core cod_bucket=fish_bucket pufferfish_bucket=puffer_bucket tropical_fish_bucket=tropical_bucket
    skeleton_skull=skull wither_skeleton_skull=skull:1 zombie_head=skull:2 player_head=skull:3 creeper_head=skull:4 dragon_head=skull:5 shulker_box=undyed_shulker_box
    melon=melon_block carved_pumpkin=carved_pumpkin cobblestone_stairs=cobblestone_stairs stone_stairs=stone_stairs jack_o_lantern=lit_pumpkin spawner=mob_spawner cobweb=web bricks=brick_block note_block=noteblock powered_rail=golden_rail
    stonecutter=stonecutter2 blast_furnace=blastfurnace chipped_anvil=anvil:1 damaged_anvil=anvil:2 barrel=barrel`.split(/\s+/)) {
    const [name, old] = pair.split('='), [n, d] = old.split(':');
    FLAT.set(name, [n, +(d || 0)]);
  }
  ['black', 'red', 'green', 'brown', 'blue', 'purple', 'cyan', 'light_gray', 'gray', 'pink', 'lime', 'yellow', 'light_blue', 'magenta', 'orange', 'white'].forEach((c, i) => FLAT.set(c + '_dye', ['dye', { black: 16, blue: 17, brown: 18, white: 19 }[c] || i]));
  COLORS.forEach((c, i) => { FLAT.set(c + '_bed', ['bed', i]); FLAT.set(c + '_banner', ['banner', 15 - i]); });
  for (const r of '13 cat blocks chirp far mall mellohi stal strad ward 11 wait'.split(' ')) FLAT.set('music_disc_' + r, ['record_' + r, 0]);
  FLAT.set('light_gray_shulker_box', ['silver_shulker_box', 0]);
  // Newer blocks as the PS4 names them, seen in real saves for birch and spruce and the same for the other woods.
  ['oak', 'spruce', 'birch', 'jungle', 'acacia', 'dark_oak'].forEach((w, i) => {
    FLAT.set(w + '_wood', ['wood', i]); FLAT.set(`stripped_${w}_wood`, ['wood', 8 + i]); FLAT.set(`stripped_${w}_log`, ['stripped_log_' + w, 0]);
    if (i) FLAT.set(w + '_pressure_plate', [w + '_pressure_plate', 0]);
  });
  for (const [n, old, d] of [['lantern', 'lantern'], ['bamboo', 'bamboo'], ['end_stone_brick_stairs', 'end_brick_stairs']]) FLAT.set(n, [old, d || 0]);
  // Blocks numbered past 255 as the PS4's own creative menu names them (see itemlist.js), most of them as Java does.
  for (const pair of `seagrass=sea_grass sea_pickle smooth_stone=smoothstone prismarine_stairs prismarine_brick_stairs=prismarine_bricks_stairs dark_prismarine_stairs turtle_egg blue_ice dried_kelp_block scaffolding mossy_cobblestone_stairs andesite_stairs
    diorite_stairs granite_stairs polished_andesite_stairs=smooth_andesite_stairs polished_diorite_stairs=smooth_diorite_stairs polished_granite_stairs=smooth_granite_stairs smooth_quartz_stairs mossy_stone_brick_stairs smooth_sandstone_stairs
    smooth_red_sandstone_stairs red_nether_brick_stairs conduit cartography_table loom lectern smoker campfire composter grindstone fletching_table smithing_table bell
    ${['spruce', 'birch', 'jungle', 'acacia', 'dark_oak'].map(w => `${w}_trapdoor ${w}_button`).join(' ')}`.split(/\s+/)) { const [n, old] = pair.split('='); FLAT.set(n, [old || n, 0]); }
  ['tube', 'brain', 'bubble', 'fire', 'horn'].forEach((k, i) => { for (const [n, old, d] of [['_coral_block', 'coral_block', i], ['_coral', 'coral', i], ['_coral_fan', 'coral_fan', i]]) FLAT.set(k + n, [old, d]); FLAT.set(`dead_${k}_coral_block`, ['coral_block', 8 + i]); FLAT.set(`dead_${k}_coral_fan`, ['coral_fan_dead', i]); });
  ['creeper', 'skull', 'flower', 'mojang', 'field_masoned', 'bordure_indented'].forEach((n, i) => FLAT.set(n + '_banner_pattern', ['banner_pattern', i]));
  // Slabs by family, in the order of their data values. Bedrock and older Java have a stone_slab of their own, so the plain stone one is left out here.
  for (const [old, kinds] of [['stone_slab_2', 'prismarine prismarine_brick dark_prismarine mossy_cobblestone smooth_sandstone red_nether_brick'], ['stone_slab_3', 'red_sandstone smooth_red_sandstone polished_andesite andesite diorite polished_diorite granite polished_granite'],
    ['stone_slab_4', 'purpur mossy_stone_brick smooth_quartz - cut_sandstone cut_red_sandstone end_stone_brick']]) kinds.split(' ').forEach((k, i) => { if (k !== '-') FLAT.set(k + '_slab', [old, i]); });
  // What 1.12 calls the first of a family. It has no others.
  const JAVA_SLAB = { 'stone_slab_3:0': 'stone_slab2', 'stone_slab_4:0': 'purpur_slab' };
  const TARGETS = new Set([...FLAT.values()].map(([n]) => n));
  // The other way. The first name listed for an old one wins, apart from the dyes, where the plain colour does.
  const BACK = new Map([['stone_slab_4:3', 'stone_slab']]);
  for (const [name, [n, d]] of FLAT) if (!['turtle_scute', 'melon', 'carved_pumpkin', 'bone_meal', 'lapis_lazuli', 'cocoa_beans', 'ink_sac'].includes(name) && !BACK.has(n + ':' + d)) BACK.set(n + ':' + d, name);
  const newer = (n, d) => BACK.get(n + ':' + d) || BACK.get(n + ':0');
  // Items the PS4 has that the site's own list of items to pick from leaves out.
  const MORE = { dye: 351, fish: 349, cooked_fish: 350, banner: 425 };
  const known = n => n in MORE || BLOCK.has(n) || TARGETS.has(n) || !PSE.catalog?.items || PSE.catalog.items.includes(n) || PSE.catalog.items.includes('minecraft:' + n);
  const numberOf = n => MORE[n] ?? PSE.gamerules?.ids.get(n) ?? BLOCK.get(n);
  let byNumber = null;
  const nameOf = id => {
    if (id < 256) return BLOCKS[id];
    byNumber ||= new Map([...(PSE.gamerules?.ids || []), ...Object.entries(MORE)].map(([n, i]) => [i, n]));
    return byNumber.get(id);
  };
  const WEARS = /_(sword|pickaxe|axe|shovel|hoe|helmet|chestplate|leggings|boots)$|^(bow|crossbow|shield|shears|fishing_rod|flint_and_steel|elytra|trident|carrot_on_a_stick)$/;

  // ---- Potions ----
  // Before 1.9 a potion was a number: its kind, 32 for strong, 64 for long, 8192 to drink or 16384 to throw.
  const KIND = { regeneration: 1, swiftness: 2, fire_resistance: 3, poison: 4, healing: 5, night_vision: 6, weakness: 8, strength: 9, slowness: 10, leaping: 11, harming: 12, water_breathing: 13, invisibility: 14 };
  const potionNumber = (name, thrown) => {
    const n = bare(name || 'water'), [, more, kind] = /^(?:(strong|long)_)?(.+)$/.exec(n);
    if (KIND[kind]) return KIND[kind] | (more === 'strong' ? 32 : more === 'long' ? 64 : 0) | (thrown ? 16384 : 8192);
    return n === 'awkward' ? 16 : n === 'thick' ? 32 : n === 'mundane' ? 8192 : 0;
  };
  const potionNamed = d => {
    const kind = Object.keys(KIND).find(k => KIND[k] === (d & 15));
    if (kind) return 'minecraft:' + (d & 32 ? 'strong_' : d & 64 ? 'long_' : '') + kind;
    return 'minecraft:' + (d === 16 ? 'awkward' : d === 32 ? 'thick' : d & 8192 ? 'mundane' : 'water');
  };
  const BREWS = 'water mundane long_mundane thick awkward night_vision long_night_vision invisibility long_invisibility leaping long_leaping strong_leaping fire_resistance long_fire_resistance swiftness long_swiftness strong_swiftness slowness long_slowness water_breathing long_water_breathing healing strong_healing harming strong_harming poison long_poison strong_poison regeneration long_regeneration strong_regeneration strength long_strength strong_strength weakness long_weakness wither turtle_master long_turtle_master strong_turtle_master slow_falling long_slow_falling strong_slowness'.split(' ');

  // ---- Enchantments, by the PS4's number ----
  const JAVA_ENCH = { 80: 66, 81: 67, 82: 65, 83: 68 };
  const BEDROCK_ENCH = { 0: 0, 1: 1, 2: 2, 3: 3, 4: 4, 5: 6, 6: 8, 7: 5, 8: 7, 9: 25, 10: 27, 16: 9, 17: 10, 18: 11, 19: 12, 20: 13, 21: 14, 32: 15, 33: 16, 34: 17, 35: 18, 48: 19, 49: 20, 50: 21, 51: 22, 61: 23, 62: 24, 70: 26, 71: 28, 80: 29, 81: 30, 82: 31, 83: 32 };
  const FROM_BEDROCK = new Map(Object.entries(BEDROCK_ENCH).map(([a, b]) => [b, +a]));
  const enchants = (tag, map) => N().List(10, tag.ench.v.filter(e => map(e.v.id.v) !== undefined).map(e => N().C({ id: N().S(map(e.v.id.v)), lvl: N().S(e.v.lvl.v) })));

  // ---- Items ----
  const ATTR = { 0: 'generic.maxHealth', 2: 'generic.knockbackResistance', 3: 'generic.movementSpeed', 4: 'generic.attackDamage', 7: 'generic.attackSpeed', 8: 'generic.armor', 9: 'generic.armorToughness', 10: 'generic.luck' };
  const CONSOLE_ONLY = ['ownerID', 'createdByRestricted', 'createdOnHost'];
  // Name and data value of a PS4 item, whichever way it is written.
  const named = id => ({ 67: 'cobblestone_stairs', 86: 'carved_pumpkin' })[id] || nameOf(id);
  const plainItem = c => {
    const id = c.v.id;
    if (!id) return null;
    const name = id.t === 8 && !/^\d+$/.test(id.v) ? bare(id.v) : named(+id.v);
    return name && name !== 'air' ? { name, damage: c.v.Damage?.v || 0 } : null;
  };
  const JAVA_NAME = { cobblestone_stairs: 'stone_stairs', carved_pumpkin: 'pumpkin', undyed_shulker_box: 'purple_shulker_box', nautilus: 'nautilus_shell', nautilus_core: 'heart_of_the_sea', turtle_shell_piece: 'scute', fish_bucket: 'cod_bucket', puffer_bucket: 'pufferfish_bucket', tropical_bucket: 'tropical_fish_bucket' };
  // The highest item number each version of Java has. 1.12 keeps what it does not know for newer versions to open.
  const LAST = { '1.12': Infinity, '1.11': 452, '1.10': 448, '1.9': 448, '1.8': 431, '1.7': 421 };
  const age = v => +v.split('.')[1];
  const hasItem = (name, version) => {
    if (LAST[version] === Infinity) return true;
    // Every color of shulker box came at once, in 1.11.
    const n = /shulker_box$/.test(name) ? 219 : numberOf(name);
    return n !== undefined && (n < 256 ? PSE.javawrite.HAS[version](n) : n <= LAST[version] || (n >= 2256 && n <= 2267));
  };
  const jsonText = s => JSON.stringify({ text: s });
  // Black, blue, brown and white dye came after the Aquatic update. Before that ink, lapis, cocoa and bone meal were the dyes.
  const OLD_DYE = { 16: 0, 17: 4, 18: 3, 19: 15 };
  // A PS4 item in an old Java world, or null when that version has nothing like it. lost: Map name -> how many.
  function toJava(c, version, lost) {
    const Nn = N(), p = plainItem(c);
    if (!p) return null;
    const v = age(version);
    let { name, damage } = p;
    if (name.startsWith('sign_')) name = 'sign';
    if (name === 'dye') damage = OLD_DYE[damage] ?? damage;
    name = JAVA_NAME[name] || JAVA_SLAB[name + ':' + damage] || name;
    // A block 1.12 never had goes by its newer name, for the newer version that opens the world. A data value on it means which way it was placed.
    const late = (numberOf(p.name) === undefined || /^stone_slab_[34]$/.test(p.name)) && (BACK.get(p.name + ':' + damage) || BACK.get(p.name + ':0'));
    if (late && name === p.name) { name = late; damage = 0; }
    const tag = c.v.tag ? { ...c.v.tag.v } : {};
    if (!hasItem(name, version)) {
      if (/shulker_box$/.test(name)) name = 'chest';
      else if (/^(splash|lingering)_potion$/.test(name)) { damage = v < 9 ? potionNumber(tag.Potion?.v, true) : damage; name = v < 9 ? 'potion' : 'splash_potion'; }
      else if (/^(tipped|spectral)_arrow$/.test(name)) { name = 'arrow'; delete tag.Potion; }
      else if (/_boat$/.test(name)) name = 'boat';
      else { lost?.set(name, (lost.get(name) || 0) + (c.v.Count?.v || 1)); return null; }
    } else if (name === 'potion' && v < 9) damage = potionNumber(tag.Potion?.v, false);
    if (v < 9) delete tag.Potion;
    for (const k of CONSOLE_ONLY) delete tag[k];
    if (tag.ench) {
      const list = enchants(tag, id => JAVA_ENCH[id] ?? id);
      delete tag.ench;
      if (list.v.length) tag[name === 'enchanted_book' ? 'StoredEnchantments' : 'ench'] = list;
    }
    if (tag.AttributeModifiers) tag.AttributeModifiers = Nn.List(10, tag.AttributeModifiers.v.map((a, i) => {
      const attr = a.v.AttributeName?.v || ATTR[a.v.ID?.v];
      return attr && Nn.C({ AttributeName: Nn.Str(attr), Name: Nn.Str(attr), Amount: a.v.Amount || Nn.D(0), Operation: a.v.Operation || Nn.I(0), UUIDMost: Nn.L(1), UUIDLeast: Nn.L((a.v.UUID?.v || 0) * 16 + i + 1), ...(a.v.Slot ? { Slot: a.v.Slot } : {}) });
    }).filter(Boolean));
    if (name === 'written_book' && tag.pages && v >= 8) tag.pages = Nn.List(8, tag.pages.v.map(x => Nn.Str(jsonText(x.v))));
    if (tag.BlockEntityTag) {
      const be = { ...tag.BlockEntityTag.v };
      if (be.Items) be.Items = list(be.Items.v.map(i => toJava(i, version, lost)));
      tag.BlockEntityTag = Nn.C(be);
    }
    const out = { ...(c.v.Slot ? { Slot: c.v.Slot } : {}), id: v < 8 ? Nn.S(numberOf(name)) : Nn.Str('minecraft:' + name), Count: c.v.Count || Nn.B(1), Damage: Nn.S(damage) };
    if (Object.keys(tag).length) out.tag = Nn.C(tag);
    return Nn.C(out);
  }
  const list = items => { const v = items.filter(Boolean); return N().List(v.length ? 10 : 0, v); };

  // A PS4 item in a Bedrock world. Items take their newer names; blocks keep the older name with a data value, which the game upgrades.
  const BEDROCK_NAME = { map: 'empty_map', filled_map: 'filled_map', nether_brick: 'netherbrick', turtle_shell_piece: 'scute', turtle_scute: 'scute', end_stone_brick_stairs: 'end_brick_stairs',
    item_frame: 'frame', oak_door: 'wooden_door', furnace_minecart: 'minecart', firework_charge: 'firework_star', nautilus: 'nautilus_shell', nautilus_core: 'heart_of_the_sea', fish_bucket: 'cod_bucket', puffer_bucket: 'pufferfish_bucket', tropical_bucket: 'tropical_fish_bucket',
    sign_spruce: 'spruce_sign', sign_birch: 'birch_sign', sign_jungle: 'jungle_sign', sign_acacia: 'acacia_sign', sign_dark_oak: 'dark_oak_sign' };
  // Signs, doors and the like have a number as a block and are another thing as an item.
  const blockIs = id => !(id >= 337 && id <= 351);
  function toBedrock(c) {
    const Nn = N(), p = plainItem(c);
    if (!p) return null;
    let block = null;
    const src = c.v.tag?.v || {}, tag = {}, box = /shulker_box$/.test(p.name), num = { stone_stairs: 323, cobblestone_stairs: 67, pumpkin: 257 }[p.name] ?? numberOf(p.name);
    let { name, damage } = p;
    if (box) { const i = COLORS.indexOf(name.replace('_shulker_box', '').replace('silver', 'light_gray')); name = i < 0 ? 'undyed_shulker_box' : COLORS[i] + '_shulker_box'; damage = 0; }
    else if (name === 'dye') damage = { 17: 18, 18: 17 }[damage] ?? damage;
    else if (WEARS.test(name)) { if (damage) tag.Damage = Nn.I(damage); damage = 0; }
    else if (/potion$/.test(name)) damage = Math.max(0, BREWS.indexOf(bare(src.Potion?.v || 'water')));
    else if (name === 'tipped_arrow') { name = 'arrow'; damage = Math.max(0, BREWS.indexOf(bare(src.Potion?.v || 'water'))) + 1; }
    else if (name === 'spectral_arrow') name = 'arrow';
    else if (name === 'bed' || name === 'banner' || name === 'skull') { /* the colour is the data value there too */ }
    else if (name === 'spawn_egg' && src.EntityTag?.v.id) { const mob = bare(src.EntityTag.v.id.v).toLowerCase(); name = (PSE.mobs?.rockName({ fish: 'cod', tropicalfish: 'tropical_fish' }[mob] || mob) || mob).replace(/^tropicalfish$/, 'tropical_fish').replace(/^evocation_illager$/, 'evoker').replace(/_v2$/, '') + '_spawn_egg'; }
    else if (num === undefined || num > 255) { const flat = BACK.get(name + ':' + damage) || (num === undefined && BACK.get(name + ':0')); let b = null;
      try { b = p.name === 'wood' ? [313, p.damage] : flat && PSE.javablocks.lookup(flat, {}); } catch { /* not a block */ }
      const as = b?.[0] > 255 && !b[3] && blockIs(b[0]) && PSE.bedrockwrite.nameOf(b[0], b[1]);
      if (as) { [name, damage] = as; block = [b[0], b[1]]; } else { if (flat) { name = flat; damage = 0; } name = BEDROCK_NAME[name] || name; } }
    else {
      // A value that only says which way a placed block looks stays as it is on the item.
      // An anvil's wear sits above the way it looks.
      if (num === 145) damage *= 4;
      const W = PSE.bedrockwrite, d = damage, b = W.nameOf(num, d), p0 = W.plainName(num, d), kinds = num === 43 || num === 44 || num === 168;
      if (b) [name, damage] = !p0 || b[0] !== p0[0] || kinds ? [b[0], /glazed/.test(b[0]) ? 0 : b[1]] : p0;
      if (b) block = [num, d];
    }
    // The data value of a drawn map is its number, which has a place of its own there.
    if (p.name === 'filled_map') { tag.map_uuid = Nn.L(p.damage); tag.map_name_index = Nn.I(p.damage); damage = 0; }
    if (src.ench) { const l = enchants(src, id => BEDROCK_ENCH[id]); if (l.v.length) tag.ench = l; }
    const d = src.display?.v;
    if (d) tag.display = Nn.C({ ...(d.Name ? { Name: d.Name } : {}), ...(d.Lore ? { Lore: d.Lore } : {}) });
    if (d?.color) tag.customColor = Nn.I(d.color.v | 0xff000000);
    for (const k of ['RepairCost', 'Unbreakable', 'title', 'author', 'generation']) if (src[k]) tag[k] = src[k];
    if (src.pages) tag.pages = Nn.List(10, src.pages.v.map(x => Nn.C({ photoname: Nn.Str(''), text: Nn.Str(PSE.javachunk ? PSE.javachunk.plainText(x.v) : x.v) })));
    if (name === 'banner' && src.BlockEntityTag?.v.Patterns?.v.length) tag.Patterns = src.BlockEntityTag.v.Patterns;
    const rocket = src.Fireworks?.v, star = src.Explosion;
    if (rocket) tag.Fireworks = Nn.C({ Flight: rocket.Flight || Nn.B(1), Explosions: list((rocket.Explosions?.v || []).map(burstTo)) });
    if (star) { tag.FireworksItem = burstTo(star); damage = tag.FireworksItem.v.FireworkColor.v[0] ?? 0; tag.customColor = Nn.I(DYES[damage] | 0xff000000); }
    if (src.BlockEntityTag?.v.Items) tag.Items = list(src.BlockEntityTag.v.Items.v.map(toBedrock));
    // Where the kind has states of its own the item goes with its block, as the game writes it, and without a data value.
    const states = block && PSE.bedrockworld?.statesOf(name, block[0], PSE.javachunk.kindOf(...block));
    if (states) damage = 0;
    const out = { ...(c.v.Slot ? { Slot: c.v.Slot } : {}), Name: Nn.Str('minecraft:' + name), Count: c.v.Count || Nn.B(1), Damage: Nn.S(damage), WasPickedUp: Nn.B(0), ...(states ? { Block: Nn.C({ name: Nn.Str('minecraft:' + name), states: Nn.C(Object.fromEntries(Object.entries(states).map(([k, v]) => [k, typeof v === 'string' ? Nn.Str(v) : /_bit$/.test(k) ? Nn.B(v) : Nn.I(v)]))), version: Nn.I(0x010c0001) }) } : {}) };
    if (Object.keys(tag).length) out.tag = Nn.C(tag);
    return Nn.C(out);
  }
  // Bedrock's older item names, and the numbers it kept its spawn eggs under.
  const OLD_ROCK = Object.fromEntries(`appleenchanted=golden_apple:1 enchanted_golden_apple=golden_apple:1 muttoncooked=cooked_mutton muttonraw=mutton clownfish=fish:2 tropical_fish=fish:2 carrotonastick=carrot_on_a_stick fireball=fire_charge
    netherstar=nether_star totem=totem_of_undying horsearmoriron=iron_horse_armor horsearmorgold=golden_horse_armor horsearmordiamond=diamond_horse_armor horsearmorleather=leather_horse_armor
    fireworks=fireworks firework_rocket=fireworks fireworkscharge=firework_charge firework_star=firework_charge darkoak_sign=sign_dark_oak`.split(/\s+/).map(p => { const [a, b] = p.split('='), [n, d] = b.split(':'); return [a, [n, +(d || 0)]]; }));
  const EGGS = { 10: 'chicken', 11: 'cow', 12: 'pig', 13: 'sheep', 14: 'wolf', 15: 'villager', 16: 'mooshroom', 17: 'squid', 18: 'rabbit', 19: 'bat', 20: 'iron_golem', 21: 'snow_golem', 22: 'ocelot', 23: 'horse', 24: 'donkey', 25: 'mule', 26: 'skeleton_horse', 27: 'zombie_horse', 28: 'polar_bear', 29: 'llama',
    30: 'parrot', 31: 'dolphin', 32: 'zombie', 33: 'creeper', 34: 'skeleton', 35: 'spider', 36: 'zombie_pigman', 37: 'slime', 38: 'enderman', 39: 'silverfish', 40: 'cave_spider', 41: 'ghast', 42: 'magma_cube', 43: 'blaze', 44: 'zombie_villager', 45: 'witch', 46: 'stray', 47: 'husk', 48: 'wither_skeleton', 49: 'guardian',
    50: 'elder_guardian', 54: 'shulker', 55: 'endermite', 57: 'vindicator', 58: 'phantom', 59: 'ravager', 74: 'turtle', 75: 'cat', 104: 'evoker', 105: 'vex', 108: 'pufferfish', 109: 'salmon', 110: 'drowned', 111: 'tropical_fish', 112: 'cod', 113: 'panda', 114: 'pillager', 115: 'villager', 116: 'zombie_villager' };
  const ROCK_MOB = { tropicalfish: 'tropical_fish', villager_v2: 'villager', zombie_villager_v2: 'zombie_villager', evocation_illager: 'evoker' };
  const mobOf = n => { const b = bare(n).replace(/<.*$/, ''), m = ROCK_MOB[b] || b; return (PSE.mobs && PSE.mobs.named(m)) || m; };
  const BUCKETS = { 1: 'milk_bucket', 2: 'fish_bucket', 3: 'salmon_bucket', 4: 'tropical_bucket', 5: 'puffer_bucket', 8: 'water_bucket', 10: 'lava_bucket' }, WOODS = ['', 'spruce_', 'birch_', 'jungle_', 'acacia_', 'dark_oak_'];
  // What a block is as an item: Bedrock tells the kind beside the item, in the block it would become. [name, data value], or null.
  function blockItem(b) {
    const e = PSE.bedrockworld.entry(b), n = bare(e.Name), kinds = PSE.javachunk.kindOf;
    if (e.Legacy) { const [id, d] = e.Legacy, name = id === 118 || id === 144 ? null : named(id); return name && name !== '-' ? [name, kinds(id, d)] : null; }
    if (n === 'air') return null;
    // Java's own name for these is another block in the older versions.
    if (FLAT.has(n) && n !== 'melon') return FLAT.get(n);
    let to = null;
    try { to = PSE.javablocks.lookup(n, e.Properties || {}); } catch { /* not a block here */ }
    if (to?.[0] && to[0] < 256 && !to[3]) return BLOCKS[to[0]] && BLOCKS[to[0]] !== '-' ? [named(to[0]), kinds(to[0], to[1])] : null;
    return numberOf(n) !== undefined ? [n, 0] : null;
  }
  // Fireworks. Bedrock has the dyes by number, the others their colors.
  const DYES = [1973019, 11743532, 3887386, 5320730, 2437522, 8073150, 2651799, 11250603, 4408131, 14188952, 4312372, 14602026, 6719955, 12801229, 15435844, 15790320];
  const dyeOf = c => { let best = 0, least = Infinity; DYES.forEach((x, i) => { const far = [16, 8, 0].reduce((s, k) => s + ((x >> k & 255) - (c >> k & 255)) ** 2, 0); if (far < least) { least = far; best = i; } }); return best; };
  const burstFrom = e => ({ Type: e.FireworkType || 0, Trail: e.FireworkTrail || 0, Flicker: e.FireworkFlicker || 0, Colors: [...(e.FireworkColor || [])].map(c => DYES[c & 15]), FadeColors: [...(e.FireworkFade || [])].map(c => DYES[c & 15]) });
  const burstTo = e => { const list = v => ({ t: 7, v: Uint8Array.from([...(v?.v || [])].map(dyeOf)) }), n = k => N().B(e.v[k]?.v || 0); return N().C({ FireworkType: n('Type'), FireworkTrail: n('Trail'), FireworkFlicker: n('Flicker'), FireworkColor: list(e.v.Colors), FireworkFade: list(e.v.FadeColors) }); };
  // Lists of loot, whose names Bedrock runs together here and there.
  const ROCK_LOOT = { buried_treasure: 'buriedtreasure', shipwreck_map: 'shipwreck', shipwreck_supply: 'shipwrecksupply', shipwreck_treasure: 'shipwrecktreasure', jungle_temple_dispenser: 'dispenser_trap' };
  const lootFrom = t => { const m = /^loot_tables\/chests\/(.+)\.json$/.exec(t || ''); return m ? 'minecraft:chests/' + (Object.keys(ROCK_LOOT).find(k => ROCK_LOOT[k] === m[1]) || m[1]) : undefined; };
  const lootTo = t => { const n = bare(t).replace(/^chests\//, ''); return `loot_tables/chests/${ROCK_LOOT[n] || n}.json`; };
  // A Bedrock item, read into plain values, as an item of Java 1.12 that PSE.javachunk.item takes.
  const STAIRS = { stone_stairs: 'cobblestone_stairs', normal_stone_stairs: 'stone_stairs' };
  function fromBedrock(j) {
    if (!j?.Name) return null;
    let name = bare(j.Name), damage = j.Damage || 0;
    const t = j.tag || {}, tag = {};
    const legacy = PSE.bedrockworld.legacyId(name), old = OLD_ROCK[name];
    // An egg of a mob this edition lacks keeps its own name, so it is told as left out.
    const egg = mob => { damage = 0; if (PSE.mobs && !PSE.mobs.named(mob)) name = mob + '_spawn_egg'; else { name = 'spawn_egg'; tag.EntityTag = { id: 'minecraft:' + mob }; } };
    let kind = null;
    try { if (j.Block?.name && !/^(banner|bed|skull|.*_(head|skull|banner|bed))$/.test(name)) kind = blockItem(j.Block); } catch { /* it goes by its name */ }
    if (kind) [name, damage] = kind;
    else if (old) [name, damage] = old;
    else if (name === 'bucket' && BUCKETS[damage]) { name = BUCKETS[damage]; damage = 0; }
    else if (name === 'boat' && WOODS[damage]) { name = WOODS[damage] + 'boat'; damage = 0; }
    else if (name === 'dye' && damage > 15) damage = { 16: 16, 17: 18, 18: 17, 19: 19 }[damage] ?? 0;
    else if (STAIRS[name]) name = STAIRS[name];
    else if (name === 'spawn_egg') { const mob = t.ItemIdentifier || t.identifier || EGGS[damage & 255]; if (!mob) return null; egg(mobOf(mob)); }
    else if (/potion$/.test(name)) { tag.Potion = 'minecraft:' + (BREWS[damage] || 'water'); damage = 0; }
    else if (name === 'arrow' && damage) { name = 'tipped_arrow'; tag.Potion = 'minecraft:' + (BREWS[damage - 1] || 'water'); damage = 0; }
    // Its number was put in the data value when the world was read. Up to 1.16 a drawn map was called just "map".
    else if (name === 'filled_map' || name === 'map') { if (damage < 0) return null; name = 'filled_map'; }
    else if (name === 'empty_map' || name === 'emptymap') { name = 'map'; damage = 0; }
    else if (name === 'netherbrick' || name === 'banner' || name === 'bed') { /* the same on both */ }
    else if (/_spawn_egg$/.test(name)) egg(mobOf(name.replace(/_spawn_egg$/, '')));
    else if (FLAT.has(name) && !(legacy !== undefined && damage)) [name, damage] = FLAT.get(name);
    if (/^frame$|^glow_frame$/.test(name)) name = 'item_frame';
    // Slabs and prismarine count their kinds in another order.
    if (!kind && /^(stone_slab[234]?|prismarine)$/.test(name) && !t.Damage) { const w = PSE.bedrockworld.oldWord(name, damage); if (w && (w >> 4 < 256 || w >> 4 === 312)) { name = w >> 4 === 312 ? 'stone_slab_2' : BLOCKS[w >> 4]; damage = w & 15; } }
    const other = !kind && damage && !WEARS.test(name) && PSE.bedrockworld.variantId(name, damage);
    if (other && other < 256) { name = BLOCKS[other]; damage = 0; }
    if (t.Damage) damage = t.Damage;
    if (t.ench) tag.ench = t.ench.filter(e => FROM_BEDROCK.has(e.id)).map(e => ({ id: FROM_BEDROCK.get(e.id), lvl: e.lvl, console: true }));
    const dyed = t.customColor !== undefined && name !== 'firework_charge';
    if (name === 'skull' && damage > 5) damage = 2;
    if (name === 'firework_charge') damage = 0;
    if (name === 'banner_pattern' && damage > 5) return null;
    if (t.display || dyed) tag.display = { ...(t.display || {}), ...(dyed ? { color: t.customColor & 0xffffff } : {}) };
    for (const k of ['RepairCost', 'Unbreakable', 'title', 'author', 'generation']) if (t[k] !== undefined) tag[k] = t[k];
    if (t.pages) tag.pages = t.pages.map(x => (typeof x === 'string' ? x : x.text || ''));
    if (t.Items) tag.BlockEntityTag = { Items: t.Items.map(fromBedrock).filter(Boolean) };
    if (name === 'banner' && t.Patterns?.length) tag.BlockEntityTag = { Patterns: t.Patterns };
    if (t.Fireworks) tag.Fireworks = { Flight: t.Fireworks.Flight, Explosions: (t.Fireworks.Explosions || []).map(burstFrom) };
    if (t.FireworksItem) tag.Explosion = burstFrom(t.FireworksItem);
    return { Slot: j.Slot, id: 'minecraft:' + name, Count: j.Count ?? 1, Damage: damage, legacy, rock: true, tag };
  }

  // ---- Blocks that hold something ----
  const SHULKER = id => id === 260 || (id >= 219 && id <= 234);
  const FURNACES = { 352: 61, 353: 62, 355: 61, 356: 62 };
  // What a chest, barrel, furnace or sign is in a version that lacks it, so what is in it has somewhere to be: [id, data], or null.
  // Plain and trapped chests take turns, because two of the same side by side would join into one.
  function standIn(id, data, x, y, z) {
    if (SHULKER(id) || id === 362) return [(x + y + z) & 1 ? 146 : 54, 2];
    if (FURNACES[id]) return [FURNACES[id], data];
    if (id >= 337 && id <= 341) return [63, data];
    if (id >= 342 && id <= 346) return [68, data];
    return null;
  }
  // The names before 1.11, and since which version each is there.
  const OLD = { chest: 'Chest', ender_chest: 'EnderChest', furnace: 'Furnace', dispenser: 'Trap', dropper: 'Dropper', hopper: 'Hopper', brewing_stand: 'Cauldron', sign: 'Sign', skull: 'Skull', banner: 'Banner', beacon: 'Beacon', noteblock: 'Music',
    daylight_detector: 'DLDetector', flower_pot: 'FlowerPot', jukebox: 'RecordPlayer', end_portal: 'Airportal', enchanting_table: 'EnchantTable', command_block: 'Control', comparator: 'Comparator', mob_spawner: 'MobSpawner', end_gateway: 'EndGateway', shulker_box: 'Chest', bed: '' };
  const SINCE = { banner: 8, end_gateway: 9, bed: 12 };
  const TILE = { barrel: 'chest', trapped_chest: 'chest', ender_Chest: 'ender_chest', blastfurnace: 'furnace', blast_furnace: 'furnace', smoker: 'furnace' };
  const tileName = t => { const n = bare(t.v.id?.v || ''); return TILE[n] || n; };
  const blockAt = (blocks, t) => blocks[t.v.y.v * 256 + (t.v.z.v & 15) * 16 + (t.v.x.v & 15)] >> 4;
  // The block entities of a decoded PS4 chunk.
  function tiles(c) {
    if (!c.nbt?.length) return [];
    try { return (N().read(c.nbt).tag.v.TileEntities?.v || []).filter(t => t.v.x && t.v.z && t.v.y?.v >= 0 && t.v.y.v < 256); } catch { return []; }
  }
  const NOT_JAVA = ['CSnamedByRestricted', 'CScreatedOnHost', 'CSownerUUID', 'CreatedByRestrictedPlayer', 'CreatedByHost', 'Censored', 'Verified', 'uuid', 'bonus', 'chestVersion', 'ExtraType'];
  // A PS4 block entity in an old Java world, or null.
  function javaTile(t, version, blocks, lost) {
    const Nn = N(), v = age(version), name = tileName(t);
    if (!(name in OLD) || v < (SINCE[name] || 0)) return null;
    const o = { ...t.v }, box = name === 'shulker_box' && v >= 11 && PSE.javawrite.HAS[version](blockAt(blocks, t) === 260 ? 229 : blockAt(blocks, t));
    for (const k of NOT_JAVA) delete o[k];
    o.id = Nn.Str(v >= 11 ? 'minecraft:' + (name === 'shulker_box' && !box ? 'chest' : name) : OLD[name]);
    if (o.Items) o.Items = list(o.Items.v.map(i => toJava(i, version, lost)));
    if (o.RecordItem) { const r = toJava(o.RecordItem, version, lost); if (r) o.RecordItem = r; else delete o.RecordItem; }
    if (name === 'mob_spawner' && v < 11) {
      const name = t.v.SpawnData?.v.id?.v || t.v.EntityId?.v || '', mob = PSE.mobs.oldName(name, v), kind = PSE.mobs.oldKind(name, v);
      if (!mob) { if (name) lost?.set('mob_spawner', (lost.get('mob_spawner') || 0) + 1); return null; }
      // Up to 1.8 the mob has a field of its own. After that it is said in what is spawned.
      if (v < 9) { delete o.SpawnData; if (kind) o.SpawnData = Nn.C(kind); o.EntityId = Nn.Str(mob); } else { delete o.EntityId; o.SpawnData = Nn.C({ ...t.v.SpawnData?.v, ...kind, id: Nn.Str(mob) }); }
      delete o.SpawnPotentials;
    }
    if (name === 'sign' && v >= 8) for (let i = 1; i <= 4; i++) o['Text' + i] = Nn.Str(jsonText(t.v['Text' + i]?.v || ''));
    if (name === 'flower_pot' && v >= 8 && o.Item?.t === 3) o.Item = Nn.Str(o.Item.v ? 'minecraft:' + (nameOf(o.Item.v) || 'air') : '');
    return Nn.C(o);
  }
  const BEDROCK_TILE = { chest: 'Chest', barrel: 'Barrel', trapped_chest: 'Chest', ender_Chest: 'EnderChest', ender_chest: 'EnderChest', furnace: 'Furnace', blastfurnace: 'BlastFurnace', blast_furnace: 'BlastFurnace', smoker: 'Smoker', dispenser: 'Dispenser', dropper: 'Dropper', hopper: 'Hopper',
    brewing_stand: 'BrewingStand', shulker_box: 'ShulkerBox', sign: 'Sign', skull: 'Skull', banner: 'Banner', beacon: 'Beacon', bed: 'Bed', noteblock: 'Music', daylight_detector: 'DaylightDetector', flower_pot: 'FlowerPot', jukebox: 'Jukebox', enchanting_table: 'EnchantTable', end_portal: 'EndPortal', mob_spawner: 'MobSpawner', end_gateway: 'EndGateway' };
  const SPAWNS = ['Delay', 'MinSpawnDelay', 'MaxSpawnDelay', 'SpawnCount', 'MaxNearbyEntities', 'RequiredPlayerRange', 'SpawnRange'];
  // A brewing stand counts its slots from the bottles in Java and from the ingredient in Bedrock.
  const BREW = [1, 2, 3, 0, 4], UNBREW = [3, 0, 1, 2, 4];
  // The block entities of a decoded PS4 chunk as Bedrock keeps them. blockOf(x, y, z) gives a block in this chunk or the ones beside it, as id * 16 + data.
  function bedrockTiles(c, blockOf) {
    const Nn = N(), out = [];
    for (const t of tiles(c)) {
      const name = bare(t.v.id?.v || ''), x = t.v.x.v, y = t.v.y.v, z = t.v.z.v, word = blockOf(x, y, z), id = word >> 4;
      if (!BEDROCK_TILE[name]) continue;
      const kind = id === 352 || id === 353 ? 'BlastFurnace' : id === 355 || id === 356 ? 'Smoker' : id === 362 ? 'Barrel' : BEDROCK_TILE[name];
      const o = { id: Nn.Str(kind), x: Nn.I(x), y: Nn.I(y), z: Nn.I(z), isMovable: Nn.B(1) };
      if (t.v.CustomName?.v) o.CustomName = t.v.CustomName;
      if (t.v.Items) o.Items = list(t.v.Items.v.map(toBedrock).map(i => { if (i && name === 'brewing_stand') i.v.Slot = Nn.B(BREW[i.v.Slot.v] ?? i.v.Slot.v); return i; }));
      if (t.v.LootTable?.v) o.LootTable = Nn.Str(lootTo(t.v.LootTable.v));
      if (name === 'mob_spawner') {
        // One that makes items holds a mob set up for it, which Bedrock's cannot, so nothing comes out of it there.
        const own = t.v.SpawnData?.v || {}, made = own.NoAI?.v, mob = !made && PSE.mobs?.rockName(own.id?.v || t.v.EntityId?.v);
        o.EntityIdentifier = Nn.Str(mob && t.v.RequiredPlayerRange?.v !== 0 ? 'minecraft:' + mob : '');
        for (const k of SPAWNS) if (t.v[k]) o[k] = Nn.S(t.v[k].v);
      }
      if (name === 'end_gateway') { const to = t.v.ExitPortal?.v; o.Age = Nn.I(Number(t.v.Age?.v || 0) | 0); o.ExitPortal = Nn.List(3, [to?.X?.v || 0, to?.Y?.v || 0, to?.Z?.v || 0].map(Nn.I)); }
      if (name === 'sign') o.Text = Nn.Str([1, 2, 3, 4].map(i => t.v['Text' + i]?.v || '').join('\n').replace(/\n+$/, ''));
      if (name === 'shulker_box') o.facing = Nn.B(word & 7);
      if (name === 'skull') { o.SkullType = Nn.B(t.v.SkullType?.v || 0); o.Rotation = Nn.F((t.v.Rot?.v || 0) * 22.5); }
      if (name === 'banner') { o.Base = Nn.I(t.v.Base?.v || 0); o.Type = Nn.I(0); if (t.v.Patterns?.v.length) o.Patterns = t.v.Patterns; }
      if (name === 'bed') o.color = Nn.B(t.v.color?.v || 0);
      if (name === 'noteblock') o.note = Nn.B(t.v.note?.v || 0);
      if (name === 'beacon') { o.primary = Nn.I(Math.max(0, t.v.Primary?.v || 0)); o.secondary = Nn.I(Math.max(0, t.v.Secondary?.v || 0)); }
      if (name === 'jukebox' && t.v.RecordItem) { const r = toBedrock(t.v.RecordItem); if (r) o.RecordItem = r; }
      if (name === 'flower_pot' && t.v.Item?.v) { const b = PSE.bedrockwrite.nameOf(t.v.Item.v, t.v.Data?.v || 0); if (b) o.PlantBlock = Nn.C({ name: Nn.Str('minecraft:' + b[0]), val: Nn.S(b[1]) }); }
      // Bedrock joins two chests by what each one says of the other. The chest's back decides the way they sit side by side.
      if (id === 54 || id === 146) {
        const sides = (word & 15) < 4 ? [[1, 0], [-1, 0]] : [[0, 1], [0, -1]], mate = sides.find(([dx, dz]) => blockOf(x + dx, y, z + dz) === word);
        if (mate) { o.pairx = Nn.I(x + mate[0]); o.pairz = Nn.I(z + mate[1]); o.pairlead = Nn.B(mate[0] + mate[1] > 0 ? 1 : 0); }
      }
      out.push(Nn.C(o));
    }
    return out;
  }
  const JAVA_TILE = Object.fromEntries(Object.entries(BEDROCK_TILE).map(([a, b]) => [b, a.toLowerCase()]));
  JAVA_TILE.Chest = 'chest'; JAVA_TILE.HangingSign = 'sign';
  // A Bedrock block entity, read into plain values, as the Java one PSE.javachunk.tile takes.
  function fromBedrockTile(t) {
    const id = JAVA_TILE[t.id];
    if (!id) return null;
    const o = { id: 'minecraft:' + id, x: t.x, y: t.y, z: t.z };
    if (t.CustomName) o.CustomName = t.CustomName;
    if (t.Items) o.Items = t.Items.map(fromBedrock).filter(Boolean).map(i => (id === 'brewing_stand' ? { ...i, Slot: UNBREW[i.Slot] ?? i.Slot } : i));
    if (t.LootTable) { const l = lootFrom(t.LootTable); if (l) o.LootTable = l; }
    if (id === 'mob_spawner') {
      // The oldest worlds have a number, with flags above the first eight bits.
      const mob = bare(t.EntityIdentifier ?? EGGS[(t.EntityId || 0) & 255] ?? '');
      if (mob) o.SpawnData = { id: 'minecraft:' + mobOf(mob) };
      for (const k of SPAWNS) if (t[k] !== undefined) o[k] = t[k];
    }
    if (id === 'end_gateway') { o.Age = Math.max(0, t.Age || 0); if (t.ExitPortal?.length === 3) o.ExitPortal = { X: t.ExitPortal[0], Y: t.ExitPortal[1], Z: t.ExitPortal[2] }; }
    if (id === 'sign') { const lines = String(t.FrontText?.Text ?? t.Text ?? '').split('\n'); for (let i = 0; i < 4; i++) o['Text' + (i + 1)] = lines[i] ?? t['Text' + (i + 1)] ?? ''; }
    if (id === 'skull') { o.SkullType = t.SkullType > 5 ? 2 : t.SkullType; o.Rot = t.Rotation !== undefined ? Math.round(t.Rotation / 22.5) & 15 : t.Rot; }
    if (id === 'banner') { o.Base = t.Base; o.Patterns = t.Patterns; }
    if (id === 'bed') o.color = t.color;
    if (id === 'noteblock') o.note = t.note;
    if (id === 'beacon') { o.Primary = t.primary || -1; o.Secondary = t.secondary || -1; }
    if (id === 'jukebox' && t.RecordItem) o.RecordItem = fromBedrock(t.RecordItem);
    if (id === 'flower_pot' && t.PlantBlock?.name) {
      const e = PSE.bedrockworld.entry(t.PlantBlock), b = e.Legacy || PSE.javablocks.lookup(bare(e.Name), {});
      if (b?.[0]) { o.Item = b[0]; o.Data = b[1]; }
    }
    return o;
  }
  PSE.items = { OLD_DYE, newer, FLAT, BLOCKS, known, numberOf, nameOf, potionNamed, toJava, toBedrock, fromBedrock, tiles, standIn, javaTile, bedrockTiles, fromBedrockTile };
})();
