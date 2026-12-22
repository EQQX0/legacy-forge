// Writes a world as a Java Edition world (Anvil): level.dat and region/*.mca, ready to zip. Versions 1.12 (loads in newer ones too), 1.11, 1.10, 1.9, 1.8 and 1.7.
// Blocks the chosen version does not have become stone, apart from ones that hold something. Mobs are left out.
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
  function chunkTag(raw, version = '1.12', lost = null, frames = []) {
    const has = HAS[version], variant = VARIANT[version];
    const N = PSE.nbt, c = PSE.legacychunk.decode(raw), sections = [];
    for (let Y = 0; Y < 16; Y++) {
      const blocks = new Uint8Array(4096), data = new Uint8Array(2048), sky = new Uint8Array(2048), light = new Uint8Array(2048);
      let any = false;
      for (let i = 0; i < 4096; i++) {
        let w = c.blocks[Y * 4096 + i], id = w >> 4;
        if (!id) continue;
        if (!has(id)) {
          // The plain shulker box is Java's purple one.
          const s = id === 260 && has(229) ? [229, w & 15] : PSE.items.standIn(id, w & 15, i & 15, Y * 16 + (i >> 8), (i >> 4) & 15);
          if (s) { id = s[0]; w = (id << 4) | s[1]; }
        }
        // Blocks this version of Java has no number for become stone.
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
    const heights = Int32Array.from(c.heights), tiles = PSE.items.tiles(c).map(t => PSE.items.javaTile(t, version, c.blocks, lost)).filter(Boolean);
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
  // chunks: { 0: [{ x, z, raw }], '-1': [...], 1: [...] }. Returns the zip's files: { name, bytes }.
  async function build({ chunks, spawn = [0, 64, 0], name = 'World', seed = '0', version = '1.12', lost = null, player = null, others = [], maps = [], frames = {}, mobs = {}, onStray = () => {}, pets = false, onProgress = () => {} }) {
    const N = PSE.nbt, out = [], groups = new Map();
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
      out.push({ name: `World/${folder(g.dim)}region/r.${g.rx}.${g.rz}.mca`, bytes: await region(g.list.map(c => chunkTag(c.raw, version, lost, [...framesIn(g.dim, c), ...mobsIn(g.dim, c)]))) });
    }
    const now = Date.now();
    const level = N.C({ Data: N.C({
      version: N.I(19133), initialized: N.B(1), LevelName: N.Str(name), generatorName: N.Str('default'), generatorVersion: N.I(1), generatorOptions: N.Str(''),
      RandomSeed: N.L(N.seed(seed)), MapFeatures: N.B(1), LastPlayed: N.L(now), SizeOnDisk: N.L(0), allowCommands: N.B(1), hardcore: N.B(0), GameType: N.I(1), Difficulty: N.B(2),
      Time: N.L(0), DayTime: N.L(1000), SpawnX: N.I(spawn[0]), SpawnY: N.I(spawn[1]), SpawnZ: N.I(spawn[2]),
      ...(player ? { Player: player } : {}),
      raining: N.B(0), rainTime: N.I(100000), thundering: N.B(0), thunderTime: N.I(100000),
      // Versions before 1.9 do not write a data version.
      ...(STAMP[version] ? { DataVersion: N.I(STAMP[version][0]), Version: N.C({ Id: N.I(STAMP[version][0]), Name: N.Str(STAMP[version][1]), Snapshot: N.B(0) }) } : {}),
    }) });
    if (maps.length) for (const f of PSE.wallmaps.javaFiles(maps, version)) out.push({ name: 'World/' + f.name, bytes: f.squash ? await squash(f.bytes, 'gzip') : f.bytes });
    // Everyone else keeps the file under their own id.
    for (const o of others) out.push({ name: `World/playerdata/${o.id}.dat`, bytes: await squash(N.write('', o.tag), 'gzip') });
    out.push({ name: 'World/level.dat', bytes: await squash(N.write('', level), 'gzip') });
    return out;
  }
  PSE.javawrite = { build, chunkTag, HAS, VARIANT, STAMP };
})();
