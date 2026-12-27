// One Java chunk (any version) turned into the arrays a PS4 chunk is made from.
(() => {
  const PSE = (globalThis.PSE ||= {});
  const N = () => PSE.nbt;
  const AIR = 0;

  // ---- Biomes: the old numbers, and what newer biomes are drawn as ----
  const BIOME = {
    ocean: 0, plains: 1, desert: 2, windswept_hills: 3, extreme_hills: 3, forest: 4, taiga: 5, swamp: 6, swampland: 6, river: 7, nether_wastes: 8, the_end: 9, frozen_ocean: 10, frozen_river: 11,
    snowy_plains: 12, ice_plains: 12, snowy_mountains: 13, ice_mountains: 13, mushroom_fields: 14, mushroom_island: 14, beach: 16, desert_hills: 17, wooded_hills: 18, taiga_hills: 19,
    jungle: 21, jungle_hills: 22, sparse_jungle: 23, jungle_edge: 23, deep_ocean: 24, stony_shore: 25, snowy_beach: 26, birch_forest: 27, birch_forest_hills: 28, dark_forest: 29, roofed_forest: 29,
    snowy_taiga: 30, cold_taiga: 30, snowy_taiga_hills: 31, old_growth_pine_taiga: 32, mega_taiga: 32, giant_tree_taiga_hills: 33, windswept_forest: 34, savanna: 35, savanna_plateau: 36,
    badlands: 37, mesa: 37, wooded_badlands: 38, badlands_plateau: 39, small_end_islands: 9, end_midlands: 9, end_highlands: 9, end_barrens: 9, warm_ocean: 44, lukewarm_ocean: 45, cold_ocean: 46,
    deep_lukewarm_ocean: 48, deep_cold_ocean: 49, deep_frozen_ocean: 50, the_void: 127, sunflower_plains: 129, desert_lakes: 130, windswept_gravelly_hills: 131, flower_forest: 132,
    taiga_mountains: 133, swamp_hills: 134, ice_spikes: 140, modified_jungle: 149, modified_jungle_edge: 151, old_growth_birch_forest: 155, tall_birch_hills: 156, dark_forest_hills: 157,
    snowy_taiga_mountains: 158, old_growth_spruce_taiga: 160, giant_spruce_taiga_hills: 161, windswept_savanna: 163, shattered_savanna_plateau: 164, eroded_badlands: 165,
    modified_wooded_badlands_plateau: 166, modified_badlands_plateau: 167, bamboo_jungle: 168, bamboo_jungle_hills: 169,
    soul_sand_valley: 8, crimson_forest: 8, warped_forest: 8, basalt_deltas: 8, mangrove_swamp: 6, meadow: 1, grove: 30, snowy_slopes: 13, frozen_peaks: 13, jagged_peaks: 13, stony_peaks: 3,
    cherry_grove: 1, lush_caves: 1, dripstone_caves: 1, deep_dark: 1, pale_garden: 29,
  };
  // usual: what a biome that says nothing is, which depends on the dimension.
  const biomeNamed = (n, usual = 1) => BIOME[String(n).replace(/^minecraft:/, '')] ?? usual;
  const biomeNumber = (n, usual = 1) => (n < 0 ? usual : n >= 170 && n <= 173 ? 8 : n >= 40 && n <= 43 ? 9 : n >= 174 ? usual : n);

  // ---- Palettes packed into long arrays ----
  // The old packing lets a value run across two longs; from 1.16 on a long holds whole values only. The length tells which.
  function reader(words, bits, count) {
    const mask = (1 << bits) - 1, per = Math.floor(64 / bits);
    const spanning = words.length / 2 === Math.ceil(count * bits / 64) && words.length / 2 !== Math.ceil(count / per);
    return i => {
      const p = spanning ? i * bits : ((i / per) | 0) * 64 + (i % per) * bits, a = p >>> 5, o = p & 31;
      let v = words[a] >>> o;
      if (o + bits > 32) v |= words[a + 1] << (32 - o);
      return v & mask;
    };
  }
  const bitsFor = (n, least) => Math.max(least, Math.ceil(Math.log2(Math.max(2, n))));

  // ---- Items and block entities ----
  const ENCH = { protection: 0, fire_protection: 1, feather_falling: 2, blast_protection: 3, projectile_protection: 4, respiration: 5, aqua_affinity: 6, thorns: 7, depth_strider: 8,
    frost_walker: 9, binding_curse: 10, sharpness: 16, smite: 17, bane_of_arthropods: 18, knockback: 19, fire_aspect: 20, looting: 21, sweeping: 22, sweeping_edge: 22, efficiency: 32,
    silk_touch: 33, unbreaking: 34, fortune: 35, power: 48, punch: 49, flame: 50, infinity: 51, luck_of_the_sea: 61, lure: 62, loyalty: 82, impaling: 80, riptide: 81, channeling: 83,
    mending: 70, vanishing_curse: 71 };
  const VARIANTS = new Set([1, 3, 5, 6, 12, 17, 18, 19, 24, 31, 35, 38, 43, 95, 97, 98, 125, 139, 155, 159, 160, 161, 162, 168, 171, 175, 179, 181, 204, 251, 252, 259, 263, 311, 313]);
  const SLABS = new Set([44, 126, 182, 205, 312]);
  // The data value a block keeps as an item: its kind, without the way it was put down.
  const kindOf = (id, d) => (id > 262 && id < 266 ? d & 7 : SLABS.has(id) ? d & 7 : [17, 18, 161, 162].includes(id) ? d & 3 : [6, 175].includes(id) ? d & 7 : id === 145 ? d >> 2 : VARIANTS.has(id) ? d : 0);
  // The words in a text that is code. Only the outside is read as code: words in it that look like code are words.
  const wordsIn = v => (v == null ? '' : Array.isArray(v) ? v.map(wordsIn).join('') : typeof v === 'object' ? (v.text ?? v.translate ?? '') + (v.extra ? wordsIn(v.extra) : '') : String(v));
  const plainText = v => {
    if (typeof v !== 'string') return wordsIn(v);
    if (/^\s*[{["]/.test(v)) { try { return wordsIn(JSON.parse(v)); } catch { /* plain words */ } }
    return v;
  };
  // The first n letters, without half an emoji at the end.
  const cutOff = (s, n) => s.slice(0, n).replace(/[\ud800-\udbff]$/, '');
  const num = v => (typeof v === 'bigint' ? Number(v) : +v || 0);
  // Since 1.20.5 what an item carries is in components. This gives them back as the tag they were before.
  function tagOf(j) {
    const c = j.components;
    if (!c) return j.tag || {};
    const get = k => c['minecraft:' + k], t = {}, levels = v => Object.entries(v?.levels || v || {}).filter(([, l]) => typeof l === 'number').map(([id, lvl]) => ({ id, lvl }));
    const ench = [...levels(get('enchantments')), ...levels(get('stored_enchantments'))];
    if (ench.length) t.Enchantments = ench;
    const name = get('custom_name'), lore = get('lore'), color = get('dyed_color');
    if (name !== undefined || lore || color !== undefined) t.display = { ...(name !== undefined ? { Name: name } : {}), ...(lore ? { Lore: lore } : {}), ...(color !== undefined ? { color: color?.rgb ?? color } : {}) };
    if (get('damage') !== undefined) t.Damage = get('damage');
    if (get('repair_cost') !== undefined) t.RepairCost = get('repair_cost');
    if (get('unbreakable')) t.Unbreakable = 1;
    if (get('map_id') !== undefined) t.map = get('map_id');
    const p = get('potion_contents');
    if (p) t.Potion = typeof p === 'string' ? p : p.potion;
    const book = get('written_book_content') || get('writable_book_content');
    if (book) Object.assign(t, { pages: (book.pages || []).map(x => x?.raw ?? x), ...(book.title ? { title: book.title.raw ?? book.title, author: book.author || '' } : {}) });
    if (p?.custom_effects?.length) t.custom_potion_effects = p.custom_effects;
    if (p?.custom_color !== undefined) t.CustomPotionColor = p.custom_color;
    const attrs = get('attribute_modifiers'), SHAPES = ['small_ball', 'large_ball', 'star', 'creeper', 'burst'], rocket = get('fireworks'), star = get('firework_explosion');
    if (attrs) t.AttributeModifiers = attrs.modifiers || attrs;
    const burst = e => ({ Type: Math.max(0, SHAPES.indexOf(e.shape)), Trail: e.has_trail ? 1 : 0, Flicker: e.has_twinkle ? 1 : 0, Colors: e.colors, FadeColors: e.fade_colors });
    if (rocket) t.Fireworks = { Flight: rocket.flight_duration, Explosions: (rocket.explosions || []).map(burst) };
    if (star) t.Explosion = burst(star);
    if (get('container')) t.BlockEntityTag = { Items: get('container').map(e => ({ ...e.item, Slot: e.slot })) };
    const be = { ...get('block_entity_data'), ...(get('banner_patterns') && { patterns: get('banner_patterns') }), ...(get('base_color') && { base_color: get('base_color') }) };
    if (Object.keys(be).length) t.BlockEntityTag = { ...be, ...t.BlockEntityTag };
    return t;
  }
  // What this edition has no item for is counted while a world is read: name -> how many.
  let gone = null;
  const losing = (map, read) => { const was = gone; gone = map; try { return read(); } finally { gone = was; } };
  // An item that stays behind, along with everything in it.
  function lose(j) {
    if (!gone || j?.id === undefined) return null;
    const name = typeof j.id === 'number' ? 'item ' + j.id : j.id.replace(/^minecraft:/, ''), n = num(j.Count ?? j.count ?? 1), c = j.components || {}, tag = j.tag || {};
    if (!/^(air|item 0)$/.test(name) && n > 0) gone.set(name, (gone.get(name) || 0) + n);
    for (const i of [...(tag.BlockEntityTag?.Items || []), ...(tag.Items || []), ...(c['minecraft:container'] || []).map(e => e.item), ...(c['minecraft:bundle_contents'] || [])]) lose(i);
    return null;
  }
  const EGGS = { 4: 'elder_guardian', 5: 'wither_skeleton', 6: 'stray', 23: 'husk', 27: 'zombie_villager', 28: 'skeleton_horse', 29: 'zombie_horse', 31: 'donkey', 32: 'mule', 34: 'evocation_illager', 35: 'vex', 36: 'vindication_illager',
    50: 'creeper', 51: 'skeleton', 52: 'spider', 54: 'zombie', 55: 'slime', 56: 'ghast', 57: 'zombie_pigman', 58: 'enderman', 59: 'cave_spider', 60: 'silverfish', 61: 'blaze', 62: 'magma_cube', 65: 'bat', 66: 'witch', 67: 'endermite', 68: 'guardian', 69: 'shulker',
    90: 'pig', 91: 'sheep', 92: 'cow', 93: 'chicken', 94: 'squid', 95: 'wolf', 96: 'mooshroom', 98: 'ocelot', 100: 'horse', 101: 'rabbit', 102: 'polar_bear', 103: 'llama', 105: 'parrot', 120: 'villager' };
  // A Java item as the PS4 writes it, or null when this edition has no such item.
  const item = j => made(j) || lose(j);
  function made(j) {
    const Nn = N(), I = PSE.items;
    let id = j?.id;
    if (id === undefined) return null;
    const count = j.Count ?? j.count ?? 1, tag = tagOf(j);
    // Newer items keep their wear in the tag and have no data value beside the name.
    const flat = j.Damage === undefined;
    let damage = num(j.Damage ?? tag.Damage), out, name = '';
    if (typeof id === 'number') { if (id <= 0) return null; name = { 67: 'cobblestone_stairs', 86: 'carved_pumpkin' }[id] || I.nameOf(id) || ''; if (!name) return null; out = Nn.Str('minecraft:' + name); } else {
      name = id.replace(/^minecraft:/, '').replace(COPPER_CHEST, 'chest');
      if (name === 'air') return null;
      // Java before 1.13 has another name for these two slabs.
      if (!flat) name = { stone_slab2: 'stone_slab_3', purpur_slab: 'stone_slab_4' }[name] || name;
      // What is a carved pumpkin and cobblestone stairs there. Bedrock has names of its own for both.
      if (!flat && !j.rock) name = { pumpkin: 'carved_pumpkin', stone_stairs: 'cobblestone_stairs' }[name] || name;
      // The PS4 names its block items as Java did before 1.13. It does not number them.
      const block = b => { out = Nn.Str('minecraft:' + ({ 67: 'cobblestone_stairs', 86: 'carved_pumpkin' }[b[0]] || I.BLOCKS[b[0]])); damage = VARIANTS.has(b[0]) ? b[1] : SLABS.has(b[0]) ? b[1] & 7 : 0; };
      const old = I.FLAT.get(name), number = j.legacy ?? I.BLOCKS.indexOf(name);
      if (old && (flat || !I.known(name))) { [name, damage] = old; out = Nn.Str('minecraft:' + name); }
      else if (!flat && I.known(name)) out = Nn.Str('minecraft:' + name);
      else if (!flat && number > 0 && number < 256) out = Nn.Str('minecraft:' + I.BLOCKS[number]);
      else {
        let b = null;
        try { if (blockIsItem(name) && !(flat && I.numberOf(name) > 255)) b = PSE.javablocks.lookup(name, {}); } catch { /* not a block */ }
        // Numbers past 255 are other items, so a newer block goes by its name or not at all.
        if (b?.[0] && b[0] < 256 && !b[3] && !/_(sword|pickaxe|axe|shovel|hoe|helmet|chestplate|leggings|boots|bucket|boat|spawn_egg|dye|banner_pattern)$/.test(name)) block(b);
        else if (/_spawn_egg$/.test(name) && (!PSE.mobs || PSE.mobs.named(name.replace(/_spawn_egg$/, '')))) { tag.EntityTag ||= { id: 'minecraft:' + name.replace(/_spawn_egg$/, '') }; name = 'spawn_egg'; out = Nn.Str('minecraft:spawn_egg'); }
        else if (I.known(name) && !/_spawn_egg$/.test(name)) out = Nn.Str('minecraft:' + name);
        else return null;
      }
    }
    // Since 1.13 a drawn map has its number in the tag.
    if (name === 'filled_map') { damage = tag.map ?? damage; if (!(damage >= 0 && damage <= 32767)) return null; }
    // Before 1.9 the data value said which potion it was, and whether it is thrown.
    if (name === 'potion' && tag.Potion === undefined && damage) { tag.Potion = I.potionNamed(damage); if (damage & 16384) out = Nn.Str('minecraft:splash_potion'); damage = 0; }
    // Eggs had the number of their mob before 1.9.
    if (name === 'spawn_egg' && !tag.EntityTag && EGGS[damage & 255]) { tag.EntityTag = { id: 'minecraft:' + EGGS[damage & 255] }; damage = 0; }
    const ench = [...(tag.ench || tag.Enchantments || []), ...(tag.StoredEnchantments || [])].map(e => ({ id: typeof e.id === 'string' ? ENCH[e.id.replace(/^minecraft:/, '')] : e.console ? e.id : ({ 65: 82, 66: 80, 67: 81, 68: 83 })[e.id] ?? e.id, lvl: e.lvl })).filter(e => e.id !== undefined);
    const t = {}, d = tag.display || {};
    if (ench.length) t.ench = Nn.List(10, ench.map(e => Nn.C({ id: Nn.S(e.id), lvl: Nn.S(Math.min(255, num(e.lvl))) })));
    const disp = {};
    if (d.Name !== undefined) disp.Name = Nn.Str(flat ? plainText(d.Name) : wordsIn(d.Name));
    if (d.Lore?.length) disp.Lore = Nn.List(8, d.Lore.map(x => Nn.Str(flat ? plainText(x) : wordsIn(x))));
    if (d.color !== undefined) disp.color = Nn.I(d.color);
    if (Object.keys(disp).length) t.display = Nn.C(disp);
    if (tag.Potion) t.Potion = Nn.Str(tag.Potion);
    if (tag.CustomPotionEffects?.length) t.CustomPotionEffects = Nn.List(10, tag.CustomPotionEffects.filter(e => e.Id !== undefined).map(e => Nn.C({ Id: Nn.B(e.Id), Amplifier: Nn.B(e.Amplifier || 0), Duration: Nn.I(e.Duration || 0), Ambient: Nn.B(e.Ambient || 0), ShowParticles: Nn.B(e.ShowParticles ?? 1) })));
    const brew = (tag.custom_potion_effects || []).map(e => ({ ...e, number: EFFECTS.indexOf(String(e.id).replace(/^minecraft:/, '')) + 1 })).filter(e => e.number);
    if (brew.length) t.CustomPotionEffects = Nn.List(10, brew.map(e => Nn.C({ Id: Nn.B(e.number), Amplifier: Nn.B(num(e.amplifier)), Duration: Nn.I(num(e.duration)), Ambient: Nn.B(e.ambient ? 1 : 0), ShowParticles: Nn.B(e.show_particles ?? 1 ? 1 : 0) })));
    if (tag.CustomPotionColor !== undefined) t.CustomPotionColor = Nn.I(num(tag.CustomPotionColor));
    const attrs = (tag.AttributeModifiers || []).map(attribute).filter(Boolean);
    if (attrs.length) t.AttributeModifiers = Nn.List(10, attrs);
    if (num(tag.Unbreakable)) t.Unbreakable = Nn.B(1);
    if (num(tag.RepairCost)) t.RepairCost = Nn.I(num(tag.RepairCost));
    if (tag.pages?.length) t.pages = Nn.List(8, tag.pages.map(x => Nn.Str(name === 'writable_book' ? wordsIn(x) : plainText(x))));
    for (const k of ['title', 'author']) if (tag[k]) t[k] = Nn.Str(tag[k]);
    if (tag.EntityTag?.id) t.EntityTag = Nn.C({ id: Nn.Str(tag.EntityTag.id) });
    if (tag.Fireworks) t.Fireworks = Nn.C({ Flight: Nn.B(tag.Fireworks.Flight || 1), Explosions: Nn.List(10, (tag.Fireworks.Explosions || []).map(explosion)) });
    if (tag.Explosion) t.Explosion = explosion(tag.Explosion);
    const box = tag.BlockEntityTag, be = {};
    if (box?.Items) { const list = box.Items.map(i => item(i)).filter(Boolean); if (list.length) be.Items = Nn.List(10, list); }
    if (box?.CustomName) be.CustomName = Nn.Str(plainText(box.CustomName));
    if (box && /^(banner|shield)$/.test(name)) {
      const drawn = patterns(box, flat);
      if (drawn.v.length) be.Patterns = drawn;
      if (box.base_color) be.Base = Nn.I(15 - COLORS.indexOf(box.base_color)); else if (box.Base !== undefined) be.Base = Nn.I(flat ? 15 - num(box.Base) : num(box.Base));
    }
    // A spawner to put down, with its mob or as a generator.
    if (name === 'mob_spawner' && (box?.SpawnData || box?.EntityId || box?.SpawnPotentials?.length)) { const { id: own, ...rest } = spawner(box, {}).v; Object.assign(be, rest); }
    if (Object.keys(be).length) t.BlockEntityTag = Nn.C(be);
    const c = { Slot: Nn.B(j.Slot ?? 0), id: out, Damage: Nn.S(damage), Count: Nn.B(Math.max(1, Math.min(127, num(count)))) };
    if (Object.keys(t).length) c.tag = Nn.C(t);
    return Nn.C(c);
  }
  const explosion = e => { const Nn = N(), list = v => ({ t: 11, v: Int32Array.from(v || []) }); return Nn.C({ Type: Nn.B(num(e.Type)), Trail: Nn.B(num(e.Trail)), Flicker: Nn.B(num(e.Flicker)), Colors: list(e.Colors), FadeColors: list(e.FadeColors) }); };
  // The effects by their numbers, from 1.
  const EFFECTS = 'speed slowness haste mining_fatigue strength instant_health instant_damage jump_boost nausea regeneration resistance fire_resistance water_breathing invisibility blindness night_vision hunger weakness poison wither health_boost absorption saturation glowing levitation luck unluck slow_falling conduit_power dolphins_grace'.split(' ');
  const ATTR = { max_health: 0, knockback_resistance: 2, movement_speed: 3, attack_damage: 4, attack_speed: 7, armor: 8, armor_toughness: 9, luck: 10 }, WAYS = ['add_value', 'add_multiplied_base', 'add_multiplied_total'];
  // What an item adds to whoever holds it. The PS4 numbers these and Java names them, in three ways over the years.
  function attribute(a, i) {
    const Nn = N(), name = String(a.AttributeName ?? a.type ?? '').replace(/^minecraft:/, '').replace(/^generic\./, '').replace(/[A-Z]/g, c => '_' + c.toLowerCase()), amount = Number(a.Amount ?? a.amount ?? 0);
    if (!Object.hasOwn(ATTR, name) || !Number.isFinite(amount)) return null;
    const op = a.operation !== undefined ? WAYS.indexOf(a.operation) : num(a.Operation), slot = String(a.Slot ?? a.slot ?? '').replace(/^hand$/, 'mainhand');
    // Two of the same number count once, so each keeps the one it had.
    const least = typeof a.UUIDLeast === 'bigint' ? a.UUIDLeast : BigInt(Math.trunc(num(a.UUIDLeast))), own = num(a.UUIDMost) === 1 && least > 0n ? Number(BigInt.asIntN(32, (least - 1n - BigInt(i)) / 16n))
      : a.UUIDLeast !== undefined ? Number(BigInt.asUintN(31, least)) : a.UUID?.length === 4 ? a.UUID[3] & 0x7fffffff : [...`${a.id ?? ''}:${name}:${slot}:${i}`].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) & 0x7fffffff, 17);
    return Nn.C({ ID: Nn.I(ATTR[name]), Amount: Nn.D(amount), Operation: Nn.I(Math.max(0, Math.min(2, op))), UUID: Nn.I(own), ...(slot && !/^(any|armor|body)$/.test(slot) ? { Slot: Nn.Str(slot) } : {}) });
  }
  // Names that are blocks and also what the block is as an item.
  const blockIsItem = name => !/^(water|lava|fire|soul_fire|air|cave_air|void_air|nether_portal|end_portal|end_gateway|moving_piston|piston_head|bubble_column|tripwire|redstone_wire|frosted_ice|farmland|dirt_path|grass_path|.*_wall_(sign|banner|torch|head|skull)|.*_stem|attached_.*|kelp_plant|tall_seagrass|.*_cauldron|potted_.*|lava_cauldron)$/.test(name);
  const COPPER_CHEST = /^(waxed_)?((exposed|weathered|oxidized)_)?copper_chest$/;
  const ITEMS = /^(chest|trapped_chest|barrel|furnace|blast_furnace|smoker|dispenser|dropper|crafter|hopper|brewing_stand|.*copper_chest|.*shulker_box)$/;
  // The PS4's name for a block entity where it is not Java's, as real saves have it, or the block it becomes here.
  const PS4_TILE = { trapped_chest: 'chest', blast_furnace: 'blastfurnace', smoker: 'furnace', crafter: 'dropper' };

  // ---- Chests nobody has opened yet, and spawners ----
  // The loot lists the PS4 has: those of Java 1.14, whose village chests real saves name.
  const LOOT = new Set(`abandoned_mineshaft buried_treasure desert_pyramid end_city_treasure igloo_chest jungle_temple jungle_temple_dispenser nether_bridge pillager_outpost shipwreck_map shipwreck_supply shipwreck_treasure simple_dungeon spawn_bonus_chest
    stronghold_corridor stronghold_crossing stronghold_library underwater_ruin_big underwater_ruin_small woodland_mansion ${'armorer butcher cartographer desert_house fisher fletcher mason plains_house savanna_house shepherd snowy_house taiga_house tannery temple toolsmith weaponsmith'.split(' ').map(n => 'village/village_' + n).join(' ')}`.split(/\s+/));
  // A newer list as the nearest of those, or null for none.
  function loot(table) {
    const n = String(table || '').replace(/^minecraft:/, '');
    if (!n || n === 'empty') return null;
    const name = n.replace(/^chests\//, '');
    const near = LOOT.has(name) ? name : name === 'village_blacksmith' ? 'village/village_weaponsmith' : /dispenser/.test(name) ? 'jungle_temple_dispenser' : /bastion|ruined_portal|nether/.test(name) ? 'nether_bridge' : /ice_box/.test(name) ? 'igloo_chest' : /ancient_city/.test(name) ? 'stronghold_library' : 'simple_dungeon';
    return 'minecraft:chests/' + near;
  }
  // An item generator made on this site is a spawner with a villager that holds what it drops. It comes back whole.
  function generator(t, data, base) {
    const G = PSE.generators, at = base.x && [base.x.v, base.y.v, base.z.v], wear = data.equipment || {}, sure = data.drop_chances || {}, KEYS = ['mainhand', 'offhand', 'feet', 'legs', 'chest', 'head'];
    if (!G || !num(data.NoAI) || !/^(minecraft:)?(villager|chicken)$/.test(data.id)) return null;
    const hands = [data.HandItems, data.HandDropChances], worn = [data.ArmorItems, data.ArmorDropChances];
    const items = KEYS.map((k, i) => {
      const [list, chance] = i < 2 ? hands : worn, n = i < 2 ? i : i - 2, j = wear[k] || list?.[n];
      const got = j?.id && num(sure[k] ?? chance?.[n]) > 1 && item(j);
      return got ? { ...PSE.players.itemFromTag(got), slot: i } : null;
    }).filter(Boolean);
    if (!items.length) return null;
    const p = at && data.Pos?.length === 3 ? [...data.Pos].map((n, i) => (i === 1 ? Math.round(n) : Math.floor(n)) - num([t.x, t.y, t.z][i] ?? at[i])) : [0, 0, 0];
    return G.fields({ items, perSecond: 20 / (num(t.MinSpawnDelay) || 20), range: t.RequiredPlayerRange === undefined ? undefined : num(t.RequiredPlayerRange), drop: p }, at || null);
  }
  function spawner(t, base) {
    const Nn = N(), data = t.SpawnData?.entity || t.SpawnData || {}, one = t.SpawnPotentials?.[0] || {}, given = data.id || t.EntityId || one.data?.entity?.id || one.Entity?.id || one.Type, id = given && (/^(minecraft:)?(ender_dragon|EnderDragon)$/.test(given) ? 'ender_dragon' : PSE.mobs ? PSE.mobs.named(given) : String(given).replace(/^minecraft:/, ''));
    const made = generator(t, data, base);
    if (made) return Nn.C({ id: Nn.Str('minecraft:mob_spawner'), ...base, ...made });
    if (given && !id && gone) { const n = String(given).replace(/^minecraft:/, '') + ' spawner'; gone.set(n, (gone.get(n) || 0) + 1); }
    const s = (k, usual) => Nn.S(Math.max(0, Math.min(32767, num(t[k] ?? usual)))), mob = Nn.Str('minecraft:' + (id || 'pig'));
    // Without a mob the game would make pigs, so one that has none is never near enough to anyone.
    return Nn.C({ id: Nn.Str('minecraft:mob_spawner'), ...base, EntityId: mob, SpawnData: Nn.C({ id: mob }), Delay: s('Delay', 20), MinSpawnDelay: s('MinSpawnDelay', 200), MaxSpawnDelay: s('MaxSpawnDelay', 800), SpawnCount: s('SpawnCount', 4),
      MaxNearbyEntities: s('MaxNearbyEntities', 6), RequiredPlayerRange: id ? s('RequiredPlayerRange', 16) : Nn.S(0), SpawnRange: s('SpawnRange', 4) });
  }
  // Block entity names before 1.11.
  const OLD_TILE = { Chest: 'chest', EnderChest: 'ender_chest', Furnace: 'furnace', Trap: 'dispenser', Dropper: 'dropper', Hopper: 'hopper', Cauldron: 'brewing_stand', Sign: 'sign', Skull: 'skull', Banner: 'banner', Beacon: 'beacon', Music: 'noteblock', DLDetector: 'daylight_detector', Airportal: 'end_portal', FlowerPot: 'flower_pot', RecordPlayer: 'jukebox', MobSpawner: 'mob_spawner', EndGateway: 'end_gateway' };
  // A Java block entity as the PS4 keeps it, or null.
  function tile(t, at) {
    const Nn = N(), given = String(t.id || '').replace(/^minecraft:/, ''), id = OLD_TILE[given] || given, base = { x: Nn.I(at[0]), y: Nn.I(at[1]), z: Nn.I(at[2]) };
    const named = n => Nn.Str('minecraft:' + n);
    if (ITEMS.test(id) || (t.Items && /chest|barrel|box|hopper|furnace|dispenser|dropper/i.test(id))) {
      const name = /shulker_box$/.test(id) ? 'shulker_box' : COPPER_CHEST.test(id) ? 'chest' : PS4_TILE[id] || id;
      const items = (t.Items || []).map(i => item(i)).filter(Boolean), table = loot(t.LootTable);
      // One nobody has opened says which list its loot comes from, and nothing else.
      if (table && !items.length) return Nn.C({ id: named(name), ...base, LootTable: Nn.Str(table), ...(t.CustomName ? { CustomName: Nn.Str(plainText(t.CustomName)) } : {}) });
      return Nn.C({ id: named(name), ...base, Lock: Nn.Str(''), Items: Nn.List(items.length ? 10 : 0, items), ...(t.CustomName ? { CustomName: Nn.Str(plainText(t.CustomName)) } : {}) });
    }
    if (id === 'mob_spawner') return spawner(t, base);
    // It stands here as a plain spawner, which would make pigs when it says nothing.
    if (id === 'trial_spawner') return spawner({ SpawnData: t.spawn_data }, base);
    if (id === 'end_gateway') {
      const e = t.exit_portal || t.ExitPortal, to = e && (e.X !== undefined ? [e.X, e.Y, e.Z] : [...e]).map(num);
      return Nn.C({ id: named('end_gateway'), ...base, Age: Nn.L(BigInt(t.Age || 0)), ...(to ? { ExactTeleport: Nn.B(num(t.ExactTeleport) ? 1 : 0), ExitPortal: Nn.C({ X: Nn.I(to[0]), Y: Nn.I(to[1]), Z: Nn.I(to[2]) }) } : {}) });
    }
    if (id === 'sign' || id === 'hanging_sign') {
      const lines = t.front_text?.messages || [t.Text1, t.Text2, t.Text3, t.Text4];
      const o = { id: named('sign'), ...base };
      for (let i = 0; i < 4; i++) o['Text' + (i + 1)] = Nn.Str(cutOff(plainText(lines[i] ?? ''), 15));
      return Nn.C(o);
    }
    if (id === 'bed' && t.color !== undefined) return Nn.C({ id: named('bed'), color: Nn.I(t.color), ...base });
    if (id === 'banner') return Nn.C({ id: named('banner'), Base: Nn.I(t.Base ?? 0), Type: Nn.I(0), Patterns: patterns(t), ...base });
    if (id === 'flower_pot') {
      const n = typeof t.Item === 'string' ? PSE.items.BLOCKS.indexOf(t.Item.replace(/^minecraft:/, '')) : t.Item || 0;
      return Nn.C({ id: named('flower_pot'), Item: Nn.I(Math.max(0, n)), Data: Nn.I(t.Data || 0), ...base });
    }
    if (id === 'jukebox') { const r = t.RecordItem && item(t.RecordItem); return r ? Nn.C({ id: named('jukebox'), RecordItem: r, ...base }) : null; }
    if (id === 'skull' || id === 'player_head') return Nn.C({ id: named('skull'), SkullType: Nn.B(t.SkullType ?? 3), Rot: Nn.B(t.Rot ?? 0), ExtraType: Nn.Str(''), ...base });
    if (id === 'beacon') return Nn.C({ id: named('beacon'), ...base, Levels: Nn.I(t.Levels ?? 0), Primary: Nn.I(t.Primary ?? -1), Secondary: Nn.I(t.Secondary ?? -1) });
    if (id === 'noteblock' || id === 'note_block') return Nn.C({ id: named('noteblock'), ...base, note: Nn.B(t.note ?? 0), powered: Nn.B(0) });
    if (id === 'daylight_detector' || id === 'end_portal' || id === 'ender_chest') return Nn.C({ id: Nn.Str('minecraft:' + (id === 'ender_chest' ? 'ender_Chest' : id)), ...base });
    // What was in a block the PS4 has nothing like, such as a shelf, a pot or a lectern with a book.
    for (const i of [...(t.Items || []), t.Book, t.item]) if (i) lose(i);
    return null;
  }
  // The patterns on a banner: a short code and a dye number each.
  // Since 1.20.5 a pattern has a whole name. Those without a code here came later than this edition.
  const COLORS = 'white orange magenta light_blue yellow lime pink gray light_gray cyan purple blue brown green red black'.split(' ');
  const PATTERN = Object.fromEntries(`square_bottom_left:bl square_bottom_right:br square_top_left:tl square_top_right:tr stripe_bottom:bs stripe_top:ts stripe_left:ls stripe_right:rs stripe_center:cs
    stripe_middle:ms stripe_downright:drs stripe_downleft:dls small_stripes:ss cross:cr straight_cross:sc triangle_bottom:bt triangle_top:tt triangles_bottom:bts triangles_top:tts diagonal_left:ld
    diagonal_up_right:rd diagonal_up_left:lud diagonal_right:rud circle:mc rhombus:mr half_vertical:vh half_horizontal:hh half_vertical_right:vhr half_horizontal_bottom:hhb border:bo curly_border:cbo
    gradient:gra gradient_up:gru bricks:bri creeper:cre skull:sku flower:flo mojang:moj`.split(/\s+/).map(s => s.split(':')));
  const CODES = new Set(['b', ...Object.values(PATTERN)]);
  function patterns(t, flat = false) {
    const Nn = N(), short = x => { const n = String(x).replace(/^minecraft:/, ''); return Object.hasOwn(PATTERN, n) ? PATTERN[n] : CODES.has(n) ? n : null; };
    const v = (t.patterns || t.Patterns || []).map(p => {
      const code = short(p.pattern ?? p.Pattern), number = p.color !== undefined ? 15 - COLORS.indexOf(p.color) : typeof p.Color === 'number' ? (flat ? 15 - p.Color : p.Color) : -1;
      return code && number >= 0 && number <= 15 ? Nn.C({ Pattern: Nn.Str(code), Color: Nn.I(number) }) : null;
    }).filter(Boolean);
    return Nn.List(v.length ? 10 : 0, v);
  }
  const SKULL = { skeleton: 0, wither_skeleton: 1, zombie: 2, player: 3, creeper: 4, dragon: 5, piglin: 2 };
  // Block entities that this edition keeps for a block even when Java does not (colour in the name, for one).
  function tileFor(name, p, at) {
    const Nn = N(), colors = 'white orange magenta light_blue yellow lime pink gray light_gray cyan purple blue brown green red black'.split(' '), base = { x: Nn.I(at[0]), y: Nn.I(at[1]), z: Nn.I(at[2]) };
    let m;
    if ((m = /^(.+)_bed$/.exec(name)) && colors.includes(m[1])) return Nn.C({ id: Nn.Str('minecraft:bed'), color: Nn.I(colors.indexOf(m[1])), ...base });
    if ((m = /^(.+?)_(wall_)?banner$/.exec(name)) && colors.includes(m[1])) return Nn.C({ id: Nn.Str('minecraft:banner'), Base: Nn.I(15 - colors.indexOf(m[1])), Type: Nn.I(0), Patterns: Nn.List(0, []), ...base });
    if ((m = /^(.+?)_(wall_)?(skull|head)$/.exec(name)) && SKULL[m[1]] !== undefined) return Nn.C({ id: Nn.Str('minecraft:skull'), SkullType: Nn.B(SKULL[m[1]]), Rot: Nn.B(+p?.rotation || 0), ExtraType: Nn.Str(''), ...base });
    if ((m = /^potted_(.+)$/.exec(name))) {
      const b = PSE.javablocks.lookup(m[1].replace(/^(oak|spruce|birch|jungle|acacia|dark_oak)_sapling$/, '$1_sapling'), {});
      return Nn.C({ id: Nn.Str('minecraft:flower_pot'), Item: Nn.I(b?.[0] || 0), Data: Nn.I(b?.[1] || 0), ...base });
    }
    if (name === 'note_block') return Nn.C({ id: Nn.Str('minecraft:noteblock'), note: Nn.B(+p?.note || 0), powered: Nn.B(0), ...base });
    return null;
  }

  // ---- A chunk ----
  // Whether the game had not finished making this one. It makes such a chunk anew, so what is in it is not part of the world yet.
  const unfinished = tag => /^(minecraft:)?(empty|structure_starts|structure_references|noise_biomes|biomes|noise|surface|carvers|liquid_carvers|terrain|base|carved|liquid_carved)$/.test((tag.Level || tag).Status || (tag.Level || tag).status || '');
  // Blocks that nobody would miss.
  const NOTHING = /^((cave_|void_)?air|light|moving_piston)$/;
  // tag: the chunk's NBT as javaworld.nbt reads it. Returns { x, z, blocks, liquid, biomes, tiles, unknown: Map name -> blocks that became stone or nothing, any: whether it has blocks,
  // below, above: whether some are under 0 or over 255, boxes: chests and the like among those } or null for one that is not finished.
  function decode(tag, { dim = 0, minY = null } = {}) {
    const B = PSE.javablocks, level = tag.Level || tag;
    if (unfinished(tag)) return null;
    const blocks = new Uint16Array(65536), liquid = new Uint16Array(65536), usual = dim === -1 ? 8 : dim === 1 ? 9 : 1, biomes = new Uint8Array(256).fill(usual);
    const unknown = new Map(), tiles = [], extra = [];
    let any = false, lowest = 0, above = false, boxes = 0;
    const x = level.xPos ?? tag.xPos, z = level.zPos ?? tag.zPos;
    if (x === undefined || z === undefined) return null;
    const sections = tag.sections || level.Sections;
    const bioSections = new Map();
    // Only a block can stand in water. Water itself, or nothing, is plain water there.
    const inWater = (id, data, wet, name) => (wet && id && id !== 8 && id !== 9 ? [((id | 0x800) << 4) | (data & 15), true, name] : wet && !id ? [9 << 4, false, name] : [(id << 4) | (data & 15), false, name]);
    const blockWord = (name, props) => {
      const r = B.lookup(name, props), n = name.replace(/^minecraft:/, '');
      if (!r) return [1 << 4, false, n];
      return inWater(r[0], r[1], r[2], r[3] === true || (!r[0] && !NOTHING.test(n)) ? n : undefined);
    };
    const place = (Y, fill, flags) => {
      const y0 = Y * 16;
      if (y0 < 0 || y0 > 240) { if (y0 < lowest) lowest = y0; if (y0 > 240) above = true; return; }
      const o = y0 * 256;
      for (let i = 0; i < 4096; i++) { const w = fill(i); if (w) { blocks[o + i] = w; any = true; } }
      if (flags) for (let i = 0; i < 4096; i++) if (flags(i)) liquid[o + i] = 8 << 4;
    };
    if (sections) {
      for (const s of sections) {
        const Y = s.Y;
        // Since 26.1 a block is { id, properties }, or only its name.
        const pal = (s.block_states?.palette || s.Palette)?.map(e => (typeof e === 'string' ? { Name: e } : e.id !== undefined ? { Name: e.id, Properties: e.properties } : e));
        if (pal) {
          const words = pal.map(e => (e.Legacy ? inWater(e.Legacy[0], e.Legacy[1], !!e.Wet) : blockWord(e.Name, e.Properties || {}))), data = s.block_states ? s.block_states.data : s.BlockStates, indices = s.block_states?.indices;
          const [first] = words[0] || [0];
          const miss = (k, n) => { if (words[k][2] && Y >= 0 && Y < 16) unknown.set(words[k][2], (unknown.get(words[k][2]) || 0) + n); };
          if ((!data && !indices) || pal.length === 1) { if (first) place(Y, () => first, words[0][1] ? () => true : null); if (words.length) miss(0, 4096); }
          else if (words.some(w => w[0] || w[2])) {
            const get = indices ? i => indices[i] : reader(data, bitsFor(pal.length, 4), 4096);
            if (words.some(w => w[2])) for (let i = 0; i < 4096; i++) miss(get(i), 1);
            place(Y, i => words[get(i)][0], words.some(w => w[1]) ? i => words[get(i)][1] : null);
          }
          if (s.biomes?.palette) bioSections.set(Y, s.biomes);
          const wanted = pal.map(e => /_(bed|banner|skull|head)$|^potted_|^note_block$/.test(e.Name.replace(/^minecraft:/, '')));
          if (wanted.some(Boolean) && data && pal.length > 1) {
            const get = reader(data, bitsFor(pal.length, 4), 4096);
            for (let i = 0; i < 4096; i++) { const k = get(i); if (wanted[k]) extra.push([pal[k].Name.replace(/^minecraft:/, ''), pal[k].Properties || {}, [x * 16 + (i & 15), Y * 16 + (i >> 8), z * 16 + ((i >> 4) & 15)]]); }
          }
        } else if (s.Blocks) {
          const ids = s.Blocks, add = s.Add, dat = s.Data;
          place(Y, i => {
            let id = ids[i] & 255;
            if (add) id |= ((add[i >> 1] >> (i & 1 ? 4 : 0)) & 15) << 8;
            if (!id) return AIR;
            const [a, d] = B.old(id, dat ? (dat[i >> 1] >> (i & 1 ? 4 : 0)) & 15 : 0);
            return (a << 4) | d;
          });
        }
      }
    } else if (level.Blocks) {
      // McRegion and Alpha: 128 high, x * 2048 + z * 128 + y.
      const ids = level.Blocks, dat = level.Data;
      for (let xx = 0; xx < 16; xx++) for (let zz = 0; zz < 16; zz++) for (let y = 0; y < 128; y++) {
        const k = (xx * 16 + zz) * 128 + y, id = ids[k] & 255;
        if (!id) continue;
        const [a, d] = B.old(id, dat ? (dat[k >> 1] >> (k & 1 ? 4 : 0)) & 15 : 0);
        blocks[y * 256 + zz * 16 + xx] = (a << 4) | d; any = true;
      }
    } else return null;
    // Under the lowest of a tall world the PS4 has nothing, so the floor is bedrock.
    if (any && (lowest < 0 || minY < 0)) for (let i = 0; i < 256; i++) if (!blocks[i]) blocks[i] = 7 << 4;
    // Biomes.
    const flat = level.Biomes;
    if (flat && flat.length === 256) for (let i = 0; i < 256; i++) biomes[i] = biomeNumber(flat[i] & (flat instanceof Int32Array ? -1 : 255), usual);
    else if (flat && flat.length === 1024) for (let zz = 0; zz < 16; zz++) for (let xx = 0; xx < 16; xx++) biomes[zz * 16 + xx] = biomeNumber(flat[16 * 16 + (zz >> 2) * 4 + (xx >> 2)], usual);
    else if (bioSections.size) {
      const Y = bioSections.has(4) ? 4 : [...bioSections.keys()].sort((a, b) => Math.abs(a - 4) - Math.abs(b - 4))[0], b = bioSections.get(Y), names = b.palette.map(n => biomeNamed(n, usual));
      const get = b.data && names.length > 1 ? reader(b.data, bitsFor(names.length, 1), 64) : () => 0;
      for (let zz = 0; zz < 16; zz++) for (let xx = 0; xx < 16; xx++) biomes[zz * 16 + xx] = names[get(((zz >> 2) * 4) + (xx >> 2))] ?? 1;
    }
    // Block entities. Since 1.13 the color of a banner and whose head it is are in the block's name, and the colors of patterns count the other way.
    const given = new Set(), said = new Map(extra.filter(([n]) => /_(banner|skull|head)$/.test(n)).map(([n, props, pos]) => [pos.join(), tileFor(n, props, pos)]));
    for (const t of tag.block_entities || level.TileEntities || level.tile_entities || []) {
      const at = [t.x, t.y, t.z];
      if (!(at[1] >= 0 && at[1] <= 255)) { if (ITEMS.test(String(t.id || '').replace(/^minecraft:/, ''))) boxes++; continue; }
      const c = tile(t, at);
      const own = c && said.get(at.join());
      if (own?.v.Base && c.v.Base) { c.v.Base = own.v.Base; c.v.Patterns = patterns(t, true); }
      if (own?.v.SkullType && c.v.SkullType) { c.v.SkullType = own.v.SkullType; c.v.Rot = own.v.Rot; }
      if (c) { tiles.push(c); given.add(at.join()); }
    }
    for (const [name, props, pos] of extra) {
      if (pos[1] < 0 || pos[1] > 255 || given.has(pos.join())) continue;
      const c = tileFor(name, props, pos);
      if (c) tiles.push(c);
    }
    return { x, z, blocks, liquid, biomes, tiles, unknown, any, below: lowest < 0, above, boxes };
  }
  PSE.javachunk = { decode, unfinished, item, kindOf, losing, loot, tile, tileFor, plainText, cutOff, biomeNamed, bitsFor, reader };
})();
