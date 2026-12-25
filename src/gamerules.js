// The game's own rules file, which the tutorial world uses to hand every new player a steak.
// Layout, read from the tutorial world: a 19 byte header (version 1, 8 zero bytes, compression 3, packed size, unpacked size), then zlib
// with the game's run-length escape. Unpacked: the size of a string table and the table, then the rules file proper (version 2,
// compression 0, 8 flag bytes, a table of names, no attached files, the tree of rules).
// Older versions of this editor wrote the rules file proper on its own, which the game does not read. It is still recognised.
(() => {
  const PSE = (globalThis.PSE ||= {});
  // Rules name items by number.
  const ids = new Map(Object.entries({
    anvil: 145, apple: 260, armor_stand: 416, arrow: 262, barrier: 166, beacon: 138, bed: 355, bedrock: 7, water: 9, lava: 11, blaze_rod: 369, boat: 333, bone: 352, bookshelf: 47, bow: 261, bread: 297,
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
  'white orange magenta light_blue yellow lime pink gray silver cyan purple blue brown green red black'.split(' ').forEach((c, i) => { ids.set(c === 'purple' ? 'undyed_shulker_box' : c + '_shulker_box', 219 + i); ids.set(c + '_glazed_terracotta', 235 + i); });
  // Blocks that can be held.
  for (const pair of `acacia_fence:192 acacia_fence_gate:187 acacia_stairs:163 activator_rail:157 birch_fence:189 birch_fence_gate:184 birch_stairs:135 bone_block:216 brick_stairs:108
    brown_mushroom:39 brown_mushroom_block:99 chain_command_block:211 chorus_flower:200 chorus_plant:199 clay:82 coal_ore:16 dark_oak_fence:191 dark_oak_fence_gate:186
    dark_oak_stairs:164 daylight_detector:151 deadbush:32 detector_rail:28 diamond_ore:56 emerald_ore:129 end_bricks:206 end_rod:198 fence:85 fence_gate:107 gold_ore:14
    grass_path:208 hardened_clay:172 hay_block:170 heavy_weighted_pressure_plate:148 iron_bars:101 iron_ore:15 iron_trapdoor:167 jungle_fence:190 jungle_fence_gate:185
    jungle_stairs:136 lapis_ore:21 light_weighted_pressure_plate:147 magma:213 mossy_cobblestone:48 mycelium:110 nether_brick:112 nether_brick_fence:113
    nether_brick_stairs:114 nether_wart_block:214 oak_stairs:53 purpur_pillar:202 stone_slab_4:205 purpur_stairs:203 quartz_ore:153 quartz_stairs:156 red_mushroom:40
    red_mushroom_block:100 red_nether_brick:215 red_sandstone_stairs:180 redstone_lamp:123 redstone_ore:73 repeating_command_block:210 sandstone_stairs:128 snow_layer:78
    spruce_fence:188 spruce_fence_gate:183 spruce_stairs:134 stone_brick_stairs:109 stone_slab_3:182 stone_slab2:182 purpur_slab:205 stone_stairs:67 trapdoor:96 tripwire_hook:131 vine:106 waterlily:111
    wooden_button:143 wooden_pressure_plate:72 yellow_flower:37 carpet:171 stained_hardened_clay:159 concrete:251 concrete_powder:252 sapling:6 wooden_slab:126 log2:162
    leaves:18 leaves2:161 sandstone:24 red_sandstone:179 quartz_block:155 cobblestone_wall:139 stone_slab:44 tallgrass:31 red_flower:38 double_plant:175 monster_egg:97`.split(/\s+/)) { const [name, id] = pair.split(':'); ids.set(name, +id); }


  // The string table the tutorial world carries (the text of one tutorial line). The game reads a table before the rules, so a real one goes first.
  const TABLE = Uint8Array.from(atob('AAAAAgAAACAAAAAAAQAZSURTX0NPTExFQ1RFRF9NVVNJQ19ESVNDUwAFY3MtQ1MAAABRAAVjcy1DWgAAAEcABWRhLURBAAAARQAFZGEtREsAAABFAAVkZS1ERQAAAEsABWVsLUVMAAAAYwAFZWwtR1IAAABmAAVlbi1FTgAAAEYABWVuLUdCAAAARgAFZXMtRVMAAABDAAVlcy1NWAAAAEMABWZpLUZJAAAARwAFZnItQ0EAAABIAAVmci1GUgAAAEgABWl0LUlUAAAAPgAFamEtSlAAAABRAAVrby1LUgAAAE8ABmxhLUxBUwAAAEQABW5iLU5PAAAARgAFbmwtTkwAAABMAAVuby1OTwAAAEYABXBsLVBMAAAARwAFcHQtQlIAAABNAAVwdC1QVAAAAEkABXJ1LVJVAAAAYQAFc2stU0sAAABHAAVzdi1TRQAAAEAABXN2LVNWAAAARQAFdHItVFIAAABLAAZ6aC1DSFQAAABPAAd6aC1IQU5TAAAASQAHemgtSEFOVAAAAEYAAAACAAAFY3MtQ1MAAAABAD/kvaDlt7Lnu4/mib7liLAgeypwcm9ncmVzcyp9IOW8oOWUseeJh++8iOWFsSB7KmdvYWwqfSDlvKDvvInvvIEAAAACAAAFY3MtQ1oAAAABADVOYcWhZWwganNpIHsqcHJvZ3Jlc3MqfSB6IHsqZ29hbCp9IGh1ZGVibsOtY2ggZGlza8WvIQAAAAIAAAVkYS1EQQAAAAEAM0R1IGhhciBmdW5kZXQgeypwcm9ncmVzcyp9IGFmIHsqZ29hbCp9IG11c2lrcGxhZGVyIQAAAAIAAAVkYS1ESwAAAAEAM0R1IGhhciBmdW5kZXQgeypwcm9ncmVzcyp9IGFmIHsqZ29hbCp9IE11c2lrIERpc2tzIQAAAAIAAAVkZS1ERQAAAAEAOUR1IGhhc3Qgeypwcm9ncmVzcyp9IHZvbiB7KmdvYWwqfSBTY2hhbGxwbGF0dGVuIGdlZnVuZGVuIQAAAAIAAAVlbC1FTAAAAAEAUc6Iz4fOtc+EzrUgzrLPgc61zrkgeypwcm9ncmVzcyp9IM6xz4DPjCB7KmdvYWwqfSDOlM6vz4POus6/z4XPgiDOnM6/z4XPg865zrrOrs+CIQAAAAIAAAVlbC1HUgAAAAEAVM6Sz4HOrs66zrXPgiB7KnByb2dyZXNzKn0gzrHPgM+MIM+Ezr/Phc+CIHsqZ29hbCp9IM6czr/Phc+DzrnOus6/z43PgiDOlM6vz4POus6/z4XPggAAAAIAAAVlbi1FTgAAAAEANFlvdSBoYXZlIGZvdW5kIHsqcHJvZ3Jlc3MqfSBvZiB7KmdvYWwqfSBNdXNpYyBEaXNjcyEAAAACAAAFZW4tR0IAAAABADRZb3UgaGF2ZSBmb3VuZCB7KnByb2dyZXNzKn0gb2Ygeypnb2FsKn0gTXVzaWMgRGlzY3MhAAAAAgAABWVzLUVTAAAAAQAxwqFIYXMgZW5jb250cmFkbyB7KnByb2dyZXNzKn0gZGUgeypnb2FsKn0gZGlzY29zIQAAAAIAAAVlcy1NWAAAAAEAMcKhSGFzIGVuY29udHJhZG8geypwcm9ncmVzcyp9IGRlIHsqZ29hbCp9IGRpc2NvcyEAAAACAAAFZmktRkkAAAABADVPbGV0IGzDtnl0w6RueXQgeypwcm9ncmVzcyp9L3sqZ29hbCp9IG11c2lpa2tpbGV2ecOkIQAAAAIAAAVmci1DQQAAAAEANlZvdXMgYXZleiB0cm91dsOpIHsqcHJvZ3Jlc3MqfcKgLyB7KmdvYWwqfcKgZGlzcXVlc8KgIQAAAAIAAAVmci1GUgAAAAEANlZvdXMgYXZleiB0cm91dsOpIHsqcHJvZ3Jlc3MqfcKgLyB7KmdvYWwqfcKgZGlzcXVlc8KgIQAAAAIAAAVpdC1JVAAAAAEALEhhaSB0cm92YXRvIHsqcHJvZ3Jlc3MqfSBkaXNjaGkgc3Ugeypnb2FsKn0hAAAAAgAABWphLUpQAAAAAQA/6Z+z5qW944OH44Kj44K544Kv44KS6KaL44Gk44GR44G+44GX44GfICh7KnByb2dyZXNzKn0veypnb2FsKn0pAAAAAgAABWtvLUtSAAAAAQA97J2M7JWFIOuUlOyKpO2BrCB7KnByb2dyZXNzKn0veypnb2FsKn3snqXsnYQg7LC+7JWY7Iq164uI64ukIQAAAAIAAAZsYS1MQVMAAAABADHCoUhhcyBlbmNvbnRyYWRvIHsqcHJvZ3Jlc3MqfSBkZSB7KmdvYWwqfSBkaXNjb3MhAAAAAgAABW5iLU5PAAAAAQA0RHUgaGFyIGZ1bm5ldCB7KnByb2dyZXNzKn0gYXYgeypnb2FsKn0gbXVzaWtrcGxhdGVyIQAAAAIAAAVubC1OTAAAAAEAOkplIGhlYnQgeypwcm9ncmVzcyp9IHZhbiB7KmdvYWwqfSBNdXppZWtzY2hpanZlbiBnZXZvbmRlbiEAAAACAAAFbm8tTk8AAAABADREdSBoYXIgZnVubmV0IHsqcHJvZ3Jlc3MqfSBhdiB7KmdvYWwqfSBtdXNpa2twbGF0ZXIhAAAAAgAABXBsLVBMAAAAAQA1Wm5hbGF6xYJlxZsgeypwcm9ncmVzcyp9IHogeypnb2FsKn0gcMWCeXQgbXV6eWN6bnljaCEAAAACAAAFcHQtQlIAAAABADtWb2PDqiBlbmNvbnRyb3Ugeypwcm9ncmVzcyp9IGRlIHsqZ29hbCp9IGRpc2NvcyBkZSBtw7pzaWNhIQAAAAIAAAVwdC1QVAAAAAEAN0VuY29udHJhc3RlIHsqcHJvZ3Jlc3MqfSBkZSB7KmdvYWwqfSBEaXNjb3MgZGUgTcO6c2ljYSEAAAACAAAFcnUtUlUAAAABAE/QktGLINC90LDRiNC70Lggeypwcm9ncmVzcyp9INC40Lcgeypnb2FsKn0g0JzRg9C30YvQutCw0LvRjNC90YvRhSDQlNC40YHQutC+0LIhAAAAAgAABXNrLVNLAAAAAQA1TmHFoWllbCBzaSB7KnByb2dyZXNzKn0geiB7KmdvYWwqfSBodWRvYm7DvWNoIGRpc2tvdiEAAAACAAAFc3YtU0UAAAABAC5EdSBoYXIgaGl0dGF0IHsqcHJvZ3Jlc3MqfSBhdiB7KmdvYWwqfSBza2l2b3IhAAAAAgAABXN2LVNWAAAAAQAzRHUgaGFyIGhpdHRhdCB7KnByb2dyZXNzKn0gYXYgeypnb2FsKn0gbXVzaWtza2l2b3IhAAAAAgAABXRyLVRSAAAAAQA5eypnb2FsKn0gTcO8emlrIFBsYcSfxLFuZGFuIHsqcHJvZ3Jlc3MqfSB0YW5lc2luaSBidWxkdW4hAAAAAgAABnpoLUNIVAAAAAEAPOS9oOW3sue2k+aJvuWIsCB7KnByb2dyZXNzKn0g5by15ZSx54mHICjlhbEgeypnb2FsKn0g5by1Ke+8gQAAAAIAAAd6aC1IQU5TAAAAAQA15oKo5om+5Yiw5LqGIHsqcHJvZ3Jlc3MqfS97KmdvYWwqfSDlvKDpn7PkuZDllLHniYfvvIEAAAACAAAHemgtSEFOVAAAAAEAMuaCqOW3sue2k+aJvuWIsCB7KnByb2dyZXNzKn0veypnb2FsKn0g5by15ZSx54mH77yB'), c => c.charCodeAt(0));
  const adler = b => { let x = 1, y = 0; for (const v of b) { x = (x + v) % 65521; y = (y + x) % 65521; } return ((y << 16) | x) >>> 0; };
  // The game's run-length escape: 255 then n under 3 is n + 1 copies of 255, otherwise 255, n, v is n + 1 copies of v. Only the escape for 255 is needed here.
  const escape = b => { const o = []; for (const v of b) v === 255 ? o.push(255, 0) : o.push(v); return o; };
  const unescape = b => { const o = []; for (let i = 0; i < b.length;) { const v = b[i++]; if (v !== 255) { o.push(v); continue; } const n = b[i++]; if (n < 3) for (let k = 0; k <= n; k++) o.push(255); else { const c = b[i++]; for (let k = 0; k <= n; k++) o.push(c); } } return Uint8Array.from(o); };
  // zlib with stored blocks: no compression, which the game reads like any other.
  const store = b => {
    const o = [0x78, 0x01];
    for (let at = 0; ; at += 65535) {
      const n = Math.min(65535, b.length - at), last = at + n >= b.length ? 1 : 0;
      o.push(last, n & 255, n >> 8, ~n & 255, (~n >> 8) & 255);
      for (let i = 0; i < n; i++) o.push(b[at + i]);
      if (last) break;
    }
    const a = adler(b); o.push(a >>> 24, a >> 16 & 255, a >> 8 & 255, a & 255);
    return o;
  };
  // The reverse, for streams made by store(). Anything compressed gives null.
  const unstore = z => {
    if (z[0] !== 0x78 || z[1] !== 0x01) return null;
    const o = []; let i = 2;
    for (;;) {
      if (i + 5 > z.length || (z[i] & 6)) return null;
      const last = z[i] & 1, n = z[i + 1] | z[i + 2] << 8;
      if ((z[i + 3] | z[i + 4] << 8) !== (~n & 65535) || i + 5 + n > z.length) return null;
      for (let k = 0; k < n; k++) o.push(z[i + 5 + k]);
      i += 5 + n;
      if (last) break;
    }
    return Uint8Array.from(o);
  };
  const rule = (name, params, rules = []) => ({ name, params, rules });
  // The rules keep an item's number, amount, damage and enchantments, and nothing else. Without these an item is of no use, so it is not given.
  const NEEDS = ['Potion', 'CustomPotionEffects', 'EntityTag', 'BlockEntityTag'], KEPT = ['ench', 'CustomPotionColor'];
  const extras = it => Object.keys(PSE.players?.itemToTag(it).v.tag?.v || {});
  // The game puts an enchantment only on what it is meant for, and leaves out the others without a word. Seen on a PS4: glass and flowers lose theirs.
  const ARMOR = /_(helmet|chestplate|leggings|boots)$/, DIG = /_(pickaxe|axe|shovel)$/;
  const FITS = [[[0, 1, 3, 4, 7], ARMOR], [[5, 6], /_helmet$/], [[2, 8, 9], /_boots$/], [[16, 17, 18, 19, 20, 21, 22], /_sword$/], [[32, 33, 35], DIG], [[48, 49, 50, 51], /^bow$/], [[61, 62], /^fishing_rod$/],
    [[10], /_(helmet|chestplate|leggings|boots)$|^elytra$/], [[34, 70, 71], /_(helmet|chestplate|leggings|boots|pickaxe|axe|shovel|sword|hoe)$|^(bow|fishing_rod|elytra|shield|shears|flint_and_steel|carrot_on_a_stick)$/]];
  const nameOf = id => { const s = String(id).replace('minecraft:', ''); return /^\d+$/.test(s) ? [...ids].find(([, n]) => n === +s)?.[0] || s : s; };
  const takes = it => (it.ench || []).every(e => FITS.some(([list, re]) => list.includes(+e.id) && re.test(nameOf(it.id))));
  // Whether a new player gets this item just as it is.
  const whole = it => (/^\d+$/.test(nameOf(it.id)) || ids.has(nameOf(it.id))) && extras(it).every(k => k === 'ench') && takes(it);
  // Gives back the items new players do not get (skipped), and the ones that arrive without their name or powers (plain).
  function write(items, spawn) {
    const skipped = [], plain = [], give = [];
    for (const it of items) {
      const short = String(it.id).replace('minecraft:', ''), id = /^\d+$/.test(short) ? +short : ids.get(short);
      const has = extras(it);
      if (id == null || has.some(k => NEEDS.includes(k))) { skipped.push(it.id); continue; }
      if (has.some(k => !KEPT.includes(k)) || !takes(it)) plain.push(it.id);
      const slot = WORN_SLOTS[it.slot] ?? it.slot;
      const params = { itemId: id, quantity: it.count || 1, auxValue: it.damage || 0, dataTag: 0, ...(slot >= 0 && slot <= 40 ? { slot } : {}) };
      give.push(rule('AddItem', params, (it.ench || []).map(e => rule('AddEnchantment', { enchantmentId: e.id, enchantmentLevel: e.lvl }))));
    }
    const tree = [rule('LevelRules', {}, [rule('UpdatePlayer', { ...at(spawn), yRot: 0 }, give)])];
    return { bytes: encode(tree), skipped, plain };
  }
  // What is worn or in the off hand, as the game numbers the places of an inventory: 36 for the feet up to 39 for the head, then the off hand.
  const WORN_SLOTS = { 100: 36, 101: 37, 102: 38, 103: 39, '-106': 40 }, GRID_SLOTS = Object.fromEntries(Object.entries(WORN_SLOTS).map(([grid, n]) => [n, +grid]));
  const at = spawn => ({ spawnX: spawn[0], spawnY: spawn[1], spawnZ: spawn[2] });
  function encode(tree) {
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
    short(2); out.push(0); int(0); int(0);
    int(names.length); names.forEach(str);
    int(0);
    put(tree);
    // The string table goes first, then the rules, packed and wrapped in the header.
    const content = [TABLE.length >>> 24, TABLE.length >> 16 & 255, TABLE.length >> 8 & 255, TABLE.length & 255, ...TABLE, ...out];
    const z = store(Uint8Array.from(escape(content))), head = [0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 3];
    const be = n => [n >>> 24, n >> 16 & 255, n >> 8 & 255, n & 255];
    return Uint8Array.from([...head, ...be(z.length), ...be(content.length), ...z]);
  }
  // Reads the kind written here, and what the PS4 makes of it when it saves the world. Throws on anything else.
  function read(b) {
    // The wrapped file: pull the rules out from behind the header and the string table.
    if (b[0] === 0 && b[1] === 1 && b[10] === 3) {
      const n = (b[11] << 24 | b[12] << 16 | b[13] << 8 | b[14]) >>> 0, size = (b[15] << 24 | b[16] << 16 | b[17] << 8 | b[18]) >>> 0, packed = b.subarray(19, 19 + n);
      // The escape can make it longer than what it holds, but never more than twice as long.
      const z = unstore(packed) || (size < 1 << 22 && PSE.inflate?.(packed, size * 2, true));
      if (!z) throw new Error('Not a plain rules file');
      const c = unescape(z), t = (c[0] << 24 | c[1] << 16 | c[2] << 8 | c[3]) >>> 0;
      return readInner(c.subarray(4 + t));
    }
    return readInner(b);
  }
  function readInner(b) {
    if (b[0] !== 0 || (b[1] !== 1 && b[1] !== 2) || b[2] !== 0) throw new Error('Not a plain rules file');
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
  // MapOptions is what the PS4 adds to every world it saves.
  const ours = b => { try { const t = read(b); return t.length > 0 && t.every(l => (l.name === 'MapOptions' && !l.rules.length) || (l.name === 'LevelRules' && l.rules.every(r => r.name === 'UpdatePlayer'))); } catch { return false; } };
  // The same loot, with new players starting somewhere else.
  const respawn = (bytes, spawn) => encode(read(bytes).map(l => ({ ...l, rules: l.rules.map(u => ({ ...u, params: { ...u.params, ...at(spawn) } })) })));
  const FILE = 'requiredGameRules.grf';
  // The loot in a rules file, as the items the grid shows.
  function items(bytes) {
    const names = new Map(), list = [];
    for (const [name, id] of ids) if (!names.has(id)) names.set(id, name);
    for (const { params: p, rules } of read(bytes).flatMap(l => l.rules).flatMap(u => u.rules)) {
      if (p.itemId == null) continue;
      list.push({
        slot: p.slot == null || p.slot < 0 ? null : GRID_SLOTS[p.slot] ?? +p.slot, id: names.has(+p.itemId) ? 'minecraft:' + names.get(+p.itemId) : String(p.itemId), count: +(p.quantity || 1), damage: +(p.auxValue || 0),
        name: '', lore: [], ench: rules.map(e => ({ id: +e.params.enchantmentId, lvl: +e.params.enchantmentLevel })), unbreakable: false, potion: [], attrs: [], inside: [], spawns: '', brew: '', tint: null, mob: '',
      });
    }
    return seat(list);
  }
  // Gives every item without a place one.
  function seat(list) {
    // Older files name no slot for what is worn: it goes back where it is worn, or else to the first free place.
    const WORN = [[/_helmet$/, 103], [/_chestplate$|:elytra$/, 102], [/_leggings$/, 101], [/_boots$/, 100], [/:shield$/, -106]], taken = new Set(list.map(i => i.slot));
    for (const it of list) if (it.slot == null) {
      const free = s => s != null && !taken.has(s);
      it.slot = [WORN.find(([re]) => re.test(it.id))?.[1], ...Array.from({ length: 36 }, (_, i) => i)].find(free) ?? 0;
      taken.add(it.slot);
    }
    return list;
  }
  // What the loot grid shows for a save. It follows the rules file, through undo and redo too. A list put in is remembered for the file it made,
  // because the file does not hold everything: a potion in the grid can still be given to players who already joined.
  function grid(archive) {
    const seen = new Map();
    const file = () => { const b = archive.has(FILE) ? archive.get(FILE) : null; return b && ours(b) ? b : null; };
    // What the villager at spawn has belongs to the loot, and the ticket for it does not.
    const stock = b => (b && PSE.tickets && items(b).some(i => i.id === PSE.tickets.TICKET) ? PSE.tickets.stock(archive) : []);
    const key = b => String(b) + JSON.stringify(stock(b), (k, v) => (typeof v === 'bigint' ? String(v) : v));
    const together = b => { const list = items(b), more = stock(b); if (more.length) list.splice(list.findLastIndex(i => i.id === PSE.tickets.TICKET), 1); return seat([...list, ...structuredClone(more)]); };
    return {
      get() { const b = file(), k = key(b); if (!seen.has(k)) seen.set(k, b ? together(b) : []); return seen.get(k); },
      put(list) { seen.set(key(file()), list); },
    };
  }
  PSE.gamerules = { ids, FILE, whole, write, read, ours, respawn, items, grid };
})();
