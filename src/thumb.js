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
  // What the load menu will start from: a change made here (the LF tags), else the picture, else level.dat.
  const starts = (b, L, key) => L['LF' + key] ?? (b && read(b)?.[key]) ?? L[key];
  // A picture out of 64 x 64 dots (red, green, blue, see-through), as the game makes them, with the texts of the old one: they hold the settings and the seed.
  async function draw(rgba, old) {
    const S = 64, rows = new Uint8Array(S * (S * 3 + 1)), sizes = new Uint8Array(13), d = new DataView(sizes.buffer), parts = [Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10)];
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) for (let k = 0; k < 3; k++) rows[y * (S * 3 + 1) + 1 + x * 3 + k] = rgba[(y * S + x) * 4 + k];
    d.setUint32(0, S); d.setUint32(4, S); sizes.set([8, 2], 8);
    const add = (type, data) => {
      const c = new Uint8Array(data.length + 12), v = new DataView(c.buffer);
      v.setUint32(0, data.length); c.set(Uint8Array.from(type, q => q.charCodeAt(0)), 4); c.set(data, 8); v.setUint32(data.length + 8, crc32(c.subarray(4, data.length + 8)));
      parts.push(c);
    };
    add('IHDR', sizes);
    add('IDAT', new Uint8Array(await new Response(new Blob([rows]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer()));
    const o = new DataView(old.buffer, old.byteOffset, old.byteLength);
    for (let p = 8; p + 12 <= old.length; p += 12 + o.getUint32(p)) if (String.fromCharCode(...old.subarray(p + 4, p + 8)) === 'tEXt') parts.push(old.subarray(p, p + 12 + o.getUint32(p)));
    add('IEND', new Uint8Array(0));
    const out = new Uint8Array(parts.reduce((n, c) => n + c.length, 0));
    let at = 0;
    for (const c of parts) { out.set(c, at); at += c.length; }
    return out;
  }
  PSE.thumb = { crc32, read, write, fresh, draw, starts };
})();
