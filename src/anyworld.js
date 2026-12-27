// Any world to any version: tells what a file is, reads it, and writes it for another version, with no save open.
// Every reader ends in chunks as the PS4 keeps them, and every writer starts from those.
(() => {
  const PSE = (globalThis.PSE ||= {});
  const BLOCKS = /^GAMEDATA_[0-9a-f]{8}$/i, REGION = /r\.-?\d+\.-?\d+\.mcr$/;
  // Only these consoles have worlds bigger than Classic.
  const BIG = new Set(['ps4', 'switch']);
  const JAVA = { java: '1.12', java11: '1.11', java10: '1.10', java9: '1.9', java8: '1.8', java7: '1.7' };
  const NAMES = { java: 'Java', bedrock: 'Bedrock', ps4: 'PS4', ps3: 'PS3', wiiu: 'Wii U', switch: 'Switch', vita: 'PS Vita' };
  const base = p => p.split('/').pop();
  const cancel = () => Object.assign(new Error('Cancelled'), { cancelled: true });

  // ---- Reading ----
  const levelOf = files => {
    try { return PSE.world.readLevel(files.get('level.dat')); } catch { return {}; }
  };
  // The layers of a flat console world, or null.
  const landOf = level => { try { const d = PSE.nbt.read(level).tag; return PSE.flatworld?.ofConsole((d.v.Data || d).v) || null; } catch { return null; } };
  const fromLevel = files => {
    const L = levelOf(files);
    return { name: L.LevelName || '', spawn: [L.SpawnX | 0, L.SpawnY || 64, L.SpawnZ | 0], seed: L.RandomSeed || '0', size: L.XZSize > 0 ? Math.min(320, L.XZSize) : 54, hell: L.HellScale > 0 ? Math.min(8, L.HellScale) : 3, flat: landOf(files.get('level.dat')),
      play: { mode: L.GameType ?? 1, difficulty: L.Difficulty ?? 2, time: L.Time ?? 0, day: L.DayTime ?? 1000 } };
  };
  // Whether the tags at the end of a chunk have a list named Entities with something in it.
  const MARK = [9, 0, 8, ...new TextEncoder().encode('Entities'), 10];
  function hasMobs(raw) {
    for (let p = raw.indexOf(9, PSE.legacychunk.tagsAt(raw)); p > 0; p = raw.indexOf(9, p + 1)) if (MARK.every((b, i) => raw[p + i] === b)) return true;
    return false;
  }
  // Two entity files as one.
  function joined(a, b) {
    if (!(a?.length > 4)) return b;
    const E = PSE.entities, to = E.read(a);
    for (const c of E.read(b).chunks) {
      const same = to.chunks.find(k => k.x === c.x && k.z === c.z), more = c.tag.v.Entities?.v || [];
      if (same) same.tag.v.Entities = PSE.nbt.List(10, [...(same.tag.v.Entities?.v || []), ...more]); else to.chunks.push(c);
    }
    return E.write(to);
  }
  async function openPS4(main, blocks, kind = 'ps4') {
    const archive = await PSE.archive.open(main), files = new Map(archive.names().map(n => [n, archive.get(n)]));
    return { kind, files, times: archive.names().map(n => [n, archive.time(n)]), async raws() {
      const strays = new Map(), found = PSE.consolesave.finds(strays);
      let old = 0;
      const w = await PSE.terrain.open(blocks, { old: (raw, dim) => { old++; return PSE.consolesave.toPS4(raw, dim, found[dim]); } }), all = w.rawChunks();
      this.unread = w.unread;
      // Mobs a chunk still has in its own list, as on the older consoles, go to the files too.
      for (const c of all) if (hasMobs(c.raw) && PSE.legacychunk.whole(c.raw) && PSE.legacychunk.listed(c.raw)) { c.raw = PSE.consolesave.toPS4(c.raw, c.dim, found[c.dim]); old++; }
      // What lived in chunks of the old kind gets files of its own, or joins what the save has there.
      if (old) for (const [n, b] of PSE.consolesave.filed(found, Object.fromEntries([0, -1, 1].map(d => [d, all.filter(c => c.dim === d)])), strays)) files.set(n, joined(files.get(n), b));
      return all;
    }, blocks, ...fromLevel(files) };
  }
  // The save that is open on the site, with its edits.
  function openSession(archive, world) {
    const files = new Map(archive.names().map(n => [n, archive.get(n)]));
    return { kind: 'ps4', files, times: archive.names().map(n => [n, archive.time(n)]), unread: () => world.unread?.() || 0, raws: async () => world.rawChunks(), ...fromLevel(files) };
  }
  // name: what its file is called, title: what the world is.
  async function openConsole(bytes, name = '', title = '') {
    const save = await PSE.consolesave.open(bytes);
    if (![...save.files.keys()].some(n => REGION.test(n))) {
      if (/^\d{12}\.dat$/.test(name)) throw new Error('That is only part of a Switch save. Put the .dat file, the .ext file and the .sub folder in one zip.');
      throw new Error(save.kind !== 'le' ? 'That save has no world in it.' : 'That is only half of a PS4 save. Use the whole Decrypted-Saves zip.');
    }
    const said = fromLevel(save.files);
    return { kind: save.kind === 'le' ? 'switch' : save.kind, save, files: save.files, times: save.times, ...said, name: title || said.name };
  }
  // The save of a PS3, Wii U, Switch or Vita among files, each in the way it lies on the console, or null.
  async function onConsole(source) {
    const all = new Map(source.files.map(f => [f.path, f])), found = [];
    const dir = p => p.slice(0, p.length - base(p).length), titled = async p => { try { return all.has(p) ? PSE.consolesave.title(await all.get(p).read()) : ''; } catch { return ''; } };
    for (const [p, f] of all) {
      const n = base(p), stem = p.replace(/\.dat$/i, '');
      const blocks = /\.dat$/i.test(p) ? source.files.filter(g => g.path.toLowerCase().startsWith(stem.toLowerCase() + '.sub/') && BLOCKS.test(base(g.path))) : [];
      if (blocks.length) found.push(async () => {
        const read = [];
        for (const b of blocks) read.push({ name: base(b.path), bytes: await b.read() });
        const w = await openPS4(await f.read(), read, 'switch');
        return { ...w, name: await titled(stem + '.ext') || w.name };
      });
      else if (/^\d{12}\.dat$/i.test(n) || /^GAMEDATA( ?\(\d+\))?\.bin$/i.test(n)) found.push(async () => openConsole(await f.read(), n));
      else if (/^\d{12}$/.test(n) || (all.has(p + '.ext') && !/\./.test(n))) found.push(async () => openConsole(await f.read(), n, await titled(p + '.ext')));
      else if (n.toUpperCase() === 'GAMEDATA' && all.has(dir(p) + 'PARAM.SFO')) found.push(async () => {
        let name = '';
        try { name = PSE.sfo.get(await all.get(dir(p) + 'PARAM.SFO').read(), 'SUB_TITLE'); } catch { /* a save without a name */ }
        return openConsole(await f.read(), n, name);
      });
    }
    if (found.length > 1) throw new Error('That has more than one world in it. Use one world at a time.');
    return found.length ? found[0]() : null;
  }
  // source: { files } from PSE.javaworld.fromZip or fromFiles.
  async function openFiles(source) {
    const console = await onConsole(source);
    if (console) return console;
    const mains = source.files.filter(f => base(f.path).toUpperCase() === 'GAMEDATA');
    if (mains.length > 1) throw new Error('That has more than one world in it. Use one world at a time.');
    if (mains.length) {
      const main = await mains[0].read(), blocks = [];
      for (const f of source.files) if (BLOCKS.test(base(f.path))) blocks.push({ name: base(f.path), bytes: await f.read() });
      return blocks.length ? { ...await openPS4(main, blocks), shell: await PSE.ps4save.shell(source).catch(() => null) } : openConsole(main);
    }
    if (source.files.some(f => BLOCKS.test(base(f.path))) && !source.files.some(f => /^level\.dat$/i.test(base(f.path)))) throw new Error('That is only the .1 half of the save. GAMEDATA, the .0 half, is missing.');
    const bedrock = source.files.some(f => /(^|\/)db\/[^/]+$/.test(f.path));
    const world = await (bedrock ? PSE.bedrockworld : PSE.javaworld).open(source);
    return { kind: bedrock ? 'bedrock' : 'java', world, files: new Map(), name: world.name, spawn: world.spawn, seed: world.seed || '0', version: world.version, play: world.play, flat: world.flat || null };
  }
  // file: a File or Blob. A zip is looked into; anything else has to be a console's own save file.
  async function open(file) {
    const head = new Uint8Array(await file.slice(0, 2).arrayBuffer());
    if (head[0] === 0x50 && head[1] === 0x4b) return openFiles(await PSE.javaworld.fromZip(file));
    return openConsole(new Uint8Array(await file.arrayBuffer()), file.name);
  }

  // The one who plays alone is in level.dat, and often once more in a file under their own id.
  const idIn = t => {
    if (t.UUID?.length === 4) return [...t.UUID].map(n => (Number(n) >>> 0).toString(16).padStart(8, '0')).join('');
    return t.UUIDMost !== undefined ? [t.UUIDMost, t.UUIDLeast].map(n => BigInt.asUintN(64, BigInt(n)).toString(16).padStart(16, '0')).join('') : '';
  };
  const said = t => JSON.stringify([t.Pos, t.Inventory], (k, v) => (typeof v === 'bigint' ? String(v) : v));
  const twice = (o, player) => !!player && (o.tag === player || (idIn(player) ? idIn(player) === o.id.replace(/-/g, '').toLowerCase() : said(o.tag) === said(player)));
  // Everyone in a world who has items, the one who plays or hosts it first. Read once, and kept with the world.
  function people(src) {
    if (src.people) return src.people;
    const C = PSE.carry, w = src.world;
    if (!w) return (src.people = C.console(src.files, src.times));
    const all = [];
    const add = (read, more) => { try { const p = { ...read(), ...more }; if (C.has(p)) all.push(p); } catch { /* a damaged player is left out */ } };
    if (w.player) add(() => (src.kind === 'bedrock' ? C.fromBedrock(w.player) : C.fromJava(w.player)), { main: true });
    for (const o of w.people || []) if (!twice(o, w.player)) add(() => C.fromJava(o.tag, o.id), { id: o.id });
    return (src.people = all);
  }
  // Who the items are taken from: the one who plays or hosts it. A server has no host, so there it is the only player, if there is just one.
  const host = src => { const all = people(src); return all.find(p => p.main) || (all.length === 1 ? all[0] : null); };

  // The smallest console world that holds every chunk of a Java or Bedrock overworld, counted from its spawn.
  // Regions are looked into from the furthest in, and only until none left could reach further.
  async function fit(world) {
    const sx = world.spawn[0] >> 4, sz = world.spawn[2] >> 4, need = (x, z) => Math.max(x - sx + 1, sx - x, z - sz + 1, sz - z);
    const list = world.list(0).map(e => {
      if (e.kind !== 'region') return { e, far: need(e.cx, e.cz), exact: true };
      const x = e.rx * 32, z = e.rz * 32;
      return { e, x, z, far: Math.max(need(x, z), need(x + 31, z + 31)) };
    }).sort((a, b) => b.far - a.far);
    const sizes = PSE.world.sizes, largest = sizes.at(-1);
    let half = 0;
    for (const r of list) {
      if (r.far <= half || half > largest.chunks / 2) break;
      if (r.exact || r.far <= sizes[0].chunks / 2) { half = r.far; break; }
      for (const c of await world.chunks(r.e)) half = Math.max(half, need(c.x, c.z));
    }
    return sizes.find(s => s.chunks / 2 >= half) || largest;
  }

  // Chunks for a target: { chunks, unknown, spawn, size, hell, left }.
  // room: { size, hell } of a save the world has to go into, in place of a size of its own.
  async function read(src, to, opts, room) {
    const roomy = !!JAVA[to] || to === 'bedrock', classic = !roomy && !BIG.has(to), half = n => Math.floor(n / 2);
    if (src.world) {
      let size = 320, hell = 8;
      if (room) ({ size, hell } = room);
      else if (!roomy) { const s = classic ? PSE.world.sizes[0] : await fit(src.world); size = s.chunks; hell = s.nether; }
      const r = await PSE.javaconvert.convert(src.world, { ...opts, size, hellScale: hell, keepRaw: true, stay: roomy });
      const maps = PSE.wallmaps[src.kind === 'bedrock' ? 'bedrockMaps' : 'javaMaps'](src.world.maps || []).map(m => { const [x, z] = r.moved(m.dim); return { ...m, x: m.x + x, z: m.z + z }; });
      return { chunks: r.raws, unknown: r.unknown, spawn: r.spawn, size, hell, left: r.left, lift: r.lift, lost: r.lost, outside: r.outside, maps, frames: r.frames, mobs: r.mobs, strays: r.strays };
    }
    const size = Math.min(src.size, room ? room.size : classic ? 54 : src.size), hell = room ? room.hell : size === src.size ? src.hell : 3;
    const strays = new Map();
    let chunks, damaged = 0, bare = 0;
    if (src.raws) {
      chunks = { 0: [], '-1': [], 1: [] };
      for (const c of await src.raws()) if (PSE.legacychunk.whole(c.raw)) { chunks[c.dim]?.push(c); if (!PSE.legacychunk.listed(c.raw)) bare++; } else damaged++;
      src.bare = bare;
      src.damaged = damaged + (src.unread?.() || 0);
    } else {
      const got = await PSE.consolesave.convert(src.save, { ...opts, size: src.size, hellScale: src.hell, keepRaw: true });
      chunks = got.raws; src.damaged = got.damaged;
      for (const [n, k] of got.strays) strays.set(n, (strays.get(n) || 0) + k);
      // What lived in the chunks is from here on in files of its own, as on the PS4.
      for (const [n, b] of got.entities) src.files.set(n, b);
    }
    let left = 0;
    if (size !== src.size) {
      const inside = n => c => c.x >= -half(n) && c.x < n - half(n) && c.z >= -half(n) && c.z < n - half(n);
      const before = chunks[0].length + chunks[-1].length;
      chunks = { 0: chunks[0].filter(inside(size)), '-1': chunks[-1].filter(inside(Math.floor(size / hell))), 1: chunks[1] };
      left = before - chunks[0].length - chunks[-1].length;
    }
    // A spawn in land that did not come along goes to the nearest land that did.
    let spawn = src.spawn;
    const [sx, sz] = [spawn[0] >> 4, spawn[2] >> 4], off = c => (c.x - sx) ** 2 + (c.z - sz) ** 2;
    if (left && chunks[0].length && !chunks[0].some(c => !off(c))) {
      const c = chunks[0].reduce((a, b) => (off(b) < off(a) ? b : a));
      spawn = [c.x * 16 + 8, 0, c.z * 16 + 8];
    }
    return { lost: new Map(), outside: null, mobs: PSE.mobs.fromConsole(src.files, strays), strays, chunks, unknown: new Map(), spawn, size, hell, left, maps: PSE.wallmaps.consoleMaps(src.files), frames: PSE.wallmaps.consoleFrames(src.files) };
  }

  // ---- Writing ----
  // A level.dat for a console world that never was a save.
  function level({ name = 'World', spawn = [0, 64, 0], seed = '0', size = 54, hell = 3, play = {}, flat = null, layers = true }) {
    const { mode = 0, difficulty = 2, time = 0, day = 1000 } = play;
    const N = PSE.nbt;
    const s = N.seed(seed);
    const zero = Object.fromEntries('StrongholdX StrongholdY StrongholdZ StrongholdEndPortalX StrongholdEndPortalZ BiomeCentreXChunk BiomeCentreZChunk BiomeScale ClassicMoat SmallMoat MediumMoat clearWeatherTime'.split(' ').map(k => [k, N.I(0)]));
    const data = N.C({
      DataVersion: N.I(1024), version: N.I(19132), initialized: N.B(1), LevelName: N.Str(name || 'World'),
      RandomSeed: N.L(s), MapFeatures: N.B(1), spawnBonusChest: N.B(0),
      SpawnX: N.I(spawn[0]), SpawnY: N.I(spawn[1]), SpawnZ: N.I(spawn[2]), XZSize: N.I(size), HellScale: N.I(hell),
      GameType: N.I(mode), Difficulty: N.B(difficulty), DifficultyLocked: N.B(0), hardcore: N.B(0), allowCommands: N.B(1), hasBeenInCreative: N.B(mode === 1 ? 1 : 0),
      Time: N.L(time), DayTime: N.L(day), LastPlayed: N.L(0), SizeOnDisk: N.L(0),
      raining: N.B(0), rainTime: N.I(100000), thundering: N.B(0), thunderTime: N.I(100000),
      hasStronghold: N.B(0), hasStrongholdEndPortal: N.B(0), newSeaLevel: N.B(1), ModernEnd: N.B(1), ...zero,
    });
    PSE.flatworld.apply(data.v, flat, layers);
    return N.write('', N.C({ Data: data }));
  }
  // What goes beside the chunks in a console save: the source's own files, or the few a new world needs.
  // The way PS3 and Wii U write down the layers is not known, so there a flat world gets the usual ones.
  function rest(src, r, to) {
    const files = new Map([...src.files].filter(([n]) => !REGION.test(n)));
    let sound = false;
    try { PSE.world.readLevel(files.get('level.dat')); sound = true; } catch { /* there is none, or it is damaged: the world gets a new one */ }
    if (!sound) files.set('level.dat', level({ ...src, ...r, layers: BIG.has(to) }));
    else if (r.size !== src.size) files.set('level.dat', PSE.world.setLevel(files.get('level.dat'), { XZSize: r.size, HellScale: r.hell }));
    for (const n of ['entities.dat', 'DIM-1entities.dat', 'DIM1/entities.dat']) if (!files.has(n)) files.set(n, new Uint8Array(4));
    return files;
  }
  // The two halves of a PS4 save. Every region the world covers gets a file, so nothing of a save it is put over stays.
  // from, info: a save to make a new one of, from PSE.ps4save.shell, and what the new one is called. Nothing is under a new one, so regions with nothing in them can stay away.
  async function ps4(files, r, from, info, times = []) {
    const list = [], J = PSE.javaconvert, hex = v => (v & 255).toString(16).padStart(2, '0');
    for (const [dim, code, n] of [[0, '0000', r.size], [-1, '0001', Math.floor(r.size / r.hell)], [1, '0002', 18]]) {
      const stored = [];
      for (const c of r.chunks[dim]) stored.push({ x: c.x, z: c.z, time: c.time || 0, bytes: await J.stored(c.raw) });
      const made = new Map(J.regionFiles(dim, stored).map(f => [f.name, f.bytes])), lo = -Math.floor(n / 2);
      for (let x = lo >> 4; x <= (lo + n - 1) >> 4; x++) for (let z = lo >> 4; z <= (lo + n - 1) >> 4; z++) {
        const name = `GAMEDATA_${code}${hex(x)}${hex(z)}`;
        if (!made.has(name)) made.set(name, PSE.terrain.pack(new Uint8Array(8192)));
      }
      for (const [name, bytes] of made) list.push({ name, bytes, empty: !stored.length || bytes.length < 100 });
    }
    const inner = PSE.consolewrite.table([...files], false, 11), known = new Map(times), now = Date.now(), d = new DataView(inner.buffer), at = d.getUint32(0, true);
    [...files.keys()].forEach((n, i) => d.setBigUint64(at + i * 144 + 136, BigInt(known.get(n) || now), true));
    const main = { name: 'GAMEDATA', bytes: await PSE.consolewrite.wrapped(inner, false) };
    if (from) return PSE.ps4save.make(from, [main], list.length > 90 ? list.filter(f => !f.empty) : list, info);
    return { files: [{ ...main, name: 'send with your .0 files/GAMEDATA' }, ...list.map(f => ({ name: `send with your .1 files/${f.name}`, bytes: f.bytes }))] };
  }
  // A Bedrock world can say its spawn is in the sky, which means the ground under it.
  function grounded(spawn, chunks) {
    if (spawn[1] > 0 && spawn[1] < 255) return spawn;
    const c = chunks[0].find(c => c.x === spawn[0] >> 4 && c.z === spawn[2] >> 4);
    const top = c ? PSE.legacychunk.heights(PSE.legacychunk.decode(c.raw).blocks)[(spawn[2] & 15) * 16 + (spawn[0] & 15)] : 0;
    return [spawn[0], Math.min(254, top) || 64, spawn[2]];
  }

  // A player stays where they stood, unless nothing of that place came along.
  const standing = (p, chunks) => {
    const [x, y, z] = p.pos || [0, -1, 0], ok = y >= 1 && y < 256 && chunks[p.dim]?.some(c => c.x === Math.floor(x) >> 4 && c.z === Math.floor(z) >> 4);
    return ok ? p : { ...p, pos: null };
  };
  // Someone in a world that had to come up comes up with it.
  const raised = (p, up) => (up && p.pos && p.dim === 0 ? { ...p, pos: [p.pos[0], p.pos[1] + up, p.pos[2]] } : p);
  // Adds what a player had that has no match to what else was lost.
  const losses = (lost, p) => { for (const [n, k] of p?.lost || []) lost.set(n, (lost.get(n) || 0) + k); };
  // Leaves a player's items in chests at the spawn of a console world.
  function leave(p, r, all) {
    const n = p ? PSE.carry.chests(p, r.chunks[0], [r.spawn[0], feet(r.spawn, r.chunks), r.spawn[2]]) : 0;
    return { carried: n ? { name: p.name, chests: n } : null, others: all - (n ? 1 : 0) };
  }

  // src: from open(). to: 'ps4', 'ps3', 'wiiu', 'switch', 'bedrock' or a key of JAVA. opts: { onProgress(done, total, text), onWrite(done, total), cancelled(), shell: a PS4 save to make a new one of, from src.shell }.
  // Returns { name, bytes, title, chunks, unknown: Map of blocks that became stone or nothing, left, lost: Map of items the version does not have, outside: land out of its height (see javaconvert), carried: { name, chests } or null, others: players whose items stay behind, maps: how many map pictures came along, crowded: item frames that had no block to themselves, mobs: how many mobs came along, strays: Map of mobs the version does not have }.
  async function convert(src, to, opts = {}) {
    const { cancelled = () => false, onWrite = () => {} } = opts;
    const r = await read(src, to, opts), count = [0, -1, 1].reduce((s, d) => s + r.chunks[d].length, 0);
    if (!count) throw new Error('That world has no chunks that can be converted.');
    if (cancelled()) throw cancel();
    r.spawn = ashore(grounded(r.spawn, r.chunks), r.chunks);
    const step = (n, total) => { if (cancelled()) throw cancel(); onWrite(n, total); };
    const { lost } = r, done = (name, bytes, title) => ({ name, bytes, title, chunks: count, unknown: r.unknown, left: r.left, lost, outside: r.outside, maps: r.maps.length, crowded, mobs: passing ? 0 : standingMobs(r) - missed, strays: passing ? dropped : r.strays, ...gone });
    // From one console to another the mobs pass with the rest of the save.
    const passing = !src.world && !JAVA[to] && to !== 'bedrock';
    let missed = 0;
    const dropped = new Map();
    const onStray = n => { if (passing) { dropped.set(n, (dropped.get(n) || 0) + 1); return; } r.strays.set(n, (r.strays.get(n) || 0) + 1); if (PSE.mobs.isMob({ id: n })) missed++; };
    const p = host(src), count2 = people(src).length, there = p && standing(raised(p, r.lift), r.chunks);
    losses(lost, p);
    let gone = { carried: null, others: 0 }, crowded = 0;
    const world = { chunks: r.chunks, spawn: r.spawn, name: src.name || 'World', seed: src.seed, maps: r.maps, frames: r.frames, mobs: r.mobs, onStray, pets: src.kind === 'java', onLost: () => { crowded++; }, onProgress: step };
    // The name in a PS4 save's level file is always "world". The one people see is beside it.
    if ((JAVA[to] || to === 'bedrock') && src.shell?.name) world.name = src.shell.name;
    if (JAVA[to] || to === 'bedrock') world.play = src.play;
    if (JAVA[to]) {
      world.flat = src.flat;
      // From Java to Java everyone else has an id that still means them.
      const others = src.kind === 'java' ? src.world.people.map(o => {
        const q = PSE.carry.fromJava(o.tag, o.id);
        if (!twice(o, src.world.player)) losses(lost, q);
        return { id: o.id, tag: PSE.carry.toJava(standing(raised(q, r.lift), r.chunks), JAVA[to], r.spawn, twice(o, src.world.player) ? new Map() : lost) };
      }) : [];
      if (there) { world.player = PSE.carry.toJava(there, JAVA[to], r.spawn, lost); gone.carried = { name: p.name, chests: 0 }; }
      world.others = others;
      gone.others = src.kind === 'java' ? 0 : count2 - (p ? 1 : 0);
    } else if (to === 'bedrock') {
      if (there) { world.player = PSE.carry.toBedrock(there, r.spawn); gone.carried = { name: p.name, chests: 0 }; }
      gone.others = count2 - (p ? 1 : 0);
    } else if (src.kind !== to) {
      gone = leave(p, r, count2);
      // Player files pass from console to console with the rest of the save.
      if (!src.world) gone.others = 0;
    }
    if (JAVA[to]) return done(`My-java-${JAVA[to]}-world.zip`, PSE.zip.make(await PSE.javawrite.build({ ...world, version: JAVA[to], lost, gone: r.unknown })), 'Java');
    if (to === 'bedrock') return done('My-bedrock-world.mcworld', PSE.zip.make(await PSE.bedrockwrite.build(world)), 'Bedrock');
    const files = rest(src, r, to);
    // From one console to another the maps, frames and mobs pass with the rest of the save.
    if (src.world) {
      const by = Object.fromEntries([0, -1, 1].map(d => [d, PSE.mobs.byChunk(r.mobs[d])]));
      PSE.wallmaps.toConsole(files, r.maps, r.frames, r.chunks, (d, x, z) => (by[d].get(x + ':' + z) || []).map(m => PSE.mobs.toConsoleTag(m, d, true, onStray)).filter(Boolean));
    }
    if (to === 'ps4') {
      const L = PSE.world.readLevel(files.get('level.dat')), size = PSE.world.sizes.find(s => s.chunks >= r.size) || PSE.world.sizes.at(-1);
      const made = await ps4(files, r, opts.shell, { name: src.shell?.name || src.name || 'World', seed: L.RandomSeed, menu: { Difficulty: L.Difficulty, GameType: L.GameType, WorldSize: size.id } }, src.times);
      return { ...done('My-PS4-world.zip', PSE.zip.make(made.files), 'PS4'), saves: made.saves || null };
    }
    const L = PSE.world.readLevel(files.get('level.dat'));
    const out = await PSE.consolewrite.build(to, { chunks: r.chunks, files, name: src.shell?.name || src.name || 'World', seed: L.RandomSeed, menu: { Difficulty: L.Difficulty, GameType: L.GameType, WorldSize: PSE.world.sizes.find(s => s.chunks >= r.size)?.id ?? 0 },
      times: src.times, picture: src.shell?.thumb, unknown: r.unknown, lost, onStray, onProgress: step });
    return done(out.name, out.bytes, out.platform);
  }
  // How many mobs stand in the chunks that came along.
  const standingMobs = r => [0, -1, 1].reduce((s, d) => { const here = new Set(r.chunks[d].map(c => c.x + ':' + c.z)); return s + [...PSE.mobs.byChunk(r.mobs[d])].reduce((n, [k, l]) => n + (here.has(k) ? l.filter(PSE.mobs.isMob).length : 0), 0); }, 0);
  // The spawn, or the nearest place to it (within two chunks) where nobody lands in lava or fire.
  function ashore(spawn, chunks) {
    const near = new Map(chunks[0].filter(c => Math.abs(c.x - (spawn[0] >> 4)) < 3 && Math.abs(c.z - (spawn[2] >> 4)) < 3).map(c => [c.x + ':' + c.z, c])), read = new Map();
    const blocksOf = c => { if (!read.has(c)) read.set(c, PSE.legacychunk.decode(c.raw).blocks); return read.get(c); };
    const safe = (x, z) => {
      const c = near.get((x >> 4) + ':' + (z >> 4));
      if (!c) return null;
      const y = feet([x, spawn[1], z], chunks, blocksOf);
      if (y > 254) return null;
      const id = h => (blocksOf(c)[h * 256 + (z & 15) * 16 + (x & 15)] >> 4) & 0x7ff, hot = [y - 1, y, y + 1].some(h => h >= 0 && [10, 11, 51].includes(id(h)));
      return hot ? 'hot' : y > 0 && id(y - 1) ? [x, y, z] : null;
    };
    if (safe(spawn[0], spawn[2]) !== 'hot') return spawn;
    for (let r = 1; r <= 32; r++) for (let i = -r; i <= r; i++) for (const [x, z] of [[i, -r], [i, r], [-r, i], [r, i]]) { const at = safe(spawn[0] + x, spawn[2] + z); if (Array.isArray(at)) return at; }
    return spawn;
  }
  // Where someone put at the spawn has their feet: not in a block, and not far above the ground.
  function feet(spawn, chunks, blocksOf = c => PSE.legacychunk.decode(c.raw).blocks) {
    const [x, y, z] = spawn, c = chunks[0].find(c => c.x === x >> 4 && c.z === z >> 4);
    if (!c) return y;
    const blocks = blocksOf(c), solid = h => { const id = (blocks[h * 256 + (z & 15) * 16 + (x & 15)] >> 4) & 0x7ff; return h < 256 && !!id && ![6, 31, 32, 37, 38, 39, 40, 50, 78, 106, 171, 175].includes(id); };
    let at = Math.max(1, Math.min(255, y));
    if (solid(at) || solid(at + 1)) { while (at < 256 && (solid(at) || solid(at + 1))) at++; return at; }
    while (at > 0 && !solid(at - 1)) at--;
    return at || y;
  }
  // The region files that put src into a save of the given size, and what "arrive" puts beside them:
  // { files, chunks, unknown, spawn, feet, left, flat, seed, lost, outside, strays, mobs, maps, pictures: map files, entities: entity files, table }.
  // opts.archive: the save it goes into, so its maps keep their numbers.
  async function into(src, room, opts = {}) {
    const r = await read(src, 'ps4', opts, room), files = [], J = PSE.javaconvert, M = PSE.wallmaps;
    r.spawn = ashore(grounded(r.spawn, r.chunks), r.chunks);
    losses(r.lost, src.world && host(src));
    const gone = leave(host(src), r, people(src).length), beside = new Map();
    let missed = 0;
    if (src.world) {
      const by = Object.fromEntries([0, -1, 1].map(d => [d, PSE.mobs.byChunk(r.mobs[d])])), miss = n => { r.strays.set(n, (r.strays.get(n) || 0) + 1); if (PSE.mobs.isMob({ id: n })) missed++; };
      M.toConsole(beside, r.maps, r.frames, r.chunks, (d, x, z) => (by[d].get(x + ':' + z) || []).map(m => PSE.mobs.toConsoleTag(m, d, true, miss)).filter(Boolean));
    } else for (const [n, b] of src.files) if (/^data\/map_\d+\.dat$/.test(n) || Object.values(M.ENTITIES).includes(n)) beside.set(n, b);
    // Maps that players of the save hold keep their picture, so the ones that come in get numbers nobody has.
    const own = opts.archive ? M.numbers(opts.archive) : { used: new Set(), table: null, at: 0 }, to = M.fresh(own || { used: new Set(opts.archive.names().map(n => +/^data\/map_(\d+)\.dat$/.exec(n)?.[1])) });
    const pictures = new Map(), entities = new Map();
    // Without a list of numbers that is understood nothing can be added to it, so then the pictures stay behind.
    if (own) for (const [n, b] of beside) { const id = /^data\/map_(\d+)\.dat$/.exec(n)?.[1], as = id && to.of(+id); if (as != null) pictures.set(`data/map_${as}.dat`, b); }
    for (const [dim, name] of Object.entries(M.ENTITIES)) {
      const here = new Set(r.chunks[dim].map(c => c.x + ':' + c.z)), b = beside.get(name);
      if (!(b?.length > 4)) continue;
      try {
        const e = PSE.entities.read(b);
        e.chunks = e.chunks.filter(k => here.has(k.x + ':' + k.z));
        for (const k of e.chunks) M.renumber(k.tag, to.of);
        // Old bytes the other game left behind its mobs mean nothing here.
        entities.set(name, PSE.entities.write({ ...e, tail: new Uint8Array(0) }));
      } catch { /* a damaged file has nobody to bring */ }
    }
    let chunks = 0;
    for (const dim of [0, -1, 1]) {
      const stored = [];
      for (const c of r.chunks[dim]) stored.push({ x: c.x, z: c.z, time: c.time || 0, bytes: await J.stored(M.renumbered(c.raw, to.of)) });
      chunks += stored.length;
      files.push(...J.regionFiles(dim, stored));
    }
    if (!chunks) throw new Error('That world has no chunks that can be converted.');
    return { files, chunks, unknown: r.unknown, spawn: r.spawn, feet: feet(r.spawn, r.chunks), left: r.left, flat: src.flat, seed: src.seed, lost: r.lost, outside: r.outside, strays: src.world ? r.strays : new Map(), mobs: standingMobs(r) - missed,
      maps: pictures.size, pictures, entities, table: own && to.given.size ? M.taking(own, to.given.values()) : null, ...gone };
  }
  // Everything beside the blocks that changes in a save after "into". Everyone keeps what they have and starts at the new spawn, the old world's mobs and frames go, and the new world's come.
  function arrive(a, r) {
    const N = PSE.nbt, G = PSE.gamerules, like = 'level.dat', put = (n, b) => (a.has(n) ? a.set(n, b) : a.add(n, b, like));
    a.set('level.dat', settle(a.get('level.dat'), r));
    for (const n of a.names().filter(n => /^(players\/.+|[PN]_.+)\.dat$/.test(n))) {
      let moved;
      try {
        moved = PSE.players.patch(a.get(n), v => {
          v.Pos = N.List(6, [r.spawn[0] + .5, r.feet, r.spawn[2] + .5].map(N.D)); v.Motion = N.List(6, [0, 0, 0].map(N.D));
          v.Dimension = N.I(0); v.FallDistance = N.F(0);
          if (v.Sleeping) v.Sleeping = N.B(0);
          // The bed they slept in, and what they rode, are of the old world.
          for (const k of ['SpawnX', 'SpawnY', 'SpawnZ', 'SpawnForced', 'RootVehicle', 'Riding']) delete v[k];
        });
      } catch { continue; /* a damaged player file stays as it is */ }
      a.set(n, moved);
    }
    for (const n of Object.values(PSE.wallmaps.ENTITIES)) if (r.entities.has(n) || a.has(n)) put(n, r.entities.get(n) || new Uint8Array(4));
    for (const [n, b] of r.pictures) put(n, b);
    if (r.table) put(PSE.world.MAP_TABLE, r.table);
    // The spawn loot says where new players start.
    if (a.has(G.FILE) && G.ours(a.get(G.FILE))) a.set(G.FILE, G.respawn(a.get(G.FILE), r.spawn));
  }
  // The level.dat of a save after "into": where people start, and what the game makes where the new world ends.
  const settle = (level, r) => PSE.players.patch(level, top => {
    const N = PSE.nbt, v = (top.Data || { v: top }).v;
    ['SpawnX', 'SpawnY', 'SpawnZ'].forEach((k, i) => { v[k] = N.I(r.spawn[i]); });
    v.RandomSeed = N.L(N.seed(r.seed));
    PSE.flatworld.apply(v, r.flat);
  });
  PSE.anyworld = { people, open, openFiles, openSession, convert, into, arrive, settle, level, fit, JAVA, NAMES };
})();
