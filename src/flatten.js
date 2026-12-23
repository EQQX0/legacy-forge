// Worlds from Java 1.12 and before keep blocks as numbers. This gives them the names and states Java 1.13.2 has for them (data version 1631),
// with what those versions worked out from the blocks around: which way a fence joins, the corner of a stair, the other half of a door.
(() => {
  const PSE = (globalThis.PSE ||= {});
  const w = s => s.split(' ');
  const COLORS = w('white orange magenta light_blue yellow lime pink gray light_gray cyan purple blue brown green red black'), WOODS = w('oak spruce birch jungle acacia dark_oak');
  const HZ = w('south west north east'), DIR6 = w('down up north south west east'), STAIR = w('east west south north'), DOOR = w('east south west north'), TRAP = w('north south west east'), WALL = ['', 'east', 'west', 'south', 'north'];
  const side = d => DIR6[d & 7] && (d & 7) > 1 ? DIR6[d & 7] : 'north', six = d => DIR6[d & 7] || 'down', yes = v => (v ? 'true' : 'false');
  const RAIL = w('north_south east_west ascending_east ascending_west ascending_north ascending_south south_east south_west north_west north_east');
  const STONE = w('stone granite polished_granite diorite polished_diorite andesite polished_andesite'), FLOWER = w('poppy blue_orchid allium azure_bluet red_tulip orange_tulip white_tulip pink_tulip oxeye_daisy');
  const SLAB = w('stone sandstone petrified_oak cobblestone brick stone_brick nether_brick quartz'), TALL = w('sunflower lilac tall_grass large_fern rose_bush peony');
  const EGG = w('stone cobblestone stone_bricks mossy_stone_bricks cracked_stone_bricks chiseled_stone_bricks'), SAND = ['sandstone', 'chiseled_sandstone', 'cut_sandstone'];
  const SKULL = w('skeleton wither_skeleton zombie player creeper dragon');
  // Blocks whose new name is all there is to them, by number.
  const plain = {
    0: 'air', 4: 'cobblestone', 7: 'bedrock', 13: 'gravel', 14: 'gold_ore', 15: 'iron_ore', 16: 'coal_ore', 20: 'glass', 21: 'lapis_ore', 22: 'lapis_block', 30: 'cobweb', 32: 'dead_bush', 37: 'dandelion', 39: 'brown_mushroom', 40: 'red_mushroom',
    41: 'gold_block', 42: 'iron_block', 45: 'bricks', 47: 'bookshelf', 48: 'mossy_cobblestone', 49: 'obsidian', 52: 'spawner', 56: 'diamond_ore', 57: 'diamond_block', 58: 'crafting_table', 79: 'ice', 80: 'snow_block', 82: 'clay', 87: 'netherrack', 88: 'soul_sand',
    89: 'glowstone', 103: 'melon', 111: 'lily_pad', 112: 'nether_bricks', 116: 'enchanting_table', 119: 'end_portal', 121: 'end_stone', 122: 'dragon_egg', 129: 'emerald_ore', 133: 'emerald_block', 138: 'beacon', 152: 'redstone_block', 153: 'nether_quartz_ore',
    165: 'slime_block', 166: 'barrier', 169: 'sea_lantern', 172: 'terracotta', 173: 'coal_block', 174: 'packed_ice', 201: 'purpur_block', 206: 'end_stone_bricks', 208: 'grass_path', 209: 'end_gateway', 213: 'magma_block', 214: 'nether_wart_block',
    215: 'red_nether_bricks', 217: 'structure_void', 36: 'air', 253: 'air', 254: 'air',
  };
  const one = (list, name = n => n) => d => [name(list[d] || list[0]), {}];
  const wool = name => d => [COLORS[d] + '_' + name, {}];
  const stairs = name => d => [name + '_stairs', { facing: STAIR[d & 3], half: d & 4 ? 'top' : 'bottom', shape: 'straight', waterlogged: 'false' }];
  const slab = (kinds, dbl) => d => [(kinds[d & 7] || kinds[0]) + '_slab', { type: dbl ? 'double' : d & 8 ? 'top' : 'bottom', waterlogged: 'false' }];
  const axis = d => ({ axis: ['y', 'x', 'z', 'y'][d >> 2] });
  const log = kinds => d => { const k = kinds[d & 3] || kinds[0]; return d >> 2 === 3 ? [k + '_wood', { axis: 'y' }] : [k + '_log', axis(d)]; };
  // Leaves that stay: the distance to a log is not in the old number, and without it they would fall off.
  const leaves = kinds => d => [(kinds[d & 3] || kinds[0]) + '_leaves', { distance: '7', persistent: 'true' }];
  const joined = name => () => [name, { north: 'false', south: 'false', east: 'false', west: 'false', waterlogged: 'false' }];
  const gate = name => d => [name + '_fence_gate', { facing: HZ[d & 3], open: yes(d & 4), powered: yes(d & 8), in_wall: 'false' }];
  const door = name => d => [name + '_door', d & 8 ? { half: 'upper', hinge: d & 1 ? 'right' : 'left', powered: yes(d & 2), facing: 'north', open: 'false' } : { half: 'lower', facing: DOOR[d & 3], open: yes(d & 4), hinge: 'left', powered: 'false' }];
  const trapdoor = name => d => [name + '_trapdoor', { facing: TRAP[d & 3], open: yes(d & 4), half: d & 8 ? 'top' : 'bottom', powered: 'false', waterlogged: 'false' }];
  const button = name => d => [name + '_button', { face: WALL[d & 7] ? 'wall' : d & 7 ? 'floor' : 'ceiling', facing: WALL[d & 7] || 'north', powered: yes(d & 8) }];
  const LEVER = [['ceiling', 'west'], ['wall', 'east'], ['wall', 'west'], ['wall', 'south'], ['wall', 'north'], ['floor', 'north'], ['floor', 'west'], ['ceiling', 'north']];
  const torch = (name, more = {}) => d => (WALL[d & 7] ? [name.replace('torch', 'wall_torch'), { facing: WALL[d & 7], ...more }] : [name, { ...more }]);
  const plate = (name, key = 'powered') => d => [name, { [key]: key === 'power' ? d : yes(d & 1) }];
  const grown = (name, key = 'age', most = 15) => d => [name, { [key]: Math.min(d, most) }];
  const faced = (name, more = {}) => d => [name, { facing: side(d), ...more }];
  const mushroom = name => d => {
    const all = v => Object.fromEntries(w('north south east west up down').map(k => [k, v]));
    if (d === 10) return ['mushroom_stem', { ...all('true'), up: 'false', down: 'false' }];
    if (d === 15) return ['mushroom_stem', all('true')];
    if (d === 14) return [name, all('true')];
    if (!d || d > 9) return [name, all('false')];
    return [name, { north: yes(d < 4), south: yes(d > 6), west: yes(d % 3 === 1), east: yes(d % 3 === 0), up: 'true', down: 'false' }];
  };
  const table = {
    1: one(STONE), 2: () => ['grass_block', { snowy: 'false' }], 3: d => [['dirt', 'coarse_dirt', 'podzol'][d] || 'dirt', d === 2 ? { snowy: 'false' } : {}], 5: one(WOODS, k => k + '_planks'), 6: d => [(WOODS[d & 7] || 'oak') + '_sapling', { stage: d >> 3 }],
    8: d => ['water', { level: d }], 9: d => ['water', { level: d }], 10: d => ['lava', { level: d }], 11: d => ['lava', { level: d }], 12: one(['sand', 'red_sand']), 17: log(WOODS.slice(0, 4)), 162: log(WOODS.slice(4)), 18: leaves(WOODS.slice(0, 4)), 161: leaves(WOODS.slice(4)),
    19: one(['sponge', 'wet_sponge']), 24: one(SAND), 179: one(SAND.map(k => k.replace('sandstone', 'red_sandstone'))), 25: () => ['note_block', { instrument: 'harp', note: '0', powered: 'false' }],
    26: d => ['red_bed', { facing: HZ[d & 3], occupied: yes(d & 4), part: d & 8 ? 'head' : 'foot' }], 31: one(['dead_bush', 'grass', 'fern']), 38: one(FLOWER), 35: wool('wool'), 95: wool('stained_glass'), 159: wool('terracotta'), 171: wool('carpet'), 251: wool('concrete'), 252: wool('concrete_powder'),
    160: d => joined(COLORS[d] + '_stained_glass_pane')(), 102: joined('glass_pane'), 101: joined('iron_bars'), 23: d => ['dispenser', { facing: six(d), triggered: yes(d & 8) }], 158: d => ['dropper', { facing: six(d), triggered: yes(d & 8) }],
    27: d => ['powered_rail', { shape: RAIL[d & 7] || RAIL[0], powered: yes(d & 8) }], 28: d => ['detector_rail', { shape: RAIL[d & 7] || RAIL[0], powered: yes(d & 8) }], 157: d => ['activator_rail', { shape: RAIL[d & 7] || RAIL[0], powered: yes(d & 8) }], 66: d => ['rail', { shape: RAIL[d] || RAIL[0] }],
    29: d => ['sticky_piston', { facing: six(d), extended: yes(d & 8) }], 33: d => ['piston', { facing: six(d), extended: yes(d & 8) }], 34: d => ['piston_head', { facing: six(d), type: d & 8 ? 'sticky' : 'normal', short: 'false' }],
    43: d => (d & 8 ? [{ 8: 'smooth_stone', 9: 'smooth_sandstone', 15: 'smooth_quartz' }[d] || 'smooth_stone', {}] : slab(SLAB, true)(d)), 44: slab(SLAB), 125: slab(WOODS, true), 126: slab(WOODS), 181: d => (d & 8 ? ['smooth_red_sandstone', {}] : slab(['red_sandstone'], true)(0)), 182: d => slab(['red_sandstone'])(d & 8),
    204: () => slab(['purpur'], true)(0), 205: d => slab(['purpur'])(d & 8), 46: d => ['tnt', { unstable: yes(d & 1) }], 50: torch('torch'), 75: torch('redstone_torch', { lit: 'false' }), 76: torch('redstone_torch', { lit: 'true' }),
    51: d => ['fire', { age: d, north: 'false', south: 'false', east: 'false', west: 'false', up: 'false' }], 53: stairs('oak'), 67: stairs('cobblestone'), 108: stairs('brick'), 109: stairs('stone_brick'), 114: stairs('nether_brick'), 128: stairs('sandstone'), 134: stairs('spruce'), 135: stairs('birch'), 136: stairs('jungle'),
    156: stairs('quartz'), 163: stairs('acacia'), 164: stairs('dark_oak'), 180: stairs('red_sandstone'), 203: stairs('purpur'), 54: faced('chest', { type: 'single', waterlogged: 'false' }), 146: faced('trapped_chest', { type: 'single', waterlogged: 'false' }), 130: faced('ender_chest', { waterlogged: 'false' }),
    55: d => ['redstone_wire', { power: d, north: 'none', south: 'none', east: 'none', west: 'none' }], 59: grown('wheat', 'age', 7), 141: grown('carrots', 'age', 7), 142: grown('potatoes', 'age', 7), 207: grown('beetroots', 'age', 3), 115: grown('nether_wart', 'age', 3), 60: grown('farmland', 'moisture', 7),
    104: grown('pumpkin_stem', 'age', 7), 105: grown('melon_stem', 'age', 7), 81: grown('cactus'), 83: grown('sugar_cane'), 200: grown('chorus_flower', 'age', 5), 212: grown('frosted_ice', 'age', 3), 61: faced('furnace', { lit: 'false' }), 62: faced('furnace', { lit: 'true' }),
    63: d => ['sign', { rotation: d, waterlogged: 'false' }], 68: faced('wall_sign', { waterlogged: 'false' }), 64: door('oak'), 71: door('iron'), 193: door('spruce'), 194: door('birch'), 195: door('jungle'), 196: door('acacia'), 197: door('dark_oak'), 65: faced('ladder', { waterlogged: 'false' }),
    69: d => ['lever', { face: LEVER[d & 7][0], facing: LEVER[d & 7][1], powered: yes(d & 8) }], 77: button('stone'), 143: button('oak'), 70: plate('stone_pressure_plate'), 72: plate('oak_pressure_plate'), 147: plate('light_weighted_pressure_plate', 'power'), 148: plate('heavy_weighted_pressure_plate', 'power'),
    73: () => ['redstone_ore', { lit: 'false' }], 74: () => ['redstone_ore', { lit: 'true' }], 78: d => ['snow', { layers: (d & 7) + 1 }], 84: d => ['jukebox', { has_record: yes(d & 1) }],
    85: joined('oak_fence'), 113: joined('nether_brick_fence'), 188: joined('spruce_fence'), 189: joined('birch_fence'), 190: joined('jungle_fence'), 191: joined('dark_oak_fence'), 192: joined('acacia_fence'), 107: gate('oak'), 183: gate('spruce'), 184: gate('birch'), 185: gate('jungle'), 186: gate('dark_oak'), 187: gate('acacia'),
    86: d => ['carved_pumpkin', { facing: HZ[d & 3] }], 91: d => ['jack_o_lantern', { facing: HZ[d & 3] }], 90: d => ['nether_portal', { axis: d === 2 ? 'z' : 'x' }], 92: d => ['cake', { bites: Math.min(d, 6) }],
    93: d => ['repeater', { facing: HZ[d & 3], delay: (d >> 2) + 1, powered: 'false', locked: 'false' }], 94: d => ['repeater', { facing: HZ[d & 3], delay: (d >> 2) + 1, powered: 'true', locked: 'false' }],
    149: d => ['comparator', { facing: HZ[d & 3], mode: d & 4 ? 'subtract' : 'compare', powered: yes(d & 8) }], 150: d => ['comparator', { facing: HZ[d & 3], mode: d & 4 ? 'subtract' : 'compare', powered: 'true' }],
    96: trapdoor('oak'), 167: trapdoor('iron'), 97: one(EGG, k => 'infested_' + k), 98: one(EGG.slice(2)), 99: mushroom('brown_mushroom_block'), 100: mushroom('red_mushroom_block'),
    106: d => ['vine', { south: yes(d & 1), west: yes(d & 2), north: yes(d & 4), east: yes(d & 8), up: 'false' }], 110: () => ['mycelium', { snowy: 'false' }], 117: d => ['brewing_stand', { has_bottle_0: yes(d & 1), has_bottle_1: yes(d & 2), has_bottle_2: yes(d & 4) }], 118: d => ['cauldron', { level: Math.min(d, 3) }],
    120: d => ['end_portal_frame', { facing: HZ[d & 3], eye: yes(d & 4) }], 123: () => ['redstone_lamp', { lit: 'false' }], 124: () => ['redstone_lamp', { lit: 'true' }], 127: d => ['cocoa', { facing: HZ[d & 3], age: Math.min(d >> 2, 2) }],
    131: d => ['tripwire_hook', { facing: HZ[d & 3], attached: yes(d & 4), powered: yes(d & 8) }], 132: d => ['tripwire', { powered: yes(d & 1), attached: yes(d & 4), disarmed: yes(d & 8), north: 'false', south: 'false', east: 'false', west: 'false' }],
    139: d => [d === 1 ? 'mossy_cobblestone_wall' : 'cobblestone_wall', { ...joined('')()[1], up: 'true' }], 140: () => ['flower_pot', {}], 144: d => (d > 1 ? ['skeleton_wall_skull', { facing: side(d) }] : ['skeleton_skull', { rotation: '0' }]),
    145: d => [['anvil', 'chipped_anvil', 'damaged_anvil'][d >> 2] || 'anvil', { facing: HZ[d & 3] }], 151: d => ['daylight_detector', { power: d, inverted: 'false' }], 178: d => ['daylight_detector', { power: d, inverted: 'true' }], 154: d => ['hopper', { facing: (d & 7) === 1 ? 'down' : six(d), enabled: yes(!(d & 8)) }],
    155: d => (d > 1 ? ['quartz_pillar', { axis: { 3: 'x', 4: 'z' }[d] || 'y' }] : [d ? 'chiseled_quartz_block' : 'quartz_block', {}]), 168: one(['prismarine', 'prismarine_bricks', 'dark_prismarine']), 170: d => ['hay_block', axis(d)], 202: d => ['purpur_pillar', axis(d)], 216: d => ['bone_block', axis(d)],
    175: d => [d & 8 ? 'tall_grass' : TALL[d] || 'sunflower', { half: d & 8 ? 'upper' : 'lower' }], 176: d => ['white_banner', { rotation: d }], 177: d => ['white_wall_banner', { facing: side(d) }], 198: d => ['end_rod', { facing: six(d) }],
    199: () => ['chorus_plant', { ...joined('')()[1], waterlogged: undefined, up: 'false', down: 'false' }], 218: d => ['observer', { facing: six(d), powered: yes(d & 8) }], 255: d => ['structure_block', { mode: ['save', 'load', 'corner', 'data'][d] || 'data' }],
    137: d => ['command_block', { facing: six(d), conditional: yes(d & 8) }], 210: d => ['repeating_command_block', { facing: six(d), conditional: yes(d & 8) }], 211: d => ['chain_command_block', { facing: six(d), conditional: yes(d & 8) }],
  };
  COLORS.forEach((c, i) => {
    table[219 + i] = d => [c + '_shulker_box', { facing: six(d) }];
    table[235 + i] = d => [c + '_glazed_terracotta', { facing: HZ[d & 3] }];
  });
  // One block on its own, as [name, properties]. The same number always gives the same array.
  const kept = new Map();
  function state(id, d = 0) {
    const key = id << 4 | d;
    let s = kept.get(key);
    if (!s) {
      const [name, p] = plain[id] ? [plain[id], {}] : table[id] ? table[id](d) : ['stone', {}];
      s = [name, Object.fromEntries(Object.entries(p).filter(([, v]) => v !== undefined).map(([k, v]) => [k, String(v)]))];
      kept.set(key, s);
    }
    return s;
  }

  // ---- What the blocks around it say ----
  const ids = s => new Set(s.split(' ').map(Number));
  const STAIRS = ids('53 67 108 109 114 128 134 135 136 156 163 164 180 203'), FENCES = ids('85 188 189 190 191 192'), GATES = ids('107 183 184 185 186 187'), PANES = ids('101 102 160'), DOORS = ids('64 71 193 194 195 196 197'), CHESTS = ids('54 146');
  // Whole blocks that fences, walls and panes join. Leaves, pumpkins, melons and shulker boxes are whole but not joined.
  const WHOLE = ids('1 2 3 4 5 7 12 13 14 15 16 17 19 21 22 23 24 25 35 41 42 43 45 47 48 49 56 57 58 61 62 73 74 80 82 84 87 88 97 98 99 100 110 112 121 123 124 125 129 133 137 152 153 155 158 159 162 168 170 172 173 174 179 181 201 202 204 206 210 211 213 214 215 216 218 251 252 255 ' + Array.from({ length: 16 }, (_, i) => 235 + i).join(' '));
  const GLASS = ids('20 95'), WIRED = ids('55 69 70 72 75 76 77 93 94 131 143 146 147 148 149 150 151 152 178 218');
  const TURN = ids('2 3 25 26 55 64 71 193 194 195 196 197 54 146 101 102 160 104 105 106 110 113 132 139 140 144 175 176 177 199 51');
  const STEP = { north: [0, -1], south: [0, 1], west: [-1, 0], east: [1, 0] }, SIDES = Object.keys(STEP), BACK = { north: 'south', south: 'north', west: 'east', east: 'west' }, RIGHT = { north: 'east', east: 'south', south: 'west', west: 'north' }, LEFT = { north: 'west', west: 'south', south: 'east', east: 'north' };
  // old: a number for each block of a box, along x, then z, then y: 0 for none, else (id * 16 + data) + 1. tiles: its block entities by place.
  // Returns a function from a place to [name, properties].
  function states(old, [W, H, L], tiles = new Map()) {
    const get = (x, y, z) => (x < 0 || y < 0 || z < 0 || x >= W || y >= H || z >= L ? 0 : Math.max(0, old[(y * L + z) * W + x] - 1));
    return o => {
      const v = old[o] - 1, id = v >> 4, d = v & 15, base = state(id, d);
      if (!TURN.has(id) && !STAIRS.has(id) && !FENCES.has(id)) return base;
      const y = Math.floor(o / (W * L)), z = Math.floor(o / W) % L, x = o % W, t = tiles.get(o);
      const by = s => get(x + STEP[s][0], y, z + STEP[s][1]), above = get(x, y + 1, z), below = get(x, y - 1, z), name = base[0], p = { ...base[1] };
      const join = test => { for (const s of SIDES) p[s] = yes(test(by(s) >> 4, by(s) & 15, s)); };
      const across = (n, e, s) => GATES.has(n) && (e & 1 ? s === 'north' || s === 'south' : s === 'west' || s === 'east');
      if (STAIRS.has(id)) {
        const f = STAIR[d & 3], like = v => STAIRS.has(v >> 4) && (v & 4) === (d & 4), faces = v => STAIR[v & 3], turned = (a, b) => a !== b && a !== BACK[b];
        // The stair on that side does not run on in the same line.
        const free = s => { const n = by(s); return !(like(n) && faces(n) === f); };
        const front = by(f), back = by(BACK[f]);
        if (like(front) && turned(faces(front), f) && free(BACK[faces(front)])) p.shape = faces(front) === LEFT[f] ? 'outer_left' : 'outer_right';
        else if (like(back) && turned(faces(back), f) && free(faces(back))) p.shape = faces(back) === LEFT[f] ? 'inner_left' : 'inner_right';
      } else if (FENCES.has(id)) join((n, e, s) => FENCES.has(n) || across(n, e, s) || WHOLE.has(n));
      else if (id === 113) join((n, e, s) => n === 113 || across(n, e, s) || WHOLE.has(n));
      else if (PANES.has(id)) join(n => PANES.has(n) || GLASS.has(n) || WHOLE.has(n));
      else if (id === 139) {
        join((n, e, s) => n === 139 || across(n, e, s) || WHOLE.has(n));
        const [n, s, e, w] = [p.north, p.south, p.east, p.west].map(v => v === 'true');
        p.up = yes(!((n && s && !e && !w) || (e && w && !n && !s)) || above >> 4);
      } else if (DOORS.has(id)) {
        const other = d & 8 ? below : above;
        if (other >> 4 === id && (other & 8) !== (d & 8)) { const low = state(id, d & 8 ? other & 15 : d)[1], high = state(id, d & 8 ? d : other & 15)[1]; Object.assign(p, { facing: low.facing, open: low.open, hinge: high.hinge, powered: high.powered }); }
      } else if (CHESTS.has(id)) {
        const twin = s => by(s) === v;
        if (twin(RIGHT[p.facing])) p.type = 'left'; else if (twin(LEFT[p.facing])) p.type = 'right';
      } else if (id === 2 || id === 110 || (id === 3 && d === 2)) { if (above >> 4 !== 78 && above >> 4 !== 80) return base; p.snowy = 'true'; }
      else if (id === 175) { if (d & 8 && below >> 4 === 175 && !(below & 8)) return [state(175, below & 15)[0], p]; return base; }
      else if (id === 55) {
        const shut = WHOLE.has(above >> 4);
        for (const s of SIDES) {
          const n = by(s), [dx, dz] = STEP[s], up = get(x + dx, y + 1, z + dz) >> 4, down = get(x + dx, y - 1, z + dz) >> 4, k = n >> 4;
          const repeater = k === 93 || k === 94, along = !repeater || HZ[n & 3] === s || HZ[n & 3] === BACK[s];
          p[s] = !shut && up === 55 && WHOLE.has(k) ? 'up' : (WIRED.has(k) && along && (k !== 218 || DIR6[n & 7] === s)) || (!WHOLE.has(k) && down === 55) ? 'side' : 'none';
        }
      } else if (id === 132) join((n, e, s) => n === 132 || (n === 131 && HZ[e & 3] === BACK[s]));
      else if (id === 199) { join(n => n === 199 || n === 200); p.up = yes(above >> 4 === 199 || above >> 4 === 200); p.down = yes([199, 200, 121].includes(below >> 4)); }
      else if (id === 106) p.up = yes(WHOLE.has(above >> 4) || !d);
      else if (id === 51) { if (!WHOLE.has(below >> 4)) { join(n => WHOLE.has(n)); p.up = yes(WHOLE.has(above >> 4)); } }
      else if (id === 104 || id === 105) {
        const s = d === 7 && SIDES.find(s => by(s) >> 4 === (id === 104 ? 86 : 103));
        return s ? ['attached_' + name, { facing: s }] : base;
      } else if (id === 25) { p.note = String(Math.min(24, Math.max(0, t?.note || 0))); p.powered = yes(t?.powered); }
      else if (id === 26) return [(COLORS[t?.color] || 'red') + '_bed', p];
      // The number of a banner's color runs the other way round.
      else if (id === 176 || id === 177) return [name.replace('white', COLORS[15 - (t?.Base ?? 15)] || 'white'), p];
      else if (id === 144) {
        const kind = SKULL[t?.SkullType || 0] || 'skeleton', head = kind.includes('skeleton') ? 'skull' : 'head';
        if (d < 2) p.rotation = String((t?.Rot || 0) & 15);
        return [`${kind}_${d > 1 ? 'wall_' : ''}${head}`, p];
      } else if (id === 140) return potted(t, d) || base;
      return [name, p];
    };
  }
  // What grows in a flower pot: beside it since 1.7, in its number before.
  const OLD_POT = [[0], [38, 0], [37, 0], [6, 0], [6, 1], [6, 2], [6, 3], [40, 0], [39, 0], [81, 0], [32, 0], [31, 2], [6, 4], [6, 5]];
  function potted(t, d) {
    const [id, kind = 0] = t?.Item ? [typeof t.Item === 'string' ? PSE.items.BLOCKS.indexOf(bare(t.Item)) : t.Item, t.Data] : OLD_POT[d] || [0];
    return id > 0 ? ['potted_' + state(id, id === 6 ? kind & 7 : kind)[0], {}] : null;
  }

  // ---- What is inside ----
  const bare = s => String(s).replace(/^minecraft:/, '');
  const ITEM = { dye: w('ink_sac rose_red cactus_green cocoa_beans lapis_lazuli purple_dye cyan_dye light_gray_dye gray_dye pink_dye lime_dye dandelion_yellow light_blue_dye magenta_dye orange_dye bone_meal'), fish: w('cod salmon tropical_fish pufferfish'), cooked_fish: w('cooked_cod cooked_salmon'),
    coal: w('coal charcoal'), golden_apple: w('golden_apple enchanted_golden_apple'), skull: w('skeleton_skull wither_skeleton_skull zombie_head player_head creeper_head dragon_head'), bed: COLORS.map(c => c + '_bed'), banner: [...COLORS].reverse().map(c => c + '_banner'), anvil: w('anvil chipped_anvil damaged_anvil') };
  const NAMES = { melon: 'melon_slice', speckled_melon: 'glistering_melon_slice', reeds: 'sugar_cane', netherbrick: 'nether_brick', fireworks: 'firework_rocket', firework_charge: 'firework_star', chorus_fruit_popped: 'popped_chorus_fruit', boat: 'oak_boat', wooden_door: 'oak_door', cake: 'cake', cauldron: 'cauldron',
    brewing_stand: 'brewing_stand', flower_pot: 'flower_pot', wheat: 'wheat', nether_wart: 'nether_wart', snow: 'snow_block', snow_layer: 'snow', leaves: 'oak_leaves', stone_slab2: 'red_sandstone_slab', purpur_slab: 'purpur_slab', silver_shulker_box: 'light_gray_shulker_box', silver_glazed_terracotta: 'light_gray_glazed_terracotta', purple_shulker_box: 'purple_shulker_box' };
  const ENCH = { 0: 'protection', 1: 'fire_protection', 2: 'feather_falling', 3: 'blast_protection', 4: 'projectile_protection', 5: 'respiration', 6: 'aqua_affinity', 7: 'thorns', 8: 'depth_strider', 9: 'frost_walker', 10: 'binding_curse', 16: 'sharpness', 17: 'smite', 18: 'bane_of_arthropods', 19: 'knockback',
    20: 'fire_aspect', 21: 'looting', 22: 'sweeping', 32: 'efficiency', 33: 'silk_touch', 34: 'unbreaking', 35: 'fortune', 48: 'power', 49: 'punch', 50: 'flame', 51: 'infinity', 61: 'luck_of_the_sea', 62: 'lure', 70: 'mending', 71: 'vanishing_curse' };
  const WEARS = /_(sword|pickaxe|axe|shovel|hoe|helmet|chestplate|leggings|boots)$|^(bow|shield|shears|fishing_rod|flint_and_steel|elytra|carrot_on_a_stick)$/;
  const MOB = { zombie_pigman: 'zombie_pigman', evocation_illager: 'evoker', vindication_illager: 'vindicator', illusion_illager: 'illusioner', snowman: 'snow_golem', villager_golem: 'iron_golem' };
  const NUMBERED = { 349: 'fish', 350: 'cooked_fish', 351: 'dye', 425: 'banner', 453: 'chainmail_horse_armor' };
  const json = t => PSE.nbt.Str(JSON.stringify({ text: t }));
  // An item's name in 1.13 from its older name and data value.
  function itemName(name, d) {
    if (ITEM[name]) return ITEM[name][d] || ITEM[name][0];
    if (NAMES[name]) return NAMES[name];
    if (/^record_/.test(name)) return name.replace('record_', 'music_disc_');
    if (/^stone_slab$|^wooden_slab$/.test(name)) d &= 7;
    const id = PSE.items.BLOCKS.indexOf(name);
    return id > 0 ? state(id, /^(pumpkin|lit_pumpkin|chest|trapped_chest|furnace|torch|redstone_torch|lever|ladder)$/.test(name) ? (/torch$/.test(name) ? 5 : 0) : d)[0].replace(/_wall_(torch|sign)$/, '_$1') : name;
  }
  // An item, in the form PSE.nbt.read gives, as 1.13 keeps it. Null when there is none.
  function item(e) {
    const N = PSE.nbt, { id, Damage, tag, ...more } = e.v;
    if (!id) return null;
    const old = id.t === 8 && !/^\d+$/.test(id.v) ? bare(id.v) : NUMBERED[+id.v] || PSE.items.nameOf(+id.v), d = Damage?.v || 0;
    if (!old || old === 'air' || old === '-') return null;
    let name = itemName(old, d);
    const t = { ...tag?.v };
    if (d && WEARS.test(old)) t.Damage = N.I(d);
    if (old === 'filled_map') t.map = N.I(d);
    if (old === 'spawn_egg') { const mob = bare(t.EntityTag?.v.id?.v || 'pig'); name = (MOB[mob] || mob) + '_spawn_egg'; delete t.EntityTag; }
    // Before 1.9 the data value said which potion it was.
    if (old === 'potion' && !t.Potion && d) { t.Potion = N.Str(PSE.items.potionNamed(d)); if (d & 16384) name = 'splash_potion'; }
    for (const [from, to] of [['ench', 'Enchantments'], ['StoredEnchantments', 'StoredEnchantments']]) if (t[from]) {
      const list = t[from].v.filter(x => ENCH[x.v.id?.v]).map(x => N.C({ id: N.Str('minecraft:' + ENCH[x.v.id.v]), lvl: x.v.lvl }));
      delete t[from]; t[to] = N.List(10, list);
    }
    if (t.display?.v.Name) t.display = N.C({ ...t.display.v, Name: json(t.display.v.Name.v) });
    if (t.BlockEntityTag) t.BlockEntityTag = N.C(inside(t.BlockEntityTag.v));
    return N.C({ ...more, id: N.Str('minecraft:' + name), ...(Object.keys(t).length ? { tag: N.C(t) } : {}) });
  }
  // The parts of a block entity that hold items or banner colors.
  function inside(v) {
    const N = PSE.nbt, out = { ...v };
    if (v.Items) { const l = v.Items.v.map(item).filter(Boolean); out.Items = N.List(10, l); }
    if (v.RecordItem) { const r = item(v.RecordItem); if (r) out.RecordItem = r; else delete out.RecordItem; }
    if (v.Patterns) out.Patterns = N.List(10, v.Patterns.v.map(p => N.C({ ...p.v, ...(p.v.Color ? { Color: N.I(15 - p.v.Color.v) } : {}) })));
    delete out.Base;
    return out;
  }
  const TILE = { Chest: 'chest', EnderChest: 'ender_chest', Furnace: 'furnace', Trap: 'dispenser', Dropper: 'dropper', Hopper: 'hopper', Cauldron: 'brewing_stand', Sign: 'sign', Skull: 'skull', Banner: 'banner', Beacon: 'beacon', DLDetector: 'daylight_detector', Airportal: 'end_portal', RecordPlayer: 'jukebox',
    MobSpawner: 'mob_spawner', EnchantTable: 'enchanting_table', Comparator: 'comparator', Control: 'command_block', Piston: 'piston', EndGateway: 'end_gateway', Structure: 'structure_block' };
  // A block entity's parts as 1.13 keeps them, or null when the block says it all since then.
  function tile(v) {
    const N = PSE.nbt, given = bare(v.id?.v || ''), id = TILE[given] || given;
    if (!id || /^(noteblock|Music|flower_pot|FlowerPot|piston)$/.test(id)) return null;
    const out = inside(v);
    out.id = N.Str('minecraft:' + id);
    if (id === 'sign') for (let i = 1; i < 5; i++) out['Text' + i] = json(PSE.javachunk.plainText(v['Text' + i]?.v ?? ''));
    if (id === 'skull') { delete out.SkullType; delete out.Rot; }
    if (id === 'bed') delete out.color;
    if (v.CustomName) { if (v.CustomName.v && id !== 'command_block') out.CustomName = json(v.CustomName.v); else delete out.CustomName; }
    return out;
  }
  PSE.flatten = { state, states, item, tile };
})();
