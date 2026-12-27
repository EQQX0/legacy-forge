// Reads a Legacy Console Edition save from a PS3, Wii U, PS Vita or Switch and turns its world into PS4 chunks.
// The layouts were learned from the open-source LegacyEditor by zugebot (https://github.com/zugebot/LegacyEditor) and the Legacy-Docs.
// Xbox 360 (LZX) is recognised and refused with a message.
(() => {
  const PSE = (globalThis.PSE ||= {});
  // No real save unpacks to more than this, and no chunk to more than that.
  const MOST = 1 << 28, CHUNK = 1 << 22;
  async function inflate(bytes, kind, most = MOST) {
    const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream(kind)).getReader(), parts = [];
    let n = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if ((n += value.length) > most) { reader.cancel().catch(() => {}); throw new Error('Too big'); }
      parts.push(value);
    }
    const out = new Uint8Array(n);
    let p = 0;
    for (const x of parts) { out.set(x, p); p += x.length; }
    return out;
  }
  const utf16 = { le: new TextDecoder('utf-16le') };
  const swap = b => { const o = b.slice(); for (let i = 0; i + 1 < o.length; i += 2) { const t = o[i]; o[i] = o[i + 1]; o[i + 1] = t; } return o; };
  const viewOf = b => new DataView(b.buffer, b.byteOffset, b.byteLength);

  // The 4J file table: where it is, how many files, and every file's name, size and place.
  function header(buf, be) {
    if (!buf || buf.length < 12) return null;
    const d = viewOf(buf), ho = d.getUint32(0, !be), ne = d.getUint32(4, !be);
    if (ho < 12 || ho >= buf.length || ne < 1 || ne > 65536 || ho + ne * 144 > buf.length) return null;
    return { ho, ne, be };
  }
  function files(buf, h) {
    const d = viewOf(buf), out = new Map();
    for (let i = 0; i < h.ne; i++) {
      const e = h.ho + i * 144, name = (h.be ? utf16.le.decode(swap(buf.subarray(e, e + 128))) : utf16.le.decode(buf.subarray(e, e + 128))).replace(/\0[^]*$/, '');
      const size = d.getUint32(e + 128, !h.be), at = d.getUint32(e + 132, !h.be);
      if (at + size > buf.length) throw new Error('That save is damaged: a file in it runs past the end.');
      if (name) out.set(name, buf.subarray(at, at + size));
    }
    return out;
  }
  // When each file was written, in milliseconds as the console counts them: [[name, time]].
  function times(buf, h) {
    const d = viewOf(buf), names = [...files(buf, h).keys()], out = [];
    for (let i = 0; i < h.ne && names.length === h.ne; i++) out.push([names[i], Number(d.getBigUint64(h.ho + i * 144 + 136, !h.be))]);
    return out;
  }
  const tagged = (b, s) => [...s].every((c, i) => b[i] === c.charCodeAt(0));

  // The Vita packs runs of zeros: a zero byte is followed by how many there are. Null when it does not come out right.
  function unzero(b, size) {
    if (!size || size > MOST) return null;
    const out = new Uint8Array(size);
    let p = 0;
    for (let i = 0; i < b.length && p < size; i++) {
      if (b[i]) { out[p++] = b[i]; continue; }
      const n = b[++i];
      if (!n) return null;
      p += n;
    }
    return p === size ? out : null;
  }

  // Opens the save file as it comes off the console. Returns { kind, platform, be, ps3, files: Map name -> bytes, times }.
  async function open(bytes) {
    if (bytes.length < 16) throw new Error('That file is too small to be a save.');
    if (tagged(bytes, 'CON ') || tagged(bytes, 'PIRS')) throw new Error('That is an Xbox 360 save. Its compression is not supported here yet. Use a save from PS3, Wii U, Switch or PS4.');
    const d = viewOf(bytes), made = (kind, platform, h, buf) => ({ kind, platform, be: h.be, ps3: kind === 'ps3', files: files(buf, h), times: times(buf, h) });
    const zlib = (bytes[8] & 15) === 8 && !((bytes[8] * 256 + bytes[9]) % 31);
    if (zlib) {
      // Four bytes, the size, then zlib: Wii U (big endian), PS4, Switch and Windows (little endian).
      const inner = await inflate(bytes.subarray(8), 'deflate').catch(() => {
        // A Wii U keeps the room of a save that was bigger, so something can follow what is packed.
        const size = [d.getUint32(4), d.getUint32(4, true)].find(n => n > 11 && n < MOST && n / 1040 < bytes.length);
        return size ? PSE.inflate?.(bytes.subarray(8), size, false, true) : null;
      });
      const be = header(inner, true), le = header(inner, false);
      if (be && !le) return made('wiiu', 'Wii U', be, inner);
      if (le) return made('le', 'PS4, Switch or Windows', le, inner);
      if (inner) throw new Error('That does not look like a Minecraft Legacy Edition save.');
    }
    // PS3: the file table itself, or the same wrapped in a size and a deflate stream.
    const plain = header(bytes, true);
    if (plain) return made('ps3', 'PS3', plain, bytes);
    if (!d.getUint32(0)) {
      const inner = unzero(bytes.subarray(8), d.getUint32(4, true)), h = header(inner, false);
      if (h) return made('vita', 'PS Vita', h, inner);
    }
    for (const at of [12, 8]) for (const kind of ['deflate-raw', 'deflate']) {
      const buf = await inflate(bytes.subarray(at), kind).catch(() => null), h = header(buf, true);
      if (h) return made('ps3', 'PS3', h, buf);
    }
    const said = d.getUint32(4, true);
    if (zlib || (!d.getUint32(0) && said > 11 && said < MOST)) throw new Error('That save is damaged and could not be decompressed.');
    throw new Error('That does not look like a Minecraft Legacy Edition save. If it came from a PS3 or PS4, decrypt it first.');
  }

  // What the world is called, from the file beside a Wii U or Switch save: the name, and then its picture.
  function title(ext) {
    const wide = n => ext.length > n + 8 && ext[n] === 0x89 && ext[n + 1] === 0x50 && ext[n + 2] === 0x4e, d = viewOf(ext);
    let out = '';
    if (wide(256)) for (let i = 0; i < 256; i += 2) { const c = d.getUint16(i); if (!c) break; out += String.fromCharCode(c); }
    else if (wide(520)) for (let i = 0; i < 512; i += 4) { const c = d.getUint32(i, true); if (!c || c > 0x10ffff) break; out += String.fromCodePoint(c); }
    return out;
  }

  // Run-length coding some consoles put on chunks: 255 starts a run, anything else is itself.
  function unrle(src, size) {
    if (size > CHUNK) throw new Error('A chunk is damaged');
    const out = new Uint8Array(size);
    let o = 0;
    for (let i = 0; i < src.length && o < size;) {
      const c = src[i++];
      if (c !== 255) { out[o++] = c; continue; }
      if (i >= src.length) break;
      const n = src[i++], b = n < 3 ? 255 : src[i++];
      if (o + n + 1 > size) throw new Error('A chunk is damaged');
      out.fill(b, o, o + n + 1); o += n + 1;
    }
    if (o < size) throw new Error('A chunk is damaged');
    return out;
  }
  // most: no more than this may come out.
  async function unzip(body, ps3, most) {
    // The PS3 leaves out the two bytes zlib starts with, but not the checksum it ends with.
    const whole = ps3 ? new Uint8Array(body.length + 2) : body;
    if (ps3) { whole[0] = 0x78; whole[1] = 0x9c; whole.set(body, 2); }
    const got = PSE.inflate?.(whole, most, true, true);
    if (got) return got;
    for (const [b, kind] of ps3 ? [[whole, 'deflate'], [body, 'deflate-raw']] : []) { try { return await inflate(b, kind, most); } catch { /* some are zlib */ } }
    return inflate(body, 'deflate', most);
  }
  // Every chunk in a region file, still in the form the console wrote it: { slot, payload }. bad(): called for each one that cannot be read.
  async function* chunksOf(region, save, bad = () => {}) {
    const d = viewOf(region), be = save.be, head = save.ps3 ? 12 : 8, seen = new Set();
    for (let e = 0; e < 1024 && e * 4 + 4 <= region.length; e++) {
      const entry = d.getUint32(e * 4, !be), sector = entry >>> 8;
      if (!entry) continue;
      // Two chunks never share a place. A damaged table can name one a thousand times.
      if (seen.has(sector)) { bad(); continue; }
      seen.add(sector);
      if (sector < 2 || sector * 4096 + head > region.length) { bad(); continue; }
      const at = sector * 4096, word = d.getUint32(at, !be), size = word & 0x0fffffff, dec = d.getUint32(at + 4, !be);
      if (!size && !dec) continue;
      if (!size || !dec || dec > CHUNK || at + head + size > region.length) { bad(); continue; }
      let payload;
      try {
        payload = await unzip(region.subarray(at + head, at + head + size), save.ps3, word >>> 31 ? dec * 2 + 16 : dec);
        if (word >>> 31) payload = unrle(payload, dec);
      } catch { bad(); continue; }
      yield { slot: e, payload };
    }
  }
  const dimOf = name => (/DIM-1/.test(name) ? -1 : /DIM1/.test(name) ? 1 : 0);
  const regionName = /r\.(-?\d+)\.(-?\d+)\.mcr$/;

  // ---- Chunks ----
  // Old saves number their items, and call mobs and chests by names without "minecraft:". Those are read as the ones of an old Java world are.
  const numbered = t => (t?.t === 9 ? t.v.some(numbered) : t?.t === 10 ? (t.v.id?.t === 2 && !!t.v.Count) || Object.values(t.v).some(numbered) : false);
  const ours = t => t.v.id?.t === 8 && /^minecraft:/.test(t.v.id.v) && !numbered(t);
  const plain = t => PSE.javaworld.nbt(PSE.nbt.write('', t));
  // Sorts what lives in a chunk: what the PS4 can keep as it is, and what has to be made anew.
  function sort(list, x, z, found) {
    if (!found || !list?.length) return;
    const old = [];
    for (const t of list) if (t?.t === 10) { if (ours(t)) found.tags.set(x + ':' + z, [...(found.tags.get(x + ':' + z) || []), t]); else old.push(plain(t)); }
    if (!old.length) return;
    found.mobs.push(...PSE.mobs.fromJava(old, 0, found.lost));
    found.frames.push(...PSE.wallmaps.javaFrames(old, 0));
  }
  const tilesOf = list => (list || []).map(t => {
    if (t?.t !== 10) return null;
    if (ours(t)) return t;
    const p = plain(t);
    return PSE.javachunk.tile(p, [p.x, p.y, p.z]);
  }).filter(Boolean);
  const cap = a => (a?.length === 256 ? Uint8Array.from(a) : new Uint8Array(256).fill(1));

  // A chunk of tags, from the first years: every block a byte, x * 2048 + z * 128 + y, and the upper half after the lower one.
  function fromTags(payload, dim, found) {
    const root = PSE.nbt.read(payload).tag, v = (root.v.Level || root).v, ids = v.Blocks?.v, dat = v.Data?.v;
    if (!ids || (ids.length !== 32768 && ids.length !== 65536) || !v.xPos || !v.zPos) return null;
    const blocks = new Uint16Array(65536);
    for (let k = 0; k < ids.length; k++) {
      const id = ids[k] & 255;
      if (id) blocks[((k >> 15) * 128 + (k & 127)) * 256 + ((k >> 7) & 15) * 16 + ((k >> 11) & 15)] = (id << 4) | (dat ? (dat[k >> 1] >> (k & 1 ? 4 : 0)) & 15 : 0);
    }
    // The light the game worked out goes along: it knows what stands in the chunks around this one.
    const kept = list => {
      if (list?.length !== ids.length / 2) return null;
      const out = new Uint8Array(65536);
      for (let k = 0; k < ids.length; k++) out[((k >> 15) * 128 + (k & 127)) * 256 + ((k >> 7) & 15) * 16 + ((k >> 11) & 15)] = (list[k >> 1] >> (k & 1 ? 4 : 0)) & 15;
      return out;
    }, sky = kept(v.SkyLight?.v), light = kept(v.BlockLight?.v);
    if (sky && ids.length === 32768 && dim === 0) sky.fill(15, 32768);
    return anew(v.xPos.v, v.zPos.v, blocks, cap(v.Biomes?.v), v, dim, found, sky && light && { sky, light });
  }
  // Versions 8 to 11, before the Aquatic update: two halves of 512 grids of 4 by 4 by 4, a grid being one block, or a list of the kinds and a short number for each, or 64 blocks.
  function fromGrids(c, dim, found) {
    const v = viewOf(c), version = v.getUint16(0), blocks = new Uint16Array(65536), L = PSE.legacychunk;
    let p = version > 8 ? 26 : 18;
    for (let half = 0; half < 2; half++) {
      const size = v.getUint32(p), b = c.subarray(p + 4, p + 4 + size);
      if (p + 4 + size > c.length || (size && size < 1024)) return null;
      p += 4 + size;
      if (!size) continue;
      for (let g = 0; g < 512; g++) {
        const b0 = b[g * 2], b1 = b[g * 2 + 1], word = b0 | (b1 << 8), f = word & 3, at = 1024 + (word >> 2) * 2, one = (word & 7) === 7;
        const bits = 1 << f, kinds = 1 << bits, o = (half * 128 + (g & 31) * 4) * 256 + ((g >> 5) & 3) * 64 + (g >> 7) * 4;
        if (!one && at + (f === 3 ? 64 : kinds + bits * 8) > size) return null;
        for (let i = 0; i < 64; i++) {
          const id = one ? b1 : f === 3 ? b[at + i] : b[at + ((b[at + kinds + ((i * bits) >> 3)] >> ((i * bits) & 7)) & (kinds - 1))];
          if (id) blocks[o + (i & 3) * 256 + ((i >> 2) & 3) * 16 + (i >> 4)] = id << 4;
        }
      }
    }
    const lists = [];
    for (let k = 0; k < 6; k++) {
      const n = v.getUint32(p) + 1, end = p + 4 + n * 128;
      if (n > 129 || end > c.length) return null;
      lists.push({ idx: c.subarray(p + 4, p + 132), planes: c.subarray(p + 132, end) });
      p = end;
    }
    const data = new Uint8Array(65536);
    L.unstore(lists[0], data, 0); L.unstore(lists[1], data, 32768);
    for (let i = 0; i < 65536; i++) if (blocks[i]) blocks[i] |= data[i];
    const sky = new Uint8Array(65536), light = new Uint8Array(65536);
    L.unstore(lists[2], sky, 0); L.unstore(lists[3], sky, 32768); L.unstore(lists[4], light, 0); L.unstore(lists[5], light, 32768);
    if (p + 514 > c.length) return null;
    const tags = c.length > p + 514 ? PSE.nbt.read(c.subarray(p + 514)).tag.v : {};
    return anew(v.getInt32(2), v.getInt32(6), blocks, c.slice(p + 258, p + 514), tags, dim, found, { sky, light });
  }
  function anew(x, z, blocks, biomes, tags, dim, found, own) {
    const L = PSE.legacychunk, lit = own || L.light(blocks, null);
    sort(tags.Entities?.v, x, z, found);
    return L.encode({ x, z, blocks, sky: lit.sky, light: lit.light, heights: L.heights(blocks), biomes, tiles: tilesOf(tags.TileEntities?.v) });
  }
  // Takes the mobs out of a chunk that has them in it. The PS4 keeps them in files of their own.
  function emptied(raw, found) {
    const at = PSE.legacychunk.tagsAt(raw), N = PSE.nbt, r = N.read(raw.subarray(at)), v = r.tag.v;
    if (!v.Entities && v.SpawnAreas) return raw;
    const d = viewOf(raw);
    sort(v.Entities?.v, d.getInt32(4), d.getInt32(8), found);
    delete v.Entities;
    v.SpawnAreas ||= N.List(0, []);
    const tail = N.write(r.name, r.tag), out = new Uint8Array(at + tail.length);
    out.set(raw.subarray(0, at)); out.set(tail, at);
    return out;
  }
  // One chunk's bytes as the PS4 keeps them, or null when it is none. found: { tags, mobs, frames, lost } to put what lives in it into.
  function toPS4(payload, dim, found) {
    if (payload[0] === 0x0a) return fromTags(payload, dim, found);
    const version = (payload[0] << 8) | payload[1];
    if (version >= 8 && version <= 11) return fromGrids(payload, dim, found);
    if (version !== 12 && version !== 13) return null;
    const raw = version === 13 ? payload : PSE.legacychunk.lifted(payload);
    return found && PSE.legacychunk.whole(raw) && PSE.legacychunk.listed(raw) ? emptied(raw, found) : raw;
  }

  // Where what lives in the chunks is put while they are read, and then the entity files the PS4 has for it. out: the chunks by dimension.
  const finds = strays => Object.fromEntries([0, -1, 1].map(d => [d, { tags: new Map(), mobs: [], frames: [], lost: strays }]));
  function filed(found, out, strays) {
    const entities = new Map(), by = Object.fromEntries([0, -1, 1].map(d => [d, PSE.mobs.byChunk(found[d].mobs)])), miss = n => strays.set(n, (strays.get(n) || 0) + 1);
    PSE.wallmaps.toConsole(entities, [], Object.fromEntries([0, -1, 1].map(d => [d, found[d].frames])), out, (d, x, z) => {
      const k = x + ':' + z;
      return [...(found[d].tags.get(k) || []), ...(by[d].get(k) || []).map(m => PSE.mobs.toConsoleTag(m, d, true, miss)).filter(Boolean)];
    });
    return entities;
  }
  // save: from open(). opts: { size, hellScale, onProgress, cancelled }. Returns the same as PSE.javaconvert.convert,
  // with entities: Map of the entity files the PS4 has for what lived in the chunks, damaged: chunks that could not be read, and strays: Map of mobs left behind.
  async function convert(save, opts = {}) {
    const { size = 54, hellScale = 3, onProgress = () => {}, cancelled = () => false, keepRaw = false } = opts, J = PSE.javaconvert;
    const limit = dim => { const n = dim === 0 ? size : dim === -1 ? Math.floor(size / hellScale) : 18; return { lo: -Math.floor(n / 2), n }; };
    const names = [...save.files.keys()].filter(n => regionName.test(n));
    if (!names.length) throw new Error('That save has no world in it.');
    const strays = new Map(), found = finds(strays);
    const out = { 0: [], '-1': [], 1: [] }, time = Math.floor(Date.now() / 1000) >>> 0;
    let count = 0, done = 0, damaged = 0, turn = performance.now();
    for (const name of names) {
      onProgress(done++, names.length, `${count} chunks`);
      await new Promise(r => setTimeout(r));
      const dim = dimOf(name), { lo, n } = limit(dim);
      for await (const { payload } of chunksOf(save.files.get(name), save, () => damaged++)) {
        if (cancelled()) throw Object.assign(new Error('Cancelled'), { cancelled: true });
        if (performance.now() - turn > 40) { await new Promise(r => setTimeout(r)); turn = performance.now(); }
        let raw = null;
        try { raw = toPS4(payload, dim, found[dim]); } catch { /* counted below */ }
        if (!raw || !PSE.legacychunk.whole(raw)) { damaged++; continue; }
        const v = viewOf(raw), x = v.getInt32(4), z = v.getInt32(8);
        if (x < lo || x >= lo + n || z < lo || z >= lo + n) continue;
        out[dim].push(keepRaw ? { x, z, time, raw } : { x, z, time, bytes: await J.stored(raw) });
        count++;
      }
    }
    if (!count && damaged) throw new Error('That save is damaged and could not be decompressed.');
    onProgress(names.length, names.length, `${count} chunks`);
    const entities = filed(found, out, strays);
    const files = [];
    if (!keepRaw) for (const dim of [0, -1, 1]) files.push(...J.regionFiles(dim, out[dim]));
    return { files, chunks: count, unknown: new Map(), spawn: null, shift: [0, 0], level: save.files.get('level.dat'), raws: keepRaw ? out : null, entities, damaged, strays };
  }
  PSE.consolesave = { open, convert, unrle, unzero, title, toPS4, finds, filed, chunksOf, header, files };
})();
