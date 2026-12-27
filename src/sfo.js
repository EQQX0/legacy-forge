// param.sfo is the small file the PS4 knows a save by. The save's name is under the key SUBTITLE.
(() => {
  const PSE = (globalThis.PSE ||= {});
  function find(b, key = 'SUBTITLE') {
    const d = new DataView(b.buffer, b.byteOffset, b.byteLength);
    if (b.length < 20 || d.getUint32(0, true) !== 0x46535000) throw new Error('That is not a param.sfo file');
    const keys = d.getUint32(8, true), data = d.getUint32(12, true);
    for (let i = 0, n = d.getUint32(16, true); i < n; i++) {
      const e = 20 + i * 16;
      if (e + 16 > b.length) break;
      const k = keys + d.getUint16(e, true);
      if (new TextDecoder().decode(b.subarray(k, b.indexOf(0, k))) !== key) continue;
      const f = { e, len: d.getUint32(e + 4, true), max: d.getUint32(e + 8, true), at: data + d.getUint32(e + 12, true) };
      if (f.len > f.max || f.at + f.max > b.length) throw new Error('That param.sfo file is damaged');
      return f;
    }
    throw new Error(key === 'SUBTITLE' ? 'This save has no name in it' : `This save has no ${key} in it`);
  }
  const get = (b, key) => { const f = find(b, key); return new TextDecoder().decode(b.subarray(f.at, f.at + f.len)).replace(/\0+$/, ''); };
  const name = b => get(b, 'SUBTITLE');
  function set(b, key, to) {
    const f = find(b, key), text = new TextEncoder().encode(to);
    if (text.length >= f.max) throw new Error('That name is too long. Try a shorter one.');
    const out = b.slice();
    out.fill(0, f.at, f.at + f.max);
    out.set(text, f.at);
    new DataView(out.buffer).setUint32(f.e + 4, text.length + 1, true);
    return out;
  }
  // A new one, laid out as the game's own (FORMAT is the one text with no end mark). Who made it is left empty: the bot fills in the account.
  function blank(title) {
    const inner = new Uint8Array(1024), at = new TextEncoder().encode(title);
    inner.set(at, 44); inner.set(at, 60); inner[76] = 1;
    // [key, kind, room, value]
    const rows = [['ACCOUNT_ID', 4, 8, new Uint8Array(8)], ['ATTRIBUTE', 0x404, 4, new Uint8Array(4)], ['CATEGORY', 0x204, 4, 'sd'], ['DETAIL', 0x204, 1024, ''], ['FORMAT', 0x204, 4, new TextEncoder().encode('obs')],
      ['MAINTITLE', 0x204, 128, 'Minecraft: PlayStation\u00ae4 Edition'], ['PARAMS', 4, 1024, inner], ['SAVEDATA_BLOCKS', 4, 8, new Uint8Array(8)], ['SAVEDATA_DIRECTORY', 0x204, 32, ''],
      ['SAVEDATA_LIST_PARAM', 0x404, 4, new Uint8Array(4)], ['SUBTITLE', 0x204, 128, ''], ['TITLE_ID', 0x204, 12, title]];
    return make(rows);
  }
  // rows: [key, kind, room, value], in the order of their keys.
  function make(rows) {
    const keys = new TextEncoder().encode(rows.map(r => r[0] + '\0').join('')), from = 20 + rows.length * 16, data = Math.ceil((from + keys.length) / 4) * 4;
    const b = new Uint8Array(data + rows.reduce((s, r) => s + r[2], 0)), d = new DataView(b.buffer);
    d.setUint32(0, 0x46535000, true); d.setUint32(4, 0x101, true); d.setUint32(8, from, true); d.setUint32(12, data, true); d.setUint32(16, rows.length, true);
    b.set(keys, from);
    let k = 0, p = 0;
    rows.forEach(([key, kind, room, value], i) => {
      const e = 20 + i * 16, v = typeof value === 'string' ? new TextEncoder().encode(value + '\0') : value;
      d.setUint16(e, k, true); d.setUint16(e + 2, kind, true); d.setUint32(e + 4, v.length, true); d.setUint32(e + 8, room, true); d.setUint32(e + 12, p, true);
      b.set(v, data + p); k += key.length + 1; p += room;
    });
    return b;
  }
  PSE.sfo = {
    blank, make,
    name, get, set,
    max: (b, key) => find(b, key).max,
    // How big the save is, in blocks of 32 KB.
    blocks(b, n) { const f = find(b, 'SAVEDATA_BLOCKS'), out = b.slice(); new DataView(out.buffer).setBigUint64(f.at, BigInt(n), true); return out; },
    // One sentence when the files of a half take more than the save has room for, or null. b: its param.sfo, if there is one.
    over(slot, used, b) {
      let made = 0;
      try { const f = find(b, 'SAVEDATA_BLOCKS'); made = Number(new DataView(b.buffer, b.byteOffset, b.byteLength).getBigUint64(f.at, true)) * 32768; } catch { /* no size in it */ }
      const mb = n => (Math.ceil(n / 104857.6) / 10).toLocaleString('en');
      // The game makes saves of 16 MB. In one of those the PS4 needs 24 of the 512 blocks for its lists of files, and a few more for big files.
      // When it is full the bot stops with "Copy failed".
      const most = (made || 16 * 1048576) - 1048576;
      return used > most ? `Your .${slot} files are ${mb(used)} MB, but ${made ? 'your save has' : 'saves have'} room for ${mb(most)} MB.` : null;
    },
    rename: (b, to) => set(b, 'SUBTITLE', to + (/ - World Data \d+$/.exec(name(b))?.[0] || '')),
  };
})();
