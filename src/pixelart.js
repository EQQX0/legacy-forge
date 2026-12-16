// Pictures into Minecraft: where a picture sits on a 128x128 map, and which block each pixel becomes.
(() => {
  const PSE = (globalThis.PSE ||= {});
  function frame(w, h, { fit = 'whole', zoom = 1, dx = 0, dy = 0 } = {}, size = 128) {
    const k = (fit === 'fill' ? Math.max : Math.min)(size / w, size / h) * zoom;
    return [(size - w * k) / 2 + dx, (size - h * k) / 2 + dy, w * k, h * k];
  }
  // Average colours of the concrete (251) and terracotta (159) textures, in data-value order.
  const rgb = {
    251: 'cfd5d6 e06101 a9309f 2489c7 f1af15 5ea918 d5658f 373a3e 7d7d73 157788 64209c 2d2f8f 603c20 495b24 8e2121 080a0f',
    159: 'd2b2a1 a25426 96586d 716d8a ba8523 677535 a24e4f 392a24 876b62 575b5b 764656 4a3c5b 4d3324 4c532a 8f3d2f 251710',
  };
  const palette = Object.entries(rgb).flatMap(([id, list]) => list.split(' ').map((hex, data) => ({ id: +id, data, c: [0, 2, 4].map(i => parseInt(hex.substr(i, 2), 16)) })));
  function blocks(rgba, w, h, { standing = true } = {}) {
    const out = { w, h: standing ? h : 1, l: standing ? 1 : h, blocks: new Uint16Array(w * h), data: new Uint8Array(w * h), tiles: [] };
    for (let row = 0; row < h; row++) for (let x = 0; x < w; x++) {
      const p = (row * w + x) * 4;
      if (rgba[p + 3] < 128) continue;
      let best = null, bd = Infinity;
      for (const b of palette) {
        const d = 2 * (b.c[0] - rgba[p]) ** 2 + 4 * (b.c[1] - rgba[p + 1]) ** 2 + 3 * (b.c[2] - rgba[p + 2]) ** 2;
        if (d < bd) { bd = d; best = b; }
      }
      const o = (standing ? h - 1 - row : row) * w + x;
      out.blocks[o] = best.id; out.data[o] = best.data;
    }
    return out;
  }
  const color = (id, data) => palette.find(b => b.id === id && b.data === data)?.c || [0, 0, 0];
  PSE.pixelart = { frame, blocks, color };
})();
