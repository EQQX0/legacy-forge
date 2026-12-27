// Writes a world as a Java Edition world (Anvil): level.dat and region/*.mca, ready to zip. Versions 1.12 (loads in newer ones too), 1.11, 1.10, 1.9, 1.8 and 1.7.
// Blocks the chosen version lacks become the nearest one it has. What is left becomes stone, and is told by name.
(() => {
  const PSE = (globalThis.PSE ||= {});
  const squash = async (bytes, kind) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream(kind))).arrayBuffer());
  const folder = dim => (dim === -1 ? 'DIM-1/' : dim === 1 ? 'DIM1/' : '');

  // One chunk in PS4 form as the NBT a 1.12 world stores.
  // The block numbers each version has: 1.12 all of them, 1.11 up to 234 and 255, 1.10 up to 217 and 255, 1.9 up to 212 and 255, 1.8 up to 197, 1.7 up to 164 and 170 to 175.
  const HAS = { '1.12': id => id <= 255, '1.11': id => id <= 234 || id === 255, '1.10': id => id <= 217 || id === 255, '1.9': id => id <= 212 || id === 255, '1.8': id => id <= 197, '1.7': id => id <= 164 || (id >= 170 && id <= 175) };
  // Variants of a block that a version lacks while it has the block: granite, diorite and andesite
  // (stone data 1 to 6) and wet sponge are not in 1.7, so they go back to plain stone and sponge.
  const VARIANT = { '1.7': (id, d) => (id === 1 && d >= 1 && d <= 6) || (id === 19 && d === 1) ? 0 : d };
  // The data version and name each version that writes one stamps on the world.
  const STAMP = { '1.12': [1343, '1.12.2'], '1.11': [922, '1.11.2'], '1.10': [510, '1.10.2'], '1.9': [169, '1.9'] };
  const WATER = 9, WET = 0x800;
  const same = id => d => [id, d], stairs = id => d => [id, d & 7], log = (id, type) => d => [id, (d & 12) | type];
  const SLABS = [5, 5, 5, 3, 1, 6], CORAL = [11, 6, 10, 14, 4];
  // The PS4's blocks past 255 as the nearest 1.12 has: number -> data -> [number, data]. Plants that only live under water are water.
  const NEAR = {
    256: () => [169, 0], 257: () => [86, 0], 258: () => [WATER, 0], 259: d => (d < 5 ? [251, CORAL[d]] : [1, 5]), 269: () => [159, 13], 270: () => [WATER, 0], 273: () => [174, 0], 279: () => [0, 0],
    291: stairs(109), 292: stairs(109), 293: stairs(109), 295: log(17, 1), 296: log(17, 2), 297: log(17, 3), 298: log(162, 0), 299: log(162, 1), 300: log(17, 0),
    311: d => [43, SLABS[d & 7] ?? 0], 312: d => [44, (SLABS[d & 7] ?? 0) | (d & 8)], 313: d => ((d & 7) < 4 ? [17, 12 | (d & 7)] : [162, 12 | (d & 1)]),
    319: () => [190, 0], 320: () => [85, 0], 321: () => [6, 3], 323: stairs(109), 324: stairs(67), 325: stairs(67), 326: stairs(156), 327: stairs(108), 328: stairs(109), 329: stairs(156), 330: stairs(108), 331: stairs(156),
    332: stairs(109), 333: stairs(128), 334: stairs(180), 335: stairs(114), 336: stairs(128), 322: () => [43, 8], 348: () => [47, 0], 349: d => (d & 1 ? [89, 0] : [50, 5]), 350: () => [58, 0], 351: () => [118, 0], 354: () => [41, 0],
    357: () => [58, 0], 358: () => [58, 0], 359: () => [1, 6], 360: () => [44, 0], 361: (d, has) => [has(213) ? 213 : 89, 0], 363: () => [31, 2], 364: () => [58, 0],
  };
  for (const id of [263, 264, 265, 266, 267, 268, 271]) NEAR[id] = () => [0, 0];
  for (const id of [274, 275, 276, 277, 278]) NEAR[id] = same(96);
  for (const id of [301, 302, 303, 304, 305]) NEAR[id] = same(72);
  for (const id of [306, 307, 308, 309, 310]) NEAR[id] = same(143);
  // Blocks up to 255 as the nearest one an older version has, the newest first: 1.12, 1.11, 1.10, 1.9 and 1.8.
  const OLDER = {
    251: d => [35, d], 252: d => [35, d], 218: () => [4, 0],
    213: () => [87, 0], 214: () => [35, 14], 215: () => [112, 0], 216: d => [155, d & 8 ? 4 : d & 4 ? 3 : 2], 217: () => [0, 0],
    198: d => [50, [5, 5, 4, 3, 2, 1][d & 7] ?? 5], 199: () => [35, 10], 200: () => [35, 2], 201: () => [35, 2], 202: () => [35, 2], 203: stairs(156), 204: () => [43, 7], 205: d => [44, 7 | (d & 8)],
    206: () => [121, 0], 207: d => [141, Math.min(7, (d & 3) * 2 + 1)], 208: () => [3, 1], 209: () => [49, 0], 210: d => [137, d], 211: d => [137, d], 212: () => [79, 0],
    165: () => [95, 5], 166: () => [20, 0], 167: same(96), 168: d => [35, d === 2 ? 13 : 9], 169: () => [89, 0], 178: d => [151, d], 179: () => [159, 1], 180: stairs(128), 181: () => [43, 1], 182: d => [44, 1 | (d & 8)],
  };
  for (let c = 0; c < 16; c++) OLDER[235 + c] = () => [159, c];
  for (let i = 0; i < 5; i++) { OLDER[183 + i] = same(107); OLDER[188 + i] = () => [85, 0]; OLDER[193 + i] = same(64); }
  // The kinds of slab Java gave these numbers only one of, as the nearest of the old stone slabs: the PS4 has 8 of red sandstone's number and 7 of purpur's.
  const SLAB = { 182: [-1, -1, 0, 0, 7, 7, 4, 4], 205: [-1, 5, 7, 0, 1, 1, 1, 1] };
  function slab(id, d) {
    const double = id === 181 || id === 204, k = SLAB[double ? id + 1 : id]?.[d & 7];
    return k === undefined ? null : k < 0 ? [id, d & 8] : [double ? 43 : 44, double ? k : k | (d & 8)];
  }
  // One step may lead to a block that is itself too new.
  function near(id, d, has) {
    let n = NEAR[id]?.(d, has) || OLDER[id]?.(d);
    while (n && !has(n[0]) && OLDER[n[0]]) n = OLDER[n[0]](n[1]);
    return n;
  }
  // gone: Map name -> blocks, for those that became stone, water or nothing.
  function chunkTag(raw, version = '1.12', lost = null, frames = [], gone = null) {
    const has = HAS[version], variant = VARIANT[version];
    const N = PSE.nbt, c = PSE.legacychunk.decode(raw), sections = [];
    // Java before 1.13 has no blocks that hold water too, so the block stays, or the water when there is none.
    const wet = c.blocks.map(w => (w >> 4) & WET ? 1 : 0), dry = c.blocks.map((w, i) => (wet[i] ? w & ~(WET << 4) : w));
    for (let Y = 0; Y < 16; Y++) {
      const blocks = new Uint8Array(4096), data = new Uint8Array(2048), sky = new Uint8Array(2048), light = new Uint8Array(2048);
      let any = false;
      for (let i = 0; i < 4096; i++) {
        let w = dry[Y * 4096 + i], id = w >> 4;
        if (!id && !wet[Y * 4096 + i]) continue;
        // Walls and small flowers got more kinds later.
        if ((id === 139 && (w & 15) > 1) || (id === 38 && (w & 15) > 8)) w = id << 4;
        let s = slab(id, w & 15);
        if (s) { id = s[0]; w = (id << 4) | s[1]; }
        if (!has(id)) {
          // The plain shulker box is Java's purple one.
          s = id === 260 && has(229) ? [229, w & 15] : PSE.items.standIn(id, w & 15, i & 15, Y * 16 + (i >> 8), (i >> 4) & 15) || near(id, w & 15, has);
          if (s) { id = s[0]; w = (id << 4) | s[1]; }
        }
        const first = dry[Y * 4096 + i] >> 4;
        if (gone && (!has(id) || (id !== first && (!id || id === WATER)))) { const n = PSE.blockInfo?.name(first) || 'Block ' + first; gone.set(n, (gone.get(n) || 0) + 1); }
        if (!id) { if (!wet[Y * 4096 + i]) continue; id = WATER; w = WATER << 4; }
        blocks[i] = has(id) ? id : 1; any = true;
        if (has(id)) data[i >> 1] |= (variant ? variant(id, w & 15) : w & 15) << (i & 1 ? 4 : 0);
      }
      if (!any) continue;
      for (let i = 0; i < 4096; i++) {
        sky[i >> 1] |= (c.sky[Y * 4096 + i] & 15) << (i & 1 ? 4 : 0);
        light[i >> 1] |= (c.light[Y * 4096 + i] & 15) << (i & 1 ? 4 : 0);
      }
      sections.push(N.C({ Y: N.B(Y), Blocks: { t: 7, v: blocks }, Data: { t: 7, v: data }, SkyLight: { t: 7, v: sky }, BlockLight: { t: 7, v: light } }));
    }
    const heights = Int32Array.from(c.heights), tiles = PSE.items.tiles(c).map(t => PSE.items.javaTile(t, version, dry, lost)).filter(Boolean);
    return { x: c.x, z: c.z, tag: N.C({ Level: N.C({
      xPos: N.I(c.x), zPos: N.I(c.z), LastUpdate: N.L(0), InhabitedTime: N.L(0), LightPopulated: N.B(1), TerrainPopulated: N.B(1), V: N.B(1),
      Biomes: { t: 7, v: Uint8Array.from(c.biomes) }, HeightMap: { t: 11, v: heights },
      Sections: N.List(10, sections), Entities: N.List(frames.length ? 10 : 0, frames), TileEntities: N.List(tiles.length ? 10 : 0, tiles),
    }) }) };
  }
  // A region file: a table of where each chunk is, when it changed, then the zlib chunks.
  async function region(chunks) {
    const head = new Uint8Array(8192), d = new DataView(head.buffer), parts = [];
    let sector = 2;
    for (const { x, z, tag } of chunks) {
      const z1 = await squash(PSE.nbt.write('', tag), 'deflate'), n = Math.ceil((z1.length + 5) / 4096);
      if (n > 255) continue;
      const b = new Uint8Array(n * 4096), v = new DataView(b.buffer);
      v.setUint32(0, z1.length + 1); b[4] = 2; b.set(z1, 5);
      const slot = (x & 31) + (z & 31) * 32;
      d.setUint32(slot * 4, (sector << 8) | n); d.setUint32(4096 + slot * 4, Math.floor(Date.now() / 1000));
      parts.push([sector, b]); sector += n;
    }
    const out = new Uint8Array(sector * 4096);
    out.set(head);
    for (const [s, b] of parts) out.set(b, s * 4096);
    return out;
  }
  // The world's folder is named after it, so it never lands in another world, or in the one it came from.
  const folderOf = name => [...name.replace(/§./g, '').replace(/[\u0000-\u001f<>:"/\\|?*]/g, '')].slice(0, 60).join('').replace(/^[ .]+|[ .]+$/g, '').replace(/^(con|prn|aux|nul|com\d|lpt\d)$/i, '$1 world') || 'World';
  // play: { mode, difficulty, time, day } to keep. flat: the layers new land around it is made of, or null for normal land.
  // chunks: { 0: [{ x, z, raw }], '-1': [...], 1: [...] }. Returns the zip's files: { name, bytes }.
  async function build({ chunks, spawn = [0, 64, 0], name = 'World', seed = '0', version = '1.12', lost = null, player = null, others = [], maps = [], frames = {}, mobs = {}, onStray = () => {}, pets = false, play = {}, flat = null, gone = null, onProgress = () => {} }) {
    const N = PSE.nbt, out = [], groups = new Map(), root = folderOf(name) + ' converted/';
    const { mode = 1, difficulty = 2, time = 0, day = 1000 } = play;
    for (const dim of [0, -1, 1]) for (const c of chunks[dim] || []) {
      const key = `${dim}:${c.x >> 5}:${c.z >> 5}`;
      if (!groups.has(key)) groups.set(key, { dim, rx: c.x >> 5, rz: c.z >> 5, list: [] });
      groups.get(key).list.push(c);
    }
    let n = 0;
    const hung = Object.fromEntries([0, -1, 1].map(d => [d, PSE.wallmaps?.byChunk(frames[d])]));
    const stood = Object.fromEntries([0, -1, 1].map(d => [d, PSE.mobs?.byChunk(mobs[d])]));
    const mobsIn = (dim, c) => (stood[dim]?.get(c.x + ':' + c.z) || []).map(m => PSE.mobs.toJava(m, dim, version, lost, onStray, pets)).filter(Boolean);
    const framesIn = (dim, c) => (hung[dim]?.get(c.x + ':' + c.z) || []).map(f => PSE.wallmaps.toJavaFrame(f, dim, version, lost));
    for (const g of groups.values()) {
      onProgress(n++, groups.size);
      await new Promise(r => setTimeout(r));
      out.push({ name: `${root}${folder(g.dim)}region/r.${g.rx}.${g.rz}.mca`, bytes: await region(g.list.map(c => chunkTag(c.raw, version, lost, [...framesIn(g.dim, c), ...mobsIn(g.dim, c)], gone))) });
    }
    const now = Date.now();
    // The one who plays is in the world's own mode.
    if (player?.v.playerGameType) player.v.playerGameType = N.I(mode);
    const level = N.C({ Data: N.C({
      version: N.I(19133), initialized: N.B(1), LevelName: N.Str(name), generatorName: N.Str(flat ? 'flat' : 'default'), generatorVersion: N.I(flat ? 0 : 1), generatorOptions: N.Str(flat?.layers ? PSE.flatworld.toJava(flat) : ''),
      RandomSeed: N.L(N.seed(seed)), MapFeatures: N.B(1), LastPlayed: N.L(now), SizeOnDisk: N.L(0), allowCommands: N.B(1), hardcore: N.B(0), GameType: N.I(mode), Difficulty: N.B(difficulty),
      Time: N.L(BigInt(time)), DayTime: N.L(BigInt(day)), SpawnX: N.I(spawn[0]), SpawnY: N.I(spawn[1]), SpawnZ: N.I(spawn[2]),
      ...(player ? { Player: player } : {}),
      raining: N.B(0), rainTime: N.I(100000), thundering: N.B(0), thunderTime: N.I(100000),
      // Versions before 1.9 do not write a data version.
      ...(STAMP[version] ? { DataVersion: N.I(STAMP[version][0]), Version: N.C({ Id: N.I(STAMP[version][0]), Name: N.Str(STAMP[version][1]), Snapshot: N.B(0) }) } : {}),
    }) });
    if (maps.length) for (const f of PSE.wallmaps.javaFiles(maps, version)) out.push({ name: root + f.name, bytes: f.squash ? await squash(f.bytes, 'gzip') : f.bytes });
    // Everyone else keeps the file under their own id.
    for (const o of others) out.push({ name: `${root}playerdata/${o.id}.dat`, bytes: await squash(N.write('', o.tag), 'gzip') });
    out.push({ name: root + 'level.dat', bytes: await squash(N.write('', level), 'gzip') });
    return out;
  }
  PSE.javawrite = { near, slab, build, chunkTag, HAS, VARIANT, STAMP };
})();
