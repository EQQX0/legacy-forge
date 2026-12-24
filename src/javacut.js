// Cuts a box out of a Java Edition world as a building in PS4 blocks, the kind a .schematic holds, and shows a part of such a world.
(() => {
  const PSE = (globalThis.PSE ||= {});
  const cancel = () => Object.assign(new Error('Cancelled'), { cancelled: true });
  const idle = () => new Promise(r => setTimeout(r));

  // The files of a dimension that hold any of the chunks from [x0, z0] to [x1, z1].
  const touching = (world, dim, x0, z0, x1, z1) => world.list(dim).filter(e => {
    const x = e.kind === 'region' ? e.rx * 32 : e.cx, z = e.kind === 'region' ? e.rz * 32 : e.cz, n = e.kind === 'region' ? 31 : 0;
    return x + n >= x0 && x <= x1 && z + n >= z0 && z <= z1;
  });

  // A generator's own spot goes along with its spawner.
  const dropped = (d, by) => (d?.Pos?.length === 3 ? { ...d, Pos: [...d.Pos].map((n, i) => (i === 1 ? n - by : n)) } : d);
  const lower = (t, by) => ({ ...t, y: t.y - by, ...(t.SpawnData && { SpawnData: t.SpawnData.entity ? { ...t.SpawnData, entity: dropped(t.SpawnData.entity, by) } : dropped(t.SpawnData, by) }) });
  // A chunk with its heights moved down by base, since only 0 to 255 of one is read.
  function lift(tag, base) {
    const level = tag.Level || tag, sections = tag.sections || level.Sections, up = base >> 4;
    if (!sections) return tag;
    const moved = sections.filter(s => s.Y >= up).map(s => ({ ...s, Y: s.Y - up })), at = (tag.block_entities || level.TileEntities || level.tile_entities || []).map(t => lower(t, base));
    return tag.Level ? { ...tag, Level: { ...level, Sections: moved, TileEntities: at } } : { ...tag, sections: moved, block_entities: at };
  }

  // ---- Cutting ----
  // a, b: the lowest and highest block of the box, in the world's own coordinates.
  // Returns a building as PSE.schematic has them, { w, h, l, blocks, data, tiles }, with count, how many blocks, and unknown, the names of
  // blocks the PS4 has nothing for, which are stone in it.
  async function cut(world, { dim = 0, a, b, onProgress = () => {}, cancelled = () => false }) {
    const [w, h, l] = b.map((n, i) => n - a[i] + 1), total = w * h * l, N = PSE.nbt, C = PSE.javachunk, B = PSE.javablocks;
    if (!(w > 0 && h > 0 && l > 0)) throw new Error('That box is empty.');
    if (total > PSE.schematic.MAX || Math.max(w, h, l) > 32767) throw new Error('That box is too big. Make it smaller.');
    const x0 = a[0] >> 4, x1 = b[0] >> 4, z0 = a[2] >> 4, z1 = b[2] >> 4, blocks = new Uint16Array(total), data = new Uint8Array(total), tiles = [], unknown = new Set();
    // A placed building has no water around its blocks, so a plant that only grows in water is left as the water.
    const swims = new Set(['seagrass', 'tall_seagrass', 'kelp', 'kelp_plant'].map(n => B.lookup(n, {})?.[0]).filter(Boolean));
    const files = touching(world, dim, x0, z0, x1, z1);
    let done = 0, count = 0, land = false;
    for (const e of files) {
      let turn = performance.now();
      onProgress(done++, files.length);
      await idle();
      for (const { x: cx, z: cz, tag } of await world.chunks(e, (x, z) => x >= x0 && x <= x1 && z >= z0 && z <= z1)) {
        if (cancelled()) throw cancel();
        if (performance.now() - turn > 40) { await idle(); turn = performance.now(); }
        if (C.unfinished(tag)) continue;
        const fx = Math.max(a[0], cx * 16), tx = Math.min(b[0], cx * 16 + 15), fz = Math.max(a[2], cz * 16), tz = Math.min(b[2], cz * 16 + 15);
        for (let base = a[1] >> 4 << 4; base <= b[1]; base += 256) {
          if (!(tag.sections || tag.Level?.Sections) && base) continue;
          const c = C.decode(lift(tag, base), { dim });
          if (!c) continue;
          land = true;
          const fy = Math.max(a[1], base), ty = Math.min(b[1], base + 255);
          for (let y = fy; y <= ty; y++) for (let z = fz; z <= tz; z++) for (let x = fx, o = ((y - a[1]) * l + z - a[2]) * w + x - a[0]; x <= tx; x++, o++) {
            const v = c.blocks[(y - base) * 256 + (z & 15) * 16 + (x & 15)], id = v >> 4 & 0x7ff;
            if (!id) continue;
            count++;
            if (swims.has(id)) blocks[o] = 9; else { blocks[o] = id; data[o] = v & 15; }
          }
          for (const t of c.tiles) {
            const p = [t.v.x.v, t.v.y.v + base, t.v.z.v];
            if (!p.every((n, i) => n >= a[i] && n <= b[i])) continue;
            const own = structuredClone(t);
            N.spotMoved(own.v, [-a[0], base - a[1], -a[2]]);
            tiles.push(N.C({ ...own.v, x: N.I(p[0] - a[0]), y: N.I(p[1] - a[1]), z: N.I(p[2] - a[2]) }));
          }
        }
        strangers(tag, cx, cz, a, b, unknown);
      }
    }
    if (!land) throw new Error('There are no blocks in that box.');
    onProgress(files.length, files.length);
    return { w, h, l, blocks, data, tiles, count, unknown: [...unknown].sort() };
  }
  // Adds the names of the blocks of a chunk inside the box that the PS4 has nothing for.
  function strangers(tag, cx, cz, a, b, out) {
    for (const s of tag.sections || tag.Level?.Sections || []) {
      const list = s.block_states?.palette || s.Palette;
      if (!list || s.Y * 16 > b[1] || s.Y * 16 + 15 < a[1]) continue;
      const names = list.map(e => { const n = typeof e === 'string' ? e : e.id ?? e.Name; const r = PSE.javablocks.lookup(n, e.properties || e.Properties || {}); return r && !r[3] ? null : n.replace(/^.*:/, '').replace(/_/g, ' '); });
      if (!names.some(n => n && !out.has(n))) continue;
      const words = s.block_states ? s.block_states.data : s.BlockStates, get = words && names.length > 1 ? PSE.javachunk.reader(words, PSE.javachunk.bitsFor(names.length, 4), 4096) : () => 0;
      for (let i = 0; i < 4096; i++) {
        const n = names[get(i)], x = cx * 16 + (i & 15), y = s.Y * 16 + (i >> 8), z = cz * 16 + (i >> 4 & 15);
        if (n && x >= a[0] && x <= b[0] && y >= a[1] && y <= b[1] && z >= a[2] && z <= b[2]) out.add(n);
      }
    }
  }

  // ---- The preview ----
  // The land around a place as a world the map and the 3D view can draw, in PS4 blocks. x, z: the middle, size: how many blocks across,
  // base: the height that is shown as 0, a multiple of 16. The view shows 256 blocks up from there.
  // It lies near 0, 0 of its own: a place in the world is the place in the view plus offset.
  // Returns { world, offset, chunks, low, high }, low and high being the lowest and highest height with blocks, to 16 blocks.
  async function area(world, { dim = 0, x, z, size = 512, base = 0, onProgress = () => {}, cancelled = () => false }) {
    const N = PSE.nbt, C = PSE.javachunk, L = PSE.legacychunk, R = PSE.javaconvert;
    const offset = [Math.round(x / 256) * 256, base, Math.round(z / 256) * 256], [ox, oz] = [offset[0] >> 4, offset[2] >> 4];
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
        const level = tag.Level || tag, sections = tag.sections || level.Sections;
        for (const s of sections || []) {
          const pal = s.block_states?.palette || s.Palette;
          if (pal ? pal.length === 1 && /(^|:)air$/.test(pal[0].id ?? pal[0].Name ?? pal[0]) : !s.Blocks) continue;
          low = Math.min(low, s.Y * 16); high = Math.max(high, s.Y * 16 + 15);
        }
        if (!sections && level.Blocks) { low = Math.min(low, 0); high = Math.max(high, 127); }
        let c;
        try { c = C.decode(lift(tag, base), { dim }); } catch { continue; }
        if (!c || !c.any) continue;
        for (const t of c.tiles) { t.v.x = N.I(t.v.x.v - offset[0]); t.v.z = N.I(t.v.z.v - offset[2]); N.spotMoved(t.v, [-offset[0], 0, -offset[2]]); }
        const lit = L.light(c.blocks, c.liquid);
        const raw = L.encode({ x: cx - ox, z: cz - oz, blocks: c.blocks, liquid: c.liquid, sky: lit.sky, light: lit.light, heights: L.heights(c.blocks), biomes: c.biomes, tiles: c.tiles, time: 0n });
        out.push({ x: cx - ox, z: cz - oz, time: 0, bytes: await R.stored(raw) });
      }
    }
    onProgress(files.length, files.length);
    return { world: await PSE.terrain.open(R.regionFiles(dim, out)), offset, chunks: out.length, low, high };
  }
  PSE.javacut = { cut, area, touching };
})();
