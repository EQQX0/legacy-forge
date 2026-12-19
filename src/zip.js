// Opens the zip the decrypt bot sends back and takes out GAMEDATA and the GAMEDATA_ block files.
(() => {
  const PSE = (globalThis.PSE ||= {});
  async function openSave(b) {
    const d = new DataView(b.buffer, b.byteOffset, b.byteLength);
    let end = b.length - 22;
    while (end >= 0 && d.getUint32(end, true) !== 0x06054b50) end--;
    if (end < 0) throw new Error('That is not a zip. Pick the Decrypted-Saves zip the bot sent you.');
    const count = d.getUint16(end + 10, true), found = [], sfos = [], thumbs = [];
    let p = d.getUint32(end + 16, true);
    for (let i = 0; i < count; i++) {
      if (p + 46 > b.length || d.getUint32(p, true) !== 0x02014b50) throw new Error('That zip is damaged. Download it from the bot again.');
      const nameLen = d.getUint16(p + 28, true), path = new TextDecoder().decode(b.subarray(p + 46, p + 46 + nameLen));
      const name = path.split(/[/\\]/).pop();
      const slot = /\.(\d+)_[^/\\]*[/\\]sce_sys[/\\]param\.sfo$/i.exec(path)?.[1];
      if (/\.0_[^/\\]*[/\\]THUMB$/i.test(path)) thumbs.push({ method: d.getUint16(p + 10, true), size: d.getUint32(p + 20, true), at: d.getUint32(p + 42, true) });
      if (slot) sfos.push({ slot, method: d.getUint16(p + 10, true), size: d.getUint32(p + 20, true), at: d.getUint32(p + 42, true) });
      if (/^GAMEDATA(_[0-9a-f]{8})?$/i.test(name)) found.push({ name, method: d.getUint16(p + 10, true), size: d.getUint32(p + 20, true), at: d.getUint32(p + 42, true), locked: d.getUint16(p + 8, true) & 1 });
      p += 46 + nameLen + d.getUint16(p + 30, true) + d.getUint16(p + 32, true);
    }
    const mains = found.filter(f => f.name.toUpperCase() === 'GAMEDATA');
    if (!mains.length) throw new Error('There is no GAMEDATA in that zip. Decrypt your .0 file with the bot and pick that zip.');
    if (mains.length > 1) throw new Error('That zip has more than one world in it. Decrypt one world at a time.');
    const read = async f => {
      const start = f.at + 30 + d.getUint16(f.at + 26, true) + d.getUint16(f.at + 28, true), raw = b.subarray(start, start + f.size);
      if (f.method === 0) return raw.slice();
      return new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
    };
    const files = await Promise.all(found.map(async f => {
      if (f.locked) throw new Error('That zip has a password on it. Pick the zip exactly as the bot sent it.');
      try { return { name: f.name, bytes: await read(f) }; } catch { throw new Error('That zip is damaged. Download it from the bot again.'); }
    }));
    const sfo = [];
    for (const f of sfos) try { sfo.push({ slot: f.slot, bytes: await read(f) }); } catch { /* without it the world just cannot be renamed */ }
    let thumb = null;
    for (const f of thumbs) try { thumb = await read(f); } catch { /* without it the load menu keeps its own settings */ }
    return { sfo, thumb, main: files.find(f => f.name.toUpperCase() === 'GAMEDATA'), blocks: files.filter(f => f.name.includes('_')) };
  }
  const crcs = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  const crc32 = b => { let c = ~0; for (const x of b) c = crcs[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };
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
  PSE.zip = { openSave, make };
})();
