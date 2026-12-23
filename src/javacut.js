// Cuts a box out of a Java Edition world and writes it as a .schem (Sponge version 2), which WorldEdit and Litematica open.
// The blocks keep their own names and states. Only the preview, from area(), is turned into PS4 blocks.
(() => {
  const PSE = (globalThis.PSE ||= {});
  const MAX = 16e6, FLAT = 1631;
  const cancel = () => Object.assign(new Error('Cancelled'), { cancelled: true });
  const idle = () => new Promise(r => setTimeout(r));
  const gzip = async bytes => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
  const bare = s => String(s).replace(/^minecraft:/, '');

  // The files of a dimension that hold any of the chunks from [x0, z0] to [x1, z1].
  const touching = (world, dim, x0, z0, x1, z1) => world.list(dim).filter(e => {
    const x = e.kind === 'region' ? e.rx * 32 : e.cx, z = e.kind === 'region' ? e.rz * 32 : e.cz, n = e.kind === 'region' ? 31 : 0;
    return x + n >= x0 && x <= x1 && z + n >= z0 && z <= z1;
  });

  // ---- Names ----
  // What was renamed, and the data version that first had the new name.
  const SIGNS = 1952, WALLS = 2566, CAVES = 2724, SHORT = 3698, CHAIN = 4554;
  // One block of a chunk saved at version "from", by the name version "to" has for it.
  function renamed(name, p, from, to) {
    const past = v => from < v && to >= v;
    if (past(SIGNS)) name = { sign: 'oak_sign', wall_sign: 'oak_wall_sign', stone_slab: 'smooth_stone_slab' }[name] || name;
    if (past(WALLS) && /_wall$/.test(name)) { p = { ...p }; for (const k of ['north', 'south', 'east', 'west']) if (p[k]) p[k] = p[k] === 'true' ? 'low' : p[k] === 'false' ? 'none' : p[k]; }
    if (past(CAVES)) {
      if (name === 'grass_path') name = 'dirt_path';
      if (name === 'cauldron') { if (+p.level > 0) name = 'water_cauldron'; else p = {}; }
    }
    if (past(SHORT) && name === 'grass') name = 'short_grass';
    if (past(CHAIN) && name === 'chain') name = 'iron_chain';
    return [name, p];
  }
  // A block as a palette spells it: minecraft:oak_stairs[facing=east,half=top].
  function spell(name, p = {}) {
    const keys = Object.keys(p).sort();
    return (name.includes(':') ? name : 'minecraft:' + name) + (keys.length ? `[${keys.map(k => `${k}=${p[k]}`).join(',')}]` : '');
  }

  // ---- Block entities ----
  const TWO_SIDES = 3463, COMPONENTS = 3837, TEXT = 4325;
  // The block entity list of a chunk, with every number still knowing its kind.
  const typedTiles = bytes => { const t = PSE.nbt.read(bytes).tag.v, l = t.Level?.v || t; return (t.block_entities || l.TileEntities || l.tile_entities)?.v || []; };
  // Signs from before 1.20 say what is on them in another way, and text stopped being JSON in 1.21.5.
  function sign(v, from, to) {
    if (to < TWO_SIDES || (from >= TWO_SIDES && (from >= TEXT || to < TEXT))) return v;
    const N = PSE.nbt, plain = PSE.javachunk.plainText, out = { ...v }, say = s => N.Str(to >= TEXT ? plain(s) : JSON.stringify({ text: plain(s) }));
    if (from >= TWO_SIDES) {
      for (const k of ['front_text', 'back_text']) if (v[k]?.v.messages) out[k] = N.C({ ...v[k].v, messages: N.List(8, v[k].v.messages.v.map(m => say(m.v))) });
      return out;
    }
    out.front_text = N.C({ messages: N.List(8, [1, 2, 3, 4].map(i => say(v['Text' + i]?.v ?? ''))), color: v.Color || N.Str('black'), has_glowing_text: v.GlowingText || N.B(0) });
    for (const k of ['Text1', 'Text2', 'Text3', 'Text4', 'Color', 'GlowingText']) delete out[k];
    return out;
  }

  // ---- Cutting ----
  // a, b: the lowest and highest block of the box, in the world's own coordinates.
  // Returns { w, h, l, palette: [name], cells: a palette number for each block, along x, then z, then y, tiles, version, count, dropped }.
  // dropped: chests from an older version whose items could not come along.
  async function cut(world, { dim = 0, a, b, onProgress = () => {}, cancelled = () => false }) {
    const [w, h, l] = b.map((n, i) => n - a[i] + 1), total = w * h * l;
    if (!(w > 0 && h > 0 && l > 0)) throw new Error('That box is empty.');
    if (total > MAX || Math.max(w, h, l) > 65535) throw new Error('That box is too big. Make it smaller.');
    const x0 = a[0] >> 4, x1 = b[0] >> 4, z0 = a[2] >> 4, z1 = b[2] >> 4, { reader, bitsFor } = PSE.javachunk;
    const cells = new Uint16Array(total), at = (x, y, z) => ((y - a[1]) * l + z - a[2]) * w + x - a[0];
    const inside = (x, y, z) => x >= a[0] && x <= b[0] && y >= a[1] && y <= b[1] && z >= a[2] && z <= b[2];
    // Each kind of block of each version is a number until the newest version is known, which decides the names.
    const kinds = [{ name: 'air', p: {}, from: Infinity }], numbers = new Map(), found = [];
    const number = (name, p, from) => {
      if (/^(air|cave_air|void_air)$/.test(name)) return 0;
      const key = from + ' ' + spell(name, p);
      let n = numbers.get(key);
      if (n === undefined) {
        if (kinds.length > 65535) throw new Error('That box has too many kinds of block. Make it smaller.');
        numbers.set(key, n = kinds.push({ name, p, from }) - 1);
      }
      return n;
    };
    // Chunks from 1.12 and before have numbers for blocks. They are kept here, one up, and named once all of them are in.
    let old = null, newest = 0;
    const oldTiles = new Map();
    // One 16 high part of a chunk: each(put) is given what to do with a block's place in the part.
    const eachCell = (cx, cz, y0, high, fn) => {
      const fx = Math.max(a[0], cx * 16), tx = Math.min(b[0], cx * 16 + 15), fz = Math.max(a[2], cz * 16), tz = Math.min(b[2], cz * 16 + 15), fy = Math.max(a[1], y0), ty = Math.min(b[1], y0 + high - 1);
      for (let y = fy; y <= ty; y++) for (let z = fz; z <= tz; z++) for (let x = fx, o = at(fx, y, z); x <= tx; x++, o++) fn(o, x & 15, y - y0, z & 15);
    };
    const files = touching(world, dim, x0, z0, x1, z1);
    let done = 0;
    for (const e of files) {
      if (cancelled()) throw cancel();
      onProgress(done++, files.length);
      await idle();
      for (const { x: cx, z: cz, tag, bytes } of await world.chunks(e, (x, z) => x >= x0 && x <= x1 && z >= z0 && z <= z1)) {
        const level = tag.Level || tag, sections = tag.sections || level.Sections;
        const numeric = sections ? sections.some(s => s.Blocks) : !!level.Blocks, from = numeric ? FLAT : tag.DataVersion || world.dataVersion || FLAT;
        if ((!sections && !level.Blocks) || PSE.javachunk.unfinished(tag)) continue;
        newest = Math.max(newest, from);
        if (numeric) old ||= new Uint16Array(total);
        if (!sections) eachCell(cx, cz, 0, 128, (o, x, y, z) => {
          const k = (x * 16 + z) * 128 + y, id = level.Blocks[k] & 255;
          if (id) old[o] = (id << 4 | (level.Data ? level.Data[k >> 1] >> (k & 1 ? 4 : 0) & 15 : 0)) + 1;
        });
        for (const s of sections || []) {
          if (s.Y * 16 > b[1] || s.Y * 16 + 15 < a[1]) continue;
          if (s.Blocks) {
            eachCell(cx, cz, s.Y * 16, 16, (o, x, y, z) => {
              const i = y * 256 + z * 16 + x, id = s.Blocks[i] & 255 | (s.Add ? (s.Add[i >> 1] >> (i & 1 ? 4 : 0) & 15) << 8 : 0);
              if (id) old[o] = (id << 4 | (s.Data ? s.Data[i >> 1] >> (i & 1 ? 4 : 0) & 15 : 0)) + 1;
            });
            continue;
          }
          const list = s.block_states?.palette || s.Palette;
          if (!list) continue;
          // Since 26.1 a block is { id, properties }, or only its name.
          const pal = list.map(e => (typeof e === 'string' ? number(bare(e), {}, from) : number(bare(e.id ?? e.Name), e.properties || e.Properties || {}, from)));
          const data = s.block_states ? s.block_states.data : s.BlockStates, get = data && pal.length > 1 ? reader(data, bitsFor(pal.length, 4), 4096) : () => 0;
          eachCell(cx, cz, s.Y * 16, 16, (o, x, y, z) => { cells[o] = pal[get(y * 256 + z * 16 + x)] ?? 0; });
        }
        const near = (tag.block_entities || level.TileEntities || level.tile_entities || []).filter(t => inside(t.x, t.y, t.z));
        if (!near.length) continue;
        if (numeric) for (const t of near) oldTiles.set(at(t.x, t.y, t.z), t);
        for (const { v } of typedTiles(bytes)) if (v.x && v.y && v.z && inside(v.x.v, v.y.v, v.z.v)) found.push({ v, from, numeric });
      }
    }
    if (!newest) throw new Error('There are no blocks in that box.');
    if (old) {
      const state = PSE.flatten.states(old, [w, h, l], oldTiles);
      // Most blocks share one array for their kind, so its name is spelled once.
      const seen = new Map();
      for (let o = 0; o < total; o++) if (old[o]) {
        const k = state(o);
        let n = seen.get(k);
        if (n === undefined) { n = number(...k, FLAT); if (k === PSE.flatten.state(old[o] - 1 >> 4, old[o] - 1 & 15)) seen.set(k, n); }
        cells[o] = n;
      }
    }
    // Two versions can have had their own name for what is one block now.
    const used = new Uint8Array(kinds.length);
    for (let o = 0; o < total; o++) used[cells[o]] = 1;
    const palette = ['minecraft:air'], place = new Map([[palette[0], 0]]), map = kinds.map(({ name, p, from }, i) => {
      if (!i || !used[i]) return 0;
      const key = spell(...renamed(name, p, from, newest));
      if (!place.has(key)) place.set(key, palette.push(key) - 1);
      return place.get(key);
    });
    let count = 0, dropped = 0;
    for (let o = 0; o < total; o++) if (cells[o]) { cells[o] = map[cells[o]]; count++; }
    const N = PSE.nbt, tiles = [];
    for (let { v, from, numeric } of found) {
      if (numeric) { v = PSE.flatten.tile(v); if (!v) continue; }
      const { x, y, z, id, keepPacked, ...more } = v;
      if (!id) continue;
      let rest = /(^|:)(hanging_)?sign$/.test(id.v) ? sign(more, from, newest) : more;
      // Items are written in another way since 1.20.5.
      if (from < COMPONENTS && newest >= COMPONENTS) for (const k of ['Items', 'RecordItem', 'Book', 'item']) if (rest[k]) {
        if (k !== 'Items' || rest[k].v.length) dropped++;
        rest = { ...rest }; delete rest[k];
      }
      tiles.push(N.C({ ...rest, Id: N.Str(id.v.includes(':') ? id.v : 'minecraft:' + id.v), Pos: { t: 11, v: [x.v - a[0], y.v - a[1], z.v - a[2]] } }));
    }
    onProgress(files.length, files.length);
    return { w, h, l, palette, cells, tiles, version: newest, count, dropped };
  }

  // ---- The preview ----
  // The land around a place as a world the map and the 3D view can draw, in PS4 blocks. x, z: the middle, size: how many blocks across,
  // base: the height that is shown as 0, a multiple of 16. The view shows 256 blocks up from there.
  // It lies near 0, 0 of its own: a place in the world is the place in the view plus offset.
  // Returns { world, offset, chunks, low, high }, low and high being the lowest and highest height with blocks, to 16 blocks.
  async function area(world, { dim = 0, x, z, size = 512, base = 0, onProgress = () => {}, cancelled = () => false }) {
    const N = PSE.nbt, C = PSE.javachunk, L = PSE.legacychunk, R = PSE.javaconvert;
    const offset = [Math.round(x / 256) * 256, base, Math.round(z / 256) * 256], [ox, oz] = [offset[0] >> 4, offset[2] >> 4], up = base >> 4;
    const x0 = (x - size / 2) >> 4, z0 = (z - size / 2) >> 4, x1 = x0 + (size >> 4) - 1, z1 = z0 + (size >> 4) - 1;
    const files = touching(world, dim, x0, z0, x1, z1), out = [];
    let done = 0, low = Infinity, high = -Infinity;
    for (const e of files) {
      let turn = performance.now();
      onProgress(done++, files.length);
      await idle();
      for (const { x: cx, z: cz, tag } of await world.chunks(e, (x, z) => x >= x0 && x <= x1 && z >= z0 && z <= z1)) {
        if (cancelled()) throw cancel();
        if (performance.now() - turn > 40) { await idle(); turn = performance.now(); }
        const level = tag.Level || tag, sections = tag.sections || level.Sections, tiles = tag.block_entities || level.TileEntities || level.tile_entities || [];
        for (const s of sections || []) {
          const pal = s.block_states?.palette || s.Palette;
          if (pal ? pal.length === 1 && /(^|:)air$/.test(pal[0].id ?? pal[0].Name ?? pal[0]) : !s.Blocks) continue;
          low = Math.min(low, s.Y * 16); high = Math.max(high, s.Y * 16 + 15);
        }
        if (!sections && level.Blocks) { low = Math.min(low, 0); high = Math.max(high, 127); }
        // The heights are moved before the chunk is read, since only 0 to 255 of it is.
        const moved = sections ? sections.filter(s => s.Y >= up).map(s => ({ ...s, Y: s.Y - up })) : null, at = tiles.map(t => ({ ...t, y: t.y - base }));
        const lifted = !sections ? tag : tag.Level ? { ...tag, Level: { ...level, Sections: moved, TileEntities: at } } : { ...tag, sections: moved, block_entities: at };
        let c;
        try { c = C.decode(lifted, { dim }); } catch { continue; }
        if (!c || !c.any) continue;
        for (const t of c.tiles) { t.v.x = N.I(t.v.x.v - offset[0]); t.v.z = N.I(t.v.z.v - offset[2]); }
        const lit = L.light(c.blocks, c.liquid);
        const raw = L.encode({ x: cx - ox, z: cz - oz, blocks: c.blocks, liquid: c.liquid, sky: lit.sky, light: lit.light, heights: L.heights(c.blocks), biomes: c.biomes, tiles: c.tiles, time: 0n });
        out.push({ x: cx - ox, z: cz - oz, time: 0, bytes: await R.stored(raw) });
      }
    }
    onProgress(files.length, files.length);
    return { world: await PSE.terrain.open(R.regionFiles(dim, out)), offset, chunks: out.length, low, high };
  }

  // ---- Writing ----
  function write(c) {
    const N = PSE.nbt, wide = c.palette.length > 128, one = c.cells;
    let data;
    if (!wide) data = Uint8Array.from(one);
    else {
      let n = 0;
      for (const v of one) n += v < 128 ? 1 : v < 16384 ? 2 : 3;
      data = new Uint8Array(n); n = 0;
      for (let v of one) { while (v > 127) { data[n++] = v & 127 | 128; v >>>= 7; } data[n++] = v; }
    }
    const short = n => N.S(n > 32767 ? n - 65536 : n);
    return gzip(N.write('Schematic', N.C({
      Version: N.I(2), DataVersion: N.I(c.version), Width: short(c.w), Height: short(c.h), Length: short(c.l), Offset: { t: 11, v: [0, 0, 0] },
      PaletteMax: N.I(c.palette.length), Palette: N.C(Object.fromEntries(c.palette.map((k, i) => [k, N.I(i)]))), BlockData: { t: 7, v: data }, BlockEntities: N.List(10, c.tiles),
    })));
  }
  PSE.javacut = { cut, area, write, renamed, spell, touching, MAX };
})();
