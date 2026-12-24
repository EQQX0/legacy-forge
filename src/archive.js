(() => {
  const PSE = (globalThis.PSE ||= {});
  const pipe = async (bytes, stream) =>
    new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
  // Far more than any save holds: the biggest seen unpacks to under 1 MB. It keeps a file made to fill the memory from doing so.
  const MOST = 256 * 2 ** 20;
  async function unpack(bytes) {
    const from = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate')).getReader(), parts = [];
    let n = 0, p = 0;
    for (let x; !(x = await from.read()).done; parts.push(x.value)) if ((n += x.value.length) > MOST) { from.cancel().catch(() => {}); throw new Error('too big'); }
    const out = new Uint8Array(n);
    for (const x of parts) { out.set(x, p); p += x.length; }
    return out;
  }
  const bad = () => new Error('This is not a decrypted GAMEDATA file. Decrypt your save with the bot first, then pick the zip it sends back.');
  async function open(bytes) {
    if (bytes.length < 16 || bytes[0] || bytes[1] || bytes[2] || bytes[3] || bytes[8] !== 0x78) throw bad();
    let data;
    try { data = await unpack(bytes.subarray(8)); } catch { throw bad(); }
    if (data.length < 12) throw bad();
    const d = new DataView(data.buffer);
    const off = d.getUint32(0, true), count = d.getUint32(4, true);
    if (!count || off + count * 144 > data.length) throw bad();
    const version = data.slice(8, 12), entries = [], utf16 = new TextDecoder('utf-16le');
    for (let i = 0; i < count; i++) {
      const e = off + i * 144, size = d.getUint32(e + 128, true), at = d.getUint32(e + 132, true);
      if (at + size > data.length) throw bad();
      entries.push({
        name: utf16.decode(data.subarray(e, e + 128)).replace(/\0+$/, ''),
        head: data.slice(e, e + 128), tail: data.slice(e + 136, e + 144), body: data.slice(at, at + size),
      });
    }
    const find = n => { const x = entries.find(e => e.name === n); if (!x) throw new Error('The save has no file called ' + n); return x; };
    // fix(name, bytes): what to write for a file in place of what it holds.
    function inflated(fix = (n, b) => b) {
      const list = entries.map(e => ({ ...e, body: fix(e.name, e.body) })), body = list.reduce((s, e) => s + e.body.length, 0);
      const out = new Uint8Array(12 + body + entries.length * 144), o = new DataView(out.buffer);
      o.setUint32(0, 12 + body, true); o.setUint32(4, entries.length, true); out.set(version, 8);
      let p = 12, q = 12 + body;
      for (const e of list) {
        out.set(e.body, p); out.set(e.head, q);
        o.setUint32(q + 128, e.body.length, true); o.setUint32(q + 132, p, true); out.set(e.tail, q + 136);
        p += e.body.length; q += 144;
      }
      return out;
    }
    return {
      names: () => entries.map(e => e.name),
      has: n => entries.some(e => e.name === n),
      // When the game last wrote the file, in milliseconds.
      time: n => Number(new DataView(find(n).tail.buffer).getBigUint64(0, true)),
      get: n => find(n).body.slice(),
      set: (n, b) => { find(n).body = b.slice(); },
      // A new file takes its date from a file already in the save.
      add(n, b, like) {
        const head = new Uint8Array(128), v = new DataView(head.buffer);
        for (let i = 0; i < n.length; i++) v.setUint16(i * 2, n.charCodeAt(i), true);
        entries.push({ name: n, head, tail: find(like).tail.slice(), body: b.slice() });
      },
      remove: n => { entries.splice(entries.indexOf(find(n)), 1); },
      // The whole file with its name and date, so that a removed one can be put back as it was.
      // at: its place among the others, where it goes back to.
      entry: n => { const e = find(n); return { ...structuredClone(e), at: entries.indexOf(e) }; },
      // Puts the files in the order of these names.
      order: names => { const at = new Map(names.map((n, i) => [n, i])); entries.sort((a, b) => at.get(a.name) - at.get(b.name)); },
      restore: ({ at = Infinity, ...e }) => { entries.splice(at, 0, structuredClone(e)); },
      inflated: () => inflated(),
      async pack(fix) {
        const raw = inflated(fix), z = await pipe(raw, new CompressionStream('deflate'));
        const out = new Uint8Array(8 + z.length);
        new DataView(out.buffer).setUint32(4, raw.length, true); out.set(z, 8);
        return out;
      },
    };
  }
  PSE.archive = { open };
})();
