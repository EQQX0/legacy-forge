// Words as giant block letters. The page draws each letter of a font; here they become one word, and the word becomes a building.
(() => {
  const PSE = (globalThis.PSE ||= {});
  const MIN = 10, MAX = 240, LONGEST = 32;
  const b = (id, data = 0) => ({ id, data }), white = b(251), black = b(251, 15);
  // The face from the ground up, the edge around it, and the sides.
  const set = (face, edge, side) => ({ face, edge, side });
  const COLOURS = {
    red: set([b(215), b(251, 14), b(251, 1)], white, b(215)),
    blue: set([b(251, 11), b(251, 3), b(57)], white, b(22)),
    gold: set([black, b(49), b(251, 7)], b(41), black),
  };
  // own: the colours a font comes with. none: the letters it lacks of those that PLAIN lets through.
  const PLAIN = /[!-~\u00a1-\u00ac\u00ae-\u00ff\u0131\u0152\u0153\u20ac\u2013\u2014\u2018\u2019\u201c-\u201e\u2022\u2026\u2122]/;
  const FONTS = [
    { key: 'poster', file: 'anton', none: '', own: set([b(251, 14), b(251, 14), b(251, 1)], white, b(215)) },
    { key: 'stencil', file: 'blackops', none: '', own: set([b(159, 13), b(251, 13), b(251, 5)], black, b(159, 13)) },
    { key: 'street', file: 'bungee', none: '', own: set([b(251, 11), b(22), b(251, 3)], white, b(251, 11)) },
    { key: 'future', file: 'orbitron', none: '^¤¥¦§©ª«¬®±²³µ·¹º»¼½¾ÐØÞðøþ„™', own: set([b(251, 9), b(168, 1), b(57)], black, b(168, 2)) },
    { key: 'graffiti', file: 'marker', none: '™', own: set([b(251, 10), b(251, 2), b(251, 6)], black, b(159, 11)) },
    { key: 'gothic', file: 'pirata', none: '¼¾', own: set([black, b(251, 7), b(251, 8)], b(41), black) },
    // Its letters are squares, 8 to the size of the font, and they have to stay equal.
    { key: 'pixel', file: 'pressstart', none: '', squares: 8, own: set([b(251, 13), b(159, 5), b(251, 5)], black, b(159, 13)) },
    { key: 'western', file: 'rye', none: '™', own: set([b(251, 12), b(172), b(159, 4)], b(155), b(159, 12)) },
  ];
  const clean = text => [...text.normalize('NFC')].slice(0, LONGEST).join('');
  const lacks = (font, text) => [...new Set(text)].filter(c => c.trim() && (!PLAIN.test(c) || font.none.includes(c)));
  // How wide the edge is and how deep the word, for its height.
  const look = size => ({ edge: size < 20 ? 0 : size < 50 ? 1 : size < 120 ? 2 : size < 170 ? 3 : 4, deep: Math.max(2, Math.round(size / 5)) });

  // Letters in a row: { x, y, w, h, g, adv }, with g 1 where the letter is, x from the pen, y from the line it stands on (up is less), and adv how far the pen moves on.
  // Gives { w, h, g } without room around it, or null when there is nothing to see. gap is what stays open between two letters at least.
  function layout(list, gap) {
    const near = Math.ceil(gap / 2), put = [];
    let pen = 0, ends = null;
    for (const a of list) {
      let at = Math.round(pen);
      if (a.w && a.h) {
        const left = new Map(), right = new Map();
        for (let y = 0; y < a.h; y++) for (let x = 0; x < a.w; x++) if (a.g[y * a.w + x]) { if (!left.has(y + a.y)) left.set(y + a.y, x + a.x); right.set(y + a.y, x + a.x); }
        if (ends) for (const [y, x] of left) for (let k = -near; k <= near; k++) if (ends.has(y + k)) at = Math.max(at, ends.get(y + k) + gap + 1 - x);
        ends = new Map([...right].map(([y, x]) => [y, x + at]));
        put.push([a, at + a.x]);
      }
      pen = at + a.adv;
    }
    if (!put.length) return null;
    const x0 = Math.min(...put.map(([, x]) => x)), y0 = Math.min(...put.map(([a]) => a.y));
    const w = Math.max(...put.map(([a, x]) => x + a.w)) - x0, h = Math.max(...put.map(([a]) => a.y + a.h)) - y0, g = new Uint8Array(w * h);
    for (const [a, X] of put) for (let y = 0; y < a.h; y++) for (let x = 0; x < a.w; x++) if (a.g[y * a.w + x]) g[(y + a.y - y0) * w + x + X - x0] = 1;
    return trim(specks(g, w, h), w, h);
  }
  // Rough fonts leave a few loose blocks around a letter. In a small word they could be the dot of an i, so there everything stays.
  function specks(g, w, h) {
    if (h < 60) return g;
    const seen = new Uint8Array(g.length);
    for (let i = 0; i < g.length; i++) {
      if (!g[i] || seen[i]) continue;
      const q = [i]; seen[i] = 1;
      for (let k = 0; k < q.length; k++) {
        const x = q[k] % w, go = (n, ok) => { if (ok && g[n] && !seen[n]) { seen[n] = 1; q.push(n); } };
        go(q[k] - 1, x > 0); go(q[k] + 1, x < w - 1); go(q[k] - w, q[k] >= w); go(q[k] + w, q[k] + w < g.length);
      }
      if (q.length < 10) for (const n of q) g[n] = 0;
    }
    return g;
  }
  function trim(g, w, h) {
    let x0 = w, x1 = -1, y0 = h, y1 = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (g[y * w + x]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = y; }
    if (x1 < 0) return null;
    const W = x1 - x0 + 1, H = y1 - y0 + 1, o = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) o.set(g.subarray((y + y0) * w + x0, (y + y0) * w + x1 + 1), y * W);
    return { w: W, h: H, g: o };
  }

  const hash = (x, y) => { let n = Math.imul(x + 1, 374761393) ^ Math.imul(y + 1, 668265263); n = Math.imul(n ^ n >>> 13, 1274126177); return ((n ^ n >>> 16) >>> 0) / 2 ** 32; };
  // What each cell of the front is: 0 nothing, 1 to 3 the face from the bottom up, 4 the edge. square: corners of the edge are not rounded.
  function front({ w, h, g }, size, square = false) {
    const e = look(size).edge, out = new Uint8Array(w * h), around = [];
    for (let y = -e; y <= e; y++) for (let x = -e; x <= e; x++) if ((x || y) && (square || x * x + y * y < (e + .5) ** 2)) around.push([x, y]);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (!g[y * w + x]) continue;
      const rim = around.some(([a, c]) => { const X = x + a, Y = y + c; return X < 0 || Y < 0 || X >= w || Y >= h || !g[Y * w + X]; });
      // The shades run into each other a little where they meet.
      out[y * w + x] = rim ? 4 : 1 + Math.max(0, Math.min(2, Math.floor((h - 1 - y) / h * 3 + (hash(x, y) - .5) * .35)));
    }
    return out;
  }
  // How many blocks a word takes, from what front gives.
  function count(cells, size) {
    const { edge, deep } = look(size);
    return cells.reduce((n, c) => n + (c === 4 ? deep : c ? deep - 2 * edge : 0), 0);
  }
  // The word as a building that faces south. The edge stands out in front of the face, on both sides.
  function build(m, colours, size, square) {
    const { w, h } = m, { edge, deep: l } = look(size), cells = front(m, size, square), blocks = new Uint16Array(w * h * l), data = new Uint8Array(w * h * l);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const c = cells[y * w + x];
      if (!c) continue;
      for (let z = 0; z < l; z++) {
        const deep = Math.min(z, l - 1 - z);
        if (c !== 4 && deep < edge) continue;
        const to = c === 4 ? (deep < edge ? colours.edge : colours.side) : deep === edge ? colours.face[c - 1] : colours.side, i = ((h - 1 - y) * l + z) * w + x;
        blocks[i] = to.id; data[i] = to.data;
      }
    }
    return { w, h, l, blocks, data, tiles: [] };
  }
  PSE.blocktext = { MIN, MAX, LONGEST, FONTS, COLOURS, clean, lacks, look, layout, front, count, build };
})();
