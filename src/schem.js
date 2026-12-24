// Modern .schem (WorldEdit/Sponge) and .litematic files, blocks stored by name, turned into the numeric blocks the PS4 uses.
(() => {
  const PSE = (globalThis.PSE ||= {});
  const MAX_H = 240, SOURCE_MAX = 150e6;
  const colors = 'white orange magenta light_blue yellow lime pink gray light_gray cyan purple blue brown green red black'.split(' ');
  const dyed = { wool: 35, stained_glass: 95, terracotta: 159, stained_glass_pane: 160, carpet: 171, concrete: 251, concrete_powder: 252 };
  const woods = { oak: 0, spruce: 1, birch: 2, jungle: 3, acacia: 4, dark_oak: 5, mangrove: 3, cherry: 2, bamboo: 2, crimson: 4, warped: 1, pale_oak: 2 };
  const plain = {
    stone: [1], granite: [1, 1], polished_granite: [1, 2], diorite: [1, 3], polished_diorite: [1, 4], andesite: [1, 5], polished_andesite: [1, 6], tuff: [1, 5],
    grass_block: [2], dirt: [3], coarse_dirt: [3, 1], rooted_dirt: [3, 1], podzol: [3, 2], cobblestone: [4], bedrock: [7], water: [9], lava: [11],
    sand: [12], red_sand: [12, 1], gravel: [13], gold_ore: [14], iron_ore: [15], coal_ore: [16], sponge: [19], wet_sponge: [19, 1], glass: [20], tinted_glass: [95, 15],
    lapis_ore: [21], lapis_block: [22], sandstone: [24], chiseled_sandstone: [24, 1], cut_sandstone: [24, 2], smooth_sandstone: [24, 2], note_block: [25], cobweb: [30],
    short_grass: [31, 1], grass: [31, 1], fern: [31, 2], dead_bush: [32], dandelion: [37], poppy: [38], brown_mushroom: [39], red_mushroom: [40],
    gold_block: [41], iron_block: [42], bricks: [45], tnt: [46], bookshelf: [47], mossy_cobblestone: [48], obsidian: [49], crying_obsidian: [49], torch: [50, 5],
    diamond_ore: [56], diamond_block: [57], crafting_table: [58], redstone_ore: [73], snow: [78], ice: [79], blue_ice: [174], snow_block: [80], powder_snow: [80], clay: [82],
    jukebox: [84], pumpkin: [86], carved_pumpkin: [86], netherrack: [87], soul_sand: [88], soul_soil: [88], glowstone: [89], shroomlight: [89], jack_o_lantern: [91],
    stone_bricks: [98], mossy_stone_bricks: [98, 1], cracked_stone_bricks: [98, 2], chiseled_stone_bricks: [98, 3], iron_bars: [101], chain: [101], glass_pane: [102], melon: [103],
    mycelium: [110], lily_pad: [111], nether_bricks: [112], cracked_nether_bricks: [112], chiseled_nether_bricks: [112], end_stone: [121], redstone_lamp: [123],
    emerald_ore: [129], emerald_block: [133], cobblestone_wall: [139], mossy_cobblestone_wall: [139, 1], redstone_block: [152], nether_quartz_ore: [153],
    quartz_block: [155], chiseled_quartz_block: [155, 1], quartz_pillar: [155, 2], smooth_quartz: [155], quartz_bricks: [155], calcite: [155], slime_block: [165], honey_block: [159, 1],
    prismarine: [168], prismarine_bricks: [168, 1], dark_prismarine: [168, 2], sea_lantern: [169], hay_block: [170], terracotta: [172], coal_block: [173], packed_ice: [174],
    red_sandstone: [179], chiseled_red_sandstone: [179, 1], cut_red_sandstone: [179, 2], smooth_red_sandstone: [179, 2], smooth_stone: [43, 8], end_rod: [198, 1],
    purpur_block: [201], purpur_pillar: [202], amethyst_block: [201], end_stone_bricks: [206], dirt_path: [208], grass_path: [208], magma_block: [213],
    nether_wart_block: [214], warped_wart_block: [168, 1], red_nether_bricks: [215], bone_block: [216],
    moss_block: [35, 13], moss_carpet: [171, 13], mud: [159, 7], packed_mud: [159, 12], mud_bricks: [159, 8], dripstone_block: [159, 12], sculk: [251, 15],
    nether_brick_fence: [113], ancient_debris: [159, 12], netherite_block: [251, 15], honeycomb_block: [159, 4], ochre_froglight: [89], verdant_froglight: [169], pearlescent_froglight: [169],
    mangrove_roots: [18, 7], muddy_mangrove_roots: [159, 7], iron_chain: [101], bubble_column: [9], kelp: [9], kelp_plant: [9], seagrass: [9], tall_seagrass: [9],
    lantern: [89], soul_lantern: [169], campfire: [89], soul_campfire: [169], dried_kelp_block: [159, 13], barrel: [5, 1], beacon: [138], anvil: [145], cauldron: [118],
  };
  const stairs = { oak: 53, cobblestone: 67, brick: 108, stone_brick: 109, nether_brick: 114, sandstone: 128, spruce: 134, birch: 135, jungle: 136, quartz: 156, acacia: 163, dark_oak: 164, red_sandstone: 180, purpur: 203 };
  const slabs = { smooth_stone: 0, stone: 0, sandstone: 1, cobblestone: 3, brick: 4, stone_brick: 5, nether_brick: 6, quartz: 7 };
  const fences = { oak: 85, spruce: 188, birch: 189, jungle: 190, dark_oak: 191, acacia: 192 };
  const gates = { oak: 107, spruce: 183, birch: 184, jungle: 185, dark_oak: 186, acacia: 187 };
  const doors = { oak: 64, spruce: 193, birch: 194, jungle: 195, acacia: 196, dark_oak: 197, iron: 71 };
  // Newer materials, by the old block closest to them in colour.
  const like = [[/deepslate|basalt/, [251, 7]], [/blackstone/, [251, 15]], [/oxidized|weathered/, [168, 1]], [/copper/, [159, 1]], [/coral_block/, [35, 6]], [/leaves|azalea/, [18, 4]], [/_ore$/, [1]]];
  const nothing = /(^|_)(air|light|structure_void|barrier|sign|button|pressure_plate|banner|head|skull|candle|fan|coral|sapling|tripwire|string|wire|rail|frame|pot|vines?|roots|sprouts|bud|cluster|seagrass|kelp)$/;
  const wood = name => Object.keys(woods).sort((a, b) => b.length - a.length).find(k => name.startsWith(k + '_') || name.startsWith('stripped_' + k + '_'));
  // Only what is in the list itself: every object also answers to names such as "constructor".
  const from = (list, name) => (Object.hasOwn(list, name) ? list[name] : undefined);
  const facing4 = (p, order) => Math.max(0, order.indexOf(p.facing));
  function block(name, p) {
    let m = /^(.+?)_(wool|stained_glass_pane|stained_glass|glazed_terracotta|terracotta|carpet|concrete_powder|concrete)$/.exec(name), c = m ? colors.indexOf(m[1]) : -1;
    if (c >= 0) return m[2] === 'glazed_terracotta' ? [235 + c, facing4(p, ['south', 'west', 'north', 'east'])] : [dyed[m[2]], c];
    if (/shulker_box$/.test(name)) { c = colors.indexOf(name.replace(/_?shulker_box$/, '')); return [c < 0 ? 229 : c === 10 ? 260 : 219 + c, 1]; }
    if (from(plain, name)) return plain[name];
    if (name === 'wall_torch') return [50, { east: 1, west: 2, south: 3, north: 4 }[p.facing] || 5];
    if (name === 'ladder' || /(^|_)chest$/.test(name) || name === 'furnace') return [name === 'ladder' ? 65 : name === 'furnace' ? 61 : 54, { north: 2, south: 3, west: 4, east: 5 }[p.facing] || 2];
    const w = wood(name);
    // PS4 has no blackstone: its shapes borrow the nether brick ones, which stay dark.
    if (/blackstone.*_(stairs|slab|wall)$/.test(name)) {
      if (name.endsWith('_wall')) return [113, 0];
      if (name.endsWith('_stairs')) return [114, facing4(p, ['east', 'west', 'south', 'north']) | (p.half === 'top' ? 4 : 0)];
      return [p.type === 'double' ? 43 : 44, 6 | (p.type === 'top' ? 8 : 0)];
    }
    if ((m = /^(.+)_stairs$/.exec(name))) return [from(stairs, m[1]) ?? (w ? stairs[Object.keys(woods)[woods[w]]] : 67), facing4(p, ['east', 'west', 'south', 'north']) | (p.half === 'top' ? 4 : 0)];
    if ((m = /^(.+)_slab$/.exec(name))) {
      const top = p.type === 'top' ? 8 : 0, dbl = p.type === 'double';
      if (m[1] === 'red_sandstone') return [dbl ? 181 : 182, top];
      if (m[1] === 'purpur') return [dbl ? 204 : 205, top];
      if (w) return [dbl ? 125 : 126, woods[w] | top];
      return [dbl ? 43 : 44, (from(slabs, m[1]) ?? 3) | top];
    }
    if ((m = /^(.+)_fence_gate$/.exec(name))) return [from(gates, m[1]) ?? 107, facing4(p, ['south', 'west', 'north', 'east']) | (p.open === 'true' ? 4 : 0)];
    if (/_fence$/.test(name)) return [from(fences, name.slice(0, -6)) ?? 85, 0];
    if (/_trapdoor$/.test(name)) return [name === 'iron_trapdoor' ? 167 : 96, facing4(p, ['north', 'south', 'west', 'east']) | (p.open === 'true' ? 4 : 0) | (p.half === 'top' ? 8 : 0)];
    if ((m = /^(.+)_door$/.exec(name))) return [from(doors, m[1]) ?? 64, p.half === 'upper' ? 8 | (p.hinge === 'right' ? 1 : 0) : facing4(p, ['east', 'south', 'west', 'north']) | (p.open === 'true' ? 4 : 0)];
    if (/_wall$/.test(name)) return [139, /mossy/.test(name) ? 1 : 0];
    if (w && /_planks$/.test(name)) return [5, woods[w]];
    if (w && /_(log|stem|wood|hyphae|block)$/.test(name)) {
      const k = woods[w], axis = /_(wood|hyphae)$/.test(name) ? 12 : { x: 4, z: 8 }[p.axis] || 0;
      return k < 4 ? [17, k | axis] : [162, (k - 4) | axis];
    }
    if (w && /_leaves$/.test(name)) return woods[w] < 4 ? [18, woods[w] | 4] : [161, (woods[w] - 4) | 4];
    for (const [re, to] of like) if (re.test(name)) return to;
    if (nothing.test(name)) return [0, 0];
    return null;
  }
  function parse(key) {
    const m = /^([^[]+)(?:\[(.*)\])?$/.exec(key), p = {};
    for (const kv of (m[2] || '').split(',')) { const [k, v] = kv.split('='); if (v) p[k] = v; }
    return [m[1].replace(/^minecraft:/, ''), p];
  }
  // .litematic (Litematica): one or more boxes, each with a palette and palette numbers packed end to end into longs.
  function litematic(t) {
    const damaged = new Error('That .litematic is damaged: its size does not match its blocks');
    const num = c => [c.v.x.v, c.v.y.v, c.v.z.v];
    let regions;
    try {
      regions = Object.values(t.Regions.v).map(({ v: r }) => {
        const size = num(r.Size), from = num(r.Position).map((p, i) => p + (size[i] < 0 ? size[i] + 1 : 0));
        return { from, size: size.map(Math.abs), palette: r.BlockStatePalette.v, longs: r.BlockStates.v, given: r.TileEntities?.v || [] };
      }).filter(r => r.size.every(n => n > 0));
    } catch { throw damaged; }
    if (!regions.length) throw damaged;
    const low = [0, 1, 2].map(i => Math.min(...regions.map(r => r.from[i])));
    const [W, H, L] = [0, 1, 2].map(i => Math.max(...regions.map(r => r.from[i] + r.size[i])) - low[i]);
    if (W * H * L > SOURCE_MAX) throw new Error('That .litematic is too big to open');
    const src = new Uint16Array(W * H * L), lost = { unknown: new Set(), gone: new Set() }, tiles = new Map();
    for (const r of regions) {
      const own = [], map = r.palette.map(({ v: e }, k) => {
        const name = e.Name.v.replace(/^minecraft:/, ''), props = Object.fromEntries(Object.entries(e.Properties?.v || {}).map(([k, x]) => [k, x.v]));
        if (KEEPS.test(name)) own[k] = [name, props];
        return packed(name, props, lost);
      });
      const [w, h, l] = r.size, n = w * h * l, bits = Math.max(2, Math.ceil(Math.log2(map.length))), mask = (1 << bits) - 1;
      if (r.longs.length < Math.ceil(n * bits / 64)) throw damaged;
      const words = new Uint32Array(r.longs.length * 2);
      r.longs.forEach((x, i) => { const u = BigInt.asUintN(64, x); words[2 * i] = Number(u & 0xffffffffn); words[2 * i + 1] = Number(u >> 32n); });
      const [ox, oy, oz] = r.from.map((p, i) => p - low[i]), given = new Map(r.given.map(plainly).map(t => [(t.y * l + t.z) * w + t.x, t]));
      for (let y = 0, k = 0; y < h; y++) for (let z = 0; z < l; z++) for (let x = 0; x < w; x++, k++) {
        const bit = k * bits, at = bit >>> 5, off = bit & 31;
        let v = words[at] >>> off;
        if (off + bits > 32) v |= words[at + 1] << (32 - off);
        const kind = v & mask, q = map[kind];
        if (q === undefined) throw damaged;
        if (!(q >> 4)) continue;
        const o = ((y + oy) * L + z + oz) * W + x + ox;
        src[o] = q;
        if (own[kind]) { const t = beside(...own[kind], [x + ox, y + oy, z + oz], given.get(k)); if (t) tiles.set(o, t); }
      }
    }
    let k = 0;
    return fit(W, H, L, () => src[k++], lost, [...tiles.values()]);
  }
  // Plants and other thin things. A build that is scaled down leaves them out: each would stand for several blocks.
  const THIN = new Set([6, 26, 27, 28, 31, 32, 37, 38, 39, 40, 55, 63, 66, 68, 70, 72, 77, 83, 106, 111, 115, 127, 131, 132, 140, 141, 142, 143, 144, 147, 148, 157, 175, 176, 177, 207, 258, 263, 264, 265, 266, 267, 268, 270, 363,
    ...Array.from({ length: 10 }, (_, i) => 301 + i), ...Array.from({ length: 10 }, (_, i) => 337 + i)]);
  // Marks a block that stands in water, over its number.
  const WET = 0x8000;
  // Newer dark and copper blocks go by how they look here. The rest goes the way it does when a whole world is converted.
  const LOOKS = /^(?!.*_ore$).*(deepslate|blackstone|basalt|copper)/, NOTHING = /^(air|cave_air|void_air|light|moving_piston|structure_void)$/;
  // A block by name as one number: id * 16 + data.
  // lost: { unknown, gone }, the names of what became stone and of what was left out.
  function packed(name, p, lost) {
    const here = block(name, p), there = PSE.javablocks?.lookup(name, p), said = name.replace(/^.*:/, '').replace(/_/g, ' ');
    let to = name === 'structure_void' || (LOOKS.test(name) && here?.[0]) ? here : there || here;
    if (name === 'ender_chest' && here) to = [130, here[1]]; // the converter does not say which way it faces
    // Plain stone for a name this list has never heard of is a guess.
    if (!Number.isInteger(to?.[0]) || (to[0] === 1 && !to[1] && !here)) { lost.unknown.add(said); return 1 << 4; }
    const wet = to[2] === true || p.waterlogged === 'true';
    // Something small under water leaves its water.
    if (!to[0]) { if (!NOTHING.test(name)) lost.gone.add(said); return wet ? 9 << 4 : 0; }
    // Leaves placed by hand do not fall off.
    const data = to[0] === 18 || to[0] === 161 ? to[1] | 4 : to[1];
    return (to[0] << 4) | (data & 15) | (wet && to[0] !== 8 && to[0] !== 9 ? WET : 0);
  }
  // The blocks that have something kept beside them: what is in them, what is written on them, their colour, their plant.
  const KEEPS = /_bed$|^potted_|banner$|_(skull|head)$|shulker_box$|sign$|^(chest|trapped_chest|ender_chest|barrel|furnace|blast_furnace|smoker|dispenser|dropper|hopper|brewing_stand|note_block|jukebox|beacon|daylight_detector)$/;
  // An NBT value without its kinds.
  const plainly = t => (t.t === 10 ? Object.fromEntries(Object.entries(t.v).map(([k, x]) => [k, plainly(x)])) : t.t === 9 ? t.v.map(plainly) : t.v);
  // given: what the file keeps for the block at this place, if anything.
  function beside(name, p, at, given) {
    const J = PSE.javachunk;
    if (!J) return null;
    const make = t => { try { return J.tile(t, at); } catch { return null; } }; // one odd chest does not stop the building
    const byName = J.tileFor(name, p, at), kept = given && make({ ...given, id: given.id || name });
    // A banner's or a head's kind is in its name now, and only the patterns are in the file.
    if (byName) { if (kept?.v.Patterns?.v.length) byName.v.Patterns = kept.v.Patterns; return byName; }
    return kept || make({ id: /sign$/.test(name) ? 'sign' : name });
  }
  // Scales the source down if it is too big. next() gives its blocks one by one, along x, then z, then y.
  function fit(W, H, L, next, lost, tiles) {
    const N = W * H * L;
    let f = Math.min(1, MAX_H / H, Math.cbrt(PSE.schematic.MAX / N)), w, h, l;
    for (;; f *= .995) { [w, h, l] = [W, H, L].map(n => Math.max(1, Math.floor(n * f))); if (w * h * l <= PSE.schematic.MAX) break; }
    // When shrinking, several blocks land on one spot: the most common of them wins (majority vote), and air never votes.
    const pick = new Uint16Array(w * h * l), votes = new Int32Array(w * h * l);
    for (let k = 0; k < N; k++) {
      let q = next();
      if (!(q >> 4)) continue;
      if (f < 1 && THIN.has((q >> 4) & 0x7ff)) { if (!(q & WET)) continue; q = 9 << 4; }
      const o = (Math.floor(Math.floor(k / (W * L)) * h / H) * l + Math.floor((Math.floor(k / W) % L) * l / L)) * w + Math.floor((k % W) * w / W);
      if (!votes[o]) { pick[o] = q; votes[o] = 1; } else votes[o] += pick[o] === q ? 1 : -1;
    }
    const blocks = new Uint16Array(pick.length), data = new Uint8Array(pick.length);
    let wet = null;
    for (let o = 0; o < pick.length; o++) {
      blocks[o] = (pick[o] >> 4) & 0x7ff; data[o] = pick[o] & 15;
      if (pick[o] & WET) (wet ||= new Uint8Array(pick.length))[o] = 1;
    }
    return { w, h, l, blocks, data, tiles: f < 1 ? [] : tiles, ...(wet && { wet }),
      converted: { from: f < 1 ? [W, H, L] : null, unknown: [...lost.unknown].sort(), ...(lost.gone.size && { gone: [...lost.gone].sort() }), ...(f < 1 && tiles.length && { emptied: tiles.length }) } };
  }
  function convert(tag) {
    if (tag.Regions) return litematic(tag);
    const t = tag.Schematic ? tag.Schematic.v : tag, b = t.Blocks?.t === 10 ? t.Blocks.v : t;
    const palette = b.Palette?.v, bytes = (b.Data || t.BlockData)?.v;
    const damaged = new Error('That .schem is damaged: its size does not match its blocks');
    if (!palette || !bytes || !t.Width || !t.Height || !t.Length) throw damaged;
    const [W, H, L] = [t.Width, t.Height, t.Length].map(x => x.v & 0xffff), N = W * H * L;
    if (!N || bytes.length < N) throw damaged;
    const map = [], lost = { unknown: new Set(), gone: new Set() }, own = [], tiles = [], given = new Map();
    for (const e of (b.BlockEntities || t.BlockEntities || t.TileEntities)?.v || []) {
      const { Id, Pos, Data, ...rest } = plainly(e), q = { ...rest, ...(typeof Data === 'object' ? Data : Data === undefined ? {} : { Data }), id: Id };
      if (Pos?.length === 3) given.set((Pos[1] * L + Pos[2]) * W + Pos[0], q);
    }
    for (const [key, x] of Object.entries(palette)) { const b = parse(key); map[x.v] = packed(...b, lost); if (KEEPS.test(b[0])) own[x.v] = b; }
    let i = 0, k = 0;
    return fit(W, H, L, () => {
      let v = 0, s = 0, c;
      do { if (i >= bytes.length) throw damaged; c = bytes[i++] & 255; v |= (c & 127) << s; s += 7; } while (c & 128);
      if (map[v] === undefined) throw damaged;
      if (own[v]) { const t = beside(...own[v], [k % W, Math.floor(k / (W * L)), Math.floor(k / W) % L], given.get(k)); if (t) tiles.push(t); }
      k++;
      return map[v];
    }, lost, tiles);
  }
  PSE.schem = { convert, block, parse, is: tag => !!(tag.Schematic || tag.Palette || tag.BlockData || tag.Regions) };
})();
