// Writes a world as a save for another console: Wii U, Switch, PS Vita or PS3.
// The layouts were learned from the open-source LegacyEditor by zugebot (https://github.com/zugebot/LegacyEditor) and the Legacy-Docs.
// All four stopped at the Aquatic update, so what the PS4 got later becomes the nearest they have.
(() => {
  const PSE = (globalThis.PSE ||= {});
  const squash = async (bytes, kind) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream(kind))).arrayBuffer());
  // be: big endian. inside: mobs are kept in the chunk they stand in, and not in files of their own.
  const TARGETS = {
    wiiu: { name: 'Wii U', file: 'My-Wii-U-world.zip', be: true, inside: true },
    switch: { name: 'Switch', file: 'My-Switch-world.zip', be: false, inside: false },
    ps3: { name: 'PS3', file: 'My-PS3-world.zip', be: true, inside: true, ps3: true },
    vita: { name: 'PS Vita', file: 'My-PS-Vita-world.zip', be: false, inside: true },
  };
  // The consoles count from the year 1.
  const YEAR_1 = 62135596800000;
  const hasRegion = n => /r\.-?\d+\.-?\d+\.mcr$/.test(n);
  const regionFile = (dim, rx, rz) => `${dim === -1 ? 'DIM-1' : dim === 1 ? 'DIM1/' : ''}r.${rx}.${rz}.mcr`;
  const ENTITIES = { 0: 'entities.dat', '-1': 'DIM-1entities.dat', 1: 'DIM1/entities.dat' };

  // ---- What came after the Aquatic update ----
  const LAST = 318, WET = 0x800, bare = s => String(s || '').replace(/^minecraft:/, '');
  const has = id => id <= LAST;
  // [number, data] of the nearest block these consoles have, or null when they have the block itself. A third value: nothing is near, so it is stone.
  function older(id, d, x, y, z) {
    if (id === 139) return d > 1 ? [139, 0] : null;
    if (id === 38) return d > 8 ? [38, 0] : null;
    if (id === 181 || id === 182 || id === 204 || id === 205) { const s = PSE.javawrite.slab(id, d); return s && (s[0] !== id || s[1] !== d) ? s : null; }
    if (has(id)) return null;
    return PSE.items.standIn(id, d, x, y, z) || PSE.javawrite.near(id, d, has) || [1, 0, true];
  }
  const LATE_ITEM = /^(crossbow|sweet_berries|suspicious_stew|leather_horse_armor|smoothstone|(.+_)?banner_pattern|(panda|pillager|ravager|cat|fox|wandering_trader|trader_llama)_spawn_egg)$/;
  const late = i => { const n = bare(i.v.id.v); if (LATE_ITEM.test(n) || (n === 'spawn_egg' && LATE_MOB.has(bare(i.v.tag?.v.EntityTag?.v.id?.v)))) return true; const b = PSE.javablocks?.lookup('minecraft:' + (PSE.items.newer(n, i.v.Damage?.v || 0) || n), {}); return !!b && b[0] > LAST && b[0] !== 260; };
  const isItem = t => t?.t === 10 && t.v.id?.t === 8 && !!t.v.Count;
  // Takes the items out of a tag that these consoles do not have. Returns whether there were any.
  function clean(tag, lost) {
    let any = false;
    // Every sign was oak and four dyes were something else before.
    const old = i => { const n = bare(i.v.id.v); if (/^sign_|._sign$/.test(n)) i.v.id = PSE.nbt.Str('minecraft:sign'); if (n === 'dye' && i.v.Damage?.v > 15) i.v.Damage = PSE.nbt.S(PSE.items.OLD_DYE[i.v.Damage.v] ?? 0); return true; };
    const drop = i => { if (!isItem(i) || (old(i) && !late(i))) return false; const n = bare(i.v.id.v); lost?.set(n, (lost.get(n) || 0) + (Number(i.v.Count.v) || 1)); return (any = true); };
    const walk = t => {
      // A deal of a villager needs all its parts.
      if (t?.t === 9 && t.v.length) { const kept = t.v.filter(c => !drop(c) && !(c?.t === 10 && c.v.buy && ['buy', 'buyB', 'sell'].some(k => drop(c.v[k])))); if (kept.length < t.v.length) { t.v = kept; if (!kept.length) t.it = 0; } t.v.forEach(walk); }
      if (t?.t === 10) for (const [k, c] of Object.entries(t.v)) if (drop(c)) delete t.v[k]; else walk(c);
    };
    walk(tag);
    return any;
  }
  const LATE_MOB = new Set(['panda', 'pillager', 'ravager', 'fox', 'wandering_trader', 'illusion_illager']), SAME_MOB = { cat: 'ocelot', trader_llama: 'llama' };
  function mobs(list, lost, miss) {
    return list.filter(e => {
      const id = bare(e?.v?.id?.v);
      if (LATE_MOB.has(id)) { miss(id); return false; }
      if (SAME_MOB[id]) e.v.id = PSE.nbt.Str('minecraft:' + SAME_MOB[id]);
      if (e.v.Passengers?.v.length) { const on = mobs(e.v.Passengers.v, lost, miss); if (on.length) e.v.Passengers.v = on; else delete e.v.Passengers; }
      clean(e, lost);
      return true;
    });
  }
  // A spawner of a mob these consoles lack makes the next one in its list, or pigs, which is what a spawner without a mob makes.
  function spawner(t, lost, miss) {
    const list = t.v.SpawnPotentials?.v || [], kept = list.filter(p => p.v?.Entity?.t !== 10 || mobs([p.v.Entity], lost, miss).length);
    if (kept.length < list.length) { if (kept.length) t.v.SpawnPotentials.v = kept; else delete t.v.SpawnPotentials; }
    if (t.v.SpawnData?.t === 10 && !mobs([t.v.SpawnData], lost, miss).length) t.v.SpawnData = kept[0]?.v.Entity || PSE.nbt.C({ id: PSE.nbt.Str('minecraft:pig') });
  }
  const TILE = { barrel: 'chest', blastfurnace: 'furnace', blast_furnace: 'furnace', smoker: 'furnace' }, NO_TILE = new Set(['bell', 'lectern', 'campfire']);

  // ---- Chunks ----
  // A PS4 chunk as these consoles keep it: version 12, which is the same without two bytes, and with its mobs after the blocks.
  function chunk(raw, entities, unknown, lost, miss = () => {}) {
    const L = PSE.legacychunk, N = PSE.nbt, count = id => { const n = PSE.blockInfo?.name(id) || 'Block ' + id; unknown?.set(n, (unknown.get(n) || 0) + 1); };
    const c = L.decode(raw);
    let changed = false;
    for (const layer of [c.blocks, c.liquid]) for (let i = 0; i < 65536; i++) {
      const w = layer[i];
      if (!w || w === 0xffff) continue;
      const id = (w >> 4) & 0x7ff;
      if (id <= LAST && id !== 139 && id !== 38 && id !== 181 && id !== 182 && id !== 204 && id !== 205) continue;
      const to = older(id, w & 15, i & 15, i >> 8, (i >> 4) & 15);
      if (!to) continue;
      layer[i] = to[0] ? (((to[0] | ((w >> 4) & WET)) << 4) | to[1]) : (w >> 4) & WET ? 9 << 4 : 0;
      if (!to[0]) c.liquid[i] = 0;
      changed = true;
      // Only what became stone, water or nothing is told.
      if (to[2] || !to[0] || to[0] === 9) count(id);
    }
    let r = null;
    try { r = c.nbt.length ? N.read(c.nbt) : null; } catch { /* a damaged list is left out */ }
    const v = r?.tag.v || {}, tiles = (v.TileEntities?.v || []).filter(t => t?.t === 10 && !NO_TILE.has(bare(t.v.id?.v)));
    for (const t of tiles) { const to = TILE[bare(t.v.id?.v)]; if (to) t.v.id = N.Str('minecraft:' + to); if (/^mob_?spawner$/i.test(bare(t.v.id?.v))) spawner(t, lost, miss); clean(t, lost); }
    const list = l => N.List(l.length ? 10 : 0, l);
    const tail = N.write('', N.C({ Entities: list(entities), TileEntities: list(tiles), TileTicks: v.TileTicks?.v.length ? v.TileTicks : list([]) }));
    const all = changed ? L.encode({ ...c, tiles: [], head: c.head, time: new DataView(raw.buffer, raw.byteOffset).getBigInt64(12) }) : raw, end = L.tagsAt(all);
    const out = new Uint8Array(end - 2 + tail.length);
    out[1] = 12; out.set(all.subarray(4, end), 2); out.set(tail, end - 2);
    return out;
  }
  // The run-length coding every chunk gets before it is packed.
  function rle(b) {
    const out = new Uint8Array(b.length * 2);
    let o = 0;
    for (let i = 0; i < b.length;) {
      const c = b[i];
      let n = 1;
      while (n < 256 && b[i + n] === c) n++;
      if (n > 3) { out[o++] = 255; out[o++] = n - 1; out[o++] = c; } else if (c === 255) { out[o++] = 255; out[o++] = n - 1; } else for (let k = 0; k < n; k++) out[o++] = c;
      i += n;
    }
    return out.slice(0, o);
  }
  // A chunk with the words before it: how long it is packed, and unpacked. The highest bit says it is run-length coded, the next that it is of the newer kind.
  async function stored(raw, t) {
    const coded = rle(raw), z = await squash(coded, 'deflate'), head = t.ps3 ? 12 : 8, body = t.ps3 ? z.subarray(2) : z, b = new Uint8Array(head + body.length), v = new DataView(b.buffer);
    v.setUint32(0, (body.length | 0xc0000000) >>> 0, !t.be); v.setUint32(4, raw.length, !t.be);
    if (t.ps3) v.setUint32(8, coded.length, !t.be);
    b.set(body, head);
    return b;
  }
  // One region file from chunks (each { x, z, bytes, time }), in the console's byte order.
  function region(chunks, t) {
    const head = new Uint8Array(8192), d = new DataView(head.buffer), parts = [];
    let sector = 2;
    for (const c of chunks) {
      const n = Math.ceil(c.bytes.length / 4096), slot = (c.x & 31) + (c.z & 31) * 32;
      if (n > 255) throw new Error('A chunk got too big to save');
      d.setUint32(slot * 4, ((sector << 8) | n) >>> 0, !t.be);
      d.setUint32(4096 + slot * 4, (c.time || 0) >>> 0, !t.be);
      parts.push([sector, c.bytes]); sector += n;
    }
    const out = new Uint8Array(sector * 4096);
    out.set(head);
    for (const [s, b] of parts) out.set(b, s * 4096);
    return out;
  }
  // The table of files around everything: { ho, count, version } and 144 bytes a file. when(name): when it was written, in milliseconds.
  function table(list, be, version = 12, when = () => 0) {
    const ho = 12 + list.reduce((s, [, b]) => s + b.length, 0), out = new Uint8Array(ho + list.length * 144), d = new DataView(out.buffer);
    d.setUint32(0, ho, !be); d.setUint32(4, list.length, !be); d.setInt16(8, version, !be); d.setInt16(10, version, !be);
    let at = 12;
    list.forEach(([name, bytes], i) => {
      out.set(bytes, at);
      const e = ho + i * 144;
      for (let k = 0; k < Math.min(name.length, 63); k++) d.setUint16(e + k * 2, name.charCodeAt(k), !be);
      d.setUint32(e + 128, bytes.length, !be); d.setUint32(e + 132, at, !be); d.setBigUint64(e + 136, BigInt(when(name)), !be);
      at += bytes.length;
    });
    return out;
  }
  const wrapped = async (inner, be) => {
    const z = await squash(inner, 'deflate'), out = new Uint8Array(8 + z.length), d = new DataView(out.buffer);
    d.setUint32(4, inner.length, !be);
    out.set(z, 8);
    return out;
  };
  // As the Vita packs it: every run of zeros is a zero and how many there are.
  function zeros(inner) {
    let size = 8;
    for (let i = 0; i < inner.length;) { if (inner[i]) { size++; i++; continue; } let n = 1; while (n < 255 && inner[i + n] === 0) n++; size += 2; i += n; }
    const out = new Uint8Array(size);
    new DataView(out.buffer).setUint32(4, inner.length, true);
    let o = 8;
    for (let i = 0; i < inner.length;) { if (inner[i]) { out[o++] = inner[i++]; continue; } let n = 1; while (n < 255 && inner[i + n] === 0) n++; o++; out[o++] = n; i += n; }
    return out;
  }

  // ---- The files around it ----
  // The name of the world and its picture, as the load menu of a Wii U or Switch reads them.
  function labelled(platform, name, picture, now) {
    const wide = platform === 'switch', head = new Uint8Array(wide ? 520 : 256), d = new DataView(head.buffer);
    if (wide) { [...name].slice(0, 127).forEach((c, i) => d.setUint32(i * 4, c.codePointAt(0), true)); d.setBigUint64(512, BigInt(Math.floor(now / 1000)), true); }
    else for (let i = 0; i < Math.min(127, name.length); i++) d.setUint16(i * 2, name.charCodeAt(i));
    const out = new Uint8Array(head.length + picture.length);
    out.set(head); out.set(picture, head.length);
    return out;
  }
  const TITLE = 'BLES01976', bytesOf = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  function param(folder, name) {
    const n = v => { const b = new Uint8Array(4); b[0] = v; return b; }, num = 0x404, text = 0x204;
    while (new TextEncoder().encode(name).length > 127) name = [...name].slice(0, -1).join('');
    return PSE.sfo.make([['*GAMEDATA', num, 4, n(0)], ['*ICON0.PNG', num, 4, n(0)], ['*METADATA', num, 4, n(1)], ['*THUMB', num, 4, n(0)], ['ACCOUNT_ID', 4, 16, new Uint8Array(16).fill(48)], ['ATTRIBUTE', num, 4, n(0)],
      ['CATEGORY', text, 4, 'SD'], ['DETAIL', text, 1024, ' '], ['PARAMS', text, 1024, ''], ['PARAMS2', text, 12, ''], ['PARENTAL_LEVEL', num, 4, n(0)], ['RPCS3_BLIST', text, 36, 'ICON0.PNG/METADATA/THUMB/GAMEDATA'],
      ['SAVEDATA_DIRECTORY', text, 32, folder], ['SAVEDATA_LIST_PARAM', text, 8, '0'], ['SUB_TITLE', text, 128, name], ['TITLE', text, 128, `Minecraft: PlayStation\u00ae3 Edition (${TITLE})`]]);
  }
  const STEPS = {
    switch: ['You need a Switch that can run homebrew and JKSV.', 'Make a new world in Minecraft and back up that save with JKSV.', 'Replace its .dat, .ext and .sub with the ones in this zip. Keep the names the save already has.', 'Restore the save with JKSV.'],
    wiiu: ['You need a Wii U that can run homebrew and SaveMii.', 'Make a new world in Minecraft and back up that save with SaveMii.', 'Replace the world file and its .ext with the two in this zip. Keep the names the save already has.', 'Restore the save with SaveMii.'],
    vita: ['You need a Vita that can run homebrew and VitaShell.', 'Make a new world in Minecraft and open its decrypted save folder in VitaShell.', 'Replace GAMEDATA.bin and THUMBDATA.bin with the ones in this zip.', 'Close VitaShell and start Minecraft.'],
    ps3: ['In RPCS3, choose File, then Open Data Directory.', 'Put the save folder of this zip in dev_hdd0 > home > 00000001 > savedata.', 'Start Minecraft in RPCS3 and load the world.', 'A real PS3 only takes the save after a separate tool has signed it for your account.'],
  };
  function steps(platform) {
    const say = PSE.lang?.said || (s => s), title = say(`Put this world on your ${TARGETS[platform].name}`);
    return new TextEncoder().encode([title, '', ...STEPS[platform].map((s, i) => `${i + 1}. ${say(s)}`), ''].join('\r\n'));
  }

  // chunks: { 0: [{ x, z, raw, time }], '-1': [...], 1: [...] } with raw in the PS4 form. files: Map name -> bytes, the rest of the save.
  // name, seed, menu: as in PSE.ps4save.make. picture: the world's THUMB. unknown, lost: Maps that count blocks and items these consoles do not have. onStray(name): a mob left behind. times: when the files were written, which tells who hosts it.
  // Returns { name, bytes: a zip, platform }.
  async function build(platform, { chunks, files = new Map(), name = 'World', seed = '0', menu = {}, picture = null, unknown = null, lost = null, onStray = () => {}, onProgress = () => {}, now = new Date(), times = [] }) {
    const t = TARGETS[platform], N = PSE.nbt;
    if (!t) throw new Error('Unknown console ' + platform);
    const list = new Map([...files].filter(([n]) => !hasRegion(n))), living = {};
    for (const [dim, file] of Object.entries(ENTITIES)) {
      living[dim] = new Map();
      let e = { chunks: [], tail: new Uint8Array(0) };
      try { if (list.get(file)?.length > 4) e = PSE.entities.read(list.get(file)); } catch { /* a damaged file has nobody to bring */ }
      for (const k of e.chunks) {
        const all = mobs(k.tag.v.Entities?.v || [], lost, onStray), at = k.x + ':' + k.z;
        if (all.length) k.tag.v.Entities.v = all; else k.tag.v.Entities = N.List(0, []);
        if (all.length) living[dim].set(at, [...(living[dim].get(at) || []), ...all]);
      }
      if (t.inside) list.delete(file); else list.set(file, e.chunks.length ? PSE.entities.write({ chunks: e.chunks, tail: new Uint8Array(0) }) : new Uint8Array(4));
    }
    for (const [n, b] of list) if (/^(players\/.+|[PN]_.+)\.dat$/.test(n)) {
      try { const r = N.read(b); if (clean(r.tag, lost)) list.set(n, N.write(r.name, r.tag)); } catch { /* a damaged player file stays as it is */ }
    }
    // The moats of bigger worlds are not known where worlds are always Classic.
    if (t.inside && list.has('level.dat')) try {
      const r = N.read(list.get('level.dat')), v = (r.tag.v.Data || r.tag).v;
      for (const k of ['SmallMoat', 'MediumMoat', 'ClassicMoat']) delete v[k];
      list.set('level.dat', N.write(r.name, r.tag));
    } catch { /* one that cannot be read goes as it is */ }

    const groups = new Map(), all = { 0: [], '-1': [], 1: [] }, total = [0, -1, 1].reduce((s, d) => s + (chunks[d]?.length || 0), 0);
    let done = 0, turn = performance.now();
    for (const dim of [0, -1, 1]) for (const c of chunks[dim] || []) {
      const raw = chunk(c.raw, t.inside ? living[dim].get(c.x + ':' + c.z) || [] : [], unknown, lost, onStray), made = { x: c.x, z: c.z, time: c.time || 0, bytes: await stored(raw, t) };
      const key = `${dim}:${c.x >> 5}:${c.z >> 5}`;
      if (!groups.has(key)) groups.set(key, { dim, rx: c.x >> 5, rz: c.z >> 5, list: [] });
      groups.get(key).list.push(made); all[dim].push(made); done++;
      if (performance.now() - turn > 40) { onProgress(done, total); await new Promise(r => setTimeout(r)); turn = performance.now(); }
    }
    if (platform !== 'switch') for (const g of groups.values()) list.set(regionFile(g.dim, g.rx, g.rz), region(g.list, t));
    const known = new Map(times), inner = table([...list], t.be, 12, n => known.get(n) || now.getTime() + YEAR_1), stamp = PSE.ps4save.stamp(now), out = [];
    const base = picture || PSE.ps4save.picture(), thumb = PSE.thumb.write(base, menu, seed) || base;
    if (platform === 'wiiu') out.push([stamp, await wrapped(inner, true)], [stamp + '.ext', labelled(platform, name, thumb, now.getTime())]);
    if (platform === 'switch') {
      out.push([stamp + '.dat', await wrapped(inner, false)], [stamp + '.ext', labelled(platform, name, thumb, now.getTime())]);
      for (const dim of [0, -1, 1]) for (const f of PSE.javaconvert.regionFiles(dim, all[dim])) out.push([`${stamp}.sub/${f.name}`, f.bytes]);
    }
    if (platform === 'vita') out.push([`PCSB00560--${stamp}/GAMEDATA.bin`, zeros(inner)], [`PCSB00560--${stamp}/THUMBDATA.bin`, thumb]);
    if (platform === 'ps3') {
      const folder = `${TITLE}--${stamp}`, meta = new Uint8Array(20), d = new DataView(meta.buffer);
      [3, inner.length, thumb.length, PSE.thumb.crc32(inner), PSE.thumb.crc32(thumb)].forEach((n, i) => d.setUint32(i * 4, n));
      out.push([`${folder}/GAMEDATA`, inner], [`${folder}/THUMB`, thumb], [`${folder}/METADATA`, meta], [`${folder}/PARAM.SFO`, param(folder, name)], [`${folder}/ICON0.PNG`, bytesOf(PSE.ps4blank.icon)]);
    }
    return { name: t.file, bytes: PSE.zip.make([{ name: 'Steps.txt', bytes: steps(platform) }, ...out.map(([name, bytes]) => ({ name, bytes }))]), platform: t.name };
  }
  PSE.consolewrite = { build, TARGETS, region, table, wrapped, zeros, rle, older };
})();
