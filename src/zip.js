// Opens the zip the decrypt bot sends back and takes out GAMEDATA and the GAMEDATA_ block files.
(() => {
  const PSE = (globalThis.PSE ||= {});
  async function openSave(b) {
    const d = new DataView(b.buffer, b.byteOffset, b.byteLength);
    let end = b.length - 22;
    while (end >= 0 && d.getUint32(end, true) !== 0x06054b50) end--;
    if (end < 0) throw new Error('That is not a zip. Pick the Decrypted-Saves zip the bot sent you.');
    const count = d.getUint16(end + 10, true), found = [];
    let p = d.getUint32(end + 16, true);
    for (let i = 0; i < count; i++) {
      if (p + 46 > b.length || d.getUint32(p, true) !== 0x02014b50) throw new Error('That zip is damaged. Download it from the bot again.');
      const nameLen = d.getUint16(p + 28, true), path = new TextDecoder().decode(b.subarray(p + 46, p + 46 + nameLen));
      const name = path.split(/[/\\]/).pop();
      if (/^GAMEDATA(_[0-9a-f]{8})?$/i.test(name)) found.push({ name, method: d.getUint16(p + 10, true), size: d.getUint32(p + 20, true), at: d.getUint32(p + 42, true), locked: d.getUint16(p + 8, true) & 1 });
      p += 46 + nameLen + d.getUint16(p + 30, true) + d.getUint16(p + 32, true);
    }
    const mains = found.filter(f => f.name.toUpperCase() === 'GAMEDATA');
    if (!mains.length) throw new Error('There is no GAMEDATA in that zip. Decrypt your .0 file with the bot and pick that zip.');
    if (mains.length > 1) throw new Error('That zip has more than one world in it. Decrypt one world at a time.');
    const files = await Promise.all(found.map(async f => {
      if (f.locked) throw new Error('That zip has a password on it. Pick the zip exactly as the bot sent it.');
      try {
        const start = f.at + 30 + d.getUint16(f.at + 26, true) + d.getUint16(f.at + 28, true), raw = b.subarray(start, start + f.size);
        if (f.method === 0) return { name: f.name, bytes: raw.slice() };
        const out = await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer();
        return { name: f.name, bytes: new Uint8Array(out) };
      } catch { throw new Error('That zip is damaged. Download it from the bot again.'); }
    }));
    return { main: files.find(f => f.name.toUpperCase() === 'GAMEDATA'), blocks: files.filter(f => f.name.includes('_')) };
  }
  PSE.zip = { openSave };
})();
