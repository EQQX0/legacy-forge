// Writes a world as a save file for another console: Wii U, Switch, Windows or PS3.
// Layouts follow zugebot's LegacyEditor (GPL-3.0, https://github.com/zugebot/LegacyEditor) and the Legacy-Docs.
(() => {
  const PSE = (globalThis.PSE ||= {});
  const squash = async (bytes, kind) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream(kind))).arrayBuffer());
  // be: big endian. ps3: raw deflate and 12 byte chunk headers. wrap: how the whole file is wrapped.
  const TARGETS = {
    wiiu: { name: 'Wii U', file: 'GAMEDATA', be: true, ps3: false, wrap: 'zlib' },
    switch: { name: 'Switch', file: 'GAMEDATA', be: false, ps3: false, wrap: 'zlib' },
    windows: { name: 'Windows', file: 'saveData.ms', be: false, ps3: false, wrap: 'zlib' },
    ps3: { name: 'PS3', file: 'GAMEDATA', be: true, ps3: true, wrap: null },
  };
  const hasRegion = n => /r\.-?\d+\.-?\d+\.mcr$/.test(n);
  const regionFile = (dim, rx, rz) => `${dim === -1 ? 'DIM-1' : dim === 1 ? 'DIM1/' : ''}r.${rx}.${rz}.mcr`;

  // One region file from chunks (each { x, z, raw, time }), in the console's byte order and compression.
  async function region(chunks, t) {
    const head = new Uint8Array(8192), d = new DataView(head.buffer), parts = [], size = t.ps3 ? 12 : 8;
    let sector = 2;
    for (const c of chunks) {
      const z = await squash(c.raw, t.ps3 ? 'deflate-raw' : 'deflate'), n = Math.ceil((z.length + size) / 4096);
      if (n > 255) continue;
      const b = new Uint8Array(n * 4096), v = new DataView(b.buffer);
      v.setUint32(0, (z.length | 0x40000000) >>> 0, !t.be); v.setUint32(4, c.raw.length, !t.be);
      if (t.ps3) v.setUint32(8, c.raw.length, !t.be);
      b.set(z, size);
      const slot = (c.x & 31) + (c.z & 31) * 32;
      d.setUint32(slot * 4, ((sector << 8) | n) >>> 0, !t.be);
      d.setUint32(4096 + slot * 4, (c.time || 0) >>> 0, !t.be);
      parts.push([sector, b]); sector += n;
    }
    const out = new Uint8Array(sector * 4096);
    out.set(head);
    for (const [s, b] of parts) out.set(b, s * 4096);
    return out;
  }
  // The 4J file table: the files, then a 12 byte header and 144 bytes for each file at the end.
  function table(list, be) {
    const body = list.reduce((n, [, b]) => n + b.length, 0), ho = 12 + body, out = new Uint8Array(ho + list.length * 144), d = new DataView(out.buffer);
    d.setUint32(0, ho, !be); d.setUint32(4, list.length, !be); d.setInt16(8, 9, !be); d.setInt16(10, 9, !be);
    let at = 12;
    list.forEach(([name, bytes], i) => {
      out.set(bytes, at);
      const e = ho + i * 144;
      for (let k = 0; k < Math.min(name.length, 63); k++) d.setUint16(e + k * 2, name.charCodeAt(k), !be);
      d.setUint32(e + 128, bytes.length, !be); d.setUint32(e + 132, at, !be);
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

  // chunks: { 0: [{ x, z, raw }], '-1': [...], 1: [...] } with raw in the PS4 form. files: Map name -> bytes, the rest of the save.
  // Returns { name, bytes } for the platform: 'wiiu', 'switch', 'windows' or 'ps3'.
  async function build(platform, { chunks, files = new Map(), onProgress = () => {} }) {
    const t = TARGETS[platform];
    if (!t) throw new Error('Unknown console ' + platform);
    const list = [];
    for (const [name, bytes] of files) if (!hasRegion(name)) list.push([name, bytes]);
    let n = 0;
    const groups = new Map();
    for (const dim of [0, -1, 1]) for (const c of chunks[dim] || []) {
      const key = `${dim}:${c.x >> 5}:${c.z >> 5}`;
      if (!groups.has(key)) groups.set(key, { dim, rx: c.x >> 5, rz: c.z >> 5, list: [] });
      groups.get(key).list.push(c);
    }
    for (const g of groups.values()) {
      onProgress(n++, groups.size);
      await new Promise(r => setTimeout(r));
      list.push([regionFile(g.dim, g.rx, g.rz), await region(g.list, t)]);
    }
    const inner = table(list, t.be);
    return { name: t.file, bytes: t.wrap ? await wrapped(inner, t.be) : inner, platform: t.name };
  }
  PSE.consolewrite = { build, TARGETS, region, table };
})();
