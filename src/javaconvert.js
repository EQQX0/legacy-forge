// A whole Java world turned into the region files of a PS4 save.
(() => {
  const PSE = (globalThis.PSE ||= {});
  const deflate = async raw => new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
  const hex = v => (v & 255).toString(16).padStart(2, '0');
  const dimCode = { 0: '0000', '-1': '0001', 1: '0002' };
  const END_CHUNKS = 18;
  const idle = () => new Promise(r => setTimeout(r));

  // What a chunk takes in a region file: a header, then the deflated bytes.
  async function stored(raw) {
    const z = await deflate(raw), out = new Uint8Array(z.length + 8), d = new DataView(out.buffer);
    d.setUint32(0, (z.length | 0x40000000) >>> 0, true); d.setUint32(4, raw.length, true);
    out.set(z, 8);
    return out;
  }
  // Region files from chunks that are already deflated: { name, bytes } with the zeros packed away.
  function regionFiles(dim, chunks) {
    const by = new Map();
    for (const c of chunks) {
      const name = `GAMEDATA_${dimCode[dim]}${hex(c.x >> 4)}${hex(c.z >> 4)}`;
      if (!by.has(name)) by.set(name, []);
      by.get(name).push(c);
    }
    return [...by].map(([name, list]) => {
      const table = new Uint8Array(8192), d = new DataView(table.buffer), parts = [];
      let sector = 2;
      for (const c of list) {
        const e = (c.x & 15) + (c.z & 15) * 32, n = Math.ceil(c.bytes.length / 4096);
        if (n > 255) continue;
        d.setUint32(e * 4, ((sector << 8) | n) >>> 0, true);
        d.setUint32(4096 + e * 4, c.time >>> 0, true);
        parts.push([sector, c.bytes]); sector += n;
      }
      const bytes = new Uint8Array(sector * 4096);
      bytes.set(table);
      for (const [s, b] of parts) bytes.set(b, s * 4096);
      return { name, bytes: PSE.terrain.pack(bytes) };
    });
  }

  // Since 1.18 the ground of a new Superflat world is at -64, where a PS4 world has nothing. How far up such a world has to go to be whole.
  // One from before that keeps its ground at 0, so the land itself is asked.
  async function buried(world) {
    let low = 0, high = 0, up = 0;
    for (const e of world.flat ? world.list(0).slice(0, 4) : []) for (const { tag } of await world.chunks(e, (x, z) => !(x & 3) && !(z & 3))) {
      const names = s => (s.block_states?.palette || []).map(b => (b.Legacy ? (b.Legacy[0] === 7 ? 'bedrock' : 'stone') : String(b.Name ?? b.id ?? b).replace(/^minecraft:/, ''))), all = tag.sections || [];
      const deep = all.filter(s => s.Y < 0 && names(s).some(n => !/(^|_)air$/.test(n)));
      if (deep.length) { low++; up = Math.max(up, -(tag.yPos ?? Math.min(...deep.map(s => s.Y))) * 16); }
      if (all.some(s => s.Y === 0 && names(s).includes('bedrock'))) high++;
    }
    return low > high ? up : 0;
  }
  const lifted = (tag, up) => ({ ...tag, yPos: (tag.yPos ?? 0) + up / 16, sections: (tag.sections || []).map(s => ({ ...s, Y: s.Y + up / 16 })), block_entities: (tag.block_entities || []).map(t => ({ ...t, y: t.y + up, ...(t.SpawnData?.entity?.Pos?.length === 3 && { SpawnData: { ...t.SpawnData, entity: { ...t.SpawnData.entity, Pos: [...t.SpawnData.entity.Pos].map((n, i) => (i === 1 ? n + up : n)) } } }) })) });

  // world: from PSE.javaworld.open. opts: { size: chunks across the overworld, hellScale, onProgress(done, total, text), cancelled() }.
  // opts.stay keeps every block where it was and centres the limits on the spawn instead.
  // Returns { files, chunks, unknown: Map name -> blocks, spawn, shift, lift: how far up the overworld went, left: chunks outside the limits,
  // lost: Map of items the PS4 does not have, outside: { below, above: whether there was land under Y 0 or over Y 255, boxes: chests and the like there } }.
  async function convert(world, opts = {}) {
    const { size = 54, hellScale = 3, onProgress = () => {}, cancelled = () => false, keepRaw = false, stay = false } = opts;
    const N = PSE.nbt, L = PSE.legacychunk, C = PSE.javachunk;
    // Move the world so its spawn chunk is the middle of this one.
    const at = [world.spawn[0] >> 4, world.spawn[2] >> 4], shift = stay ? [0, 0] : [-at[0], -at[1]];
    // One block in the Nether is eight in the overworld in Java and Bedrock, whatever it is in the world this becomes.
    const box = (n, mid) => ({ n, by: mid.map(c => (stay || !c ? 0 : -c)), lo: mid.map(c => (stay ? c : 0) - Math.floor(n / 2)) });
    const limits = {
      0: box(size, at),
      '-1': box(Math.floor(size / hellScale), at.map(c => c >> 3)),
      1: { n: stay ? size : END_CHUNKS, by: [0, 0], lo: Array(2).fill(-(stay ? size : END_CHUNKS) / 2) },
    };
    const jobs = [], unknown = new Map(), lost = new Map(), outside = { below: false, above: false, boxes: 0 }, files = [], time = (Math.floor(Date.now() / 1000)) >>> 0;
    for (const dim of [0, -1, 1]) for (const e of world.list(dim)) jobs.push([dim, e]);
    const lift = await buried(world);
    let done = 0, total = 0;
    const inBox = (dim, cx, cz) => { const l = limits[dim]; return cx >= l.lo[0] && cx < l.lo[0] + l.n && cz >= l.lo[1] && cz < l.lo[1] + l.n; };
    // Skip regions that are wholly outside the box before reading them.
    const near = ([dim, e]) => {
      const l = limits[dim], [bx, bz] = l.by;
      const cx0 = (e.kind === 'region' ? e.rx * 32 : e.cx) + bx, cz0 = (e.kind === 'region' ? e.rz * 32 : e.cz) + bz, span = e.kind === 'region' ? 32 : 1;
      return cx0 + span > l.lo[0] && cx0 < l.lo[0] + l.n && cz0 + span > l.lo[1] && cz0 < l.lo[1] + l.n;
    };
    const wanted = jobs.filter(near), frames = { 0: [], '-1': [], 1: [] }, mobs = { 0: [], '-1': [], 1: [] }, strays = new Map();
    // Frames and mobs move with the world, like everything else in it.
    const hang = (dim, tag) => C.losing(lost, () => {
      const [bx, bz] = limits[dim].by, l = tag.Level || tag, by = dim === 0 ? lift : 0;
      for (const f of tag.frames || PSE.wallmaps.javaFrames(l.Entities || l.entities, tag.DataVersion ?? world.dataVersion)) frames[dim].push({ ...f, x: f.x + bx * 16, y: f.y + by, z: f.z + bz * 16 });
      if (PSE.mobs) for (const m of tag.mobs ? PSE.mobs.fromBedrock(tag.mobs, strays) : PSE.mobs.fromJava(l.Entities || l.entities, tag.DataVersion ?? world.dataVersion, strays)) mobs[dim].push(PSE.mobs.shifted(m, [bx * 16, by, bz * 16]));
    });
    total = wanted.length;
    let left = jobs.length - wanted.length;
    const out = { 0: [], '-1': [], 1: [] };
    let count = 0;
    for (const [dim, e] of wanted) {
      if (cancelled()) throw Object.assign(new Error('Cancelled'), { cancelled: true });
      onProgress(done++, total, `${count} chunks`);
      await idle();
      const l = limits[dim], [bx, bz] = l.by;
      for (const { x, z, tag: own } of await world.chunks(e)) {
        const tag = lift && dim === 0 && !own.Level ? lifted(own, lift) : own;
        const cx = x + bx, cz = z + bz;
        if (!inBox(dim, cx, cz)) { if (!C.unfinished(own)) left++; continue; }
        let c;
        try { c = C.losing(lost, () => C.decode(tag, { dim, minY: tag.yPos !== undefined ? tag.yPos * 16 : (tag.Level?.Sections || tag.sections || []).reduce((m, s) => Math.min(m, s.Y * 16), 0) })); } catch { world.damaged?.add(`${dim}:${x}:${z}`); continue; }
        if (!c) continue;
        outside.below ||= c.below; outside.above ||= c.above; outside.boxes += c.boxes;
        // A finished chunk of nothing but air is kept: where a chunk is missing, the game makes new land.
        if (!c.any && c.below) continue;
        for (const [n, blocks] of c.unknown) unknown.set(n, (unknown.get(n) || 0) + blocks);
        const lit = L.light(c.blocks, c.liquid);
        // Block entities carry world positions; the world has moved.
        for (const t of c.tiles) { t.v.x = N.I(t.v.x.v + bx * 16); t.v.z = N.I(t.v.z.v + bz * 16); N.spotMoved(t.v, [bx * 16, 0, bz * 16]);
          // Where a teleport block sends moved along too.
          const to = t.v.ExitPortal?.v;
          if (to) { to.X = N.I(to.X.v + bx * 16); to.Y = N.I(to.Y.v + (dim === 0 ? lift : 0)); to.Z = N.I(to.Z.v + bz * 16); }
        }
        const raw = L.encode({ x: cx, z: cz, blocks: c.blocks, liquid: c.liquid, sky: lit.sky, light: lit.light, heights: L.heights(c.blocks), biomes: c.biomes, tiles: c.tiles, time: BigInt(world.time || 0) });
        out[dim].push({ x: cx, z: cz, time, raw });
        hang(dim, own);
        count++;
      }
    }
    for (const dim of [0, -1, 1]) for (const e of world.entities?.(dim) || []) {
      if (!near([dim, e])) continue;
      if (cancelled()) throw Object.assign(new Error('Cancelled'), { cancelled: true });
      await idle();
      for (const { tag } of await world.chunks(e)) hang(dim, tag);
    }
    // Each chunk was lit by itself. The light over their borders comes now that all of them are there, a square of chunks at a time.
    for (const dim of [0, -1, 1]) {
      const by = new Map(out[dim].map(c => [c.x + ':' + c.z, Object.assign(c, { dim })])), all = new Map(out[dim].map(c => [c, c.raw])), parts = new Map();
      for (const c of out[dim]) { const key = (c.x >> 4) + ':' + (c.z >> 4); if (!parts.has(key)) parts.set(key, []); parts.get(key).push(c); }
      if (PSE.terrain?.relit) for (const part of parts.values()) {
        if (cancelled()) throw Object.assign(new Error('Cancelled'), { cancelled: true });
        await idle();
        for (const [c, raw] of PSE.terrain.relit(part.map(c => [c, c.raw]), (d, x, z) => by.get(x + ':' + z), all)) c.lit = raw;
      }
      for (const c of out[dim]) { c.raw = c.lit || c.raw; c.bytes = await stored(c.raw); delete c.lit; delete c.dim; if (!keepRaw) delete c.raw; }
    }
    for (const dim of [0, -1, 1]) files.push(...regionFiles(dim, out[dim]));
    onProgress(total, total, `${count} chunks`);
    const spawn = [world.spawn[0] + shift[0] * 16, Math.max(1, Math.min(255, world.spawn[1] + lift)), world.spawn[2] + shift[1] * 16];
    return { files, chunks: count, unknown, spawn, shift, lift, left, lost, outside, frames, mobs, strays, moved: dim => limits[dim].by.map(n => n * 16), raws: keepRaw ? out : null };
  }
  PSE.javaconvert = { convert, regionFiles, stored };
})();
