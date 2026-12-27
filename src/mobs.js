// Mobs, villagers, armor stands, boats, minecarts and paintings, taken from any world and put in any other. Item frames are in wallmaps.js.
// A mob between versions is { id, pos, rot, data, ... }: its name as Java 1.11 and the PS4 have it, and in data the plain values both keep under the same key.
// Its items are as the PS4 keeps them.
(() => {
  const PSE = (globalThis.PSE ||= {});
  const N = () => PSE.nbt, bare = s => String(s ?? '').replace(/^minecraft:/, ''), words = s => s.trim().split(/\s+/);
  const FILES = { 0: 'entities.dat', '-1': 'DIM-1entities.dat', 1: 'DIM1/entities.dat' };
  const num = v => (v === undefined || v === null || Number.isNaN(Number(v)) ? undefined : Number(v));

  // ---- Names ----
  // Up to Java 1.10, by the name of 1.11. A name with a colon is a kind of that mob, set by the tag beside it.
  const OLD = { bat: 'Bat', blaze: 'Blaze', cave_spider: 'CaveSpider', chicken: 'Chicken', cow: 'Cow', creeper: 'Creeper', enderman: 'Enderman', endermite: 'Endermite', ghast: 'Ghast', giant: 'Giant', guardian: 'Guardian',
    horse: 'EntityHorse', magma_cube: 'LavaSlime', mooshroom: 'MushroomCow', ocelot: 'Ozelot', pig: 'Pig', polar_bear: 'PolarBear', rabbit: 'Rabbit', sheep: 'Sheep', shulker: 'Shulker', silverfish: 'Silverfish', skeleton: 'Skeleton',
    slime: 'Slime', snowman: 'SnowMan', spider: 'Spider', squid: 'Squid', villager: 'Villager', villager_golem: 'VillagerGolem', witch: 'Witch', wither: 'WitherBoss', wolf: 'Wolf', zombie: 'Zombie', zombie_pigman: 'PigZombie',
    armor_stand: 'ArmorStand', boat: 'Boat', ender_crystal: 'EnderCrystal', painting: 'Painting', area_effect_cloud: 'AreaEffectCloud',
    minecart: 'MinecartRideable', chest_minecart: 'MinecartChest', hopper_minecart: 'MinecartHopper', tnt_minecart: 'MinecartTNT', furnace_minecart: 'MinecartFurnace' };
  const FROM_OLD = Object.fromEntries(Object.entries(OLD).map(([k, v]) => [v, k]));
  const HORSES = ['horse', 'donkey', 'mule', 'zombie_horse', 'skeleton_horse'], SKELETONS = ['skeleton', 'wither_skeleton', 'stray'];
  const RENAMED = { zombified_piglin: 'zombie_pigman', iron_golem: 'villager_golem', snow_golem: 'snowman', evoker: 'evocation_illager', vindicator: 'vindication_illager', illusioner: 'illusion_illager', end_crystal: 'ender_crystal' };
  // The first Java version to have each. What is not here is in none of the versions that are written.
  const SINCE = { 7: words('bat blaze cave_spider chicken cow creeper enderman ghast giant horse donkey mule zombie_horse skeleton_horse magma_cube mooshroom ocelot pig sheep silverfish skeleton wither_skeleton slime snowman spider squid villager villager_golem witch wither wolf zombie zombie_villager zombie_pigman boat ender_crystal painting minecart chest_minecart hopper_minecart tnt_minecart furnace_minecart'),
    8: words('rabbit guardian elder_guardian endermite armor_stand'), 9: words('shulker area_effect_cloud'), 10: words('husk stray polar_bear'), 11: words('llama evocation_illager vindication_illager vex'), 12: words('parrot illusion_illager') };
  const JAVA = new Map(Object.entries(SINCE).flatMap(([v, l]) => l.map(n => [n, +v])));
  const SEA = words('dolphin turtle drowned phantom cod salmon pufferfish tropical_fish'), LATE = words('panda pillager ravager');
  const THINGS = new Set(words('armor_stand boat ender_crystal painting area_effect_cloud minecart chest_minecart hopper_minecart tnt_minecart furnace_minecart'));
  // What passes by unsaid: things that last a moment, and the dragon, which the End makes itself.
  const PASSING = /^(item|xp_orb|experience_orb|arrow|spectral_arrow|falling_block|tnt|snowball|egg|ender_pearl|fireball|small_fireball|dragon_fireball|wither_skull|potion|splash_potion|lingering_potion|xp_bottle|experience_bottle|eye_of_ender(_signal)?|fireworks?_rocket|firework_rocket|fishing_(bobber|hook)|lightning_bolt|llama_spit|shulker_bullet|evo(ker|cation)_fangs?|trident|thrown_trident|leash_knot|ender_dragon|area_effect_cloud|(glow_)?item_frame|ItemFrame|Item|XPOrb|Arrow|FallingSand|PrimedTnt|player|marker|interaction|.*_display|.*wind_charge.*|spawner_minecart|command_block_minecart|commandblock_minecart|elder_guardian_ghost|agent)$/;

  // The name a mob of any Java version has here, or null when there is no such mob.
  const named = name => { const n = FROM_OLD[name] || bare(name), id = RENAMED[n] || (n === 'cat' ? 'ocelot' : n === 'trader_llama' ? 'llama' : n); return id !== 'illusion_illager' && (JAVA.has(id) || SEA.includes(id) || LATE.includes(id)) ? id : null; };

  // ---- What is kept ----
  // Plain values that every Java-like version keeps under one name, and the kind of number each is.
  const KEEP = Object.fromEntries(Object.entries({
    B: 'Color CollarColor Sheared Saddle Tame ChestedHorse powered PlayerCreated Pumpkin Peek ShowArms NoBasePlate Small Marker Invisible ShowBottom BatFlags CustomNameVisible NoAI Silent NoGravity Invulnerable PersistenceRequired CanPickUpLoot Glowing Bred EatingHaystack Johnny HasEgg FromBucket',
    I: 'Variant RabbitType CatType Strength Size DisabledSlots Duration WaitTime ReapplicationDelay', F: 'Radius RadiusOnUse RadiusPerTick', S: 'Anger',
  }).flatMap(([t, l]) => words(l).map(k => [k, t])));
  const ATTRS = { max_health: 'generic.maxHealth', knockback_resistance: 'generic.knockbackResistance', movement_speed: 'generic.movementSpeed', attack_damage: 'generic.attackDamage', armor: 'generic.armor', armor_toughness: 'generic.armorToughness', follow_range: 'generic.followRange', jump_strength: 'horse.jumpStrength' };
  const ATTR_ID = { max_health: 0, knockback_resistance: 2, movement_speed: 3, attack_damage: 4, armor: 8, armor_toughness: 9 };
  const attrName = a => { const n = a.ID !== undefined ? Object.keys(ATTR_ID).find(k => ATTR_ID[k] === num(a.ID)) : bare(a.id ?? a.Name).replace(/^(generic|horse|zombie)\./, '').replace(/[A-Z]/g, c => '_' + c.toLowerCase()); return ATTRS[n] ? n : null; };
  // How much life each has when a world does not say.
  const LIFE = { chicken: 4, cow: 10, pig: 10, sheep: 8, wolf: 8, ocelot: 10, cat: 10, rabbit: 3, mooshroom: 10, horse: 22, donkey: 22, mule: 22, skeleton_horse: 15, zombie_horse: 15, llama: 22, parrot: 6, polar_bear: 30, bat: 6, squid: 10, spider: 16, cave_spider: 12, enderman: 40, endermite: 8, silverfish: 8,
    ghast: 10, witch: 26, guardian: 30, elder_guardian: 80, shulker: 30, vindication_illager: 24, evocation_illager: 24, vex: 14, villager_golem: 100, snowman: 4, turtle: 30, dolphin: 10, cod: 3, salmon: 3, pufferfish: 3, tropical_fish: 3, pillager: 24, ravager: 100, wither: 300, giant: 100, armor_stand: 20, ender_crystal: 1 };
  const life = m => m.attrs.max_health ?? (/^(slime|magma_cube)$/.test(m.id) ? ((m.data.Size || 0) + 1) ** 2 : LIFE[m.id] ?? 20);

  // The trades of old: a profession and a career in it. The same people since 1.14, and the number Bedrock gives them.
  const JOBS = [['none', 0, 0, 0], ['farmer', 0, 1, 1], ['fisherman', 0, 2, 2], ['shepherd', 0, 3, 3], ['fletcher', 0, 4, 4], ['librarian', 1, 1, 5], ['cartographer', 1, 2, 6], ['cleric', 2, 1, 7], ['armorer', 3, 1, 8], ['weaponsmith', 3, 2, 9], ['toolsmith', 3, 3, 10], ['butcher', 4, 1, 11], ['leatherworker', 4, 2, 12], ['mason', 3, 3, 13], ['nitwit', 5, 1, 14]];
  const jobOf = (prof, career) => (JOBS.find(j => j[1] === prof && j[2] === career) || (career ? null : JOBS.find(j => j[1] === prof && j[2] === 1)) || JOBS[0])[0];
  const job = name => JOBS.find(j => j[0] === name) || JOBS[0];

  // The paintings, and how many blocks wide and high each is.
  const ART = Object.fromEntries(words('Kebab:1x1 Aztec:1x1 Alban:1x1 Aztec2:1x1 Bomb:1x1 Plant:1x1 Wasteland:1x1 Pool:2x1 Courbet:2x1 Sea:2x1 Sunset:2x1 Creebet:2x1 Wanderer:1x2 Graham:1x2 Match:2x2 Bust:2x2 Stage:2x2 Void:2x2 SkullAndRoses:2x2 Wither:2x2 Fighters:4x2 Pointer:4x4 Pigscene:4x4 BurningSkull:4x4 Skeleton:4x3 DonkeyKong:4x3').map(x => { const [n, s] = x.split(':'); return [n, s.split('x').map(Number)]; }));
  const artNamed = s => { const n = bare(s).replace(/_/g, '').toLowerCase(); return Object.keys(ART).find(k => k.toLowerCase() === n) || null; };
  const STEP = [[0, 1], [-1, 0], [0, -1], [1, 0]], WOODS = ['oak', 'spruce', 'birch', 'jungle', 'acacia', 'dark_oak'];

  // ---- Reading ----
  const three = l => l?.length === 3 && [...l].every(x => Number.isFinite(Number(x)));
  const base = (id, v) => ({ id, pos: [...v.Pos].map(Number), rot: v.Rotation?.length === 2 ? [...v.Rotation].map(Number) : [0, 0], data: {}, attrs: {}, gear: [], hands: [], items: [] });
  // One Java-like entity as plain values, and those that ride on it. turn: makes a PS4 item of one of theirs. miss(name): one that no other version has.
  function plain(v, dataVersion, turn, out, miss) {
    for (const p of v.Passengers || []) if (p?.id) plain(three(p.Pos) ? p : { ...p, Pos: v.Pos }, dataVersion, turn, out, miss);
    if (!v.id || !three(v.Pos)) return;
    let id = FROM_OLD[v.id] || bare(v.id);
    id = RENAMED[id] || id;
    const wood = /^(.*?)_(chest_)?(?:boat|raft)$/.exec(id);
    if (wood || id === 'chest_boat') id = 'boat';
    if (v.id === 'EntityHorse') id = HORSES[v.Type] || 'horse';
    if (v.id === 'Skeleton') id = SKELETONS[v.SkeletonType] || 'skeleton';
    if (v.id === 'Guardian' && v.Elder) id = 'elder_guardian';
    if (v.id === 'Zombie') { if (v.ZombieType === 6) id = 'husk'; else if (v.ZombieType > 0 || v.IsVillager) id = 'zombie_villager'; }
    if (id === 'cat') id = 'ocelot';
    if (id === 'trader_llama') id = 'llama';
    // A cloud only lasts when it is there to hold up a name.
    const sign = id === 'area_effect_cloud' && v.CustomName;
    if (!sign && PASSING.test(id)) return;
    if (!JAVA.has(id) && !SEA.includes(id) && !LATE.includes(id)) { if (v.Pos[1] >= 0 && v.Pos[1] < 256) miss(id); return; }
    const m = base(id, v), d = m.data;
    if (id === 'painting') {
      const art = artNamed(v.Motive ?? v.variant ?? v.Variant), old = v.Direction !== undefined && v.Facing === undefined, at = v.block_pos ? [...v.block_pos] : [v.TileX, v.TileY, v.TileZ];
      const face = old ? v.Direction : v.facing ?? v.Facing;
      if (!art || !(face >= 0 && face < 4) || !at.every(Number.isInteger)) { miss('painting'); return; }
      // Up to 1.7 the block named is the one behind it.
      if (old) { at[0] += STEP[face][0]; at[2] += STEP[face][1]; }
      out.push({ ...m, art, face, at }); return;
    }
    for (const k in KEEP) if (typeof v[k] === 'number' || typeof v[k] === 'bigint') d[k] = Number(v[k]);
    // The colour of a collar was counted backwards before 1.13, and still is on the consoles.
    if (d.CollarColor !== undefined && dataVersion >= 1451) d.CollarColor = 15 - d.CollarColor;
    const name = PSE.javachunk.plainText(v.CustomName);
    if (name) m.name = name;
    m.baby = !!num(v.IsBaby) || num(v.Age) < 0;
    if (num(v.Age) !== undefined && !sign) m.age = num(v.Age);
    m.hp = num(v.HealF ?? v.Health);
    for (const a of v.Attributes || v.attributes || []) { const n = attrName(a), b = num(a.Base ?? a.base); if (n && b !== undefined) m.attrs[n] = b; }
    const one = j => { const i = j && turn(j); if (!i || /^(minecraft:)?air$/.test(i.v.id?.v)) return null; const { Slot, ...rest } = i.v; return N().C(rest); };
    const wear = v.equipment || {}, q = v.Equipment;
    m.gear = [0, 1, 2, 3].map(i => one(q ? q[i + 1] : v.ArmorItems?.[i] ?? wear[['feet', 'legs', 'chest', 'head'][i]]));
    m.hands = [one(q ? q[0] : v.HandItems?.[0] ?? wear.mainhand), one(q ? null : v.HandItems?.[1] ?? wear.offhand)];
    m.items = (v.Items || []).map((j, i) => [num(PSE.mobs.slotOf(j)) ?? i, one(j)]).filter(x => x[1]);
    // A chest in a minecart nobody has opened yet.
    if (/^(chest|hopper)_minecart$/.test(id) && !m.items.length) { const list = PSE.javachunk.loot(typeof v.LootTable === 'object' ? v.LootTable?.v : v.LootTable); if (list) m.loot = list; }
    m.saddle = one(v.SaddleItem ?? wear.saddle);
    const body = one(v.ArmorItem ?? v.DecorItem ?? v.body_armor_item ?? wear.body);
    if (body) m[id === 'llama' ? 'decor' : 'barding'] = body;
    if (id === 'pig' && wear.saddle) d.Saddle = 1;
    if (id === 'ocelot') {
      const kind = v.variant !== undefined ? words('tabby black red siamese british_shorthair calico persian ragdoll white jellie all_black').indexOf(bare(v.variant)) : v.CatType;
      // Old cats came in three coats. The later ones get the nearest.
      d.CatType = bare(v.id) === 'cat' ? [2, 1, 2, 3, 1, 2, 3, 3, 3, 1, 1][kind] ?? 1 : v.CatType || 0;
    }
    if (id === 'parrot' && d.Variant === undefined) d.Variant = 0;
    if (id === 'boat') m.wood = Math.max(0, WOODS.indexOf(bare(v.Type || wood?.[1])));
    if (id === 'creeper' && !d.powered) delete d.powered;
    if (id === 'snowman' && d.Pumpkin === undefined) d.Pumpkin = 1;
    if (id === 'armor_stand' && v.Pose) m.pose = Object.fromEntries(Object.entries(v.Pose).filter(([, l]) => three(l)).map(([k, l]) => [k, [...l].map(Number)]));
    if (v.ActiveEffects?.length) m.effects = v.ActiveEffects.filter(e => num(e.Id) !== undefined).map(e => ({ id: num(e.Id), level: num(e.Amplifier) || 0, time: num(e.Duration) || 0, ambient: num(e.Ambient) || 0, show: num(e.ShowParticles) ?? 1 }));
    if (id === 'villager' || id === 'zombie_villager') {
      const w = v.VillagerData;
      m.job = w ? bare(w.profession) : jobOf(v.ZombieType > 0 ? v.ZombieType - 1 : num(v.Profession ?? v.VillagerProfession) || 0, num(v.Career) || 0);
      m.level = w ? num(w.level) || 1 : num(v.CareerLevel);
      m.trades = (v.Offers?.Recipes || []).map(r => ({ buy: one(r.buy), buyB: one(r.buyB), sell: one(r.sell), uses: num(r.uses) || 0, max: num(r.maxUses) ?? 7, xp: num(r.rewardExp) ?? 1 })).filter(t => t.buy && t.sell);
    }
    // Whose pet it is only means something from one Java world to another.
    const own = v.Owner ?? v.OwnerUUID;
    if (own) m.owner = typeof own === 'string' ? own : own.length === 4 ? [...own].map(x => (Number(x) >>> 0).toString(16).padStart(8, '0')).join('').replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5') : undefined;
    d.Sitting = num(v.Sitting) || 0;
    out.push(m);
  }
  const reader = lost => n => lost?.set(n, (lost.get(n) || 0) + 1);
  // The mobs among a Java chunk's entities, given as plain values.
  function fromJava(list, dataVersion, lost) {
    const out = [];
    for (const v of list || []) { try { plain(v, dataVersion || 0, PSE.javachunk.item, out, reader(lost)); } catch { /* a damaged mob is left out */ } }
    return out;
  }
  // A console tag as plain values. Its items stay as they are, since the rest of the site knows them that way.
  const isItem = c => c.t === 10 && c.v.id && (c.v.Count || c.v.Damage);
  const values = t => (t.t === 9 ? t.v.map(x => values(t.it === undefined || x?.t !== undefined ? x : { t: t.it, v: x })) : t.t === 10 ? (isItem(t) ? t : Object.fromEntries(Object.entries(t.v).map(([k, x]) => [k, values(x)]))) : t.v);
  const slotOf = j => (j?.t === 10 ? j.v.Slot?.v : j?.Slot);
  function fromConsole(files, lost) {
    const out = { 0: [], '-1': [], 1: [] };
    for (const [dim, name] of Object.entries(FILES)) {
      if (!(files.get(name)?.length > 4)) continue;
      let list = [];
      try { list = PSE.entities.read(files.get(name)).chunks.flatMap(k => k.tag.v.Entities?.v || []); } catch { continue; /* a damaged file has no mobs to give */ }
      for (const e of list) { try { plain(values(e), 0, j => (j.t === 10 ? j : null), out[dim], reader(lost)); } catch { /* a damaged mob is left out */ } }
    }
    return out;
  }

  // ---- Bedrock ----
  // Its name there, its groups when grown and when young. A group is what gives a mob its kind there, so one without them does nothing.
  const ROCK = {};
  for (const line of `bat bat|blaze blaze|cave_spider cave_spider|chicken chicken chicken_adult chicken_baby|cow cow cow_adult cow_baby|creeper creeper|donkey donkey donkey_adult donkey_baby|mule mule mule_adult mule_baby|horse horse horse_adult horse_baby
    |skeleton_horse skeleton_horse skeleton_horse_adult skeleton_horse_baby|zombie_horse zombie_horse horse_adult horse_baby|llama llama llama_adult llama_baby|elder_guardian elder_guardian|guardian guardian|enderman enderman enderman_calm|endermite endermite|evocation_illager evocation_illager|vindication_illager vindicator default_targeting
    |vex vex|ghast ghast|husk husk zombie_husk_adult zombie_husk_baby|magma_cube magma_cube|slime slime|mooshroom mooshroom cow_adult cow_baby|ocelot ocelot ocelot_adult ocelot_baby|cat cat cat_adult cat_baby|parrot parrot parrot_adult|pig pig pig_adult pig_baby|polar_bear polar_bear adult baby|rabbit rabbit adult baby
    |sheep sheep sheep_adult sheep_baby|shulker shulker|silverfish silverfish silverfish_calm|skeleton skeleton ranged_attack|stray stray ranged_attack|wither_skeleton wither_skeleton|snowman snow_golem|villager_golem iron_golem|spider spider spider_neutral|squid squid squid_adult|witch witch|wither wither|wolf wolf wolf_adult wolf_baby
    |villager villager_v2 adult baby|zombie zombie zombie_adult zombie_baby|zombie_villager zombie_villager_v2 adult baby|zombie_pigman zombie_pigman pig_zombie_adult pig_zombie_baby|dolphin dolphin dolphin_adult dolphin_baby|turtle turtle adult baby|drowned drowned adult_drowned baby_drowned|phantom phantom
    |cod cod|salmon salmon scale_normal|pufferfish pufferfish normal_puff|tropical_fish tropicalfish|panda panda panda_adult panda_baby|pillager pillager ranged_attack|ravager ravager hostile|armor_stand armor_stand|boat boat can_ride_default|ender_crystal ender_crystal|painting painting
    |minecart minecart|chest_minecart chest_minecart|hopper_minecart hopper_minecart hopper_active|tnt_minecart tnt_minecart inactive`.split('|')) { const [id, name, adult, baby] = words(line); ROCK[id] = { name, adult, baby }; }
  const FROM_ROCK = Object.fromEntries(Object.entries(ROCK).map(([k, r]) => [r.name, k]));
  Object.assign(FROM_ROCK, { villager: 'villager', zombie_villager: 'zombie_villager', trader_llama: 'llama', chest_boat: 'boat' });
  // These name their groups without the game's own prefix.
  const PLAIN = new Set(words('rabbit villager zombie_villager dolphin salmon'));
  const COATS = { horse: words('white creamy chestnut brown black gray darkbrown'), marks: words('none white_details white_fields white_dots black_dots'), rabbit: words('brown white black splotched desert salt'), parrot: words('red blue green cyan silver'), llama: words('creamy white brown gray'), panda: ['', 'lazy', 'worried', 'playful', 'brown', 'weak', 'aggressive'],
    shulker: words('black red green brown blue purple cyan silver gray pink lime yellow light_blue magenta orange white undyed'), cat: words('white tuxedo red siamese') };
  const TABLES = { weaponsmith: 'weapon_smith', toolsmith: 'tool_smith', leatherworker: 'leather_worker', mason: 'stone_mason' };
  const TIERS = [0, 10, 70, 150, 250];

  function fromBedrock(list, lost) {
    const out = [], miss = reader(lost), I = () => PSE.items;
    const one = j => { const i = j?.Name && j.Count !== 0 ? I().fromBedrock({ Count: 1, ...j }) : null, t = i && PSE.javachunk.item(i); if (!t) return null; const { Slot, ...rest } = t.v; return N().C(rest); };
    for (const v of list) try {
      const name = bare(v.identifier), id = FROM_ROCK[name];
      if (!three(v.Pos)) continue;
      if (!id) { if (!PASSING.test(name) && v.Pos[1] >= 0 && v.Pos[1] < 256) miss(name); continue; }
      const m = base(id === 'cat' ? 'ocelot' : id, v), d = m.data, has = g => (v.definitions || []).some(x => bare(String(x).replace(/^\+/, '')) === g), kind = num(v.Variant) || 0;
      if (id === 'painting') {
        const art = artNamed(v.Motif ?? v.Motive), face = v.Direction;
        if (!art || !(face >= 0 && face < 4)) { miss('painting'); continue; }
        out.push({ ...m, art, face, at: hung(m.pos, art, face) }); continue;
      }
      if (v.CustomName) { m.name = v.CustomName; d.CustomNameVisible = v.CustomNameVisible ? 1 : 0; }
      if (v.Persistent) d.PersistenceRequired = 1;
      if (v.Invulnerable) d.Invulnerable = 1;
      m.baby = !!v.IsBaby || (v.definitions || []).some(x => /(^\+|:|_)baby(_drowned)?$/.test(x));
      if (m.baby) m.age = Math.min(-1, num(v.Age) || -24000);
      for (const a of v.Attributes || []) {
        const n = bare(a.Name);
        if (n === 'health') { m.hp = num(a.Current); m.attrs.max_health = num(a.Max); } else if (n === 'horse.jump_strength') m.attrs.jump_strength = num(a.Base); else if (n === 'movement' && HORSES.includes(id)) m.attrs.movement_speed = num(a.Base);
      }
      // What is worn is listed from the head down.
      const worn = (v.Armor || []).map(one);
      m.gear = [3, 2, 1, 0].map(i => worn[i] || null);
      m.hands = [one(v.Mainhand?.[0]), one(v.Offhand?.[0])];
      const chest = (v.ChestItems || []).map((j, i) => [num(j.Slot) ?? i, one(j)]).filter(x => x[1]);
      if (HORSES.includes(id) || id === 'llama') {
        d.Tame = v.IsTamed ? 1 : 0;
        for (const [s, i] of chest) if (/saddle$/.test(i.v.id.v)) m.saddle ||= i; else if (/horse_?armor$/.test(i.v.id.v)) m.barding ||= i; else m.items.push([m.items.length + 2, i]);
        if (v.Chested) d.ChestedHorse = 1;
        m.gear = [];
        if (id === 'horse') d.Variant = kind | (num(v.MarkVariant) || 0) << 8;
        if (id === 'llama') { d.Variant = kind; d.Strength = num(v.Strength) || 3; }
      } else m.items = chest;
      if (id === 'pig' && v.Saddled) d.Saddle = 1;
      if (id === 'sheep') { d.Color = num(v.Color) || 0; d.Sheared = v.Sheared ? 1 : 0; }
      if (id === 'wolf' && v.Color !== undefined) d.CollarColor = 15 - v.Color;
      if (id === 'cat') d.CatType = [3, 1, 2, 3, 1, 2, 3, 3, 2, 1, 1][kind] ?? 1;
      if (id === 'rabbit') d.RabbitType = kind;
      if (id === 'parrot' || id === 'panda') d.Variant = kind;
      if (id === 'shulker') d.Color = kind === 16 ? 10 : 15 - kind;
      if (id === 'slime' || id === 'magma_cube') d.Size = Math.max(0, kind - 1);
      if (id === 'creeper' && has('charged_creeper')) d.powered = 1;
      if (id === 'snowman') d.Pumpkin = v.Sheared ? 0 : 1;
      if (id === 'villager_golem' && has('player_created')) d.PlayerCreated = 1;
      if (id === 'boat') m.wood = WOODS[kind] ? kind : 0;
      if (id === 'tropical_fish') d.Variant = (kind & 1) | (num(v.MarkVariant) || 0) << 8 | (v.Color & 255) << 16 | (v.Color2 & 255) << 24;
      if (id === 'villager' || id === 'zombie_villager') {
        m.job = /_v2$/.test(name) ? JOBS[kind]?.[0] || 'none' : jobOf(kind, 0);
        m.level = (num(v.TradeTier) || 0) + 1;
        m.trades = (v.Offers?.Recipes || []).map(r => ({ buy: one(r.buyA), buyB: one(r.buyB), sell: one(r.sell), uses: num(r.uses) || 0, max: num(r.maxUses) ?? 7, xp: r.rewardExp ? 1 : 0 })).filter(t => t.buy && t.sell);
      }
      out.push(m);
    } catch { /* a damaged mob is left out */ }
    return out;
  }
  // Where a painting hangs. Java names one of its blocks, Bedrock only its middle.
  function middle(at, art, face) {
    const [w, h] = ART[art], even = w % 2 === 0, side = even ? 0 : .5;
    const x = at[0] + (face === 0 && even ? 1 : 0), y = at[1] + (h % 2 ? 0 : 1), z = at[2] + (face === 1 && even ? 1 : 0);
    return [face === 1 ? x + .96875 : face === 3 ? x + .03125 : x + side, y + (h % 2 ? .5 : 0), face === 0 ? z + .03125 : face === 2 ? z + .96875 : z + side];
  }
  function hung(pos, art, face) {
    const [w, h] = ART[art], even = w % 2 === 0, side = even ? 0 : -.5, near = n => Math.floor(n + .01);
    const x = pos[0] + (face === 1 ? -.96875 : face === 3 ? -.03125 : side), y = pos[1] + (h % 2 ? -.5 : 0), z = pos[2] + (face === 0 ? -.03125 : face === 2 ? -.96875 : side);
    return [near(x) - (face === 0 && even ? 1 : 0), near(y) - (h % 2 ? 0 : 1), near(z) - (face === 1 && even ? 1 : 0)];
  }

  // ---- Writing ----
  const at = (pos, by) => pos.map((n, i) => n + by[i]);
  const shifted = (m, by) => ({ ...m, pos: at(m.pos, by), ...(m.at ? { at: at(m.at, by) } : {}) });
  // Mobs by the chunk they stand in, "x:z".
  function byChunk(list) {
    const out = new Map();
    for (const m of list || []) {
      if (!(m.pos[1] >= 0 && m.pos[1] < 256)) continue;
      const k = `${Math.floor(m.pos[0]) >> 4}:${Math.floor(m.pos[2]) >> 4}`;
      if (!out.has(k)) out.set(k, []);
      out.get(k).push(m);
    }
    return out;
  }
  // The tag of a Java-like version. v: its number after "1.", or 0 for a console. give: turns a PS4 item into one it has.
  function write(m, dim, v, give, pets) {
    const Nn = N(), old = v && v < 11, first = v && v < 9, d = m.data, slot = i => (i && give(i)) || Nn.C({}), t = {};
    let id = m.id;
    if (old) {
      if (HORSES.includes(id)) { t.Type = Nn.I(HORSES.indexOf(id)); id = 'horse'; }
      if (SKELETONS.includes(id)) { t.SkeletonType = Nn.B(SKELETONS.indexOf(id)); id = 'skeleton'; }
      if (id === 'elder_guardian' || id === 'guardian') { t.Elder = Nn.B(id === 'guardian' ? 0 : 1); id = 'guardian'; }
      if (id === 'husk') { t.ZombieType = Nn.I(6); id = 'zombie'; }
      if (id === 'zombie_villager') { if (v === 10) t.ZombieType = Nn.I(job(m.job)[1] + 1); else { t.IsVillager = Nn.B(1); t.VillagerProfession = Nn.I(job(m.job)[1]); } id = 'zombie'; }
    }
    Object.assign(t, { id: Nn.Str(old ? OLD[id] : 'minecraft:' + id), Pos: Nn.List(6, m.pos.map(Nn.D)), Motion: Nn.List(6, [0, 0, 0].map(Nn.D)), Rotation: Nn.List(5, m.rot.map(Nn.F)),
      FallDistance: Nn.F(0), OnGround: Nn.B(1), Dimension: Nn.I(dim), Fire: Nn.S(-1), Air: Nn.S(300), PortalCooldown: Nn.I(0) });
    if (!v) t.UUID = Nn.Str('ent' + [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join(''));
    if (m.art) {
      const back = v === 7 ? STEP[m.face] : [0, 0];
      return Nn.C({ ...t, OnGround: Nn.B(0), Rotation: Nn.List(5, [m.face * 90, 0].map(Nn.F)), Pos: Nn.List(6, middle(m.at, m.art, m.face).map(Nn.D)), Motive: Nn.Str(m.art), [v === 7 ? 'Direction' : 'Facing']: Nn.B(m.face), TileX: Nn.I(m.at[0] - back[0]), TileY: Nn.I(m.at[1]), TileZ: Nn.I(m.at[2] - back[1]) });
    }
    const kept = { ...d };
    if (!pets || !m.owner) delete kept.Sitting;
    for (const k in KEEP) if (kept[k] !== undefined) t[k] = Nn[KEEP[k]](kept[k]);
    if (m.name) { t.CustomName = Nn.Str(m.name); t.CustomNameVisible ||= Nn.B(0); }
    if (m.id === 'boat') { if (!v || v >= 9) t.Type = Nn.Str(WOODS[m.wood]); return Nn.C(t); }
    if (/minecart$/.test(m.id)) { if (/^(chest|hopper)_/.test(m.id)) t.Items = filled(m.items, give); if (m.loot && (!v || v >= 9)) { delete t.Items; t.LootTable = Nn.Str(m.loot); } return Nn.C(t); }
    if (m.id === 'ender_crystal') return Nn.C(t);
    if (m.id === 'area_effect_cloud') return Nn.C({ ...t, Particle: Nn.Str(''), Age: Nn.I(0), Duration: Nn.I(d.Duration || 2000000000) });
    const top = life(m), hp = m.hp ?? top;
    if (first) { t.HealF = Nn.F(hp); t.Health = Nn.S(Math.min(32767, Math.ceil(hp))); } else t.Health = Nn.F(hp);
    const attrs = { ...(top !== (LIFE[m.id] ?? 20) || m.attrs.max_health !== undefined ? { max_health: top } : {}), ...m.attrs };
    const list = Object.entries(attrs).filter(([k]) => v || ATTR_ID[k] !== undefined).map(([k, b]) => Nn.C({ ...(v ? { Name: Nn.Str(ATTRS[k]) } : { ID: Nn.I(ATTR_ID[k]) }), Base: Nn.D(b) }));
    if (list.length) t.Attributes = Nn.List(10, list);
    if (/^(zombie|husk|zombie_villager|zombie_pigman|drowned)$/.test(m.id)) t.IsBaby = Nn.B(m.baby ? 1 : 0);
    else if (m.age !== undefined || m.baby) t.Age = Nn.I(m.age ?? -24000);
    if ([...m.gear, ...m.hands].some(Boolean)) {
      const gear = [0, 1, 2, 3].map(i => slot(m.gear[i]));
      if (first) t.Equipment = Nn.List(10, [slot(m.hands[0]), ...gear]); else { t.ArmorItems = Nn.List(10, gear); t.HandItems = Nn.List(10, [0, 1].map(i => slot(m.hands[i]))); }
    }
    const lone = (k, i) => { const g = i && give(i); if (g) t[k] = g; };
    if (HORSES.includes(m.id) || m.id === 'llama') { lone('SaddleItem', m.saddle); lone('ArmorItem', m.barding); lone('DecorItem', m.decor); if (d.ChestedHorse) t.Items = filled(m.items, give); }
    if (m.pose) t.Pose = Nn.C(Object.fromEntries(Object.entries(m.pose).map(([k, l]) => [k, Nn.List(5, l.map(Nn.F))])));
    if (m.effects?.length) t.ActiveEffects = Nn.List(10, m.effects.map(e => Nn.C({ Id: Nn.B(e.id), Amplifier: Nn.B(e.level), Duration: Nn.I(e.time), Ambient: Nn.B(e.ambient), ShowParticles: Nn.B(e.show) })));
    if (pets && m.owner) { t[v >= 8 || /-/.test(m.owner) ? 'OwnerUUID' : 'Owner'] = Nn.Str(m.owner); t.Sitting = Nn.B(d.Sitting || 0); }
    if (m.id === 'zombie_villager' && !old) t.Profession = Nn.I(job(m.job)[1]);
    if (m.id === 'villager') {
      const [, prof, career] = job(m.job), deals = (m.trades || []).map(x => ({ ...x, buy: give(x.buy), buyB: x.buyB && give(x.buyB), sell: give(x.sell) })).filter((x, i) => x.buy && x.sell && !(m.trades[i].buyB && !x.buyB));
      t.Profession = Nn.I(prof);
      // Without a career the game takes the villager for a new one and rolls trades of its own over these.
      if (deals.length) {
        t.Career = Nn.I(career || 1); t.CareerLevel = Nn.I(m.level || 1);
        t.Offers = Nn.C({ Recipes: Nn.List(10, deals.map(x => Nn.C({ buy: x.buy, ...(x.buyB ? { buyB: x.buyB } : {}), sell: x.sell, uses: Nn.I(x.uses), maxUses: Nn.I(x.max), rewardExp: Nn.B(x.xp ? 1 : 0) }))) });
      } else if (career) t.Career = Nn.I(career);
    }
    return Nn.C(t);
  }
  const filled = (items, give) => { const Nn = N(), l = items.map(([s, i]) => { const g = give(i); return g && Nn.C({ ...g.v, Slot: Nn.B(s) }); }).filter(Boolean); return Nn.List(l.length ? 10 : 0, l); };

  function toJava(m, dim, version, lostItems, miss, pets = false) {
    const v = +version.split('.')[1];
    if (!(JAVA.get(m.id) <= v)) { miss(m.id); return null; }
    return write(m, dim, v, i => PSE.items.toJava(i, version, lostItems), pets);
  }
  // sea: whether this console's edition has the mobs of the Aquatic update. What came after it is taken out by PSE.consolewrite.
  function toConsoleTag(m, dim, sea, miss) {
    if (m.id === 'illusion_illager' || (!sea && (SEA.includes(m.id) || LATE.includes(m.id)))) { miss(m.id); return null; }
    return write(m, dim, 0, i => i);
  }
  let next = 1n;
  function toBedrock(m, dim, miss) {
    const Nn = N(), d = m.data, id = m.id === 'ocelot' && d.CatType ? 'cat' : m.id, r = ROCK[id];
    // Nothing is invisible there that has armor or a name to show, so a stand that only holds up a name would stand in the open.
    if (!r || (id === 'armor_stand' && d.Invisible)) { miss({ armor_stand: 'invisible armor stand', area_effect_cloud: 'floating name' }[id] || id); return null; }
    const serial = -(1n << 32n) + next++, groups = [m.baby && r.baby ? r.baby : r.adult].filter(Boolean), add = (...g) => groups.push(...g);
    const t = { identifier: Nn.Str('minecraft:' + r.name), UniqueID: Nn.L(serial), Rotation: Nn.List(5, m.rot.map(Nn.F)), Motion: Nn.List(5, [0, 0, 0].map(Nn.F)), Pos: Nn.List(5, m.pos.map(Nn.F)), OnGround: Nn.B(1), LastDimensionId: Nn.I(dim === -1 ? 1 : dim === 1 ? 2 : 0) };
    if (m.art) return Nn.C({ ...t, OnGround: Nn.B(0), Pos: Nn.List(5, middle(m.at, m.art, m.face).map(Nn.F)), Rotation: Nn.List(5, [m.face * 90, 0].map(Nn.F)), Motive: Nn.Str(m.art), Direction: Nn.B(m.face), definitions: Nn.List(8, [Nn.Str('+minecraft:painting')]) });
    const give = i => (i && PSE.items.toBedrock(i)) || Nn.C({ Name: Nn.Str(''), Count: Nn.B(0), Damage: Nn.S(0), WasPickedUp: Nn.B(0) }), one = i => { const { Slot, ...x } = give(i).v; return Nn.C(x); };
    const put = l => Nn.List(l.length ? 10 : 0, l.map(([s, i]) => Nn.C({ ...one(i).v, Slot: Nn.B(s) })));
    const dyed = (n, k = 'Variant', T = 'I') => { t[k] = Nn[T](n); };
    if (m.name) { t.CustomName = Nn.Str(m.name); t.CustomNameVisible = Nn.B(d.CustomNameVisible ? 1 : 0); }
    if (!THINGS.has(id)) {
      t.Persistent = Nn.B(d.PersistenceRequired || m.name ? 1 : 0); t.IsBaby = Nn.B(m.baby ? 1 : 0);
      if (m.baby && m.age !== undefined) t.Age = Nn.I(Math.max(-24000, m.age));
      if (!HORSES.includes(id) && id !== 'llama') t.Armor = Nn.List(10, [3, 2, 1, 0].map(i => one(m.gear[i])));
      t.Mainhand = Nn.List(10, [one(m.hands[0])]); t.Offhand = Nn.List(10, [one(m.hands[1])]);
      const top = life(m), hp = Math.min(top, m.hp ?? top), attr = (name, now, max, min = 0) => Nn.C({ Name: Nn.Str('minecraft:' + name), Base: Nn.F(max), Current: Nn.F(now), DefaultMax: Nn.F(max), DefaultMin: Nn.F(min), Max: Nn.F(max), Min: Nn.F(min) });
      t.Attributes = Nn.List(10, [attr('health', hp, top)]);
      if (HORSES.includes(id)) for (const [k, n] of [['movement_speed', 'movement'], ['jump_strength', 'horse.jump_strength']]) if (m.attrs[k] !== undefined) t.Attributes.v.push(Nn.C({ ...attr(n, m.attrs[k], 3.4028234663852886e38).v, Base: Nn.F(m.attrs[k]) }));
    }
    if (d.Invulnerable) t.Invulnerable = Nn.B(1);
    if (id === 'armor_stand') { t.Armor = Nn.List(10, [3, 2, 1, 0].map(i => one(m.gear[i]))); t.Mainhand = Nn.List(10, [one(m.hands[0])]); t.Offhand = Nn.List(10, [one(m.hands[1])]); }
    if (/^(chest|hopper)_minecart$/.test(id)) t.ChestItems = put(m.items);
    if (id === 'boat') dyed(m.wood);
    if (id === 'pig') { t.Saddled = Nn.B(d.Saddle ? 1 : 0); add(d.Saddle ? 'pig_saddled' : 'pig_unsaddled'); }
    if (id === 'sheep') { dyed(d.Color || 0, 'Color', 'B'); t.Sheared = Nn.B(d.Sheared ? 1 : 0); add('sheep_dyeable', ...(d.Sheared ? ['sheep_sheared', 'loot_sheared', 'rideable_sheared'] : ['loot_wooly', 'rideable_wooly'])); }
    if (id === 'mooshroom') add('mooshroom_red');
    if (id === 'wolf') { dyed(15 - (d.CollarColor ?? 1), 'Color', 'B'); dyed(0); add('wolf_wild', 'wolf_pale'); }
    if (id === 'cat') { dyed(d.CatType); add('cat_wild', 'cat_' + COATS.cat[d.CatType]); }
    if (id === 'ocelot') add('ocelot_wild');
    if (id === 'rabbit') { const n = COATS.rabbit[d.RabbitType] ? d.RabbitType : 1; dyed(n); add('coat_' + COATS.rabbit[n]); }
    if (id === 'parrot') { const n = COATS.parrot[d.Variant] ? d.Variant : 0; dyed(n); add('parrot_' + COATS.parrot[n], 'parrot_wild', 'parrot_not_riding_player'); }
    if (id === 'polar_bear') add(m.baby ? 'baby_wild' : 'adult_wild');
    if (id === 'panda' && d.Variant) { dyed(d.Variant); if (COATS.panda[d.Variant]) add('panda_' + COATS.panda[d.Variant]); }
    if (id === 'shulker') { const n = d.Color === undefined || d.Color === 10 || d.Color > 15 ? 16 : 15 - d.Color; dyed(n); add('shulker_' + COATS.shulker[n]); }
    if (id === 'slime' || id === 'magma_cube') { const n = d.Size >= 3 ? 4 : d.Size >= 1 ? 2 : 1; dyed(n); add('slime_' + { 1: 'small', 2: 'medium', 4: 'large' }[n], 'slime_calm'); }
    if (id === 'creeper' && d.powered) add('charged_creeper');
    if (id === 'snowman' && d.Pumpkin === 0) { t.Sheared = Nn.B(1); add('snowman_sheared'); }
    if (id === 'villager_golem') add(d.PlayerCreated ? 'player_created' : 'village_created');
    if (id === 'enderman') add('not_riding');
    if (id === 'tropical_fish') { const n = d.Variant || 0; dyed(n & 255); dyed(n >> 8 & 255, 'MarkVariant'); dyed(n >> 16 & 255, 'Color', 'B'); dyed(n >>> 24, 'Color2', 'B'); }
    if (HORSES.includes(id) || id === 'llama') {
      const own = id === 'zombie_horse' || id === 'horse' ? 'horse' : id, tame = d.Tame ? 1 : 0, saddle = m.saddle && id !== 'llama';
      t.IsTamed = Nn.B(tame);
      if (id === 'horse') { const coat = Math.min(6, (d.Variant || 0) & 255), marks = Math.min(4, (d.Variant || 0) >> 8); dyed(coat); dyed(marks, 'MarkVariant'); add('base_' + COATS.horse[coat], 'markings_' + COATS.marks[marks]); }
      if (id === 'llama') { const n = COATS.llama[d.Variant] ? d.Variant : 0, s = Math.min(5, Math.max(1, d.Strength || 3)); dyed(n); dyed(s, 'Strength'); dyed(5, 'StrengthMax'); add('llama_' + COATS.llama[n], 'strength_' + s); }
      if (id !== 'skeleton_horse') add(`${own}_${tame ? 'tamed' : 'wild'}`);
      if (saddle && id !== 'skeleton_horse') { t.Saddled = Nn.B(1); add(own + '_saddled'); }
      if (/^(donkey|mule|llama)$/.test(id)) { t.Chested = Nn.B(d.ChestedHorse ? 1 : 0); add(`${id}_${d.ChestedHorse ? 'chested' : 'unchested'}`); }
      const kept = [...(saddle ? [[0, m.saddle]] : []), ...(m.barding ? [[1, m.barding]] : []), ...(d.ChestedHorse ? m.items.map(([s, i]) => [s - 1, i]) : [])];
      if (kept.length) t.ChestItems = put(kept);
    }
    if (id === 'villager' || id === 'zombie_villager') {
      const [name, , , n] = job(m.job), trades = (id === 'villager' && m.trades) || [], tier = Math.max(0, Math.min(4, (m.level || 1) - 1));
      dyed(n); dyed(0, 'MarkVariant'); dyed(0, 'SkinID');
      add(name === 'none' ? 'unskilled' : name, 'villager_skin_0');
      if (id === 'villager') add(...(m.baby ? ['child_schedule'] : ['make_and_receive_love', /^(none|farmer|fisherman|shepherd|fletcher|nitwit)$/.test(name) ? 'behavior_peasant' : 'behavior_non_peasant', 'basic_schedule']));
      const deals = trades.map(x => ({ ...x, a: PSE.items.toBedrock(x.buy), b: x.buyB && PSE.items.toBedrock(x.buyB), c: PSE.items.toBedrock(x.sell) })).filter(x => x.a && x.c && !(x.buyB && !x.b));
      if (deals.length) {
        t.TradeTier = Nn.I(tier); t.TradeExperience = Nn.I(TIERS[tier]);
        if (name !== 'none' && name !== 'nitwit') { add('trade_components'); t.TradeTablePath = Nn.Str(`trading/economy_trades/${TABLES[name] || name}_trades.json`); }
        const zero = k => Object.fromEntries(words(k).map(n => [n, Nn.I(0)]));
        t.Offers = Nn.C({
          Recipes: Nn.List(10, deals.map((x, i) => Nn.C({ buyA: x.a, ...(x.b ? { buyB: x.b } : {}), sell: x.c, buyCountA: Nn.I(x.a.v.Count.v), buyCountB: Nn.I(x.b ? x.b.v.Count.v : 0), uses: Nn.I(x.uses), maxUses: Nn.I(x.max), rewardExp: Nn.B(x.xp ? 1 : 0),
            tier: Nn.I(Math.min(tier, i >> 1)), traderExp: Nn.I(1), ...zero('demand'), priceMultiplierA: Nn.F(.05), priceMultiplierB: Nn.F(0) }))),
          TierExpRequirements: Nn.List(10, TIERS.map((x, i) => Nn.C({ [i]: Nn.I(x) }))),
        });
      }
    }
    const pre = PLAIN.has(id) ? '' : 'minecraft:';
    t.definitions = Nn.List(8, [Nn.Str('+minecraft:' + r.name), ...groups.map(g => Nn.Str('+' + pre + g))]);
    return Nn.C(t);
  }
  const isMob = m => !THINGS.has(m.id) && !/ /.test(m.id);
  // The name a mob has in a Java version, or null when that version does not have it.
  const oldName = (name, v) => { const id = named(name); return !id ? null : JAVA.get(id) > v ? OLD[BASE[id]] || null : v < 11 ? OLD[id] || OLD[BASE[id]] || null : 'minecraft:' + id; };
  // Before Java 1.11 these were a kind of another mob, told by a tag beside its name.
  const BASE = { wither_skeleton: 'skeleton', stray: 'skeleton', husk: 'zombie', zombie_villager: 'zombie' };
  const oldKind = (name, v) => ({ wither_skeleton: { SkeletonType: N().B(1) }, stray: { SkeletonType: N().B(2) }, husk: { ZombieType: N().I(6) }, zombie_villager: v === 10 ? { ZombieType: N().I(1) } : { IsVillager: N().B(1) } })[JAVA.get(named(name)) > v ? '' : named(name)] || null;
  // Bedrock's name for a mob of the PS4's, or null.
  const rockName = name => { const id = named(name); return (id && ROCK[id]?.name) || null; };
  PSE.mobs = { rockName, oldName, oldKind, fromJava, fromConsole, fromBedrock, toJava, toConsoleTag, toBedrock, byChunk, shifted, isMob, named, slotOf, middle, hung, ART, ROCK, JOBS };
})();
