// Reads a Legacy Console Edition save from another console and turns its world into PS4 region files.
// The container layouts, compression and chunk versions follow the open-source LegacyEditor by zugebot
// (GPL-3.0, https://github.com/zugebot/LegacyEditor) and the Legacy-Docs. Only the zlib family (PS3, Wii U, PS4, Switch,
// Windows) is read; Xbox 360 (LZX) and Vita (its own RLE) are recognised and refused with a message.
(() => {
  const PSE = (globalThis.PSE ||= {});
  const inflate = async (bytes, kind) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream(kind))).arrayBuffer());
  const utf16 = { le: new TextDecoder('utf-16le') };
  const swap = b => { const o = b.slice(); for (let i = 0; i + 1 < o.length; i += 2) { const t = o[i]; o[i] = o[i + 1]; o[i + 1] = t; } return o; };

  // The 4J file table: where it is, how many files, and every file's name, size and place.
  function header(buf, be) {
    if (buf.length < 12) return null;
    const d = new DataView(buf.buffer, buf.byteOffset, buf.byteLength), ho = d.getUint32(0, !be), ne = d.getUint32(4, !be);
    if (ho < 12 || ho >= buf.length || ne < 1 || ne > 65536 || ho + ne * 144 > buf.length) return null;
    return { ho, ne, be };
  }
  function files(buf, h) {
    const d = new DataView(buf.buffer, buf.byteOffset, buf.byteLength), out = new Map();
    for (let i = 0; i < h.ne; i++) {
      const e = h.ho + i * 144, name = (h.be ? utf16.le.decode(swap(buf.subarray(e, e + 128))) : utf16.le.decode(buf.subarray(e, e + 128))).replace(/\0+$/, '');
      const size = d.getUint32(e + 128, !h.be), at = d.getUint32(e + 132, !h.be);
      if (at + size > buf.length) throw new Error('That save is damaged: a file in it runs past the end.');
      if (name) out.set(name, buf.subarray(at, at + size));
    }
    return out;
  }
  const tagged = (b, s) => [...s].every((c, i) => b[i] === c.charCodeAt(0));

  // Opens the save file as it comes off the console. Returns { platform, be, ps3, files: Map name -> bytes }.
  async function open(bytes) {
    if (bytes.length < 16) throw new Error('That file is too small to be a save.');
    if (tagged(bytes, 'CON ') || tagged(bytes, 'PIRS')) throw new Error('That is an Xbox 360 save. Its compression is not supported here yet. Use a save from PS3, Wii U, Switch or PS4.');
    let inner = null, platform = null, ps3 = false;
    if (bytes[8] === 0x78) {
      // Four bytes, the size, then zlib: Wii U (big endian), PS4, Switch and Windows (little endian).
      try { inner = await inflate(bytes.subarray(8), 'deflate'); } catch { throw new Error('That save is damaged and could not be decompressed.'); }
      const be = header(inner, true), le = header(inner, false);
      if (be && !le) platform = 'Wii U'; else if (le) platform = 'PS4, Switch or Windows';
      if (!platform) throw new Error('That does not look like a Minecraft Legacy Edition save.');
      const h = be && !le ? be : le;
      return { platform, be: h.be, ps3: false, files: files(inner, h) };
    }
    // PS3: the file table itself, or the same wrapped in a size and a deflate stream.
    const tries = [[bytes, () => bytes]];
    for (const at of [12, 8]) for (const kind of ['deflate-raw', 'deflate']) tries.push([null, async () => inflate(bytes.subarray(at), kind)]);
    for (const [direct, get] of tries) {
      let buf;
      try { buf = direct || await get(); } catch { continue; }
      const h = header(buf, true);
      if (h) return { platform: 'PS3', be: true, ps3: true, files: files(buf, h) };
    }
    if (bytes[0] === 0 && bytes[1] === 0 && bytes[2] === 0 && bytes[3] === 0) throw new Error('That looks like a PS Vita save. Its compression is not supported here yet.');
    throw new Error('That does not look like a Minecraft Legacy Edition save. If it came from a PS3 or PS4, decrypt it first.');
  }

  // Run-length coding some consoles put on chunks: 255 starts a run, anything else is itself.
  function unrle(src, size) {
    const out = new Uint8Array(size);
    let o = 0;
    for (let i = 0; i < src.length && o < size;) {
      const c = src[i++];
      if (c !== 255) { out[o++] = c; continue; }
      const n = src[i++];
      if (n < 3) { for (let k = 0; k <= n && o < size; k++) out[o++] = 255; continue; }
      const b = src[i++];
      for (let k = 0; k <= n && o < size; k++) out[o++] = b;
    }
    return out;
  }
  async function unzip(body, ps3) {
    if (ps3) { try { return await inflate(body, 'deflate-raw'); } catch { /* some are zlib */ } }
    return inflate(body, 'deflate');
  }
  // Every chunk in a region file, still in the form the console wrote it: { slot, payload }.
  async function* chunksOf(region, save) {
    const d = new DataView(region.buffer, region.byteOffset, region.byteLength), be = save.be, head = save.ps3 ? 12 : 8;
    for (let e = 0; e < 1024; e++) {
      const entry = d.getUint32(e * 4, !be), sector = entry >>> 8;
      if (!entry || sector < 2 || sector * 4096 + head > region.length) continue;
      const at = sector * 4096, word = d.getUint32(at, !be), size = word & 0x0fffffff, dec = d.getUint32(at + 4, !be);
      if (!size || !dec || at + head + size > region.length) continue;
      try {
        let data = await unzip(region.subarray(at + head, at + head + size), save.ps3);
        if (word >>> 31) data = unrle(data, dec);
        yield { slot: e, payload: data };
      } catch { /* a damaged chunk is left out */ }
    }
  }
  const dimOf = name => (/DIM-1/.test(name) ? -1 : /DIM1/.test(name) ? 1 : 0);
  const regionName = /r\.(-?\d+)\.(-?\d+)\.mcr$/;

  // One chunk's bytes as the PS4 keeps them. Versions 12 and 13 are the same layout; 13 adds a two byte grid count.
  // Version 7 is plain NBT, read like an old Java chunk. Versions 8 to 11 (before the Aquatic update) are not read.
  function toPS4(payload, dim) {
    if (payload[0] === 0x0a) {
      const tag = PSE.javaworld.nbt(payload), C = PSE.javachunk, L = PSE.legacychunk, c = C.decode(tag, { dim });
      if (!c || !c.any) return null;
      const lit = L.light(c.blocks, c.liquid);
      return L.encode({ x: c.x, z: c.z, blocks: c.blocks, liquid: c.liquid, sky: lit.sky, light: lit.light, heights: L.heights(c.blocks), biomes: c.biomes, tiles: c.tiles });
    }
    const version = (payload[0] << 8) | payload[1];
    if (version === 13) return payload;
    if (version === 12) { const out = new Uint8Array(payload.length + 2); out[1] = 13; out[2] = 4; out.set(payload.subarray(2), 4); return out; }
    if (version >= 8 && version <= 11) throw Object.assign(new Error('This save is from before the Aquatic update (chunk version ' + version + '). Open it in the Aquatic version of the game on that console first, then convert it.'), { old: true });
    return null;
  }

  // save: from open(). opts: { size, hellScale, onProgress, cancelled }. Returns the same as PSE.javaconvert.convert.
  async function convert(save, opts = {}) {
    const { size = 54, hellScale = 3, onProgress = () => {}, cancelled = () => false, keepRaw = false } = opts, J = PSE.javaconvert;
    const limit = dim => { const n = dim === 0 ? size : dim === -1 ? Math.floor(size / hellScale) : 18; return { lo: -Math.floor(n / 2), n }; };
    const names = [...save.files.keys()].filter(n => regionName.test(n));
    if (!names.length) throw new Error('That save has no world in it.');
    const out = { 0: [], '-1': [], 1: [] }, time = Math.floor(Date.now() / 1000) >>> 0, skipped = { old: 0 };
    let count = 0, done = 0;
    for (const name of names) {
      if (cancelled()) throw Object.assign(new Error('Cancelled'), { cancelled: true });
      onProgress(done++, names.length, `${count} chunks`);
      await new Promise(r => setTimeout(r));
      const dim = dimOf(name), { lo, n } = limit(dim);
      for await (const { payload } of chunksOf(save.files.get(name), save)) {
        let raw;
        try { raw = toPS4(payload, dim); } catch (e) { if (e.old) { skipped.old++; continue; } throw e; }
        if (!raw) continue;
        const v = new DataView(raw.buffer, raw.byteOffset), x = v.getInt32(4), z = v.getInt32(8);
        if (x < lo || x >= lo + n || z < lo || z >= lo + n) continue;
        out[dim].push({ x, z, time, bytes: await J.stored(raw), ...(keepRaw ? { raw } : {}) });
        count++;
      }
    }
    if (!count && skipped.old) throw new Error('This save is from before the Aquatic update. Open it in the Aquatic version of the game on that console first, then convert it.');
    const level = save.files.get('level.dat');
    onProgress(names.length, names.length, `${count} chunks`);
    const files = [];
    for (const dim of [0, -1, 1]) files.push(...J.regionFiles(dim, out[dim]));
    return { files, chunks: count, unknown: new Map(), spawn: null, shift: [0, 0], level, raws: keepRaw ? out : null };
  }
  PSE.consolesave = { open, convert, unrle, toPS4, chunksOf, header, files };
})();
