// The game's own rules file, which the tutorial world uses to hand every new player a steak.
// Layout: version 1, not compressed, then a table of names, no attached files, and the tree of rules.
(() => {
  const PSE = (globalThis.PSE ||= {});
  // Rules name items by number.
  const ids = new Map(Object.entries({
    anvil: 145, apple: 260, armor_stand: 416, arrow: 262, barrier: 166, beacon: 138, bed: 355, bedrock: 7, blaze_rod: 369, boat: 333, bone: 352, bookshelf: 47, bow: 261, bread: 297,
    brewing_stand: 379, brick_block: 45, bucket: 325, cactus: 81, cake: 354, chest: 54, chorus_fruit: 432, clock: 347, coal: 263, coal_block: 173, cobblestone: 4, command_block: 137,
    compass: 345, cooked_beef: 364, cooked_chicken: 366, cooked_porkchop: 320, cookie: 357, crafting_table: 58, diamond: 264, diamond_block: 57, dirt: 3, dispenser: 23, dragon_egg: 122,
    dropper: 158, egg: 344, elytra: 443, emerald: 388, emerald_block: 133, enchanting_table: 116, end_portal_frame: 120, end_stone: 121, ender_chest: 130, ender_eye: 381,
    ender_pearl: 368, experience_bottle: 384, feather: 288, filled_map: 358, fire_charge: 385, fireworks: 401, fishing_rod: 346, flint_and_steel: 259, furnace: 61, ghast_tear: 370,
    glass: 20, glass_pane: 102, glowstone: 89, gold_block: 41, gold_ingot: 266, golden_apple: 322, golden_carrot: 396, golden_rail: 27, grass: 2, gravel: 13, gunpowder: 289,
    hopper: 154, ice: 79, iron_block: 42, iron_ingot: 265, item_frame: 389, jukebox: 84, ladder: 65, lapis_block: 22, lava_bucket: 327, lead: 420, leather: 334, lever: 69,
    lingering_potion: 441, lit_pumpkin: 91, log: 17, map: 395, melon: 360, melon_block: 103, milk_bucket: 335, minecart: 328, mob_spawner: 52, name_tag: 421, nether_star: 399,
    netherrack: 87, noteblock: 25, observer: 218, obsidian: 49, packed_ice: 174, painting: 321, piston: 33, planks: 5, potion: 373, prismarine: 168, pumpkin: 86, purpur_block: 201,
    quartz: 406, rail: 66, redstone: 331, redstone_block: 152, redstone_torch: 76, saddle: 329, sand: 12, sea_lantern: 169, shears: 359, shield: 442, sign: 323, skull: 397,
    slime: 165, slime_ball: 341, snow: 80, snowball: 332, soul_sand: 88, spawn_egg: 383, splash_potion: 438, sponge: 19, stained_glass: 95, stained_glass_pane: 160, stick: 280,
    sticky_piston: 29, stone: 1, stone_button: 77, stone_pressure_plate: 70, stonebrick: 98, string: 287, structure_block: 255, tnt: 46, torch: 50, totem_of_undying: 449,
    trapped_chest: 146, water_bucket: 326, web: 30, wool: 35,
  }));
  for (const pair of `bowl:281 mushroom_stew:282 wheat_seeds:295 wheat:296 flint:318 porkchop:319 wooden_door:324 iron_door:330 brick:336 clay_ball:337 reeds:338 paper:339 book:340
    chest_minecart:342 furnace_minecart:343 glowstone_dust:348 sugar:353 repeater:356 pumpkin_seeds:361 melon_seeds:362 beef:363 chicken:365 rotten_flesh:367 gold_nugget:371
    nether_wart:372 glass_bottle:374 spider_eye:375 fermented_spider_eye:376 blaze_powder:377 magma_cream:378 cauldron:380 speckled_melon:382 writable_book:386
    written_book:387 flower_pot:390 carrot:391 potato:392 baked_potato:393 poisonous_potato:394 carrot_on_a_stick:398 pumpkin_pie:400 firework_charge:402 enchanted_book:403
    comparator:404 netherbrick:405 tnt_minecart:407 hopper_minecart:408 prismarine_shard:409 prismarine_crystals:410 rabbit:411 cooked_rabbit:412 rabbit_stew:413
    rabbit_foot:414 rabbit_hide:415 iron_horse_armor:417 golden_horse_armor:418 diamond_horse_armor:419 command_block_minecart:422 mutton:423 cooked_mutton:424
    end_crystal:426 spruce_door:427 birch_door:428 jungle_door:429 acacia_door:430 dark_oak_door:431 chorus_fruit_popped:433 beetroot:434 beetroot_seeds:435 beetroot_soup:436
    dragon_breath:437 spectral_arrow:439 tipped_arrow:440 spruce_boat:444 birch_boat:445 jungle_boat:446 acacia_boat:447 dark_oak_boat:448 shulker_shell:450 iron_nugget:452
    leather_horse_armor:453 turtle_shell_piece:455 turtle_helmet:456 kelp:457 dried_kelp:458 fish_bucket:459 salmon_bucket:460 puffer_bucket:461 tropical_bucket:462
    nautilus_core:463 nautilus:464 phantom_membrane:465 sign_spruce:466 sign_birch:467 sign_acacia:468 sign_jungle:469 sign_dark_oak:470 banner_pattern:472 record_13:2256
    record_cat:2257 record_blocks:2258 record_chirp:2259 record_far:2260 record_mall:2261 record_mellohi:2262 record_stal:2263 record_strad:2264 record_ward:2265
    record_11:2266 record_wait:2267`.split(/\s+/)) { const [name, id] = pair.split(':'); ids.set(name, +id); }
  // Tools run shovel, pickaxe, axe, sword, hoe in each material; armor runs head to feet.
  for (const [tier, first, hoe] of [['wooden', 269, 290], ['stone', 273, 291], ['iron', 256, 292], ['diamond', 277, 293], ['golden', 284, 294]]) {
    const [shovel, pickaxe, axe, sword] = tier === 'iron' ? [256, 257, 258, 267] : tier === 'wooden' ? [269, 270, 271, 268] : [first, first + 1, first + 2, first - 1];
    Object.entries({ shovel, pickaxe, axe, sword, hoe }).forEach(([k, id]) => ids.set(tier + '_' + k, id));
  }
  ['leather', 'chainmail', 'iron', 'diamond', 'golden'].forEach((tier, t) => ['helmet', 'chestplate', 'leggings', 'boots'].forEach((k, i) => ids.set(tier + '_' + k, 298 + t * 4 + i)));
  'white orange magenta light_blue yellow lime pink gray silver cyan purple blue brown green red black'.split(' ').forEach((c, i) => ids.set(c + '_shulker_box', 219 + i));

  const rule = (name, params, rules = []) => ({ name, params, rules });
  function write(items, spawn) {
    const skipped = [], give = [];
    for (const it of items) {
      const short = String(it.id).replace('minecraft:', ''), id = /^\d+$/.test(short) ? +short : ids.get(short);
      if (id == null) { skipped.push(it.id); continue; }
      const params = { itemId: id, quantity: it.count || 1, auxValue: it.damage || 0, dataTag: 0, ...(it.slot >= 0 && it.slot < 36 ? { slot: it.slot } : {}) };
      give.push(rule('AddItem', params, (it.ench || []).map(e => rule('AddEnchantment', { enchantmentId: e.id, enchantmentLevel: e.lvl }))));
    }
    const tree = [rule('LevelRules', {}, [rule('UpdatePlayer', { spawnX: spawn[0], spawnY: spawn[1], spawnZ: spawn[2], yRot: 0 }, give)])];
    const names = [], out = [];
    const collect = list => list.forEach(r => { for (const n of [r.name, ...Object.keys(r.params)]) if (!names.includes(n)) names.push(n); collect(r.rules); });
    collect(tree);
    const short = n => out.push(n >> 8 & 255, n & 255), int = n => { short(n >>> 16); short(n); };
    const str = s => { short(s.length); for (let i = 0; i < s.length; i++) out.push(s.charCodeAt(i) & 255); };
    const put = list => { int(list.length); for (const r of list) {
      int(names.indexOf(r.name)); int(Object.keys(r.params).length);
      for (const [k, v] of Object.entries(r.params)) { int(names.indexOf(k)); str(String(v)); }
      put(r.rules);
    } };
    short(1); out.push(0); int(0); int(0);
    int(names.length); names.forEach(str);
    int(0);
    put(tree);
    return { bytes: new Uint8Array(out), skipped };
  }
  // Reads only the plain kind written here, and throws on anything else.
  function read(b) {
    if (b[0] !== 0 || b[1] !== 1 || b[2] !== 0) throw new Error('Not a plain rules file');
    let p = 11;
    const need = n => { if (p + n > b.length) throw new Error('The rules file is cut short'); p += n; return p - n; };
    const short = () => { const at = need(2); return b[at] << 8 | b[at + 1]; }, int = () => short() * 65536 + short();
    const str = () => { const n = short(), at = need(n); return String.fromCharCode(...b.subarray(at, at + n)); };
    const names = Array.from({ length: int() }, str);
    for (let n = int(); n > 0; n--) { str(); need(int()); }
    const list = () => Array.from({ length: int() }, () => {
      const name = names[int()], params = {};
      for (let n = int(); n > 0; n--) { const k = names[int()]; params[k] = str(); }
      return rule(name, params, list());
    });
    return list();
  }
  const ours = b => { try { const t = read(b); return t.length === 1 && t[0].name === 'LevelRules' && t[0].rules.every(r => r.name === 'UpdatePlayer'); } catch { return false; } };
  PSE.gamerules = { FILE: 'requiredGameRules.grf', write, read, ours };
})();
