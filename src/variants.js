// What an item's damage number means: uses left for tools and armor, or which color or type for blocks that share an id.
(() => {
  const PSE = (globalThis.PSE ||= {});
  const names = s => s.split(',').map((name, i) => [i, name]);
  const colors = names('White,Orange,Magenta,Light blue,Yellow,Lime,Pink,Gray,Light gray,Cyan,Purple,Blue,Brown,Green,Red,Black');
  const backwards = colors.map(([i, name]) => [15 - i, name]);
  const wood = names('Oak,Spruce,Birch,Jungle,Acacia,Dark oak'), trees = wood.slice(0, 4);
  const lists = {
    wool: colors, carpet: colors, stained_glass: colors, stained_glass_pane: colors, stained_hardened_clay: colors, concrete: colors, concrete_powder: colors, bed: colors,
    dye: backwards, banner: backwards,
    planks: wood, sapling: wood, wooden_slab: wood, log: trees, log2: names('Acacia,Dark oak'), leaves: trees, leaves2: names('Acacia,Dark oak'),
    stone: names('Stone,Granite,Polished granite,Diorite,Polished diorite,Andesite,Polished andesite'),
    dirt: names('Dirt,Coarse dirt,Podzol'), sand: names('Sand,Red sand'), sponge: names('Dry,Wet'),
    stonebrick: names('Stone bricks,Mossy,Cracked,Chiseled'),
    sandstone: names('Sandstone,Chiseled,Smooth'), red_sandstone: names('Red sandstone,Chiseled,Smooth'),
    quartz_block: names('Quartz,Chiseled,Pillar'), prismarine: names('Prismarine,Bricks,Dark'), cobblestone_wall: names('Cobblestone,Mossy'),
    stone_slab: [[0, 'Stone'], [1, 'Sandstone'], [3, 'Cobblestone'], [4, 'Brick'], [5, 'Stone brick'], [6, 'Nether brick'], [7, 'Quartz']],
    tallgrass: [[1, 'Grass'], [2, 'Fern']],
    red_flower: names('Poppy,Blue orchid,Allium,Azure bluet,Red tulip,Orange tulip,White tulip,Pink tulip,Oxeye daisy'),
    double_plant: names('Sunflower,Lilac,Tall grass,Large fern,Rose bush,Peony'),
    coal: names('Coal,Charcoal'), golden_apple: names('Golden,Enchanted'),
    fish: names('Cod,Salmon,Clownfish,Pufferfish'), cooked_fish: names('Cooked cod,Cooked salmon'),
    skull: names('Skeleton,Wither skeleton,Zombie,Steve,Creeper,Dragon'), anvil: names('Anvil,Chipped,Damaged'),
    monster_egg: names('Stone,Cobblestone,Stone brick,Mossy brick,Cracked brick,Chiseled brick'),
  };
  const uses = { bow: 384, crossbow: 326, fishing_rod: 64, flint_and_steel: 64, shears: 238, shield: 336, elytra: 432, trident: 250, carrot_on_a_stick: 25, turtle_helmet: 275 };
  const tool = { wooden: 59, stone: 131, iron: 250, golden: 32, diamond: 1561 };
  for (const [m, n] of Object.entries(tool)) for (const t of ['sword', 'pickaxe', 'axe', 'shovel', 'hoe']) uses[`${m}_${t}`] = n;
  const armor = { leather: 5, chainmail: 15, iron: 15, golden: 7, diamond: 33 };
  for (const [m, k] of Object.entries(armor)) [['helmet', 11], ['chestplate', 16], ['leggings', 15], ['boots', 13]].forEach(([p, n]) => { uses[`${m}_${p}`] = n * k; });
  // What the game counts for each: damage on top of the hand's, armor points, and food points (two to a drumstick). The PS4 has the older combat, so an axe is weaker than a sword.
  const damage = {}, guard = { turtle_helmet: 2 };
  for (const [m, n] of Object.entries({ wooden: 0, stone: 1, iron: 2, golden: 0, diamond: 3 })) for (const [t, k] of [['sword', 4], ['axe', 3], ['pickaxe', 2], ['shovel', 1]]) damage[`${m}_${t}`] = n + k;
  for (const [m, list] of Object.entries({ leather: [1, 3, 2, 1], chainmail: [2, 5, 4, 1], iron: [2, 6, 5, 2], golden: [2, 5, 3, 1], diamond: [3, 8, 6, 3] })) ['helmet', 'chestplate', 'leggings', 'boots'].forEach((p, i) => { guard[`${m}_${p}`] = list[i]; });
  const food = { apple: 4, golden_apple: 4, mushroom_stew: 6, bread: 5, porkchop: 3, cooked_porkchop: 8, cookie: 2, melon: 2, dried_kelp: 1, beef: 3, cooked_beef: 8, chicken: 2, cooked_chicken: 6, rotten_flesh: 4, spider_eye: 2, carrot: 3, potato: 1, baked_potato: 5, poisonous_potato: 2,
    golden_carrot: 6, pumpkin_pie: 8, rabbit: 3, cooked_rabbit: 5, rabbit_stew: 10, mutton: 2, cooked_mutton: 6, beetroot: 1, beetroot_soup: 6, chorus_fruit: 4, sweet_berries: 2, suspicious_stew: 6 };
  const title = id => { const s = String(id).replace('minecraft:', '').replace(/_/g, ' '); return s.charAt(0).toUpperCase() + s.slice(1); };
  // The game's names and what is said here, in the language of the page when there is one.
  const nm = s => PSE.lang?.name(s) ?? s, say = s => PSE.lang?.said(s) ?? s, own = s => PSE.lang?.own(s) ?? s;
  const roman = n => ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'][n] || String(n);
  const named = (list, id, what) => nm(list?.find(e => e.id === id)?.name || `${what} ${id}`);
  // What an item can do while it is held or worn. op 1 is a percentage of the player's own value; scale turns the typed number into the stored one.
  const attributes = [
    { id: 'generic.movementSpeed', name: 'Speed', op: 1, scale: .01, unit: '%', start: 100 },
    { id: 'generic.maxHealth', name: 'Max health (hearts)', op: 0, scale: 2, unit: '', start: 10 },
    { id: 'generic.attackDamage', name: 'Attack damage', op: 0, scale: 1, unit: '', start: 20 },
    { id: 'generic.knockbackResistance', name: 'Knockback resistance', op: 0, scale: .01, unit: '%', start: 100 },
    { id: 'generic.armor', name: 'Armor', op: 0, scale: 1, unit: '', start: 20 },
  ];
  const slots = [{ id: 'mainhand', name: 'In main hand' }, { id: 'offhand', name: 'In off hand' }, { id: 'head', name: 'On head' },
    { id: 'chest', name: 'On chest' }, { id: 'legs', name: 'On legs' }, { id: 'feet', name: 'On feet' }, { id: '', name: 'Anywhere' }];
  const known = (id, op) => attributes.find(a => a.id === id && a.op === op);
  PSE.variants = {
    attributes, slots,
    toAmount: (id, op, typed) => +(typed * (known(id, op)?.scale || 1)).toFixed(6),
    fromAmount: (id, op, amount) => +(amount / (known(id, op)?.scale || 1)).toFixed(6),
    isPotion: id => /^(minecraft:)?((splash_|lingering_)?potion|tipped_arrow|373|438|440|441)$/.test(String(id).trim()),
    // What the game would say about an item when you point at it, one line at a time.
    tooltip(it) {
      const v = this.of(it.id), type = !it.name && v?.list?.find(e => e[0] === (it.damage || 0));
      const out = [], add = (kind, text) => out.push({ kind, text });
      add('name', it.name ? own(it.name) : nm(PSE.itemList?.find(it.id, v?.max ? 0 : it.damage || 0, it)?.name || title(it.id)) + (type && !PSE.itemList ? ` (${nm(type[1])})` : ''));
      for (const e of it.ench || []) add('ench', `${named(PSE.catalog?.enchants, e.id, 'Enchantment')} ${roman(e.lvl)}`);
      // A lingering potion leaves a quarter of its time and a tipped arrow an eighth.
      const k = String(it.id).replace('minecraft:', ''), part = { lingering_potion: 4, tipped_arrow: 8 }[k] || 1;
      const base = it.brew && this.isPotion(it.id) && PSE.potions ? PSE.potions.effects(it.brew).map(e => ({ ...e, ticks: e.ticks / part })) : [], effects = [...base, ...(it.potion || [])];
      for (const e of effects) { const s = Math.floor(e.ticks / 20); add('effect', `${named(PSE.catalog?.effects, e.id, 'Effect')} ${roman(e.amp + 1)}` + (e.id === 6 || e.id === 7 ? '' : ` (${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')})`)); }
      if (this.isPotion(it.id) && !effects.length) add('info', say('No effects'));
      // Attributes of its own replace what the game gives the item.
      if (!it.attrs?.length && damage[k]) add('attr', `+${damage[k]} ${nm('Attack damage')}`);
      if (!it.attrs?.length && guard[k]) add('attr', `+${guard[k]} ${nm('Armor')}`);
      const eaten = k === 'fish' ? [2, 2, 1, 1][it.damage || 0] : k === 'cooked_fish' ? [5, 6][it.damage || 0] : food[k];
      if (eaten) add('info', say(`Food: ${eaten / 2} drumstick${eaten > 2 ? 's' : ''}`));
      for (const a of it.attrs || []) {
        const n = this.fromAmount(a.attr, a.op, a.amount), where = slots.find(s => s.id === a.slot);
        add('attr', `${n < 0 ? '' : '+'}${n}${known(a.attr, a.op)?.unit || ''} ${nm(attributes.find(x => x.id === a.attr)?.name || a.attr)}` + (a.slot && where ? ` (${(PSE.lang?.now.code ?? 'en_us') !== 'en_us' ? nm(where.name) : where.name.toLowerCase()})` : ''));
      }
      for (const line of it.lore || []) add('lore', own(line));
      if (/(^|:)filled_map$/.test(it.id)) add('info', say(`Map #${it.damage || 0}`));
      if (it.unbreakable) add('info', say('Unbreakable'));
      else if (v?.max) add('info', say(`Durability: ${Math.max(0, v.max - (it.damage || 0))} / ${v.max}`));
      const inside = it.inside || [];
      for (const i of inside.slice(0, 5)) add('inside', (i.name ? own(i.name.replace(/§./g, '')) : nm(PSE.itemList?.find(i.id, this.of(i.id)?.max ? 0 : i.damage || 0, i)?.name || title(i.id))) + (i.count > 1 ? ` x${i.count}` : ''));
      if (inside.length > 5) add('inside', say(`and ${inside.length - 5} more`));
      add('id', String(it.id));
      return out;
    },
    ids: Object.keys(lists),
    // Uses left on a tool or armor that shows wear, or null when the game would draw no bar.
    wear(it) {
      const max = this.of(it.id)?.max;
      return max && it.damage > 0 && !it.unbreakable ? { left: Math.max(0, max - it.damage), max } : null;
    },
    of(id) {
      const k = String(id).trim().replace('minecraft:', '');
      if (Object.hasOwn(uses, k)) return { max: uses[k] };
      return Object.hasOwn(lists, k) ? { list: lists[k] } : null;
    },
  };
})();
