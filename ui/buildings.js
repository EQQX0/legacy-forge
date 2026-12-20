// The Buildings page: cut a building out of the world as a .schematic, or put one in.
(() => {
  const PSE = globalThis.PSE, UI = PSE.ui, { h } = UI, S = UI.state, B = PSE.blockInfo, F = PSE.schematic;
  const DIMS = [{ id: 0, name: 'Overworld' }, { id: -1, name: 'Nether' }, { id: 1, name: 'The End' }];
  const M = { open3d: {}, mode: 'import', dim: 0, view: null, s: null, from: null, file: '', at: null, air: false, box: null, y: null, name: 'my-building' };
  // A second save, opened only to take buildings out of it.
  let owner = null, ground = new WeakMap(), other = null;
  const MAX = 3e6;
  const ids = new WeakMap();
  let serial = 0;
  const idOf = s => ids.get(s) || (ids.set(s, ++serial), serial);
  function terrain(world, dim) {
    const key = dim + ':' + world.stamp();
    if (ground.get(world)?.key === key) return ground.get(world).value;
    const keep = value => { ground.set(world, { key, value }); return value; };
    const chunks = [...world.surfaces(dim)];
    if (!chunks.length) return keep(null);
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const c of chunks) { x0 = Math.min(x0, c.x); z0 = Math.min(z0, c.z); x1 = Math.max(x1, c.x); z1 = Math.max(z1, c.z); }
    const cv = h('canvas', { width: (x1 - x0 + 1) * 16, height: (z1 - z0 + 1) * 16 });
    const g = cv.getContext('2d'), img = g.createImageData(cv.width, cv.height), tops = new Map();
    for (const c of chunks) {
      tops.set(c.x + ':' + c.z, c.tops);
      for (let i = 0; i < 256; i++) {
        if (c.tops[i] < 0) continue;
        const north = i >= 16 ? c.tops[i - 16] : c.tops[i], k = c.tops[i] > north ? 1.18 : c.tops[i] < north ? .78 : 1;
        const hex = (B.colors[c.ids[i]] || '#9a8f7f').replace(/^#(.)(.)(.)$/, '#$1$1$2$2$3$3'), n = parseInt(hex.slice(1), 16);
        const p = (((c.z - z0) * 16 + (i >> 4)) * cv.width + (c.x - x0) * 16 + (i & 15)) * 4;
        img.data[p] = (n >> 16) * k; img.data[p + 1] = ((n >> 8) & 255) * k; img.data[p + 2] = (n & 255) * k; img.data[p + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    return keep({ cv, x: x0 * 16, z: z0 * 16, top: (x, z) => tops.get((x >> 4) + ':' + (z >> 4))?.[(z & 15) * 16 + (x & 15)] ?? -1 });
  }
  function counts(s) {
    const n = new Map();
    for (let i = 0; i < s.blocks.length; i++) if (s.blocks[i]) { const k = s.blocks[i]; n.set(k, (n.get(k) || 0) + 1); }
    return [...n].sort((a, b) => b[1] - a[1]);
  }
  const num = v => v.toLocaleString('en-US');
  const art = { bmp: null, name: '', size: 64, standing: true, s: null };
  function picturePanel(done) {
    const input = h('input', { type: 'file', accept: 'image/*', hidden: true });
    input.onchange = async () => {
      const f = input.files[0];
      if (!f) return;
      try { art.bmp = await createImageBitmap(f); } catch { return UI.toast('That file is not a picture I can read. Try a PNG or JPG.'); }
      art.name = f.name; UI.render();
    };
    const out = [h('h2', {}, 'Picture to pixel art'),
      h('button', { type: 'button', className: art.bmp ? '' : 'primary', onclick: () => input.click() }, art.bmp ? 'Choose another picture' : 'Choose a picture'), input];
    if (!art.bmp) return h('div', { className: 'card b-art' }, out, h('p', {}, 'Pick a photo, logo or drawing. It becomes colored blocks you can place in your world.'));
    const cv = h('canvas', { className: 'b-art-view', role: 'img', 'aria-label': 'Preview of the pixel art' });
    const info = h('p', { role: 'status' });
    const paint = () => {
      const long = Math.max(art.bmp.width, art.bmp.height), k = art.size / long;
      const w = Math.max(1, Math.round(art.bmp.width * k)), hh = Math.max(1, Math.round(art.bmp.height * k));
      const t = h('canvas', { width: w, height: hh }), g = t.getContext('2d', { willReadFrequently: true });
      g.imageSmoothingQuality = 'high'; g.drawImage(art.bmp, 0, 0, w, hh);
      art.s = PSE.pixelart.blocks(g.getImageData(0, 0, w, hh).data, w, hh, { standing: art.standing });
      cv.width = w; cv.height = hh;
      const c = cv.getContext('2d'), img = c.createImageData(w, hh);
      for (let row = 0; row < hh; row++) for (let x = 0; x < w; x++) {
        const o = (art.standing ? hh - 1 - row : row) * w + x;
        if (!art.s.blocks[o]) continue;
        img.data.set([...PSE.pixelart.color(art.s.blocks[o], art.s.data[o]), 255], (row * w + x) * 4);
      }
      c.putImageData(img, 0, 0);
      info.textContent = `${w} x ${hh} blocks, ${num(art.s.blocks.reduce((n, b) => n + (b > 0), 0))} in total.`;
    };
    const size = h('input', { type: 'range', min: 16, max: 240, step: 1, value: art.size });
    size.oninput = () => { art.size = +size.value; paint(); };
    const way = UI.select([{ id: 1, name: 'Standing up, like a wall' }, { id: 0, name: 'Flat on the ground' }], art.standing ? 1 : 0);
    way.onchange = () => { art.standing = !!+way.value; paint(); };
    paint();
    return h('div', { className: 'card b-art' }, out, cv, info, UI.field('Size (longest side, in blocks)', size), UI.field('Which way', way),
      h('div', { className: 'row' }, h('button', { type: 'button', className: 'primary', onclick: () => done(art.s, art.name) }, 'Place it in my world')));
  }
  const onPs4 = id => id < 512;
  function blockList(s) {
    const rows = counts(s), total = rows.reduce((t, r) => t + r[1], 0);
    return h('div', { className: 'card b-list' },
      h('h2', {}, `Blocks in it: ${num(total)}`),
      h('div', { className: 'b-scroll' }, h('table', {},
        h('thead', {}, h('tr', {}, h('th', {}, 'Block'), h('th', {}, 'ID'), h('th', {}, 'How many'))),
        h('tbody', {}, rows.map(([id, n]) => h('tr', {},
          h('td', {}, h('i', { className: 'b-swatch', style: `background:${B.colors[id] || '#9a8f7f'}` }), B.name(id), onPs4(id) ? '' : h('span', { className: 'b-bad' }, ' not on PS4')),
          h('td', {}, String(id)), h('td', {}, num(n))))))));
  }

  // Shown inside the Map page, which hands over its row of tools and the dimension it is looking at.
  let shared = {};
  UI.buildPage = (mode, tools, map) => { shared = map; M.mode = mode; if (map.dim != null) M.dim = map.dim; return page(tools); };
  function page(tools) {
    const title = h('h1', {}, 'Map');
    const tabs = () => tools;
    const world = S.blocks?.world;
    if (!world) return h('div', {}, title, h('p', { className: 'note' }, 'Your zip has no .1 files, so there are no blocks to copy or place. Decrypt your .0 and .1 files together with the bot and open that zip.'));
    if (owner !== world) { owner = world; other = null; Object.assign(M, { view: null, at: null, box: null, y: null, from: null }); }
    if (M.mode === 'picture') return h('div', {}, title, tabs(), picturePanel((s, file) => { Object.assign(M, { s, file, at: null, from: null, mode: 'import' }); UI.mapTool('import'); }));
    const importing = M.mode === 'import', borrowing = M.mode === 'other', editing = M.mode === 'edit';
    // T holds the map being looked at: this save, or the other one.
    const T = borrowing && other ? other : M, src = borrowing ? other?.world : world;
    const dims = src ? DIMS.filter(d => src.count(d.id)) : [];
    if (dims.length && !dims.some(d => d.id === T.dim)) T.dim = dims[0].id;
    const pic = src ? terrain(src, T.dim) : null, v = (T.view ||= { x: 0, z: 0, s: 3 });
    // Where a building may go that the save has no chunks for yet: they are made when it is placed.
    const reach = importing && !borrowing && M.dim === 0 ? UI.reach() : 0;
    const topAt = (x, z) => { const t = pic ? pic.top(x, z) : -1; return t >= 0 || !reach || !world.canMake(0, x, z, reach) ? t : world.groundTop(); };

    const stage = h('canvas', { className: 'b-map', width: 640, height: 460, role: 'application', 'aria-label': 'World seen from above' });
    // The canvas has as many pixels as it takes up on screen, so a wide window shows more of the world, sharply.
    new ResizeObserver(() => {
      const w = stage.clientWidth, tall = stage.clientHeight;
      if (w && tall && (w !== stage.width || tall !== stage.height)) { stage.width = w; stage.height = tall; draw(); }
    }).observe(stage);
    const panel = h('div', { className: 'card wm-panel b-panel' }), below = h('div', { className: 'b-below' }), view3d = UI.view3d(), compare = h('div', {});
    const showCompare = () => {
      const s = M.s, at = M.at;
      // The before and after view lays a building over the world as it is, which would still show a moved one in its old place.
      if (!importing || !s || !at || M.from) return compare.replaceChildren();
      const key = [M.dim, idOf(s), at, M.air].join('|');
      if (M.placed === key + '|' + world.stamp()) return compare.replaceChildren(h('p', { className: 'note' }, 'This building is in your world now. The Export page shows your whole world before and after.'));
      if (!M.open3d.compare) return compare.replaceChildren(closed('compare', 'Your world before and after', showCompare));
      compare.replaceChildren(h('div', { className: 'card' }, h('h2', {}, 'Your world before and after'),
        UI.beforeAfter('import', world, { dim: M.dim, jump: 'Go to the building', paste: { origin: [...at], s, air: M.air },
          center: [at[0] + s.w / 2, at[1] + s.h / 3, at[2] + s.l / 2], dist: Math.max(50, Math.max(s.w, s.h, s.l) * 2), key: key + '|' + world.stamp() })));
    };
    // Drawing in 3D is heavy, so nothing is drawn until it is asked for. Once asked, it stays open.
    const closed = (key, title, open) => h('div', { className: 'card' }, h('h2', {}, title),
      h('button', { type: 'button', onclick: () => { M.open3d[key] = true; open(); } }, 'Show in 3D'));
    let model = null;
    // With "was", the same box as the save was opened, the view can be switched between before and after.
    const show3d = (s, was) => {
      if (s === model) return;
      model = s;
      if (!s) { view3d.set(s); return below.replaceChildren(); }
      if (!M.open3d.model) return below.replaceChildren(closed('model', '3D view', () => { model = null; show3d(s, was); }), blockList(s));
      let cam = null;
      if (was) {
        const key = [M.dim, T.box, T.y].join();
        if (M.cam?.key !== key) M.cam = { key, x: s.w / 2, y: 1 + s.h / 3, z: s.l / 2, yaw: .7, pitch: .65, dist: Math.max(30, Math.max(s.w, s.h, s.l) * 1.9) };
        cam = M.cam;
      }
      const tabs = h('div', { className: 'row ba-tabs', role: 'group', 'aria-label': 'Before or after' });
      const show = side => {
        M.side = side;
        view3d.set(side === 'before' ? was : s, cam);
        tabs.replaceChildren(...[['before', 'Before'], ['after', 'After']].map(([k, text]) =>
          h('button', { type: 'button', className: k === side ? 'primary' : '', 'aria-pressed': String(k === side), onclick: () => show(k) }, text)));
      };
      if (was) show(M.side || 'after'); else view3d.set(s);
      below.replaceChildren(h('div', { className: 'card' }, h('h2', {}, '3D view'), was ? tabs : null, view3d.el), blockList(s));
    };

    const draw = () => {
      const g = stage.getContext('2d');
      g.imageSmoothingEnabled = false;
      g.fillStyle = '#2b2b2b'; g.fillRect(0, 0, stage.width, stage.height);
      const sx = x => stage.width / 2 + (x - v.x) * v.s, sz = z => stage.height / 2 + (z - v.z) * v.s;
      if (reach) {
        const lo = -Math.floor(reach / 2) * 16;
        g.fillStyle = '#333333'; g.fillRect(sx(lo), sz(lo), reach * 16 * v.s, reach * 16 * v.s);
        g.strokeStyle = '#888888'; g.lineWidth = 2; g.strokeRect(sx(lo), sz(lo), reach * 16 * v.s, reach * 16 * v.s);
      }
      if (pic) g.drawImage(pic.cv, sx(pic.x), sz(pic.z), pic.cv.width * v.s, pic.cv.height * v.s);
      const box = importing
        ? (M.s && M.at && [M.at[0], M.at[2], M.s.w, M.s.l])
        : (T.box && [Math.min(T.box[0], T.box[2]), Math.min(T.box[1], T.box[3]), Math.abs(T.box[2] - T.box[0]) + 1, Math.abs(T.box[3] - T.box[1]) + 1]);
      if (!box) return;
      g.fillStyle = importing ? 'rgba(29,95,224,.35)' : 'rgba(255,200,30,.35)';
      g.strokeStyle = importing ? '#1d5fe0' : '#ffc81e'; g.lineWidth = 2;
      g.fillRect(sx(box[0]), sz(box[1]), box[2] * v.s, box[3] * v.s);
      g.strokeRect(sx(box[0]), sz(box[1]), box[2] * v.s, box[3] * v.s);
      // Which way it faces matters only for a building being placed.
      if (importing) marks(g, box, F.front(M.s), sx, sz);
    };
    // The middle of the building, and an arrow out of the side it faces.
    const marks = (g, [x, z, w, l], { side }, sx, sz) => {
      const [dx, dz] = { north: [0, -1], south: [0, 1], west: [-1, 0], east: [1, 0] }[side];
      const mx = Math.floor(x + (w - 1) / 2), mz = Math.floor(z + (l - 1) / 2), cx = sx(mx + .5), cz = sz(mz + .5);
      const size = Math.max(8, v.s), len = (dx ? w : l) * v.s / 2 + 22;
      const path = () => {
        g.beginPath(); g.moveTo(cx, cz); g.lineTo(cx + dx * len, cz + dz * len);
        for (const k of [-1, 1]) { g.moveTo(cx + dx * len, cz + dz * len); g.lineTo(cx + dx * (len - 11) - dz * k * 8, cz + dz * (len - 11) + dx * k * 8); }
        g.stroke();
      };
      g.lineCap = 'round';
      for (const [color, width] of [['#000', 6], ['#fff', 3]]) { g.strokeStyle = color; g.lineWidth = width; path(); }
      g.fillStyle = '#ffe14d'; g.strokeStyle = '#000'; g.lineWidth = 2;
      g.fillRect(cx - size / 2, cz - size / 2, size, size); g.strokeRect(cx - size / 2, cz - size / 2, size, size);
    };
    const zoom = k => { v.s = Math.max(.5, Math.min(30, v.s * k)); draw(); };
    const blockAt = e => {
      const r = stage.getBoundingClientRect(), k = stage.width / r.width;
      return [Math.floor(v.x + ((e.clientX - r.left) * k - stage.width / 2) / v.s), Math.floor(v.z + ((e.clientY - r.top) * k - stage.height / 2) / v.s)];
    };
    let drag = null;
    stage.oncontextmenu = e => e.preventDefault();
    stage.onpointerdown = e => {
      stage.setPointerCapture(e.pointerId);
      const select = !importing && e.button === 0;
      drag = { x: e.clientX, y: e.clientY, vx: v.x, vz: v.z, moved: false, select, button: e.button };
      if (select) { const p = blockAt(e); T.box = [...p, ...p]; T.y = null; draw(); }
    };
    stage.onpointermove = e => {
      if (!drag) return;
      if (drag.select) { [T.box[2], T.box[3]] = blockAt(e); return draw(); }
      const dx = e.clientX - drag.x, dz = e.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dz) < 5) return;
      drag.moved = true;
      const k = stage.width / stage.getBoundingClientRect().width;
      v.x = drag.vx - dx * k / v.s; v.z = drag.vz - dz * k / v.s; draw();
    };
    stage.onpointercancel = () => { drag = null; };
    stage.onpointerup = e => {
      const d = drag; drag = null;
      if (!d) return;
      if (d.select) {
        // Start from the lowest ground in the box and go up to the highest block, which fits most builds.
        let lo = 255, hi = 0;
        const [x0, x1] = [T.box[0], T.box[2]].sort((a, b) => a - b), [z0, z1] = [T.box[1], T.box[3]].sort((a, b) => a - b);
        for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) { const t = pic ? pic.top(x, z) : -1; if (t >= 0) { lo = Math.min(lo, t); hi = Math.max(hi, t); } }
        // Editing starts a block under the lowest ground, as the owner asked; a building being copied starts above the ground.
        T.y = hi >= lo ? [editing ? Math.max(0, lo - 1) : Math.min(lo + 1, hi), hi] : [0, 0];
        refresh();
      } else if (importing && !d.moved && d.button === 0 && M.s) {
        const [x, z] = blockAt(e), t = topAt(x, z);
        if (t < 0) return UI.toast('That spot is outside your saved world');
        M.at = [x, t + 1, z]; refresh();
      }
    };
    stage.addEventListener('wheel', e => { e.preventDefault(); zoom(e.deltaY < 0 ? 1.2 : 1 / 1.2); }, { passive: false });
    stage.tabIndex = 0;
    stage.onkeydown = e => {
      const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (d) { e.preventDefault(); v.x += d[0] * 40 / v.s; v.z += d[1] * 40 / v.s; return draw(); }
      if (e.key === 'Enter' && importing && M.s) {
        const x = Math.floor(v.x), z = Math.floor(v.z), t = topAt(x, z);
        if (t < 0) return UI.toast('That spot is outside your saved world');
        M.at = [x, t + 1, z]; refresh();
      }
    };

    const xyz = (value, set) => ['X', 'Y', 'Z'].map((t, k) => {
      const i = h('input', { type: 'number', step: 1, value: value[k] });
      i.onchange = () => { if (i.value !== '') set(k, Math.round(+i.value)); refresh(); };
      return UI.field(t, i);
    });
    const after = msg => { S.blocks.pictures = {}; UI.toast(msg); UI.render(); };

    const site = () => h('a', { href: 'https://www.minecraft-schematics.com/', target: '_blank', rel: 'noopener noreferrer' }, 'minecraft-schematics.com');
    function importPanel() {
      const pickFile = h('input', { type: 'file', accept: '.schematic,.schem,.litematic', hidden: true });
      pickFile.onchange = async () => {
        const f = pickFile.files[0];
        if (!f) return;
        try {
          const s = await F.read(new Uint8Array(await f.arrayBuffer()));
          if (s.blocks.length > MAX) throw new Error(`That build is ${num(s.blocks.length)} blocks. The most this page takes is ${num(MAX)}.`);
          M.s = s; M.file = f.name; M.from = null; refresh();
        } catch (e) { UI.toast(e.message); }
      };
      const out = [h('h2', {}, 'Import a building'),
        h('button', { type: 'button', className: M.s ? '' : 'primary', onclick: () => pickFile.click() }, M.s ? 'Choose another file' : 'Choose a building file'), pickFile];
      if (!M.s) return [...out, h('p', {}, 'Use a building you exported here, or download one from ', site(), '.'), h('p', { className: 'dim' }, '.schematic, .schem and .litematic work. A .schem or .litematic is converted for the PS4 by itself, and scaled down if it is too big.'), h('p', { className: 'dim' }, 'Nothing changes in your world until you press Place.')];
      out.push(h('p', { className: 'b-file' }, M.file),
        h('div', { className: 'row' }, h('button', { type: 'button', onclick: () => { M.s = F.rotate(M.s); refresh(); } }, 'Turn right'),
          h('button', { type: 'button', onclick: () => { M.s = F.rotate(F.rotate(F.rotate(M.s))); refresh(); } }, 'Turn left'),
          h('button', { type: 'button', className: 'danger', onclick: () => { M.s = null; M.at = null; M.from = null; refresh(); } }, M.from ? 'Cancel' : 'Delete')));
      const c = M.s.converted;
      if (c) out.push(h('div', { className: 'note', role: 'status' },
        h('p', {}, 'Converted for the PS4.'),
        c.from ? h('p', {}, `It was too big, so it was scaled down from ${c.from.join(' x ')} to ${[M.s.w, M.s.h, M.s.l].join(' x ')}.`) : null,
        c.unknown.length ? h('p', {}, `These blocks are not on the PS4, so they became stone: ${c.unknown.slice(0, 8).join(', ')}${c.unknown.length > 8 ? `, and ${c.unknown.length - 8} more` : ''}.`) : null));
      out.push(h('p', {}, 'More builds: ', site()));
      if (!M.at) return [...out, h('p', { className: 'note' }, M.from ? 'Now click the map where it should move to.' : 'Now click the map where it should go.')];
      out.push(h('h3', {}, 'North-west bottom corner'), h('div', { className: 'wm-xyz' }, xyz(M.at, (k, n) => { M.at[k] = n; })),
        h('label', { className: 'check' }, h('input', { type: 'checkbox', checked: M.air, onchange: e => { M.air = e.target.checked; refresh(); } }), 'Clear what is inside its empty space'));
      const p = world.planPaste(M.dim, M.at, M.s, { air: M.air, reach: UI.reach() });
      const gone = Object.entries(p.replaced).sort((a, b) => b[1] - a[1]), lost = gone.reduce((t, r) => t + r[1], 0);
      const bad = counts(M.s).filter(([id]) => !onPs4(id)).reduce((t, r) => t + r[1], 0);
      out.push(h('h3', {}, 'What will happen'),
        h('ul', { className: 'b-plan' },
          h('li', {}, h('b', {}, num(p.placed)), ' blocks placed'),
          h('li', {}, h('b', {}, num(lost)), ' blocks already there get replaced'),
          p.newChunks ? h('li', {}, h('b', {}, num(p.newChunks)), p.newChunks === 1 ? ' new chunk is made for it' : ' new chunks are made for it') : null,
          M.s.tiles.length ? h('li', {}, h('b', {}, num(M.s.tiles.length)), ' chests, signs or similar come with it') : null,
          bad ? h('li', {}, h('b', {}, num(bad)), ' blocks are not on PS4 and are left out') : null),
        gone.length ? h('details', {}, h('summary', {}, 'What gets replaced'), h('ul', { className: 'b-plan' }, gone.map(([id, n]) => h('li', {}, h('b', {}, num(n)), ' ' + B.name(+id))))) : null,
        p.outside ? h('p', { className: 'note' }, `${num(p.outside)} blocks would be outside your saved world. Move it, or change Y so it fits between 0 and 255.`) : null,
        h('div', { className: 'row' },
          h('button', { type: 'button', className: 'primary', disabled: !!p.outside, onclick: () => {
            const from = M.from;
            // The building held here was copied from the world, so it is only good while that stays as it was.
            if (from && from.stamp !== world.stamp()) { M.from = M.s = M.at = null; refresh(); return UI.toast('The world has changed. Pick the building again.'); }
            try {
              const options = { air: M.air, reach: UI.reach() };
              if (from ? !world.move(from.dim, from.a, from.b, M.dim, M.at, M.s, options) : !world.paste(M.dim, M.at, M.s, options)) return UI.toast('Nothing to place there');
            } catch (e) { return UI.toast(e.message); }
            if (from) { M.from = M.s = M.at = null; return after(`Building moved: ${num(p.placed)} blocks`); }
            M.placed = [M.dim, idOf(M.s), M.at, M.air].join('|') + '|' + world.stamp();
            after(`Building placed: ${num(p.placed)} blocks`);
          } }, M.from ? 'Move building' : 'Place building'),
          h('button', { type: 'button', disabled: !world.edits(), onclick: () => { world.undo(); after('Undid the last block change'); } }, 'Undo')));
      return out;
    }
    let cut = null;
    function openOther() {
      const input = h('input', { type: 'file', accept: '.zip', hidden: true });
      input.onchange = async () => {
        const f = input.files[0];
        if (!f) return;
        UI.toast('Opening that map...');
        try {
          const z = await PSE.zip.openSave(new Uint8Array(await f.arrayBuffer()));
          const w = z.blocks?.length ? await PSE.terrain.open(z.blocks) : null;
          if (!w || !DIMS.some(d => w.count(d.id))) throw new Error('That zip has no blocks in it. It needs the .1 files too.');
          other = { world: w, name: f.name, dim: 0, view: null, box: null, y: null };
          UI.render();
        } catch (e) { UI.toast(e.message); }
      };
      return [h('button', { type: 'button', className: other ? '' : 'primary', onclick: () => input.click() }, other ? 'Open a different map' : 'Open the other map (.zip)'), input];
    }
    function exportPanel() {
      cut = null;
      const out = [h('h2', {}, editing ? 'Edit blocks' : borrowing ? 'Take a building from another map' : 'Export a building'), ...(borrowing ? openOther() : [])];
      if (borrowing && !other) return [...out, h('p', {}, 'Open the Decrypted-Saves zip of the map that has the build you want. It needs its .0 and .1 files, like yours.'), h('p', { className: 'dim' }, 'That map is only read. It is never changed.')];
      if (borrowing) out.push(h('p', { className: 'b-file' }, other.name));
      if (!T.box || !T.y) return [...out, h('p', {}, editing ? 'Hold left click on the map and drag a box around the part to change.' : 'Hold left click on the map and drag a box around the building.'), editing ? null : h('p', { className: 'dim' }, 'Right click and drag to move the map. Scroll to zoom.')];
      const a = [Math.min(T.box[0], T.box[2]), T.y[0], Math.min(T.box[1], T.box[3])], b = [Math.max(T.box[0], T.box[2]), T.y[1], Math.max(T.box[1], T.box[3])];
      const setA = (k, n) => { if (k === 1) T.y[0] = Math.max(0, Math.min(255, n)); else T.box = [k ? a[0] : n, k ? n : a[2], b[0], b[2]]; };
      const setB = (k, n) => { if (k === 1) T.y[1] = Math.max(0, Math.min(255, n)); else T.box = [a[0], a[2], k ? b[0] : n, k ? n : b[2]]; };
      out.push(h('div', { className: 'b-group b-corners' }, h('h3', {}, 'From'), h('div', { className: 'wm-xyz' }, xyz(a, setA)), h('h3', {}, 'To'), h('div', { className: 'wm-xyz' }, xyz(b, setB))));
      const size = (b[0] - a[0] + 1) * (Math.abs(b[1] - a[1]) + 1) * (b[2] - a[2] + 1);
      if (size > MAX) return [...out, h('p', { className: 'note' }, `That box is ${num(size)} blocks. Make it smaller: the most is ${num(MAX)}.`)];
      cut = src.copy(T.dim, a, b);
      const total = counts(cut).reduce((t, r) => t + r[1], 0);
      if (editing) return [...out, ...editTools(a, b)];
      out.push(h('h3', {}, 'What will happen'),
        h('ul', { className: 'b-plan' },
          h('li', {}, h('b', {}, num(total)), borrowing ? ' blocks taken from that map' : ' blocks saved to a file'),
          cut.tiles.length ? h('li', {}, h('b', {}, num(cut.tiles.length)), ' chests, signs or similar, with what is in them') : null,
          h('li', {}, borrowing ? 'Next you pick where it goes in your world' : 'Your world is not changed')));
      if (borrowing) {
        out.push(h('button', { type: 'button', className: 'primary', disabled: !total, onclick: () => {
          Object.assign(M, { s: cut, file: `Building from ${other.name}`, at: null, from: null });
          UI.mapTool('import');
        } }, 'Add it to my world'));
        return out;
      }
      const name = h('input', { value: M.name });
      name.oninput = () => { M.name = name.value; };
      out.push(UI.field('File name', name),
        h('button', { type: 'button', className: 'primary', disabled: !total, onclick: async () => {
          UI.download(await F.write(cut), (M.name.trim().replace(/[\\/:*?"<>|]+/g, '-') || 'building') + '.schematic');
          UI.toast('Building downloaded');
        } }, 'Export building'));
      // Move takes it out when it is put down. Cut takes it out now and holds on to it.
      const hold = (file, from) => { Object.assign(M, { s: cut, file, at: null, from, mode: 'import' }); UI.mapTool('import'); };
      out.push(h('div', { className: 'row' },
        h('button', { type: 'button', disabled: !total, onclick: () => hold('Building to move', { dim: T.dim, a, b, stamp: world.stamp() }) }, 'Move'),
        h('button', { type: 'button', className: 'danger', disabled: !total, onclick: () => {
          world.fill(T.dim, a, b, 0, 0);
          S.blocks.pictures = {};
          UI.toast(`Cut ${num(total)} blocks`);
          hold('Cut building', null);
        } }, 'Cut')));
      return out;
    }
    // Fill, replace or clear everything in the box.
    function editTools(a, b) {
      const value = (id, data) => (data == null ? String(id) : id + ':' + data);
      const label = (id, data) => B.list.find(x => x.id === id && (data == null || B.kind(id, x.data) === data))?.name || B.name(id);
      const there = new Map();
      for (let i = 0; i < cut.blocks.length; i++) {
        const id = cut.blocks[i];
        if (id) there.set(value(id, B.kind(id, cut.data[i])), label(id, B.kind(id, cut.data[i])));
      }
      const parts = [['all', 'Whole box'], ['walls', 'Walls'], ['floor', 'Floor'], ['top', 'Top'], ['shell', 'Outside'], ['inside', 'Inside']];
      const part = UI.select(parts.map(([id, name]) => ({ id, name })), M.part || 'all');
      part.onchange = () => { M.part = part.value; };
      // The first box picks the block; a second one appears for those that come in kinds.
      const groups = [{ name: 'Air', variants: [{ id: 0, data: 0, name: 'Air' }] }, ...B.families], keyOf = x => value(x.id, x.data);
      const current = M.block || '1:0', family = groups.find(f => f.variants.some(x => keyOf(x) === current)) || groups[0];
      const block = UI.blockPick('Block', groups.map(f => ({ id: f.name, name: f.name, tile: keyOf(f.variants[0]) })), family.name, id => {
        const picked = groups.find(f => f.name === id);
        M.block = picked ? keyOf(picked.variants[0]) : id; refresh();
      }, B.list.map(x => ({ id: keyOf(x), name: x.name })), '');
      const variant = family.variants.length > 1 ? UI.blockPick('Variant', family.variants.map(x => ({ id: keyOf(x), name: x.name })), current, k => { M.block = k; refresh(); }) : null;
      // What to replace: any number of kinds, or All.
      const amount = new Map();
      for (let i = 0; i < cut.blocks.length; i++) {
        const id = cut.blocks[i], key = id ? value(id, B.kind(id, cut.data[i])) : '0';
        amount.set(key, (amount.get(key) || 0) + 1);
      }
      const chosen = new Set([...(M.only || [])].filter(k => k === '0' || there.has(k)));
      const search = h('input', { type: 'search', placeholder: 'Type to find', 'aria-label': 'Find a block to replace' });
      const ticks = [['all', 'All'], ['0', 'Air'], ...[...there].sort((p, q) => amount.get(q[0]) - amount.get(p[0]))].map(([key, name]) => {
        const box = h('input', { type: 'checkbox', checked: key === 'all' ? !chosen.size : chosen.has(key) });
        box.onchange = () => {
          if (key === 'all') chosen.clear(); else box.checked ? chosen.add(key) : chosen.delete(key);
          M.only = [...chosen];
          for (const t of ticks) t.box.checked = t.key === 'all' ? !chosen.size : chosen.has(t.key);
        };
        const count = key === 'all' ? '' : num(amount.get(key) || 0);
        return { key, name, box, row: h('label', { className: 'check' }, box, key === 'all' ? null : UI.blockTile(key), h('span', {}, name), h('span', { className: 'dim b-count' }, count)) };
      });
      search.oninput = () => { const q = search.value.trim().toLowerCase(); for (const t of ticks) t.row.hidden = !t.name.toLowerCase().includes(q); };
      const kinds = () => chosen.size ? [...chosen].map(k => { const [id, data] = k.split(':').map(Number); return { id, data: k.includes(':') ? data : null, mask: B.mask(id) }; }) : { id: null };
      const run = (verb, id, data, only) => {
        const n = world.fill(T.dim, a, b, id, data, only, M.part);
        if (!n) return UI.toast('Nothing to change there');
        after(`${verb} ${num(n)} blocks`);
      };
      const pick = () => (M.block || '1:0').split(':').map(Number);
      // Alike things sit together, and every button is at the bottom.
      const group = (...kids) => h('div', { className: 'b-group' }, ...kids);
      const button = (text, onclick, more = {}) => h('button', { type: 'button', onclick, ...more }, text);
      return [group(UI.field('Where', part)), group(h('h3', {}, 'Fill'), block.el, variant?.el),
        group(h('h3', {}, 'Replace'), search, h('div', { className: 'b-ticks', role: 'group', 'aria-label': 'Replace' }, ticks.map(t => t.row))),
        h('div', { className: 'b-actions' },
          button('Fill', () => run('Filled', ...pick()), { className: 'primary' }),
          button('Replace', () => run('Replaced', ...pick(), kinds())),
          button('Clear', () => run('Cleared', 0, 0), { className: 'danger' }),
          button('Undo', () => { world.undo(); after('Undid the last block change'); }, { disabled: !world.edits() }))];
    }
    const in3d = editing && M.see3d;
    const corners = () => T.box && T.y && [[Math.min(T.box[0], T.box[2]), T.y[0], Math.min(T.box[1], T.box[3])], [Math.max(T.box[0], T.box[2]), T.y[1], Math.max(T.box[1], T.box[3])]];
    // Left click puts one corner on the block, right click the other.
    const clicked = { from: null, to: null };
    const choose = (at, button) => {
      const [a, b] = corners() || [at, at];
      const p = button === 2 ? a : at, q = button === 2 ? at : b;
      T.box = [p[0], p[2], q[0], q[2]]; T.y = [Math.min(p[1], q[1]), Math.max(p[1], q[1])];
      refresh();
    };
    const view3 = () => UI.world3d(world, T.dim, T.box ? [(T.box[0] + T.box[2]) / 2, T.y[0], (T.box[1] + T.box[3]) / 2] : [v.x, 64, v.z], {
      slot: 'edit', dist: 60, edit: { box: clicked, area: corners, gates: () => [], pick: (hit, button) => choose(hit.at, button) },
    });
    function refresh() {
      panel.replaceChildren(...(importing ? importPanel() : exportPanel()).filter(Boolean));
      const [a, b] = corners() || [];
      Object.assign(clicked, { from: a || null, to: b || null });
      show3d(in3d ? null : importing ? M.s : cut, editing && !in3d && cut ? world.copy(T.dim, a, b, 'original') : null);
      showCompare();
      draw();
    }
    const dim = UI.select(dims, T.dim);
    dim.onchange = () => { Object.assign(T, { dim: +dim.value, view: null, box: null, y: null }); if (T === M) { M.at = null; shared.dim = T.dim; } UI.render(); };
    refresh();
    return h('div', {}, title,
      tabs(),
      dims.length ? h('div', { className: 'row' }, UI.field('World', dim)) : null,
      h('div', { className: 'wm' },
        h('div', {},
          in3d ? view3() : stage,
          h('div', { className: 'row wm-zoom' },
            in3d ? null : [h('button', { type: 'button', 'aria-label': 'Zoom in', onclick: () => zoom(1.5) }, '+'),
              h('button', { type: 'button', 'aria-label': 'Zoom out', onclick: () => zoom(1 / 1.5) }, '−')],
            editing ? h('button', { type: 'button', onclick: () => { M.see3d = !M.see3d; UI.render(); } }, in3d ? 'Top view' : '3D view') : null)),
        panel), compare, below);
  }
})();
