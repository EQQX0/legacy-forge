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
  PSE.variants = {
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
