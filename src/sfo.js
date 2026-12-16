// param.sfo is the small file the PS4 reads a save's name from, under the key SUBTITLE.
(() => {
  const PSE = (globalThis.PSE ||= {});
  function find(b) {
    const d = new DataView(b.buffer, b.byteOffset, b.byteLength);
    if (d.getUint32(0, true) !== 0x46535000) throw new Error('That is not a param.sfo file');
    const keys = d.getUint32(8, true), data = d.getUint32(12, true);
    for (let i = 0, n = d.getUint32(16, true); i < n; i++) {
      const e = 20 + i * 16, k = keys + d.getUint16(e, true);
      if (new TextDecoder().decode(b.subarray(k, b.indexOf(0, k))) !== 'SUBTITLE') continue;
      return { e, len: d.getUint32(e + 4, true), max: d.getUint32(e + 8, true), at: data + d.getUint32(e + 12, true) };
    }
    throw new Error('This save has no name in it');
  }
  const name = b => { const f = find(b); return new TextDecoder().decode(b.subarray(f.at, f.at + f.len)).replace(/\0+$/, ''); };
  PSE.sfo = {
    name,
    rename(b, to) {
      const f = find(b), text = new TextEncoder().encode(to + (/ - World Data \d+$/.exec(name(b))?.[0] || ''));
      if (text.length >= f.max) throw new Error('That name is too long. Try a shorter one.');
      const out = b.slice();
      out.fill(0, f.at, f.at + f.max);
      out.set(text, f.at);
      new DataView(out.buffer).setUint32(f.e + 4, text.length + 1, true);
      return out;
    },
  };
})();
