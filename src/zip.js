// Opens the zip the decrypt bot sends back and takes out GAMEDATA and the GAMEDATA_ block files.
(() => {
  const PSE = (globalThis.PSE ||= {});
  // Far more than any save holds: the biggest seen are under 6 MB. A zip that says it holds more is damaged, or made to fill the memory.
  const MOST = 512 * 2 ** 20;
  const crcs = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  const crc32 = b => { let c = ~0; for (const x of b) c = crcs[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };
  // Unpacks to exactly this many bytes, and stops as soon as there are more.
  async function inflate(raw, size) {
    const out = new Uint8Array(size), from = new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
    let n = 0;
    for (let x; !(x = await from.read()).done; n += x.value.length) {
      if (n + x.value.length > size) { from.cancel().catch(() => {}); throw new Error('too long'); }
      out.set(x.value, n);
    }
    if (n !== size) throw new Error('too short');
    return out;
  }
  // trusted: a zip this site has opened before and kept. Its checksums are not looked at again, so work on it is never locked away.
  async function openSave(b, { trusted = false } = {}) {
    const damaged = () => new Error('That zip is damaged. Download it again from the bot.');
    const d = new DataView(b.buffer, b.byteOffset, b.byteLength);
    let end = b.length - 22;
    while (end >= 0 && d.getUint32(end, true) !== 0x06054b50) end--;
    if (end < 0) throw new Error('That is not a zip. Pick the Decrypted-Saves zip the bot sent you.');
    const count = d.getUint16(end + 10, true), found = [], sfos = [], sys = [], thumbs = [], others = [];
    let half = null;
    let p = d.getUint32(end + 16, true), total = 0;
    for (let i = 0; i < count; i++) {
      if (p + 46 > b.length || d.getUint32(p, true) !== 0x02014b50) throw damaged();
      const nameLen = d.getUint16(p + 28, true), path = new TextDecoder().decode(b.subarray(p + 46, p + 46 + nameLen));
      const name = path.split(/[/\\]/).pop();
      const entry = { name, method: d.getUint16(p + 10, true), crc: d.getUint32(p + 16, true), size: d.getUint32(p + 20, true), full: d.getUint32(p + 24, true), at: d.getUint32(p + 42, true), locked: d.getUint16(p + 8, true) & 1 };
      if ((total += entry.full) > MOST && !trusted) throw new Error('That zip is too big to be a PS4 save.');
      const slot = /\.(\d+)(?:_[^/\\]*)?[/\\]sce_sys[/\\]param\.sfo$/i.exec(path)?.[1];
      // The bot names the folder of each half after the save it came from, and so does a conversion made here.
      half ||= /(?:^|[/\\])(?:dec_|\d - )((CUSA\d{5})-\d+\.1)(?:_[^/\\]*)?[/\\]/.exec(path)?.slice(1, 3) || null;
      if (/\.1(?:_[^/\\]*)?[/\\]sce_sys[/\\](icon0\.png|keystone|sce_icon0png\d|sce_paramsfo\d)$/i.test(path)) sys.push(entry);
      if (/\.0(?:_[^/\\]*)?[/\\](?:files[/\\])?THUMB$/i.test(path)) thumbs.push(entry);
      else if (slot) sfos.push({ ...entry, slot });
      else if (/^GAMEDATA(_[0-9a-f]{8})?$/i.test(name)) found.push(entry);
      else if (name) others.push(entry);
      p += 46 + nameLen + d.getUint16(p + 30, true) + d.getUint16(p + 32, true);
    }
    const mains = found.filter(f => f.name.toUpperCase() === 'GAMEDATA');
    if (!mains.length) throw new Error('There is no GAMEDATA in that zip. Decrypt your .0 file with the bot and pick that zip.');
    if (mains.length > 1) throw new Error('That zip has more than one world in it. Decrypt one world at a time.');
    const names = new Set();
    for (const f of trusted ? [] : found) {
      if (names.has(f.name.toUpperCase())) throw new Error(`That zip has ${f.name} in it twice. Decrypt one world at a time.`);
      names.add(f.name.toUpperCase());
    }
    const read = async f => {
      const start = f.at + 30 + d.getUint16(f.at + 26, true) + d.getUint16(f.at + 28, true), raw = b.subarray(start, start + f.size);
      const out = f.method === 0 ? raw.slice() : await inflate(raw, f.full);
      if (out.length !== f.full || (!trusted && crc32(out) !== f.crc)) throw new Error('not what was packed');
      return out;
    };
    const files = await Promise.all(found.map(async f => {
      if (f.locked) throw new Error('That zip has a password on it. Pick the zip exactly as the bot sent it.');
      try { return { name: f.name, bytes: await read(f) }; } catch { throw damaged(); }
    }));
    // The rest is checked too: one damaged file means the whole download is not to be trusted.
    const side = async f => { try { return await read(f); } catch { if (trusted) return null; throw damaged(); } };
    if (!trusted) for (const f of others) if (!f.locked && (f.method === 0 || f.method === 8)) await side(f);
    // Without these the world just cannot be renamed, and the load menu keeps its own settings.
    const sfo = [];
    for (const f of sfos) { const bytes = await side(f); if (bytes) sfo.push({ slot: f.slot, bytes }); }
    const kit = [];
    for (const f of sys) { const bytes = await side(f); if (bytes) kit.push({ name: f.name, bytes }); }
    let thumb = null;
    for (const f of thumbs) thumb = await side(f) || thumb;
    // A block file too short to say its own size has no chunks in it.
    // What the world has no use for still belongs in a new save of that half.
    const odd = files.filter(f => f.name.includes('_') && (f.bytes.length < 4 || !/_000[0-2]/i.test(f.name)));
    return { sfo, thumb, half: half && { name: half[0], title: half[1], sys: kit, odd }, main: files.find(f => f.name.toUpperCase() === 'GAMEDATA'), blocks: files.filter(f => f.name.includes('_') && f.bytes.length >= 4) };
  }
  // A zip with the files stored as they are. Save files are already compressed.
  function make(files) {
    const parts = [], central = [];
    let at = 0;
    for (const f of files) {
      const name = new TextEncoder().encode(f.name), local = new Uint8Array(30 + name.length), c = new Uint8Array(46 + name.length);
      const l = new DataView(local.buffer), d = new DataView(c.buffer), crc = crc32(f.bytes);
      l.setUint32(0, 0x04034b50, true); l.setUint16(4, 20, true); l.setUint16(12, 0x21, true);
      l.setUint32(14, crc, true); l.setUint32(18, f.bytes.length, true); l.setUint32(22, f.bytes.length, true);
      l.setUint16(26, name.length, true); local.set(name, 30);
      d.setUint32(0, 0x02014b50, true); d.setUint16(4, 20, true); d.setUint16(6, 20, true); d.setUint16(14, 0x21, true);
      d.setUint32(16, crc, true); d.setUint32(20, f.bytes.length, true); d.setUint32(24, f.bytes.length, true);
      d.setUint16(28, name.length, true); d.setUint32(42, at, true); c.set(name, 46);
      parts.push(local, f.bytes); central.push(c);
      at += local.length + f.bytes.length;
    }
    const size = central.reduce((s, c) => s + c.length, 0), end = new Uint8Array(22), e = new DataView(end.buffer);
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true);
    e.setUint32(12, size, true); e.setUint32(16, at, true);
    const all = [...parts, ...central, end], out = new Uint8Array(at + size + 22);
    let p = 0;
    for (const x of all) { out.set(x, p); p += x.length; }
    return out;
  }
  PSE.zip = { openSave, make, crc32 };
})();
