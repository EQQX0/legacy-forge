// Kits, for the item picker and for villagers to sell: ready-made ones and the ones people make in their own browser.
// A kit is handed over as one chest or shulker box with everything inside.
(() => {
  const PSE = (globalThis.PSE ||= {});
  const KEY = 'legacy-forge-kits';
  const HALF_HOUR = 30 * 60 * 20;
  const item = (id, count = 1, extra = {}) => ({ id: 'minecraft:' + id, count, damage: 0, name: '', lore: [], ench: [], unbreakable: false, potion: [], attrs: [], inside: [], ...extra });
  // Enchantment ids: 0 Protection, 4 Projectile Protection, 16 Sharpness, 32 Efficiency, 48 Power, 51 Infinity.
  const worn = (id, ...enchants) => item(id, 1, { ench: enchants.map(([id, lvl]) => ({ id, lvl })) });
  // Gear that never breaks.
  const gear = (id, ...enchants) => ({ ...worn(id, ...enchants), unbreakable: true });
  const ARMOR = ['diamond_helmet', 'diamond_chestplate', 'diamond_leggings', 'diamond_boots'];
  // Bottles to throw. Effect ids: 1 Speed, 5 Strength. The colors are the ones the game gives them.
  const splash = (name, id, amp, count) => item('splash_potion', count, { name, tint: { 1: 0x7cafc6, 5: 0x932423 }[id], potion: [{ id, amp, ticks: HALF_HOUR }] });
  const enchantedApples = () => item('golden_apple', 64, { damage: 1 });
  // The same stack in n slots, for things that do not fit in one.
  const times = (n, make) => Array.from({ length: n }, make);
  // The items fill the chest in the order given. A chest has 27 slots.
  const ready = {
    'Arabic UHC': [
      gear('diamond_helmet'), gear('diamond_chestplate'), gear('diamond_leggings'), gear('iron_boots'),
      gear('diamond_sword'), gear('iron_sword', [16, 1]), gear('bow', [51, 1]), item('arrow'),
      splash('Speed 2', 1, 1, 64),
      ...times(2, () => item('golden_apple', 64)),
      ...times(2, () => item('cobblestone', 64)),
      ...times(6, () => item('lava_bucket')),
      ...times(8, () => item('water_bucket')),
    ],
    'Classic PvP': [
      ...ARMOR.map(id => worn(id)), gear('diamond_sword'), gear('bow'),
      item('spectral_arrow', 64), enchantedApples(),
    ],
    'Gapple': [
      ...ARMOR.map(id => worn(id, [0, 4])), gear('diamond_sword', [16, 5]),
      ...times(2, enchantedApples),
      splash('Strength', 5, 0, 64), splash('Speed 2', 1, 1, 64),
    ],
    'Build UHC': [
      gear('diamond_helmet', [0, 3]), gear('diamond_chestplate', [0, 3]), gear('diamond_leggings', [4, 3]), gear('diamond_boots', [0, 3]),
      gear('diamond_sword', [16, 2]), gear('bow', [48, 1]), item('spectral_arrow', 64), gear('diamond_pickaxe', [32, 2]),
      item('golden_apple', 16),
      ...times(2, () => item('cobblestone')),
      ...times(2, () => item('lava_bucket')),
      ...times(2, () => item('water_bucket')),
    ],
    'Pot PvP': [
      ...ARMOR.map(id => gear(id, [0, 4])), gear('diamond_sword', [16, 5]),
      item('cooked_beef', 64), ...times(2, () => item('ender_pearl', 16)),
      splash('Speed 2', 1, 1, 1),
      ...times(18, () => item('splash_potion', 1, { brew: 'minecraft:strong_healing' })),
    ],
    // Made when asked for: the generators in it are loaded later than this.
    get Modded() { return PSE.modded.boxes(); },
    get Generators() { return PSE.modded.generators(); },
  };
  const read = () => { try { const v = JSON.parse(localStorage.getItem(KEY)); return v && typeof v === 'object' ? v : {}; } catch { return {}; } };
  const write = v => { try { localStorage.setItem(KEY, JSON.stringify(v)); return true; } catch { return false; } };
  // Which kits come in a shulker box, and its color: { id: { on, color } }. Kept apart from the kits, so that a ready one does not count as changed.
  const BOXES = 'legacy-forge-kit-boxes';
  const COLORS = 'undyed white orange magenta light_blue yellow lime pink gray silver cyan purple blue brown green red black'.split(' ');
  // The ready kits that come in a shulker box from the start. All the others come in a chest.
  const COLORED = { 'Arabic UHC': 'red', 'Classic PvP': 'purple', Gapple: 'yellow', 'Build UHC': 'green', 'Pot PvP': 'blue' };
  // Before there were colors, this was a list of the ids that had one.
  const boxes = () => { try { const v = JSON.parse(localStorage.getItem(BOXES)); return Array.isArray(v) ? Object.fromEntries(v.map(id => [id, { on: true }])) : v && typeof v === 'object' ? v : {}; } catch { return {}; } };
  const boxOf = (id, all = boxes()) => ({ box: typeof all[id]?.on === 'boolean' ? all[id].on : id in COLORED, color: COLORS.includes(all[id]?.color) ? all[id].color : COLORED[id] || 'undyed' });
  const keepBoxes = v => { try { localStorage.setItem(BOXES, JSON.stringify(v)); return true; } catch { return false; } };
  const setBox = (id, on) => keepBoxes({ ...boxes(), [id]: { on, color: boxOf(id).color } });
  const setColor = (id, color) => keepBoxes({ ...boxes(), [id]: { on: boxOf(id).box, color } });
  // The game lets no shulker box into another one, so a kit with one in it stays a chest.
  const canBox = items => !items.some(i => /shulker_box$/.test(i.id));
  // An item without the tag it was read from. That tag can hold numbers JSON cannot write.
  const plain = ({ raw, inside, gen, ...i }) => ({ ...structuredClone(i), inside: (inside || []).map(plain), ...(gen && { gen: { ...gen, items: gen.items.map(plain) } }) });
  const isVillager = id => /^minecraft:villager(_v2)?$/.test(id);
  // What stands for each ready kit in a list. The ones made here are a chest.
  const ICONS = { 'Arabic UHC': 'lava_bucket', 'Classic PvP': 'diamond_sword', Gapple: 'golden_apple:1', 'Build UHC': 'diamond_pickaxe', 'Pot PvP': 'ender_pearl', Modded: 'command_block', Generators: 'mob_spawner' };
  const icon = id => { const [name, damage = 0] = (ICONS[id] || 'chest').split(':'); return { id: 'minecraft:' + name, damage: +damage }; };
  const container = kit => (kit.box ? kit.color + '_shulker_box' : 'chest');
  const chest = kit => item(container(kit), 1, { name: kit.name, inside: structuredClone(kit.items) });
  const K = PSE.villagerkits = {
    isVillager, chest, container, COLORS, setBox, setColor,
    // [{ id, name, items, ready, changed, icon, canBox, box, color }]: the ready ones in their own order, then the ones made in this browser.
    list() {
      const mine = read(), boxed = boxes();
      return [
        ...Object.entries(ready).map(([id, items]) => ({ id, icon: icon(id), ready: true, changed: id in mine, ...(mine[id] || { name: id, items: structuredClone(items).map((it, slot) => ({ ...it, slot })) }) })),
        ...Object.entries(mine).filter(([id]) => !(id in ready)).map(([id, k]) => ({ id, icon: icon(id), ready: false, changed: false, ...k })),
      ].map(k => { const can = canBox(k.items), { box, color } = boxOf(k.id, boxed); return { ...k, canBox: can, box: can && box, color }; });
    },
    save: (id, { name, items }) => write({ ...read(), [id]: { name, items: items.map(plain) } }),
    // The id of the new, empty kit. Null when the browser would not keep it.
    add(name) {
      const mine = read();
      let n = 1;
      while ('kit ' + n in mine) n++;
      return K.save('kit ' + n, { name, items: [] }) ? 'kit ' + n : null;
    },
    // Deletes a kit made here. A ready one goes back to how it came.
    remove(id) { const { [id]: gone, ...rest } = read(); if (!(id in ready)) { const { [id]: box, ...others } = boxes(); keepBoxes(others); } return write(rest); },
    // The kits as the item picker shows them. An empty one is left out.
    picks: () => K.list().filter(k => k.items.length).map(kit => ({ id: 'minecraft:' + container(kit), damage: 0, name: kit.name, kit })),
  };
})();
