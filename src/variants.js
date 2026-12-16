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
  const title = id => { const s = String(id).replace('minecraft:', '').replace(/_/g, ' '); return s.charAt(0).toUpperCase() + s.slice(1); };
  const roman = n => ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'][n] || String(n);
  const named = (list, id, what) => list?.find(e => e.id === id)?.name || `${what} ${id}`;
  // What an item can do while it is held or worn. op 1 is a percentage of the player's own value; scale turns the typed number into the stored one.
  const attributes = [
    { id: 'generic.movementSpeed', name: 'Speed', op: 1, scale: .01, unit: '%', start: 100 },
    { id: 'generic.maxHealth', name: 'Extra hearts', op: 0, scale: 2, unit: '', start: 10 },
    { id: 'generic.attackDamage', name: 'Damage', op: 0, scale: 1, unit: '', start: 20 },
    { id: 'generic.attackSpeed', name: 'Hit speed', op: 1, scale: .01, unit: '%', start: 100 },
    { id: 'generic.knockbackResistance', name: 'No knockback', op: 0, scale: .01, unit: '%', start: 100 },
    { id: 'generic.armor', name: 'Armor points', op: 0, scale: 1, unit: '', start: 20 },
    { id: 'generic.armorToughness', name: 'Armor toughness', op: 0, scale: 1, unit: '', start: 8 },
    { id: 'generic.luck', name: 'Luck', op: 0, scale: 1, unit: '', start: 5 },
  ];
  const slots = [{ id: 'mainhand', name: 'In main hand' }, { id: 'offhand', name: 'In off hand' }, { id: 'head', name: 'On head' },
    { id: 'chest', name: 'On chest' }, { id: 'legs', name: 'On legs' }, { id: 'feet', name: 'On feet' }, { id: '', name: 'Anywhere' }];
  const known = (id, op) => attributes.find(a => a.id === id && a.op === op);
  PSE.variants = {
    attributes, slots,
    toAmount: (id, op, typed) => +(typed * (known(id, op)?.scale || 1)).toFixed(6),
    fromAmount: (id, op, amount) => +(amount / (known(id, op)?.scale || 1)).toFixed(6),
    slotFor(id) {
      const part = /_(helmet|chestplate|leggings|boots)$/.exec(String(id))?.[1];
      if (part) return { helmet: 'head', chestplate: 'chest', leggings: 'legs', boots: 'feet' }[part];
      return /(^|:)shield$/.test(id) ? 'offhand' : 'mainhand';
    },
    isPotion: id => /^(minecraft:)?((splash_|lingering_)?potion|tipped_arrow|373|438|440|441)$/.test(String(id).trim()),
    // What the game would say about an item when you point at it, one line at a time.
    tooltip(it) {
      const v = this.of(it.id), type = !it.name && v?.list?.find(e => e[0] === (it.damage || 0));
      const out = [], add = (kind, text) => out.push({ kind, text });
      add('name', it.name || title(it.id) + (type ? ` (${type[1]})` : ''));
      for (const e of it.ench || []) add('ench', `${named(PSE.catalog?.enchants, e.id, 'Enchantment')} ${roman(e.lvl)}`);
      for (const e of it.potion || []) { const s = Math.round(e.ticks / 20); add('effect', `${named(PSE.catalog?.effects, e.id, 'Effect')} ${roman(e.amp + 1)} (${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')})`); }
      for (const a of it.attrs || []) {
        const n = this.fromAmount(a.attr, a.op, a.amount), where = slots.find(s => s.id === a.slot);
        add('attr', `${n < 0 ? '' : '+'}${n}${known(a.attr, a.op)?.unit || ''} ${attributes.find(x => x.id === a.attr)?.name || a.attr}` + (a.slot && where ? ` (${where.name.toLowerCase()})` : ''));
      }
      for (const line of it.lore || []) add('lore', line);
      if (/(^|:)filled_map$/.test(it.id)) add('info', `Map #${it.damage || 0}`);
      if (it.unbreakable) add('info', 'Unbreakable');
      else if (v?.max && it.damage > 0) add('info', `Durability: ${Math.max(0, v.max - it.damage)} / ${v.max}`);
      const inside = it.inside || [];
      for (const i of inside.slice(0, 5)) add('inside', (i.name ? i.name.replace(/§./g, '') : title(i.id)) + (i.count > 1 ? ` x${i.count}` : ''));
      if (inside.length > 5) add('inside', `and ${inside.length - 5} more`);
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
