// Opens a Java Edition world from a folder or a zip, any version from Alpha to now, and reads its chunks.
// A source is { files: [{ path, size, read(): Promise<Uint8Array> }] }. Nothing is read until a region is asked for.
(() => {
  const PSE = (globalThis.PSE ||= {});
  // Nothing a world keeps in one piece unpacks into more than this. A damaged piece can say it does.
  const MOST = 1 << 27;
  const pipe = async (bytes, kind) => {
    const from = new Blob([bytes]).stream().pipeThrough(new DecompressionStream(kind)).getReader(), parts = [];
    let n = 0;
    for (;;) {
      const { done, value } = await from.read();
      if (done) break;
      if ((n += value.length) > MOST) { from.cancel().catch(() => {}); throw new Error('Too big'); }
      parts.push(value);
    }
    const out = new Uint8Array(n);
    let p = 0;
    for (const x of parts) { out.set(x, p); p += x.length; }
    return out;
  };
  const dec = new TextDecoder();

  // ---- NBT, read into plain values: compounds are objects, lists arrays, long arrays pairs of numbers [low, high, ...] ----
  function nbt(b) {
    const d = new DataView(b.buffer, b.byteOffset, b.byteLength);
    let p = 0;
    // How many follow, each of at least that many bytes. More than there is room for is damage.
    const many = each => { const n = d.getInt32(p); p += 4; if (n < 0 || n * each > b.length - p) throw new Error('A tag runs past the end'); return n; };
    const str = () => { const n = d.getUint16(p); p += 2; const s = PSE.nbt.text(b.subarray(p, p + n)); p += n; return s; };
    function val(t) {
      switch (t) {
        case 1: return d.getInt8(p++);
        case 2: { const v = d.getInt16(p); p += 2; return v; }
        case 3: { const v = d.getInt32(p); p += 4; return v; }
        case 4: { const v = d.getBigInt64(p); p += 8; return v; }
        case 5: { const v = d.getFloat32(p); p += 4; return v; }
        case 6: { const v = d.getFloat64(p); p += 8; return v; }
        case 7: { const n = many(1), v = b.subarray(p, p + n); p += n; return v; }
        case 8: return str();
        case 9: { const it = d.getUint8(p++), n = Math.max(0, d.getInt32(p)); p += 4; if (n > b.length - p) throw new Error('A tag runs past the end'); const v = new Array(n); for (let i = 0; i < n; i++) { const e = v[i] = val(it); if (it === 10 && '' in e) v[i] = e['']; } return v; } // a list of mixed things wraps the plain ones
        case 10: { const v = {}; for (let k; (k = d.getUint8(p++)); ) { const name = str(); v[name] = val(k); } return v; }
        case 11: { const n = many(4), v = new Int32Array(n); for (let i = 0; i < n; i++, p += 4) v[i] = d.getInt32(p); return v; }
        case 12: { const n = many(8), v = new Uint32Array(n * 2); for (let i = 0; i < n; i++, p += 8) { v[i * 2 + 1] = d.getUint32(p); v[i * 2] = d.getUint32(p + 4); } return v; }
        default: throw new Error('Unknown NBT tag ' + t);
      }
    }
    const t = d.getUint8(p++);
    if (t !== 10) throw new Error('Not an NBT compound');
    str();
    return val(10);
  }

  // ---- LZ4, as Minecraft 1.20.5 stores it: blocks starting with "LZ4Block" ----
  function lz4Block(src, out, at, n) {
    let s = 0, o = at;
    const end = at + n;
    while (s < src.length) {
      const t = src[s++];
      let lit = t >> 4;
      if (lit === 15) { let x; do { x = src[s++]; lit += x; } while (x === 255); }
      for (let i = 0; i < lit; i++) out[o++] = src[s++];
      if (o >= end) break;
      const off = src[s] | (src[s + 1] << 8); s += 2;
      let len = t & 15;
      if (len === 15) { let x; do { x = src[s++]; len += x; } while (x === 255); }
      len += 4;
      for (let i = 0; i < len; i++, o++) out[o] = out[o - off];
    }
  }
  function lz4(b) {
    const d = new DataView(b.buffer, b.byteOffset, b.byteLength), parts = [];
    let p = 0, total = 0;
    while (p + 21 <= b.length && dec.decode(b.subarray(p, p + 8)) === 'LZ4Block') {
      const token = b[p + 8], comp = d.getInt32(p + 9, true), orig = d.getInt32(p + 13, true);
      if (comp < 0 || orig < 0 || orig > 1 << 25 || total + orig > MOST || (orig && comp * 255 < orig)) throw new Error('A chunk is damaged.');
      p += 21;
      const piece = new Uint8Array(orig);
      if ((token & 0xf0) === 0x10) piece.set(b.subarray(p, p + orig)); else lz4Block(b.subarray(p, p + comp), piece, 0, orig);
      parts.push(piece); total += orig; p += comp;
    }
    const out = new Uint8Array(total);
    let o = 0;
    for (const x of parts) { out.set(x, o); o += x.length; }
    return out;
  }
  async function inflate(type, b) {
    if (type === 1) return pipe(b, 'gzip');
    if (type === 2) return pipe(b, 'deflate');
    if (type === 3) return b;
    if (type === 4) return lz4(b);
    throw new Error('A chunk is stored in a way this site does not know (' + type + ')');
  }

  // ---- Region files ----
  // [{ x, z, bytes(), read() }]: x, z are the chunk's place inside the region, 0 to 31. bytes gives its NBT as it is, read gives it as plain values.
  // bad(x, z) is told of each one that cannot be read.
  // far(x, z): gives what a chunk of over 1 MB has in a file of its own, or nothing.
  function region(bytes, bad = () => {}, far = () => null) {
    const out = [], d = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (bytes.length < 8192) { if (bytes.length) bad(0, 0); return out; }
    for (let i = 0; i < 1024; i++) {
      const e = d.getUint32(i * 4), at = (e >>> 8) * 4096;
      if (!e) continue;
      if (at + 5 > bytes.length) { bad(i & 31, i >> 5); continue; }
      const len = d.getUint32(at), type = bytes[at + 4];
      const apart = type >= 128 ? far(i & 31, i >> 5) : null;
      if (len < 1 || (type >= 128 && !apart) || at + 4 + len > bytes.length) { bad(i & 31, i >> 5); continue; }
      const raw = apart ? async () => inflate(type & 127, await apart.read()) : () => inflate(type, bytes.subarray(at + 5, at + 4 + len));
      out.push({ x: i & 31, z: i >> 5, time: d.getUint32(4096 + i * 4), bytes: raw, read: async () => nbt(await raw()) });
    }
    return out;
  }

  // ---- Finding the world in the files ----
  const base36 = s => parseInt(s, 36) | 0;
  function layout(files) {
    const levels = files.filter(f => /(^|\/)level\.dat$/.test(f.path)).sort((a, b) => a.path.split('/').length - b.path.split('/').length);
    if (!levels.length) throw new Error('There is no level.dat in that. Pick the world folder, the one that has level.dat in it, or a zip of it.');
    const root = levels[0].path.slice(0, -'level.dat'.length), mine = files.filter(f => f.path.startsWith(root));
    const dims = new Map(), apart = new Map(), add = (dim, f, extra, to = dims) => { if (!to.has(dim)) to.set(dim, []); to.get(dim).push({ ...extra, file: f }); };
    const dimNamed = s => (!s ? 0 : /DIM-1|the_nether/.test(s) ? -1 : /DIM1|the_end/.test(s) ? 1 : 0);
    const mcc = new Map(mine.filter(f => /\.mcc$/.test(f.path)).map(f => [f.path, f]));
    let m, format = null;
    for (const f of mine) {
      const rel = f.path.slice(root.length);
      if ((m = /^(?:(DIM-1|DIM1|dimensions\/minecraft\/(?:overworld|the_nether|the_end))\/)?region\/r\.(-?\d+)\.(-?\d+)\.(mca|mcr)$/.exec(rel))) {
        add(dimNamed(m[1]), f, { kind: 'region', rx: +m[2], rz: +m[3] });
        format ||= m[4] === 'mca' ? 'anvil' : 'mcregion';
        // Since 1.17 entities have region files of their own.
      } else if ((m = /^(?:(DIM-1|DIM1|dimensions\/minecraft\/(?:overworld|the_nether|the_end))\/)?entities\/r\.(-?\d+)\.(-?\d+)\.mca$/.exec(rel))) {
        add(dimNamed(m[1]), f, { kind: 'region', rx: +m[2], rz: +m[3], mobs: true }, apart);
      } else if ((m = /^(?:(DIM-1|DIM1)\/)?[0-9a-z]+\/[0-9a-z]+\/c\.(-?[0-9a-z]+)\.(-?[0-9a-z]+)\.dat$/.exec(rel))) {
        add(m[1] === 'DIM-1' ? -1 : m[1] === 'DIM1' ? 1 : 0, f, { kind: 'alpha', cx: base36(m[2]), cz: base36(m[3]) });
        format ||= 'alpha';
      }
    }
    return { mcc, level: levels[0], dims, apart, format };
  }
  const long = v => (typeof v === 'bigint' ? Number(v) : v);
  async function open(source) {
    const { mcc, level, dims, apart, format } = layout(source.files);
    let data;
    try { data = nbt(await pipe(await level.read(), 'gzip')); } catch { throw new Error('That level.dat is damaged, so the world cannot be read.'); }
    const root = data.Data || data;
    // The one who plays alone is in the level file. Everyone who has joined has a file, named by their id.
    const base = level.path.slice(0, -'level.dat'.length), people = [], maps = [];
    for (const f of source.files) {
      const drawn = f.path.startsWith(base) && /^data\/(?:map_|minecraft\/maps\/)(\d+)\.dat$/.exec(f.path.slice(base.length));
      if (drawn) { try { maps.push({ id: +drawn[1], tag: nbt(await pipe(await f.read(), 'gzip')) }); } catch { /* a damaged map is left out */ } }
      const m = f.path.startsWith(base) && /^(?:playerdata|players\/data|players)\/([^/]+)\.dat$/.exec(f.path.slice(base.length));
      if (!m) continue;
      try { people.push({ id: m[1], tag: nbt(await pipe(await f.read(), 'gzip')) }); } catch { /* a damaged player is left out */ }
    }
    // Since 26.1 the seed has a file of its own.
    let seed = null, gen = null;
    const made = source.files.find(f => f.path === base + 'data/minecraft/world_gen_settings.dat');
    if (made) try { gen = nbt(await pipe(await made.read(), 'gzip')).data; const s = gen?.seed; if (s !== undefined) seed = String(s); } catch { /* a world without its seed still opens */ }
    const own = root.singleplayer_uuid && [...root.singleplayer_uuid].map(n => (n >>> 0).toString(16).padStart(8, '0')).join('');
    const alone = root.Player || (people.find(p => own && p.id.replace(/-/g, '') === own) || (people.length === 1 ? people[0] : null))?.tag || null;
    // How it is played. Since 26.1 the difficulty and the clock sit elsewhere.
    const side = async n => { const f = source.files.find(f => f.path === base + 'data/minecraft/' + n); try { return f ? nbt(await pipe(await f.read(), 'gzip')).data : null; } catch { return null; } };
    const clock = root.DayTime ?? (await side('world_clocks.dat'))?.['minecraft:overworld']?.total_ticks ?? 1000, hard = root.difficulty_settings;
    const play = { mode: root.GameType === 3 ? 1 : root.GameType | 0, difficulty: hard ? Math.max(0, ['peaceful', 'easy', 'normal', 'hard'].indexOf(hard.difficulty)) : root.Difficulty ?? 2, time: BigInt(root.Time ?? 0), day: BigInt(clock) };
    const world = {
      // The chunks that could not be read and were left out.
      damaged: new Set(),
      format, play, player: alone, people, maps,
      name: root.LevelName || '',
      dataVersion: root.DataVersion || 0,
      version: root.Version?.Name || null,
      spawn: root.spawn?.pos ? [...root.spawn.pos] : [root.SpawnX | 0, root.SpawnY | 0, root.SpawnZ | 0],
      seed: root.RandomSeed !== undefined ? String(root.RandomSeed) : root.WorldGenSettings?.seed !== undefined ? String(root.WorldGenSettings.seed) : seed,
      // The layers of a Superflat world, or null.
      flat: PSE.flatworld?.ofJava(root, gen) || null,
      time: long(root.Time) || 0,
      dims,
      // The files of one dimension, as { rx, rz } for region files or { cx, cz } for single chunks.
      list: dim => (dims.get(dim) || []).map(e => ({ ...e })),
      entities: dim => (apart.get(dim) || []).map(e => ({ ...e })),
      // Every chunk in one file as { x, z, tag, bytes }, x and z being the chunk's own coordinates and bytes its NBT.
      // want(x, z) says which chunks to read. The others are not unpacked.
      async chunks(entry, want = () => true) {
        if (entry.kind === 'alpha' && !want(entry.cx, entry.cz)) return [];
        const bytes = await entry.file.read(), out = [], broken = (x, z) => { if (!entry.mobs) world.damaged.add(`${entry.file.path}:${x}:${z}`); };
        if (entry.kind === 'alpha') {
          try { const raw = await pipe(bytes, 'gzip'); out.push({ x: entry.cx, z: entry.cz, tag: nbt(raw), bytes: raw }); } catch { broken(entry.cx, entry.cz); }
          return out;
        }
        for (const c of region(bytes, (x, z) => broken(entry.rx * 32 + x, entry.rz * 32 + z), (x, z) => mcc.get(entry.file.path.replace(/[^/]*$/, `c.${entry.rx * 32 + x}.${entry.rz * 32 + z}.mcc`)))) {
          const x = entry.rx * 32 + c.x, z = entry.rz * 32 + c.z;
          if (!want(x, z)) continue;
          try { const raw = await c.bytes(); out.push({ x, z, tag: nbt(raw), bytes: raw }); } catch { broken(x, z); }
        }
        return out;
      },
    };
    if (!dims.size) throw new Error('That world has no chunks in it. Open it in Minecraft once so it makes some, then try again.');
    return world;
  }

  // ---- Sources ----
  // A folder from an <input webkitdirectory> or a drop: File objects with their path.
  const fromFiles = list => ({
    files: [...list].map(f => ({ path: (f.webkitRelativePath || f.relativePath || f.name).replace(/\\/g, '/'), size: f.size, read: async () => new Uint8Array(await f.arrayBuffer()) })),
  });
  // A zip, read only as far as each file asked for. file: anything with size and slice(a, b).arrayBuffer(), or bytes.
  async function fromZip(file) {
    const bytes = file instanceof Uint8Array ? file : null, size = bytes ? bytes.length : file.size;
    const grab = async (a, b) => (bytes ? bytes.subarray(a, b) : new Uint8Array(await file.slice(a, b).arrayBuffer()));
    const tail = await grab(Math.max(0, size - 70000), size), td = new DataView(tail.buffer, tail.byteOffset, tail.byteLength);
    let end = tail.length - 22;
    while (end >= 0 && td.getUint32(end, true) !== 0x06054b50) end--;
    if (end < 0) throw new Error('That is not a zip.');
    let count = td.getUint16(end + 10, true), cdSize = td.getUint32(end + 12, true), cdAt = td.getUint32(end + 16, true);
    if (cdAt === 0xffffffff || count === 0xffff) {
      let loc = end - 20;
      while (loc >= 0 && td.getUint32(loc, true) !== 0x07064b50) loc--;
      if (loc < 0) throw new Error('That zip is damaged.');
      const z = await grab(Number(td.getBigUint64(loc + 8, true)), Number(td.getBigUint64(loc + 8, true)) + 56), zd = new DataView(z.buffer, z.byteOffset, z.byteLength);
      count = Number(zd.getBigUint64(32, true)); cdSize = Number(zd.getBigUint64(40, true)); cdAt = Number(zd.getBigUint64(48, true));
    }
    const cd = await grab(cdAt, cdAt + cdSize), d = new DataView(cd.buffer, cd.byteOffset, cd.byteLength), files = [];
    let p = 0;
    for (let i = 0; i < count && p + 46 <= cd.length; i++) {
      if (d.getUint32(p, true) !== 0x02014b50) throw new Error('That zip is damaged.');
      const method = d.getUint16(p + 10, true), nameLen = d.getUint16(p + 28, true), extraLen = d.getUint16(p + 30, true), commentLen = d.getUint16(p + 32, true);
      let csize = d.getUint32(p + 20, true), usize = d.getUint32(p + 24, true), at = d.getUint32(p + 42, true);
      const crc = d.getUint32(p + 16, true);
      const name = dec.decode(cd.subarray(p + 46, p + 46 + nameLen));
      if (csize === 0xffffffff || usize === 0xffffffff || at === 0xffffffff) {
        let q = p + 46 + nameLen;
        const stop = q + extraLen;
        while (q + 4 <= stop) {
          const id = d.getUint16(q, true), n = d.getUint16(q + 2, true);
          if (id === 1) {
            let r = q + 4;
            if (usize === 0xffffffff) { usize = Number(d.getBigUint64(r, true)); r += 8; }
            if (csize === 0xffffffff) { csize = Number(d.getBigUint64(r, true)); r += 8; }
            if (at === 0xffffffff) at = Number(d.getBigUint64(r, true));
          }
          q += 4 + n;
        }
      }
      p += 46 + nameLen + extraLen + commentLen;
      if (name.endsWith('/')) continue;
      files.push({
        path: name.replace(/\\/g, '/'), size: usize,
        read: async () => {
          const head = await grab(at, at + 30), h = new DataView(head.buffer, head.byteOffset, head.byteLength);
          const start = at + 30 + h.getUint16(26, true) + h.getUint16(28, true), raw = await grab(start, start + csize);
          const out = method === 0 ? raw.slice() : await pipe(raw, 'deflate-raw').catch(() => null);
          if (!out || (PSE.zip && PSE.zip.crc32(out) !== crc)) throw new Error('That zip is damaged. Download or copy it again.');
          return out;
        },
      });
    }
    return { files };
  }

  PSE.javaworld = { open, fromFiles, fromZip, nbt, region, lz4, inflate };
})();
