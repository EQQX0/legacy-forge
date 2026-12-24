// Map pictures and the item frames they hang in, taken from any world and put in any other.
// A map between versions is { id, scale, dim, x, z, locked, colors }, the colours being the numbers Java uses.
// A frame is { x, y, z, face, turn, item }: the block it is in, which way it looks (0 south, 1 west, 2 north, 3 east), its turn in eighths, and its item as the PS4 keeps it.
(() => {
  const PSE = (globalThis.PSE ||= {});
  const N = () => PSE.nbt, FAR = 20000000, SIZE = 128 * 128;
  const STEP = [[0, 1], [-1, 0], [0, -1], [1, 0]], FROM_3D = { 3: 0, 4: 1, 2: 2, 5: 3 };
  const ENTITIES = { 0: 'entities.dat', '-1': 'DIM-1entities.dat', 1: 'DIM1/entities.dat' };
  const isFrame = id => /^(minecraft:)?(glow_)?item_?frame$/i.test(id || '');
  const isMap = item => /^(minecraft:)?filled_map$/.test(item?.v.id?.v);
  const MAX_ID = 32767;
  // The colours after the first 36: sixteen of terracotta from Java 1.12, then what 1.16 and 1.17 added.
  const LATER = [0xd1b1a1, 0x9f5224, 0x95576c, 0x706c8a, 0xba8524, 0x677535, 0xa04d4e, 0x392923, 0x876b62, 0x575c5c, 0x7a4958, 0x4c3e5c, 0x4c3223, 0x4c522a, 0x8e3c2e, 0x25160f,
    0xbd3031, 0x943f61, 0x5c191d, 0x167e86, 0x3a8e8c, 0x562c3e, 0x14b485, 0x646464, 0xd8af93, 0x7fa796], SHADE = [180, 220, 255, 135];
  const OLD = 36 * 4, V12 = 52 * 4;
  let table = null;
  const colours = () => (table ||= [...Array(OLD).keys()].map(c => (c < 4 ? null : PSE.world.mapRgb(c))).concat(LATER.flatMap(n => SHADE.map(s => [16, 8, 0].map(k => Math.floor(((n >> k) & 255) * s / 255))))));
  function nearest(r, g, b, top = 256) {
    let best = 0, far = Infinity;
    colours().forEach((c, i) => { if (!c || i >= top) return; const d = 2 * (c[0] - r) ** 2 + 4 * (c[1] - g) ** 2 + 3 * (c[2] - b) ** 2; if (d < far) { far = d; best = i; } });
    return best;
  }
  // The picture in the colours a version has. top: one past the highest number it knows.
  function fitted(colors, top) {
    const near = new Map();
    return Uint8Array.from(colors, n => {
      const c = n & 255;
      if (c < 4) return 0;
      if (c < top) return c;
      if (!near.has(c)) near.set(c, colours()[c] ? nearest(...colours()[c], top) : 0);
      return near.get(c);
    });
  }
  const dimOf = d => (typeof d === 'string' ? (/nether/.test(d) ? -1 : /end$/.test(d) ? 1 : 0) : d === -1 || d === 255 ? -1 : d === 1 ? 1 : 0);

  // ---- Reading ----
  // d: a map's data as plain values.
  function map(id, d) {
    if (d.colors?.length !== SIZE || !(id >= 0 && id <= MAX_ID)) return null;
    const far = d.xCenter === FAR;
    return { id, scale: Math.max(0, Math.min(4, Number(d.scale) || 0)), dim: dimOf(d.dimension), x: (far ? d.LFxCenter : d.xCenter) || 0, z: (far ? d.LFzCenter : d.zCenter) || 0, locked: far || !!d.locked, colors: fitted(d.colors, 256) };
  }
  const consoleMaps = files => [...files].flatMap(([n, bytes]) => {
    const m = /^data\/map_(\d+)\.dat$/.exec(n);
    if (!m) return [];
    try { const t = N().read(bytes).tag, d = (t.v.data || t).v; return map(+m[1], Object.fromEntries(Object.entries(d).map(([k, x]) => [k, x.v]))) || []; } catch { return []; /* a damaged map is left out */ }
  });
  const javaMaps = list => list.map(({ id, tag }) => map(id, tag.data || tag)).filter(Boolean);
  // list: [{ id, tag }], the pictures being four bytes a pixel.
  function bedrockMaps(list) {
    const near = new Map();
    return list.map(({ id, tag: d }) => {
      if (d.colors?.length !== SIZE * 4) return null;
      const colors = new Uint8Array(SIZE);
      for (let i = 0; i < SIZE; i++) {
        const [r, g, b, a] = d.colors.subarray(i * 4, i * 4 + 4), key = r << 16 | g << 8 | b;
        if (a < 128) continue;
        if (!near.has(key)) near.set(key, nearest(r, g, b));
        colors[i] = near.get(key);
      }
      return map(id, { ...d, dimension: d.dimension === 1 ? -1 : d.dimension === 2 ? 1 : 0, locked: d.mapLocked, colors });
    }).filter(Boolean);
  }
  const bare = item => { if (!item) return null; const { Slot, ...v } = item.v; return N().C(v); };
  function consoleFrames(files) {
    const out = { 0: [], '-1': [], 1: [] };
    for (const [dim, name] of Object.entries(ENTITIES)) {
      if (!(files.get(name)?.length > 4)) continue;
      let list = [];
      try { list = PSE.entities.read(files.get(name)).chunks.flatMap(k => k.tag.v.Entities?.v || []); } catch { continue; /* a damaged file has no frames to give */ }
      for (const { v } of list) if (isFrame(v.id?.v) && v.TileX && v.Facing?.v >= 0 && v.Facing.v < 4)
        out[dim].push({ x: v.TileX.v, y: v.TileY.v, z: v.TileZ.v, face: v.Facing.v, turn: (v.ItemRotation?.v || 0) & 7, item: v.Item?.v.id ? bare(v.Item) : null });
    }
    return out;
  }
  // The frames among a Java chunk's entities, as plain values.
  function javaFrames(list, dataVersion) {
    return (list || []).filter(e => isFrame(e.id)).map(e => {
      const at = e.block_pos ? [...e.block_pos] : [e.TileX, e.TileY, e.TileZ], item = e.Item?.id !== undefined ? PSE.javachunk.item(e.Item) : null;
      let face = e.facing ?? e.Facing, turn = e.ItemRotation || 0;
      if (e.Direction !== undefined) {
        // Up to 1.7 the block named is the one behind the frame, and most items turn in quarters.
        face = e.Direction; at[0] += STEP[face & 3][0]; at[2] += STEP[face & 3][1];
        if (!isMap(item)) turn *= 2;
      } else if (dataVersion >= 1456) face = FROM_3D[face];
      return { x: at[0], y: at[1], z: at[2], face, turn: turn & 7, item: bare(item) };
      // The PS4 hangs frames on walls only.
    }).filter(f => f.face >= 0 && f.face < 4 && [f.x, f.y, f.z].every(Number.isInteger) && f.y >= 0 && f.y < 256);
  }
  // t: the ItemFrame block entity. face: from the block.
  const bedrockFrame = (t, face) => {
    const r = t.ItemRotation || 0, j = t.Item?.Name && t.Item.Count !== 0 ? PSE.items.fromBedrock({ Count: 1, ...t.Item }) : null;
    // Newer worlds give degrees, older ones eighths.
    return { x: t.x, y: t.y, z: t.z, face, turn: (r > 7 || r < 0 ? Math.round(((r + 360) % 360) / 45) : Math.round(r)) & 7, item: j && bare(PSE.javachunk.item(j)) };
  };

  // ---- Writing ----
  // Frames by the chunk they are in, "x:z".
  function byChunk(frames) {
    const out = new Map();
    for (const f of frames || []) { const k = `${f.x >> 4}:${f.z >> 4}`; if (!out.has(k)) out.set(k, []); out.get(k).push(f); }
    return out;
  }
  const where = f => { const Nn = N(), [dx, dz] = STEP[f.face]; return { Pos: Nn.List(6, [f.x + .5 - dx * .46875, f.y + .5, f.z + .5 - dz * .46875].map(Nn.D)), Motion: Nn.List(6, [0, 0, 0].map(Nn.D)), Rotation: Nn.List(5, [f.face * 90, 0].map(Nn.F)) }; };
  const common = dim => { const Nn = N(); return { FallDistance: Nn.F(0), OnGround: Nn.B(0), Dimension: Nn.I(dim), Fire: Nn.S(-1), Air: Nn.S(300), Invulnerable: Nn.B(0), PortalCooldown: Nn.I(0), ItemDropChance: Nn.F(1) }; };
  function toJavaFrame(f, dim, version, lost) {
    const Nn = N(), v = +version.split('.')[1], item = f.item && PSE.items.toJava(f.item, version, lost), old = v < 8, [dx, dz] = STEP[f.face];
    return Nn.C({
      id: Nn.Str(v < 11 ? 'ItemFrame' : 'minecraft:item_frame'), ...where(f), ...common(dim), ...(item ? { Item: item } : {}),
      TileX: Nn.I(f.x - (old ? dx : 0)), TileY: Nn.I(f.y), TileZ: Nn.I(f.z - (old ? dz : 0)),
      ...(old ? { Direction: Nn.B(f.face), ItemRotation: Nn.B(isMap(f.item) ? f.turn & 3 : f.turn >> 1) } : { Facing: Nn.B(f.face), ItemRotation: Nn.B(f.turn) }),
    });
  }
  // The files beside level.dat: { name, bytes }, not compressed. idcounts is never compressed in these versions.
  function javaFiles(maps, version) {
    if (!maps.length) return [];
    const Nn = N(), top = +version.split('.')[1] < 12 ? OLD : V12;
    return [...maps.map(m => ({ name: `data/map_${m.id}.dat`, squash: true, bytes: Nn.write('', Nn.C({ data: Nn.C({
      scale: Nn.B(m.scale), dimension: Nn.B(m.dim), trackingPosition: Nn.B(1), unlimitedTracking: Nn.B(0), locked: Nn.B(m.locked ? 1 : 0),
      // These versions know no lock, but they only draw on a map whose area a player is in.
      xCenter: Nn.I(m.locked ? FAR : m.x), zCenter: Nn.I(m.locked ? FAR : m.z), width: Nn.S(128), height: Nn.S(128), colors: { t: 7, v: fitted(m.colors, top) },
    }) })) })), { name: 'data/idcounts.dat', bytes: Nn.write('', Nn.C({ map: Nn.S(maps.reduce((n, m) => Math.max(n, m.id), 0)) })) }];
  }
  // What a Bedrock world keeps for each map: [key, tag].
  const bedrockRecords = maps => maps.map(m => {
    const Nn = N(), colors = new Uint8Array(SIZE * 4);
    for (let i = 0; i < SIZE; i++) if (colours()[m.colors[i]]) { colors.set(colours()[m.colors[i]], i * 4); colors[i * 4 + 3] = 255; }
    return ['map_' + m.id, Nn.C({
      mapId: Nn.L(m.id), parentMapId: Nn.L(-1), dimension: Nn.B(m.dim === -1 ? 1 : m.dim === 1 ? 2 : 0),
      // A map with no smaller one it was made from is always the largest there.
      scale: Nn.B(4), width: Nn.S(128), height: Nn.S(128), xCenter: Nn.I(m.x), zCenter: Nn.I(m.z), unlimitedTracking: Nn.B(0), fullyExplored: Nn.B(1), mapLocked: Nn.B(m.locked ? 1 : 0),
      decorations: Nn.List(10, []), colors: { t: 7, v: colors },
    })];
  });
  // The frame as a Bedrock block: its data value, and its block entity.
  const FRAME_DATA = [2, 1, 3, 0];
  const toBedrockFrame = f => {
    const Nn = N(), item = f.item && PSE.items.toBedrock(f.item);
    return { data: FRAME_DATA[f.face] | (isMap(f.item) ? 4 : 0), tile: Nn.C({ id: Nn.Str('ItemFrame'), x: Nn.I(f.x), y: Nn.I(f.y), z: Nn.I(f.z), isMovable: Nn.B(1), ItemRotation: Nn.F(f.turn * 45), ItemDropChance: Nn.F(1), ...(item ? { Item: item } : {}) }) };
  };
  // Puts maps and frames among the files of a console save made from another version. chunks: the chunks that are written.
  // others(dim, x, z): more entities for a chunk.
  function toConsole(files, maps, frames, chunks, others = () => []) {
    const Nn = N();
    for (const m of maps) files.set(`data/map_${m.id}.dat`, Nn.write('', Nn.C({ data: Nn.C({
      unlimitedTracking: Nn.B(0), scale: Nn.B(m.scale), dimension: Nn.B(m.dim), xCenter: Nn.I(m.locked ? FAR : m.x), zCenter: Nn.I(m.locked ? FAR : m.z), trackingPosition: Nn.B(1),
      width: Nn.S(128), colors: { t: 7, v: fitted(m.colors, V12) }, height: Nn.S(128), locked: Nn.B(m.locked ? 1 : 0), lockIndex: Nn.S(0), ...(m.locked ? { LFxCenter: Nn.I(m.x), LFzCenter: Nn.I(m.z) } : {}),
    }) })));
    if (maps.length) files.set(PSE.world.MAP_TABLE, PSE.world.mapTable(maps.map(m => m.id)));
    for (const [dim, name] of Object.entries(ENTITIES)) {
      const by = byChunk(frames[dim]), list = [];
      for (const c of chunks[dim]) {
        const here = by.get(c.x + ':' + c.z);
        const more = others(+dim, c.x, c.z);
        if (here || more.length) list.push({ x: c.x, z: c.z, name: '', tag: Nn.C({ Entities: Nn.List(10, [...(here || []).map(f => Nn.C({
          ...(f.item ? { Item: f.item } : {}), id: Nn.Str('minecraft:item_frame'), ...where(f), ...common(+dim),
          UUID: Nn.Str('ent' + [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('')),
          ItemRotation: Nn.B(f.turn), Facing: Nn.B(f.face), TileX: Nn.I(f.x), TileY: Nn.I(f.y), TileZ: Nn.I(f.z),
        })), ...more]) }) });
      }
      if (list.length) files.set(name, PSE.entities.write({ chunks: list, tail: new Uint8Array(0) }));
    }
  }
  // ---- Into a save that has maps of its own ----
  // The map numbers a save uses, or null when its list of them is not laid out as the ones seen in real saves. The list: how many players, then for each 28 bytes, a count and
  // 16 bytes for each of their maps, and after all of them a bit for every number that is taken.
  function numbers(archive) {
    const files = archive.names().map(n => /^data\/map_(\d+)\.dat$/.exec(n)).filter(Boolean).map(m => +m[1]), used = new Set(files), name = PSE.world.MAP_TABLE;
    // A map in someone's hands can have a number without a file. It must not turn into another picture.
    for (const n of archive.names()) if (/^(players\/.+|[PN]_.+)\.dat$/.test(n) && mentions(archive.get(n))) {
      try { renumber(N().read(archive.get(n)).tag, id => { used.add(id); return id; }); } catch { /* a damaged player file */ }
    }
    if (!archive.has(name)) return files.length ? null : { used, table: null, at: 0 };
    const table = archive.get(name), d = new DataView(table.buffer, table.byteOffset, table.byteLength);
    let at = 4;
    for (let n = d.getUint32(0); n > 0 && at + 32 <= table.length; n--) at += 32 + 16 * d.getUint32(at + 28);
    const taken = i => (table[at + (i >> 3)] >> (i & 7)) & 1, end = Math.min(MAX_ID + 1, (table.length - at) * 8);
    if (at >= table.length || !files.every(i => i < end && taken(i))) return null;
    for (let i = 0; i < end; i++) if (taken(i)) used.add(i);
    return { used, table, at, end };
  }
  // Gives new numbers, one for each number asked for, that nobody in the save has. Null when there are none left.
  function fresh(own) {
    const given = new Map();
    let next = 0;
    const of = id => {
      if (given.has(id)) return given.get(id);
      while (own.used.has(next)) next++;
      if (next >= (own.end ?? MAX_ID + 1)) return null;
      own.used.add(next); given.set(id, next);
      return next;
    };
    return { of, given };
  }
  // The save's list of numbers with these taken too.
  function taking(own, ids) {
    if (!own.table) return PSE.world.mapTable(ids);
    const t = own.table.slice();
    for (const i of ids) t[own.at + (i >> 3)] |= 1 << (i & 7);
    return t;
  }
  // Changes the number of every drawn map in a tag, also in boxes, hands and trades. Returns whether there were any.
  function renumber(tag, of) {
    let any = false;
    const walk = t => {
      if (t?.t === 9) t.v.forEach(walk);
      if (t?.t !== 10) return;
      if (isMap(t)) { const n = of(t.v.Damage?.v || 0); t.v.Damage = N().S(n ?? MAX_ID); any = true; }
      Object.values(t.v).forEach(walk);
    };
    walk(tag);
    return any;
  }
  const KEY = [...'filled_map'].map(c => c.charCodeAt(0));
  const mentions = bytes => { for (let i = bytes.indexOf(KEY[0]); i >= 0; i = bytes.indexOf(KEY[0], i + 1)) if (KEY.every((c, k) => bytes[i + k] === c)) return true; return false; };
  // A PS4 chunk with its maps renumbered. Only what comes after the blocks is written anew.
  function renumbered(raw, of) {
    if (!mentions(raw)) return raw;
    const { nbt } = PSE.legacychunk.decode(raw), r = N().read(nbt);
    if (!renumber(r.tag, of)) return raw;
    const made = N().write(r.name, r.tag), start = raw.length - nbt.length, out = new Uint8Array(start + made.length + nbt.length - r.end);
    out.set(raw.subarray(0, start)); out.set(made, start); out.set(nbt.subarray(r.end), start + made.length);
    return out;
  }

  PSE.wallmaps = { ENTITIES, numbers, fresh, taking, renumber, renumbered, consoleMaps, javaMaps, bedrockMaps, consoleFrames, javaFrames, bedrockFrame, byChunk, toJavaFrame, javaFiles, bedrockRecords, toBedrockFrame, toConsole, isMap, MAX_ID };
})();
