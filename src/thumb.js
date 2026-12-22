// The save's THUMB picture also carries the settings the game's load menu starts from, as a hex number of bit fields.
(() => {
  const PSE = (globalThis.PSE ||= {});
  // [first bit, width]
  const bits = { Difficulty: [0, 2], GameType: [4, 2], WorldSize: [20, 3] };
  const crcs = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  const crc32 = b => { let c = ~0; for (const x of b) c = crcs[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };
  function find(b) {
    const d = new DataView(b.buffer, b.byteOffset, b.byteLength);
    for (let p = 8; p + 12 <= b.length; p += 12 + d.getUint32(p)) {
      const end = p + 8 + d.getUint32(p);
      if (end + 4 > b.length || String.fromCharCode(...b.subarray(p + 4, p + 8)) !== 'tEXt') continue;
      const parts = String.fromCharCode(...b.subarray(p + 8, end)).split('\0'), i = parts.indexOf('4J_HOSTOPTIONS');
      if (i >= 0 && /^[0-9a-f]{1,8}$/i.test(parts[i + 1])) return { p, end, parts, i: i + 1 };
    }
    return null;
  }
  function read(b) {
    const at = find(b);
    if (!at) return null;
    const n = parseInt(at.parts[at.i], 16);
    return Object.fromEntries(Object.entries(bits).map(([k, [from, width]]) => [k, (n >>> from) & ((1 << width) - 1)]));
  }
  // seed: the world's, for a picture that goes to another world.
  function write(b, values, seed) {
    const at = find(b);
    if (!at) return null;
    let n = parseInt(at.parts[at.i], 16);
    for (const [k, v] of Object.entries(values)) {
      const [from, width] = bits[k], mask = ((1 << width) - 1) << from;
      n = ((n & ~mask) | ((v << from) & mask)) >>> 0;
    }
    at.parts[at.i] = n.toString(16).padStart(at.parts[at.i].length, '0');
    const s = at.parts.indexOf('4J_SEED');
    if (seed !== undefined && s >= 0) at.parts[s + 1] = String(seed);
    const data = Uint8Array.from(at.parts.join('\0'), c => c.charCodeAt(0));
    const out = new Uint8Array(at.p + 12 + data.length + b.length - at.end - 4), d = new DataView(out.buffer);
    out.set(b.subarray(0, at.p + 8));
    d.setUint32(at.p, data.length);
    out.set(data, at.p + 8);
    d.setUint32(at.p + 8 + data.length, crc32(out.subarray(at.p + 4, at.p + 8 + data.length)));
    out.set(b.subarray(at.end + 4), at.p + 12 + data.length);
    return out;
  }
  // A picture with no settings in it yet gets the ones a new world starts with: everything a player may do is on, and the game's rules as they come.
  function fresh(b) {
    const text = Uint8Array.from('4J_SEED\x000\x004J_HOSTOPTIONS\x00be803c8c\x004J_TEXTUREPACK\x000', c => c.charCodeAt(0)), out = new Uint8Array(b.length + 12 + text.length), d = new DataView(out.buffer), at = b.length - 12;
    out.set(b.subarray(0, at)); d.setUint32(at, text.length); out.set([0x74, 0x45, 0x58, 0x74], at + 4); out.set(text, at + 8);
    d.setUint32(at + 8 + text.length, crc32(out.subarray(at + 4, at + 8 + text.length))); out.set(b.subarray(at), at + 12 + text.length);
    return out;
  }
  PSE.thumb = { read, write, fresh };
})();
