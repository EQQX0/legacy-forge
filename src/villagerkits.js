// PvP kits, for players and for villagers to sell: ready-made ones and the ones people make in their own browser.
// A kit is handed over as one chest with everything inside.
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
  };
  const read = () => { try { const v = JSON.parse(localStorage.getItem(KEY)); return v && typeof v === 'object' ? v : {}; } catch { return {}; } };
  const write = v => { try { localStorage.setItem(KEY, JSON.stringify(v)); return true; } catch { return false; } };
  // An item without the tag it was read from. That tag can hold numbers JSON cannot write.
  const plain = ({ raw, inside, ...i }) => ({ ...structuredClone(i), inside: (inside || []).map(plain) });
  const isVillager = id => /^minecraft:villager(_v2)?$/.test(id);
  const chest = kit => item('chest', 1, { name: kit.name, inside: structuredClone(kit.items) });
  const K = PSE.villagerkits = {
    isVillager, chest,
    // [{ id, name, items, ready, changed }]: the ready ones in their own order, then the ones made in this browser.
    list() {
      const mine = read();
      return [
        ...Object.entries(ready).map(([id, items]) => ({ id, ready: true, changed: id in mine, ...(mine[id] || { name: id, items: structuredClone(items).map((it, slot) => ({ ...it, slot })) }) })),
        ...Object.entries(mine).filter(([id]) => !(id in ready)).map(([id, k]) => ({ id, ready: false, changed: false, ...k })),
      ];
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
    remove(id) { const { [id]: gone, ...rest } = read(); return write(rest); },
    // The price is one dirt until someone chooses another.
    trade: (kit, price = item('dirt')) => ({ buy: structuredClone(price), buy2: null, sell: chest(kit) }),
    // An inventory with the kit in its first free slot, the hotbar last. Null when it is full.
    give(items, kit) {
      const slot = PSE.players.freeSlot(items);
      return slot === undefined ? null : [...items, { ...chest(kit), slot }];
    },
    // Adds the trade to the mob at this place in the list, or to every villager. Says how many got it.
    sell(c, trade, at = null) {
      const who = PSE.entities.list(c).filter((m, i) => isVillager(m.id) && (at === null || i === at));
      for (const { ref } of who) {
        const v = PSE.entities.villager(ref);
        PSE.entities.setVillager(ref, { ...v, trades: [...v.trades, structuredClone(trade)] });
      }
      return who.length;
    },
    // Adds a villager that sells it, and says where in the list it is.
    sellNew(c, trade, pos) {
      const ref = PSE.entities.add(c, { id: 'minecraft:villager', pos, trades: [trade] });
      return PSE.entities.list(c).findIndex(m => m.ref === ref);
    },
  };
})();
