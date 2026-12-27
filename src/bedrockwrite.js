// Writes a world as a Bedrock Edition world (.mcworld): level.dat plus a LevelDB database of chunks.
// Blocks are written in the older "name and data value" form (subchunk version 8) that the game upgrades when it opens the world.
// Experimental: the layout comes from the Bedrock level format on minecraft.wiki and from LevelDB itself. It has not been opened in the game.
(() => {
  const PSE = (globalThis.PSE ||= {});
  // Registry names for the numbers 0 to 255 that Bedrock used before block states. Where a number has no name, the block becomes stone.
  const NAMES = ('air stone grass dirt cobblestone planks sapling bedrock flowing_water water flowing_lava lava sand gravel gold_ore iron_ore coal_ore log leaves sponge glass lapis_ore lapis_block dispenser sandstone noteblock bed golden_rail detector_rail sticky_piston web tallgrass deadbush piston pistonArmCollision wool - yellow_flower red_flower brown_mushroom red_mushroom gold_block iron_block double_stone_slab stone_slab brick_block tnt bookshelf mossy_cobblestone obsidian torch fire mob_spawner oak_stairs chest redstone_wire diamond_ore diamond_block crafting_table wheat farmland furnace lit_furnace standing_sign wooden_door ladder rail stone_stairs wall_sign lever stone_pressure_plate iron_door wooden_pressure_plate redstone_ore lit_redstone_ore unlit_redstone_torch redstone_torch stone_button snow_layer ice snow cactus clay reeds jukebox fence pumpkin netherrack soul_sand glowstone portal lit_pumpkin cake unpowered_repeater powered_repeater stained_glass trapdoor monster_egg stonebrick brown_mushroom_block red_mushroom_block iron_bars glass_pane melon_block pumpkin_stem melon_stem vine fence_gate brick_stairs stone_brick_stairs mycelium waterlily nether_brick nether_brick_fence nether_brick_stairs nether_wart enchanting_table brewing_stand cauldron end_portal end_portal_frame end_stone dragon_egg redstone_lamp lit_redstone_lamp double_wooden_slab wooden_slab cocoa sandstone_stairs emerald_ore ender_chest tripwire_hook tripWire emerald_block spruce_stairs birch_stairs jungle_stairs command_block beacon cobblestone_wall flower_pot carrots potatoes wooden_button skull anvil trapped_chest light_weighted_pressure_plate heavy_weighted_pressure_plate unpowered_comparator powered_comparator daylight_detector redstone_block quartz_ore hopper quartz_block quartz_stairs activator_rail dropper stained_hardened_clay stained_glass_pane leaves2 log2 acacia_stairs dark_oak_stairs slime barrier iron_trapdoor prismarine seaLantern hay_block carpet hardened_clay coal_block packed_ice double_plant standing_banner wall_banner daylight_detector_inverted red_sandstone red_sandstone_stairs double_stone_slab2 stone_slab2 spruce_fence_gate birch_fence_gate jungle_fence_gate dark_oak_fence_gate acacia_fence_gate').split(' ').map(n => (n === '-' ? '' : n));
  const NAMED = id => NAMES[id] || '';
  // Numbers past 187 that Bedrock names differently or keeps as a variant of another block: [name, data].
  const EXTRA = { 188: ['fence', 1], 189: ['fence', 2], 190: ['fence', 3], 191: ['fence', 5], 192: ['fence', 4], 193: ['spruce_door'], 194: ['birch_door'], 195: ['jungle_door'], 196: ['acacia_door'], 197: ['dark_oak_door'],
    198: ['end_rod'], 199: ['chorus_plant'], 200: ['chorus_flower'], 201: ['purpur_block'], 202: ['purpur_block', 2], 203: ['purpur_stairs'], 206: ['end_bricks'], 207: ['beetroot'], 208: ['grass_path'],
    210: ['repeating_command_block'], 211: ['chain_command_block'], 212: ['frosted_ice'], 213: ['magma'], 352: ['blast_furnace'], 353: ['lit_blast_furnace'], 355: ['smoker'], 356: ['lit_smoker'], 362: ['barrel'],
    337: ['spruce_standing_sign'], 338: ['birch_standing_sign'], 339: ['acacia_standing_sign'], 340: ['jungle_standing_sign'], 341: ['darkoak_standing_sign'],
    342: ['spruce_wall_sign'], 343: ['birch_wall_sign'], 344: ['acacia_wall_sign'], 345: ['jungle_wall_sign'], 346: ['darkoak_wall_sign'], 214: ['nether_wart_block'], 215: ['red_nether_brick'], 216: ['bone_block'], 217: ['structure_void'], 218: ['observer'], 251: ['concrete'], 252: ['concretePowder'] };
  // An item frame is a block there. This number is only for the writer: no version has it.
  const FRAME = 1023;
  const plainName = (id, data) => (id === FRAME ? ['frame', data] : id < 188 ? (NAMES[id] ? [NAMES[id], data] : null) : EXTRA[id] ? [EXTRA[id][0], EXTRA[id][1] ?? data] : null);

  // Where Bedrock's name or data value differs, data/bedrockblocks.js has it: number here -> [name, value] for each data value.
  let table = null;
  const listed = id => {
    if (!table) {
      table = new Map();
      for (const [n, text] of Object.entries(PSE.bedrockblocks?.write || {})) {
        const row = []; let name = '';
        for (const x of text.split(' ')) { const [, d, as, v] = /^(\d+)>(\w*):(\d+)$/.exec(x); name = as || name; row[d] = [name, +v]; }
        table.set(+n, row);
      }
    }
    return table.get(id);
  };
  // Leaves put down by a player stay: 4 here, 8 there.
  const exact = (id, data) => (id === 18 || id === 161 ? [NAMES[id], (data & 3) | (data & 4 ? 8 : 0) | (data & 8 ? 4 : 0)] : listed(id)?.[data] || plainName(id, data));
  // A value that is not listed loses its upper bits, so the block stays what it is.
  const nameOf = (id, data) => exact(id, data) || exact(id, data & 7) || exact(id, data & 3) || exact(id, 0);

  // The sixteen coloured shulker boxes are one block there, told apart by the data value.
  for (let i = 0; i < 16; i++) EXTRA[i === 10 ? 260 : 219 + i] = ['shulker_box', i];
  EXTRA[229] = ['undyed_shulker_box', 0];

  // ---- Little endian NBT, for the palette and level.dat ----
  const enc = new TextEncoder();
  function le() {
    const out = [];
    const u16 = n => out.push(n & 255, (n >> 8) & 255), i32 = n => out.push(n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >>> 24) & 255);
    const str = s => { const b = enc.encode(s); u16(b.length); out.push(...b); };
    const tag = (t, name) => { out.push(t); str(name); };
    return {
      out, i32, u16,
      str: (n, s) => { tag(8, n); str(s); }, int: (n, v) => { tag(3, n); i32(v); }, short: (n, v) => { tag(2, n); u16(v); }, byte: (n, v) => { tag(1, n); out.push(v & 255); },
      long: (n, v) => { tag(4, n); let x = BigInt.asUintN(64, BigInt(v)); for (let i = 0; i < 8; i++) { out.push(Number(x & 255n)); x >>= 8n; } },
      ints: (n, list) => { tag(9, n); out.push(3); i32(list.length); list.forEach(i32); },
      open: name => tag(10, name), end: () => out.push(0),
    };
  }
  // A whole tag as PSE.nbt holds it, little endian, for the block entities.
  function tagBytes(tag) {
    const w = le(), num = (n, set, v) => { const b = new Uint8Array(n); new DataView(b.buffer)[set](0, v, true); w.out.push(...b); };
    const str = s => { const b = enc.encode(s); w.u16(b.length); for (const x of b) w.out.push(x); };
    const val = g => {
      switch (g.t) {
        case 1: return w.out.push(g.v & 255);
        case 2: return w.u16(g.v);
        case 3: return w.i32(g.v);
        case 4: return num(8, 'setBigInt64', BigInt(g.v));
        case 5: return num(4, 'setFloat32', g.v);
        case 6: return num(8, 'setFloat64', g.v);
        case 7: w.i32(g.v.length); for (const x of g.v) w.out.push(x & 255); return;
        case 8: return str(g.v);
        case 9: w.out.push(g.it); w.i32(g.v.length); return g.v.forEach(val);
        case 10: for (const k in g.v) { w.out.push(g.v[k].t); str(k); val(g.v[k]); } return w.out.push(0);
        case 11: w.i32(g.v.length); return g.v.forEach(w.i32);
        case 12: w.i32(g.v.length); return g.v.forEach(x => num(8, 'setBigInt64', BigInt(x)));
      }
    };
    w.out.push(10); w.u16(0); val(tag);
    return w.out;
  }
  const paletteEntry = ([name, val]) => { const w = le(); w.open(''); w.str('name', 'minecraft:' + name); w.short('val', val); w.end(); return w.out; };

  // ---- One subchunk (16 blocks high) in the version 8 form ----
  const BITS = [1, 2, 3, 4, 5, 6, 8, 16];
  function subchunk(blocks, Y) {
    const palette = [], index = new Map(), ids = new Uint16Array(4096), wet = new Uint16Array(4096);
    let solid = false, water = false;
    for (let x = 0; x < 16; x++) for (let z = 0; z < 16; z++) for (let y = 0; y < 16; y++) {
      const w = blocks[(Y * 16 + y) * 256 + z * 16 + x], id = (w >> 4) & 0x7ff, d = w & 15, hit = id ? nameOf(id, d) || ['stone', 0] : null, key = hit ? hit[0] + ':' + hit[1] : 'air:0';
      if (hit) solid = true;
      let k = index.get(key);
      if (k === undefined) { k = palette.length; index.set(key, k); palette.push(hit || ['air', 0]); }
      ids[(x * 16 + z) * 16 + y] = k;
      if (hit && w & 0x8000) { wet[(x * 16 + z) * 16 + y] = 1; water = true; }
    }
    if (!solid) return null;
    // Water that a block stands in is a second layer.
    return Uint8Array.from([8, water ? 2 : 1, ...layer(palette, ids), ...(water ? layer([['air', 0], ['water', 0]], wet) : [])]);
  }
  function layer(palette, ids) {
    const bits = BITS.find(b => 1 << b >= palette.length), per = Math.floor(32 / bits), words = Math.ceil(4096 / per);
    const out = [bits << 1], v = [];
    for (let w = 0; w < words; w++) {
      let n = 0;
      for (let i = 0; i < per && w * per + i < 4096; i++) n += ids[w * per + i] * 2 ** (i * bits);
      v.push(n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255);
    }
    out.push(...v, palette.length & 255, (palette.length >> 8) & 255, 0, 0);
    for (const p of palette) out.push(...paletteEntry(p));
    return out;
  }
  // The keys and values of one chunk: its version, its heights and biomes, and each subchunk that has blocks in it.
  // near(x, z) gives a chunk beside this one, for chests that join across the edge.
  function chunkRecords(raw, dim, near = () => null, frames = [], onLost = () => {}, mobs = []) {
    const c = PSE.legacychunk.decode(raw), head = new Uint8Array(dim ? 12 : 8), d = new DataView(head.buffer);
    d.setInt32(0, c.x, true); d.setInt32(4, c.z, true); if (dim) d.setInt32(8, dim === -1 ? 1 : 2, true);
    const key = tag => { const k = new Uint8Array(head.length + 1 + (tag === 0x2f ? 1 : 0)); k.set(head); k[head.length] = tag; return k; };
    const hung = [];
    for (let i = 0; i < 65536; i++) {
      const w = c.blocks[i];
      // What a piston is moving has no block of its own here.
      if (w >> 4 === 36) c.blocks[i] = 0;
      // The top of a tall plant says which plant it is in Bedrock.
      else if (w >> 4 === 175 && w & 8 && i > 255 && c.blocks[i - 256] >> 4 === 175) c.blocks[i] = w | (c.blocks[i - 256] & 7);
    }
    for (const f of frames) {
      const i = f.y * 256 + (f.z & 15) * 16 + (f.x & 15);
      // One block holds one thing. A torch hidden behind a frame gives way, since the frame has an item in it.
      if (c.blocks[i] && ![50, 75, 76].includes(c.blocks[i] >> 4)) { onLost(); continue; }
      const { data, tile } = PSE.wallmaps.toBedrockFrame(f);
      c.blocks[i] = FRAME << 4 | data; hung.push(tile);
    }
    // The place the game kept the version in while it wrote chunks of this kind.
    const recs = [[key(0x76), Uint8Array.of(15)], [key(0x36), Uint8Array.of(2, 0, 0, 0)]];
    const two = new Uint8Array(768);
    for (let i = 0; i < 256; i++) { two[i * 2] = c.heights[i]; two[i * 2 + 1] = 0; two[512 + i] = c.biomes[i] === 255 ? (dim === -1 ? 8 : dim ? 9 : 1) : c.biomes[i]; }
    recs.push([key(0x2d), two]);
    for (let Y = 0; Y < 16; Y++) {
      const v = subchunk(c.blocks, Y);
      if (!v) continue;
      const k = key(0x2f); k[k.length - 1] = Y;
      recs.push([k, v]);
    }
    const tiles = PSE.items.bedrockTiles(c, (x, y, z) => {
      const own = x >> 4 === c.x && z >> 4 === c.z, b = own ? c.blocks : near(x >> 4, z >> 4);
      return b ? b[y * 256 + (z & 15) * 16 + (x & 15)] & 0x7fff : 0;
    });
    tiles.push(...hung);
    if (tiles.length) recs.push([key(0x31), Uint8Array.from(tiles.flatMap(tagBytes))]);
    // A chunk of this version keeps its mobs beside it. The game moves them to records of their own when it loads one.
    if (mobs.length) recs.push([key(0x32), Uint8Array.from(mobs.flatMap(tagBytes))]);
    return recs;
  }

  // ---- LevelDB: a log of writes, and the manifest that says where to start ----
  const crcTable = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0x82f63b78 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  const crc32c = (...parts) => { let c = ~0; for (const p of parts) for (let i = 0; i < p.length; i++) c = crcTable[(c ^ p[i]) & 255] ^ (c >>> 8); return ~c >>> 0; };
  const mask = c => ((((c >>> 15) | (c << 17)) >>> 0) + 0xa282ead8) >>> 0;
  const varint = n => { const o = []; while (n >= 128) { o.push((n % 128) | 128); n = Math.floor(n / 128); } o.push(n); return o; };
  // Log records in 32 KB blocks, each with a masked CRC.
  function logWriter() {
    const parts = [];
    let used = 0;
    const put = (type, data) => {
      const h = new Uint8Array(7), d = new DataView(h.buffer);
      d.setUint32(0, mask(crc32c(Uint8Array.of(type), data)), true); d.setUint16(4, data.length, true); h[6] = type;
      parts.push(h, data); used += 7 + data.length;
    };
    return {
      add(rec) {
        let at = 0, first = true;
        do {
          let room = 32768 - (used % 32768);
          if (room < 7) { parts.push(new Uint8Array(room)); used += room; room = 32768; }
          const n = Math.min(rec.length - at, room - 7), last = at + n === rec.length;
          put(first && last ? 1 : first ? 2 : last ? 4 : 3, rec.subarray(at, at + n));
          at += n; first = false;
        } while (at < rec.length);
      },
      bytes() { const out = new Uint8Array(used); let p = 0; for (const x of parts) { out.set(x, p); p += x.length; } return out; },
    };
  }
  // Puts in batches: a sequence number, a count, then for each a 1, the key and the value with their lengths.
  function writeBatches(log, recs) {
    let seq = 1;
    for (let i = 0; i < recs.length;) {
      const body = [];
      let n = 0, size = 0;
      while (i < recs.length && size < 900000) { const [k, v] = recs[i++]; body.push(Uint8Array.from([1, ...varint(k.length)]), k, Uint8Array.from(varint(v.length)), v); size += k.length + v.length + 6; n++; }
      const head = new Uint8Array(12), d = new DataView(head.buffer);
      d.setUint32(0, seq, true); d.setUint32(8, n, true);
      const rec = new Uint8Array(12 + body.reduce((s, b) => s + b.length, 0));
      rec.set(head); let p = 12; for (const b of body) { rec.set(b, p); p += b.length; }
      log.add(rec); seq += n;
    }
    return seq - 1;
  }
  const manifest = last => {
    const log = logWriter(), name = enc.encode('leveldb.BytewiseComparator');
    log.add(Uint8Array.from([1, ...varint(name.length), ...name, 2, 2, 3, 3, 4, ...varint(last)]));
    return log.bytes();
  };

  // chunks: { 0: [{ x, z, raw }], '-1': [...], 1: [...] }. Returns the files of the .mcworld zip.
  async function build({ chunks, spawn = [0, 64, 0], name = 'World', seed = '0', player = null, maps = [], frames = {}, mobs = {}, play = {}, onStray = () => {}, onLost = () => {}, onProgress = () => {} }) {
    const { mode = 1, difficulty = 2, day = 0 } = play;
    const recs = player ? [[enc.encode('~local_player'), Uint8Array.from(tagBytes(player))]] : [];
    if (maps.length) for (const [k, tag] of PSE.wallmaps.bedrockRecords(maps)) recs.push([enc.encode(k), Uint8Array.from(tagBytes(tag))]);
    const hung = Object.fromEntries([0, -1, 1].map(d => [d, PSE.wallmaps?.byChunk(frames[d])]));
    const stood = Object.fromEntries([0, -1, 1].map(d => [d, PSE.mobs?.byChunk(mobs[d])]));
    let done = 0;
    const total = [0, -1, 1].reduce((s, d) => s + (chunks[d] || []).length, 0);
    const at = new Map(), seen = new Map();
    for (const dim of [0, -1, 1]) for (const c of chunks[dim] || []) at.set(`${dim}:${c.x}:${c.z}`, c.raw);
    // A neighbour is only unpacked when a chest sits on the edge, and the last few are kept.
    const near = dim => (x, z) => {
      const k = `${dim}:${x}:${z}`;
      if (!seen.has(k)) { if (seen.size > 8) seen.delete(seen.keys().next().value); seen.set(k, at.has(k) ? PSE.legacychunk.decode(at.get(k)).blocks : null); }
      return seen.get(k);
    };
    for (const dim of [0, -1, 1]) for (const c of chunks[dim] || []) {
      recs.push(...chunkRecords(c.raw, dim, near(dim), hung[dim]?.get(c.x + ':' + c.z), onLost, (stood[dim]?.get(c.x + ':' + c.z) || []).map(m => PSE.mobs.toBedrock(m, dim, onStray)).filter(Boolean)));
      if (++done % 50 === 0) { onProgress(done, total); await new Promise(r => setTimeout(r)); }
    }
    // The database wants its keys in order.
    const cmp = (a, b) => { for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) return a[i] - b[i]; return a.length - b.length; };
    recs.sort((a, b) => cmp(a[0], b[0]));
    const log = logWriter(), last = writeBatches(log, recs);
    const w = le();
    w.open('');
    w.int('StorageVersion', 10); w.int('NetworkVersion', 618); w.long('LastPlayed', Math.floor(Date.now() / 1000)); w.str('LevelName', name);
    w.int('SpawnX', spawn[0]); w.int('SpawnY', spawn[1]); w.int('SpawnZ', spawn[2]); w.int('GameType', mode); w.int('Generator', 1); w.long('RandomSeed', PSE.nbt.seed(seed)); w.long('Time', day);
    w.int('Difficulty', difficulty); w.int('NetherScale', 8); w.ints('lastOpenedWithVersion', [1, 20, 30, 0, 0]); w.ints('MinimumCompatibleClientVersion', [1, 20, 30, 0, 0]);
    w.byte('commandsEnabled', 1); w.byte('hasBeenLoadedInCreative', mode === 1 ? 1 : 0);
    w.end();
    const body = Uint8Array.from(w.out), level = new Uint8Array(8 + body.length), d = new DataView(level.buffer);
    d.setUint32(0, 10, true); d.setUint32(4, body.length, true); level.set(body, 8);
    const text = s => enc.encode(s);
    return [
      { name: 'level.dat', bytes: level }, { name: 'levelname.txt', bytes: text(name) },
      { name: 'db/CURRENT', bytes: text('MANIFEST-000001\n') }, { name: 'db/MANIFEST-000001', bytes: manifest(last) }, { name: 'db/000002.log', bytes: log.bytes() },
    ];
  }
  PSE.bedrockwrite = { build, tagBytes, chunkRecords, nameOf, plainName, crc32c, NAMES, EXTRA };
})();
