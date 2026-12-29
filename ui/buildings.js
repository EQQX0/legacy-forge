// The Buildings page: cut a building out of the world as a .schematic, or put one in.
(() => {
  const PSE = globalThis.PSE, UI = PSE.ui, { h } = UI, S = UI.state, B = PSE.blockInfo, F = PSE.schematic;
  const DIMS = [[0, 'overworld'], [-1, 'nether'], [1, 'end']].map(([id, key]) => ({ id, get name() { return UI.t('gui.' + key); } }));
  const M = { mode: 'import', builds: [], build: 0, dim: 0, s: null, from: null, file: '', at: null, air: false, box: null, y: null, name: 'my-building',
    slot: 0, shape: 'box', hollow: false, thick: 1, dir: 'y', noTop: false, noBottom: false, empty: false, clear: true, mix: [{ id: 1, data: 0, pct: 100 }], tall: 1, pattern: 'streaks', length: 5, along: 'x', rise: 'y', seed: 1, edge: null, edged: false };
  const SHAPES = () => [['box', UI.t('buildings.box')], ['sphere', UI.t('buildings.sphere')], ['dome', UI.t('buildings.dome')], ['cylinder', UI.t('buildings.cylinder')], ['cone', UI.t('buildings.cone')], ['pyramid', UI.t('buildings.pyramid')]];
  const WAYS = () => [['y', UI.t('buildings.up')], ['x', UI.t('buildings.east_west')], ['z', UI.t('buildings.north_south')]];
  // Filled or hollow. set gets true for hollow.
  const hollowSwitch = set => h('div', { className: 'b-switch', role: 'group', 'aria-label': UI.t('buildings.filled_or_hollow') }, [[UI.t('buildings.filled'), false], [UI.t('buildings.hollow'), true]].map(([text, v]) =>
    h('button', { type: 'button', 'aria-pressed': String(M.hollow === v), onclick: () => { if (M.hollow !== v) set(v); } }, text)));
  const listOf = list => list.map(([id, name]) => ({ id, name }));
  // Percentages scaled to add up to a total, in whole numbers.
  function even(mix, total = 100) {
    const sum = mix.reduce((t, b) => t + b.pct, 0);
    const parts = mix.map(b => (sum ? b.pct / sum : 1 / mix.length) * total);
    mix.forEach((b, i) => { b.pct = Math.floor(parts[i]); });
    let left = total - mix.reduce((t, b) => t + b.pct, 0);
    for (const i of [...mix.keys()].sort((p, q) => parts[q] % 1 - parts[p] % 1)) if (left-- > 0) mix[i].pct++;
  }
  // The shape for a box, as a building. Made again only when something about it changes.
  let made = { key: '' };
  // A shape is built of blocks alone: what carries more than a number is put down one at a time.
  const lone = x => UI.loneBlock(x), solids = () => M.mix.filter(x => !lone(x)), GN = PSE.generators;
  function shaped([a, b]) {
    const size = b.map((v, i) => v - a[i] + 1), { hollow, dir } = M, edge = M.edged && M.shape === 'box' ? M.edge : null;
    const key = JSON.stringify([size, M.shape, hollow, M.thick, dir, M.noTop, M.noBottom, M.empty, edge, solids(), M.pattern, M.length, M.along, M.rise, M.seed]);
    if (made.key !== key) {
      const mask = PSE.shapes.mask(M.shape, size, { hollow, thick: M.thick, dir, noTop: M.noTop, noBottom: M.noBottom, empty: hollow && M.empty, edge: !!edge });
      const s = PSE.shapes.build(mask, size, solids().length ? solids() : [{ id: 0, data: 0, pct: 100 }], { pattern: M.pattern, length: M.length, axis: M.pattern === 'gradient' ? M.rise : M.along, seed: M.seed, edge });
      made = { key, s, top: null };
    }
    return made;
  }
  // The shape seen from above, one pixel for each block.
  function fromAbove(m) {
    if (m.top) return m.top;
    const { w, h: tall, l, blocks, data } = m.s, cv = h('canvas', { width: w, height: l }), g = cv.getContext('2d'), img = g.createImageData(w, l);
    // Layer by layer from the top, and only the columns that have no block yet.
    const open = Uint32Array.from({ length: w * l }, (_, i) => i);
    for (let y = tall - 1, left = open.length; y >= 0 && left; y--) {
      const from = y * w * l;
      let still = 0;
      for (let k = 0; k < left; k++) {
        const i = open[k], o = from + i;
        if (blocks[o]) img.data.set([...PSE.blockColor(blocks[o], data[o]), 255], i * 4); else open[still++] = i;
      }
      left = still;
    }
    g.putImageData(img, 0, 0);
    return (m.top = cv);
  }
  // A building seen from a corner, for its place in the bar. Big ones are drawn with only some of their blocks.
  function fromCorner({ w, h: tall, l, blocks, data }) {
    const k = Math.ceil(Math.max(w, tall, l) / 48), [a, b, c] = [w, tall, l].map(n => Math.ceil(n / k)), wide = (a + c) * 2, high = a + c + b * 2 + 1;
    const cv = h('canvas', { width: wide, height: high }), g = cv.getContext('2d'), img = g.createImageData(wide, high);
    // From the back to the front and from the bottom up, so what is nearer covers what is behind it.
    for (let y = 0; y < b; y++) for (let z = 0; z < c; z++) for (let x = 0; x < a; x++) {
      const o = (y * k * l + z * k) * w + x * k;
      if (!blocks[o] || blocks[o] > 511) continue;
      const rgb = PSE.blockColor(blocks[o], data[o]), left = (x - z + c - 1) * 2, top = x + z + (b - 1 - y) * 2;
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
        const light = j < 2 ? 1 : i < 2 ? .8 : .6, q = ((top + j) * wide + left + i) * 4;
        if (top + j < high) { for (let n = 0; n < 3; n++) img.data[q + n] = rgb[n] * light; img.data[q + 3] = 255; }
      }
    }
    g.putImageData(img, 0, 0);
    return cv;
  }
  // What a generator gives, how often, how close a player has to be and where it drops. set gets the new settings, and true while a number is still being typed.
  function generatorFields(get, set) {
    const L = GN.LIMITS, flat = [-L.side, L.side], put = (patch, late) => set(GN.clean({ ...get(), ...patch }), late);
    const number = (title, now, [min, max], step, patch) => {
      const i = h('input', { type: 'number', min, max, step, value: now() });
      i.oninput = () => { if (i.value !== '' && Number.isFinite(+i.value) && (step === 1 || +i.value > 0)) put(patch(+i.value), true); };
      i.onchange = () => { i.value = now(); };
      return UI.field(title, i);
    };
    const along = (k, title, limits) => number(title, () => get().drop[k], limits, 1, v => ({ drop: get().drop.map((n, i) => (i === k ? v : n)) }));
    return [h('div', { className: 'b-gives' }, UI.inventory(get().items, items => put(items.length ? { items } : {}), { slots: L.kinds })),
      h('div', { className: 'b-pair' }, number(UI.t('gui.seconds_per_drop'), () => GN.ticks(get().perSecond) / 20, [1 / L.perSecond[1], 1 / L.perSecond[0]], .05, v => ({ perSecond: 1 / v })),
        number(UI.t('gui.works_within_blocks'), () => get().range, L.range, 1, range => ({ range }))),
      h('h3', {}, UI.t('gui.drops_at')), h('div', { className: 'wm-xyz' }, along(0, 'X', flat), along(1, 'Y', [-L.below, L.above]), along(2, 'Z', flat))];
  }
  // The comment of a teleport block is kept with the entities, not with the blocks. These say which change of the one belongs to which of the other,
  // so one undo takes both: [time of the block change, time of the comment change]. A change of a hologram has no block with it: null.
  let pairs = [], unpaired = [];
  const isPair = (list, a, b) => !!a && !!b && list.some(([x, y]) => x === a && y === b);
  // Takes back, or does again, an edit to blocks and the one to the save that belongs to it. False when the last one stands alone.
  UI.pairs = {
    undo(w, s) { if (!w?.edits() || !isPair(pairs, w.lastEdit(), s.lastEdit())) return false; w.undo(); s.undo(); unpaired.push([w.lastUndo(), s.lastUndo()]); return true; },
    redo(w, s) { if (!w?.redos() || !isPair(unpaired, w.lastUndo(), s.lastUndo())) return false; w.redo(); s.redo(); pairs.push([w.lastEdit(), s.lastEdit()]); return true; },
  };
  let owner = null;
  // A teleport block on its own, one and two blocks tall, for the preview.
  const GATES = Object.fromEntries([1, 2].map(h => [h, { w: 1, h, l: 1, blocks: new Uint16Array(h).fill(209), data: new Uint8Array(h), tiles: [], entities: [] }]));
  const SPAWNER = { w: 1, h: 1, l: 1, blocks: new Uint16Array(1).fill(52), data: new Uint8Array(1), tiles: [], entities: [] };
  // The color of each kind, on the map and in 3D.
  const INK = { gate: [.8, .3, 1], gen: [.15, .95, .85], holo: [1, 1, 1] }, css = kind => `rgb(${INK[kind].map(n => Math.round(n * 255)).join()})`;
  const kindIn = x => (x?.holo ? 'holo' : x?.gen ? 'gen' : x?.id === 209 ? 'gate' : null);
  const MAX = PSE.schematic.MAX;
  const counted = new WeakMap();
  function counts(s) {
    if (counted.has(s)) return counted.get(s);
    const n = new Uint32Array(65536), { blocks } = s, out = [];
    for (let i = 0; i < blocks.length; i++) n[blocks[i]]++;
    for (let id = 1; id < n.length; id++) if (n[id]) out.push([id, n[id]]);
    counted.set(s, out.sort((a, b) => b[1] - a[1]));
    return out;
  }
  // Every building that was brought in stays at hand, and one of them is the one being placed. from: it is moved, not copied.
  const SLOTS = 18;
  const useBuild = i => { const b = M.builds[i] || {}; Object.assign(M, { build: i, s: b.s || null, file: b.file || '', from: b.from || null }); if (!b.s) M.at = null; };
  const addBuild = (s, file, from = null) => { if (M.builds.length >= SLOTS) { UI.toast(UI.tn('buildings.room_for', SLOTS), 'bad'); return false; } M.builds.push({ s, file, from }); M.at = null; M.fresh = true; useBuild(M.builds.length - 1); return true; };
  UI.addBuild = addBuild;
  const dropBuild = () => { M.builds.splice(M.build, 1); useBuild(Math.max(0, Math.min(M.build, M.builds.length - 1))); };
  const turnBuild = n => { if (M.from) M.from.turns = (M.from.turns || 0) + n; while (n--) M.s = F.rotate(M.s); M.builds[M.build].s = M.s; };
  const num = UI.num;
  const art = { bmp: null, name: '', size: 64, standing: true, s: null, v: 0 };
  function picturePanel(done) {
    const input = h('input', { type: 'file', accept: 'image/*', hidden: true });
    input.onchange = async () => {
      const f = input.files[0];
      if (!f) return;
      try { art.bmp = await createImageBitmap(f); } catch { return UI.toast(UI.t('gui.that_file_is_not_a_picture'), 'bad'); }
      art.name = f.name; UI.render();
    };
    const out = [h('h2', {}, UI.t('gui.image_to_pixel_art')),
      h('button', { type: 'button', className: art.bmp ? '' : 'primary', onclick: () => input.click() }, art.bmp ? UI.t('buildings.choose_another_picture') : UI.t('buildings.choose_a_picture')), input];
    if (!art.bmp) return h('div', { className: 'card b-art' }, out, h('p', {}, UI.t('buildings.pick_a_photo_logo_or_drawing')));
    const cv = h('canvas', { className: 'b-art-view', role: 'img', 'aria-label': UI.t('buildings.preview_of_the_converted_image') });
    const info = h('p', { role: 'status' });
    const paint = () => {
      const long = Math.max(art.bmp.width, art.bmp.height), k = art.size / long;
      const w = Math.max(1, Math.round(art.bmp.width * k)), hh = Math.max(1, Math.round(art.bmp.height * k));
      const t = h('canvas', { width: w, height: hh }), g = t.getContext('2d', { willReadFrequently: true });
      g.imageSmoothingQuality = 'high'; g.drawImage(art.bmp, 0, 0, w, hh);
      art.s = PSE.pixelart.blocks(g.getImageData(0, 0, w, hh).data, w, hh, { standing: art.standing }); art.v++;
      cv.width = w; cv.height = hh;
      const c = cv.getContext('2d'), img = c.createImageData(w, hh);
      for (let row = 0; row < hh; row++) for (let x = 0; x < w; x++) {
        const o = (art.standing ? hh - 1 - row : row) * w + x;
        if (!art.s.blocks[o]) continue;
        img.data.set([...PSE.pixelart.color(art.s.blocks[o], art.s.data[o]), 255], (row * w + x) * 4);
      }
      c.putImageData(img, 0, 0);
      info.textContent = UI.t('buildings.picture_size', w, hh, num(art.s.blocks.reduce((n, b) => n + (b > 0), 0)));
    };
    const size = h('input', { type: 'range', min: 16, max: 240, step: 1, value: art.size });
    size.oninput = () => { art.size = +size.value; paint(); };
    const way = UI.select([{ id: 1, name: UI.t('buildings.standing_up_like_a_wall') }, { id: 0, name: UI.t('buildings.flat_on_the_ground') }], art.standing ? 1 : 0);
    way.onchange = () => { art.standing = !!+way.value; paint(); };
    paint();
    return h('div', { className: 'card b-art' }, out, cv, info, UI.field(UI.t('buildings.size_longest_side_in_blocks'), size), UI.field(UI.t('buildings.which_way'), way),
      h('div', { className: 'row' }, h('button', { type: 'button', className: 'primary', onclick: () => done(art.s, art.name) }, UI.t('buildings.place_it_in_my_world'))));
  }
  const onPs4 = id => id < 512;
  function blockList(s) {
    const rows = counts(s), total = rows.reduce((t, r) => t + r[1], 0);
    return h('div', { className: 'card b-list' },
      h('h2', {}, UI.t('buildings.blocks_in_it', num(total))),
      h('div', { className: 'b-scroll' }, h('table', {},
        h('thead', {}, h('tr', {}, h('th', {}, UI.t('gui.block')), h('th', {}, UI.t('buildings.id')), h('th', {}, UI.t('buildings.how_many')))),
        h('tbody', {}, rows.map(([id, n]) => h('tr', {},
          h('td', {}, h('i', { className: 'b-swatch', style: `background:${B.colors[id] || '#9a8f7f'}` }), UI.blockName(id), onPs4(id) ? '' : h('span', { className: 'b-bad' }, ' ' + UI.t('buildings.not_on_ps4'))),
          h('td', {}, String(id)), h('td', {}, num(n))))))));
  }

  // Shown inside the Map page, which hands over its row of tools and the dimension it is looking at.
  let shared = {};
  // The one block the page is all about, and nothing else, until it is saved or left: a teleport block (gate), a generator (gen) or a hologram (holo).
  // step says what the next click on the world is for: 'add' puts it there, 'send' is where a teleport block sends to, 'move' takes it there. Without a step its controls are open.
  // gate: { gate }, as readGate gives it. gen: { pos, gen, saved }. holo: { was, now }, with was null until it is in the world.
  let focus = null, greeted = null;
  // The blocks in the hotbar, for the tutorial: gives them, or puts these there.
  UI.hotbar = mix => { if (mix) { M.mix = mix; M.slot = 0; } return M.mix; };
  // The buildings in hand, for the tutorial too.
  UI.builds = list => { if (list) { M.builds = list; useBuild(0); } return M.builds; };
  UI.buildPage = (mode, tools, map) => { shared = map; M.mode = mode; if (map.dim != null) M.dim = map.dim; return page(tools); };
  function page(tools) {
    const title = h('h1', {}, UI.t('nav.map'));
    const tabs = () => tools;
    const world = S.blocks?.world;
    if (!world) return h('div', {}, title, h('p', { className: 'note' }, UI.t('buildings.your_zip_has_no_1_files')));
    if (owner !== world) { owner = world; M.builds = M.builds.filter(b => !b.from); useBuild(Math.min(M.build, Math.max(0, M.builds.length - 1))); Object.assign(M, { at: null, box: null, y: null }); }
    if (M.mode === 'text') return h('div', {}, title, tabs(), UI.textPage(shared, (s, file) => { if (addBuild(s, file)) UI.mapTool('import'); }));
    if (M.mode === 'picture') {
      const panel = picturePanel((s, file) => { if (addBuild(s, file)) UI.mapTool('import'); });
      // The converted picture, standing in 3D, when the 3D view is on.
      if (!shared.see3d || !art.s) return h('div', {}, title, tabs(), panel, art.s ? h('div', { className: 'row' }, h('button', { type: 'button', onclick: () => { shared.see3d = true; UI.render(); } }, UI.t('gui.3d_view'))) : null);
      // One view for every picture and size, as in the Text tool.
      const s = art.s, at = [s.w / 2, 1 + s.h / 3, s.l / 2], dist = Math.max(30, Math.max(s.w, s.h, s.l) * 1.9), sized = [s.w, s.h, s.l].join(), look = art.shown !== sized && [...at, dist]; art.shown = sized;
      return h('div', {}, title, tabs(), h('div', { className: 'wm' }, h('div', {}, UI.world3d(PSE.schematic.asWorld(s), 0, at,
        { slot: 'building', owner: art, key: art.v, dist, look })), panel));
    }
    const importing = M.mode === 'import', editing = M.mode === 'edit';
    const T = M, src = world;
    const dims = src ? DIMS.filter(d => src.count(d.id)) : [];
    if (dims.length && !dims.some(d => d.id === T.dim)) T.dim = dims[0].id;
    const pic = src ? UI.mapPicture(T.dim) : null;
    // The world as it was when the controls were opened: once it is another one, they may be about something that is gone.
    const stamp = () => [T.dim, world.stamp(), S.session.edits()].join('|');
    const focusOn = f => (focus = Object.assign(f, { world, stamp: stamp() }));
    if (focus && (!editing || focus.world !== world || focus.stamp !== stamp())) focus = null;
    // The same place as the players' map: both look through one view.
    const spawn = T.dim === 0 ? PSE.world.readLevel(S.session.archive.get('level.dat')) : null;
    const v = (shared.view ||= spawn ? { x: spawn.SpawnX, z: spawn.SpawnZ, s: 4 } : { x: pic ? pic.x + pic.cv.width / 2 : 0, z: pic ? pic.z + pic.cv.height / 2 : 0, s: 3 });
    // Where a building may go that the save has no chunks for yet: they are made when it is placed.
    const reach = importing && M.dim === 0 ? UI.reach() : 0;
    const topAt = (x, z) => { const t = pic ? pic.top(x, z) : -1; return t >= 0 || !reach || !world.canMake(0, x, z, reach) ? t : world.groundTop(); };

    const stage = h('canvas', { className: 'b-map', width: 640, height: 460, role: 'application', 'aria-label': UI.t('gui.world_seen_from_above') });
    // The canvas has as many pixels as the screen gives it, so a wide window shows more of the world, sharply.
    new ResizeObserver(() => {
      const w = Math.round(stage.clientWidth * devicePixelRatio), tall = Math.round(stage.clientHeight * devicePixelRatio);
      if (w && tall && (w !== stage.width || tall !== stage.height)) { stage.width = w; stage.height = tall; draw(); }
    }).observe(stage);
    // Its size on the page, which is what everything is drawn and pointed at in.
    const size = () => (stage.clientWidth ? [stage.clientWidth, stage.clientHeight] : [640, 460]);
    const panel = h('div', { className: 'card wm-panel b-panel' }), below = h('div', { className: 'b-below' });
    // Under the map: what the building is made of. The 3D view lives on the map itself.
    let model = null;
    const showBlocks = s => {
      if (s === model) return;
      model = s;
      below.replaceChildren(...(s ? [blockList(s)] : []));
    };

    let again = 0;
    const draw = () => {
      const g = stage.getContext('2d');
      const [wide, high] = size(), dots = stage.width / wide;
      g.setTransform(dots, 0, 0, stage.height / high, 0, 0);
      g.imageSmoothingEnabled = false;
      g.fillStyle = '#2b2b2b'; g.fillRect(0, 0, wide, high);
      const sx = x => wide / 2 + (x - v.x) * v.s, sz = z => high / 2 + (z - v.z) * v.s;
      if (reach) {
        const lo = -Math.floor(reach / 2) * 16;
        g.fillStyle = '#333333'; g.fillRect(sx(lo), sz(lo), reach * 16 * v.s, reach * 16 * v.s);
        g.strokeStyle = '#888888'; g.lineWidth = 2; g.strokeRect(sx(lo), sz(lo), reach * 16 * v.s, reach * 16 * v.s);
      }
      if (pic) g.drawImage(pic.cv, sx(pic.x), sz(pic.z), pic.cv.width * v.s, pic.cv.height * v.s);
      g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
      if (UI.mapDetail(pic, g, v, stage.width, stage.height, v.s * dots) && !again) again = requestAnimationFrame(() => { again = 0; if (stage.isConnected) draw(); });
      g.restore();
      if (editing) things(g, sx, sz, wide, high);
      const box = focus ? null : importing
        ? (M.s && M.at && [M.at[0], M.at[2], M.s.w, M.s.l])
        : (T.box && [Math.min(T.box[0], T.box[2]), Math.min(T.box[1], T.box[3]), Math.abs(T.box[2] - T.box[0]) + 1, Math.abs(T.box[3] - T.box[1]) + 1]);
      if (!box) return;
      const seen = previewed();
      if (importing && above?.s !== M.s) above = { s: M.s, top: null };
      if (seen || importing) {
        g.globalAlpha = M.clear ? .55 : 1; g.drawImage(fromAbove(importing ? above : shaped(seen)), sx(box[0]), sz(box[1]), box[2] * v.s, box[3] * v.s); g.globalAlpha = 1;
        g.strokeStyle = '#ffc81e'; g.lineWidth = 2; g.strokeRect(sx(box[0]), sz(box[1]), box[2] * v.s, box[3] * v.s);
        // Which way it faces matters only for a building being placed.
        if (importing) marks(g, box, F.front(M.s), sx, sz);
        return;
      }
      g.fillStyle = 'rgba(255,200,30,.35)';
      g.strokeStyle = '#ffc81e'; g.lineWidth = 2;
      g.fillRect(sx(box[0]), sz(box[1]), box[2] * v.s, box[3] * v.s);
      g.strokeRect(sx(box[0]), sz(box[1]), box[2] * v.s, box[3] * v.s);
    };
    // The teleport blocks, generators and holograms of this world, for the map. Text above a teleport block belongs to that block.
    let stood = {};
    const standing = () => {
      const key = stamp();
      if (stood.key !== key) {
        const gates = [...new Map(world.gateways(T.dim).map(({ pos }) => { const g = world.gate(T.dim, ...pos); return [g.pos.join(), { kind: 'gate', pos: g.pos, tall: g.tall, name: () => UI.gateTag.text(T.dim, g.pos, g.tall) || UI.nm('Teleport block') }]; })).values()];
        const above = new Set(gates.length ? UI.gateTag.inside(T.dim, [-3e7, 0, -3e7], [3e7, 255, 3e7]).map(g => g.at.join()) : []);
        stood = { key, list: [...gates, ...world.spawners(T.dim).map(({ pos, tile }) => { const gen = GN.read(tile, pos); return gen && { kind: 'gen', pos, tall: 1, gen, name: () => UI.shown(UI.namedBlock({ id: 52, data: 0, gen })) }; }).filter(Boolean),
          ...UI.holograms.list(T.dim).filter(x => !above.has(x.pos.join())).map(x => ({ kind: 'holo', pos: x.pos, holo: x, name: () => UI.plain(x.name) }))] };
      }
      return stood.list;
    };
    const middleOf = ({ kind, pos }) => (kind === 'holo' ? [pos[0], pos[2]] : [pos[0] + .5, pos[2] + .5]);
    // The block or text under the pointer on the map. Of two in one place, the highest.
    const thingUnder = e => {
      const [x, z] = aimed(e), far = q => { const [a, b] = middleOf(q); return Math.max(Math.abs(a - x), Math.abs(b - z)) * v.s; }, near = standing().filter(q => far(q) <= Math.max(10, v.s / 2));
      return near.sort((a, b) => Math.round(far(a) - far(b)) || b.pos[1] - a.pos[1])[0] || null;
    };
    // Where the pointer is, for showing what the next click does, and the mark it is on.
    let pointer = null, touched = null;
    // The marks lie over the map as little pictures: the block or item itself in a frame of its color, with its name when it is pointed at or worked on.
    const pins = h('div', { className: 'b-pins', 'aria-hidden': 'true' }), pinned = new Map();
    const things = (g, sx, sz, wide, high) => {
      const used = new Set(), size = Math.round(Math.max(28, Math.min(44, v.s + 8)));
      const pin = (key, kind, x, z, { icon, text = '', state = '' }) => {
        if (x < -60 || z < -60 || x > wide + 60 || z > high + 60) return;
        let el = pinned.get(key);
        if (!el) { pinned.set(key, el = h('span', {}, h('i', {}, icon()), h('b', {}))); pins.append(el); }
        el.className = [kind, state].join(' '); el.style.setProperty('--size', size + 'px'); el.style.transform = `translate(${x}px,${z}px)`;
        if (el.said !== text) { el.said = text; el.lastChild.replaceChildren(...(text ? UI.colored(text) : [])); }
        used.add(key);
      };
      // The block it stands on, once a block is big enough to see.
      const cell = (x, z, color) => { if (v.s < 5) return; const a = sx(Math.floor(x)), b = sz(Math.floor(z)); g.globalAlpha = .35; g.fillStyle = color; g.fillRect(a, b, v.s, v.s); g.globalAlpha = 1; g.lineWidth = 4; g.strokeStyle = '#000'; g.strokeRect(a, b, v.s, v.s); g.lineWidth = 2; g.strokeStyle = color; g.strokeRect(a, b, v.s, v.s); };
      const pic = (kind, gen) => () => UI.blockIcon(UI.namedBlock(kind === 'holo' ? { holo: true } : kind === 'gen' ? { id: 52, data: 0, gen } : { id: 209, data: 0 }));
      const f = focus, own = f && f.step !== 'add' && spotOf(f), moving = f?.step === 'add' || f?.step === 'move';
      const top = f?.step && pointer ? topAt(...pointer) : -1, next = f?.step && pointer && { x: pointer[0] + .5, z: pointer[1] + .5, bad: top < 0 || top > 254, text: top < 0 || top > 254 ? '' : `${pointer[0]} ${top + 1} ${pointer[1]}` };
      for (const q of standing()) {
        if (own && q.kind === f.kind && q.pos.every((n, i) => n === (f.kind === 'holo' && f.was ? f.was.pos : own)[i])) continue;
        const [x, z] = middleOf(q), on = touched === q, key = [q.kind, q.pos, q.gen && JSON.stringify(q.gen.items[0]), q.holo?.name].join();
        cell(x, z, css(q.kind));
        // Text is there to be read, so it shows once there is room for it.
        pin(key, q.kind, sx(x), sz(z), { icon: pic(q.kind, q.gen), text: on || (q.kind === 'holo' && v.s >= 4 && !f) ? (q.kind === 'holo' ? q.holo.name : q.name()) : '', state: on ? 'on' : f ? 'dim' : '' });
      }
      const line = (from, to) => {
        const [a, b, c, d] = [sx(from[0]), sz(from[1]), sx(to[0]), sz(to[1])], long = Math.hypot(c - a, d - b), way = Math.atan2(d - b, c - a);
        if (long < size) return;
        g.lineCap = 'round';
        for (const [ink, w] of [['#000', 6], ['#5bff5b', 3]]) {
          g.strokeStyle = ink; g.lineWidth = w; g.setLineDash([8, 8]); g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); g.setLineDash([]);
          // An arrow head halfway says which way it goes.
          const m = [(a + c) / 2, (b + d) / 2]; g.beginPath();
          for (const k of [-1, 1]) { g.moveTo(m[0] + Math.cos(way) * 6, m[1] + Math.sin(way) * 6); g.lineTo(m[0] + Math.cos(way + k * 2.5) * 10, m[1] + Math.sin(way + k * 2.5) * 10); }
          g.stroke();
        }
      };
      const range = (gen, x, z) => {
        const { center, range, drop } = GN.reach(gen, [Math.floor(x), 0, Math.floor(z)]);
        g.beginPath(); g.arc(sx(center[0]), sz(center[2]), range * v.s, 0, 7); g.fillStyle = 'rgba(255,60,60,.18)'; g.fill();
        for (const [ink, w] of [['#000', 5], ['#ff5555', 3]]) { g.strokeStyle = ink; g.lineWidth = w; g.stroke(); }
        cell(drop[0], drop[2], '#5bff5b');
      };
      if (f) {
        const at = moving ? next : own && { x: middleOf({ kind: f.kind, pos: own })[0], z: middleOf({ kind: f.kind, pos: own })[1] }, icon = pic(f.kind, f.gen), id = [f.kind, f.gen && JSON.stringify(f.gen.items[0])].join();
        if (own && f.step === 'move') { const [x, z] = middleOf({ kind: f.kind, pos: own }); pin('was ' + id, f.kind, sx(x), sz(z), { icon, state: 'dim' }); if (next) line([x, z], [next.x, next.z]); }
        if (at) {
          if (f.kind === 'gen') range(f.gen, at.x, at.z);
          const goal = f.kind === 'gate' && (f.step === 'send' ? next : !moving && f.gate.to.every(n => n != null) && UI.gateTag.sends(f.gate) && { x: f.gate.to[0] + .5, z: f.gate.to[2] + .5, text: f.gate.to.join(' ') });
          if (goal) { line([at.x, at.z], [goal.x, goal.z]); cell(goal.x, goal.z, goal.bad ? '#ff5555' : '#5bff5b'); pin('goal', goal.bad ? 'bad' : 'goal', sx(goal.x), sz(goal.z), { icon: () => UI.icon('ender_pearl'), text: goal.text || '', state: f.step ? 'ghost' : '' }); }
          cell(at.x, at.z, at.bad ? '#ff5555' : '#ffc81e');
          const words = f.kind === 'holo' && f.now?.name.slice(2) ? f.now.name : '';
          pin('own ' + id, at.bad ? 'bad' : f.kind, sx(at.x), sz(at.z), { icon, text: moving ? at.text : words || titled(f), state: moving ? 'ghost' : 'chosen' });
        }
      }
      for (const [key, el] of pinned) if (!used.has(key)) { el.remove(); pinned.delete(key); }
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
    const zoom = k => { UI.mapZoom(stage, v, k, null, 30); draw(); };
    const aimed = e => {
      const r = stage.getBoundingClientRect(), [wide, high] = size();
      return [v.x + (e.clientX - r.left - stage.clientLeft - wide / 2) / v.s, v.z + (e.clientY - r.top - stage.clientTop - high / 2) / v.s];
    };
    const blockAt = e => aimed(e).map(Math.floor);
    // The corner of the box under the pointer, as the block of the corner across from it, which stays put.
    const grabbed = e => {
      if (!T.box || !T.y) return null;
      const [x0, x1] = [T.box[0], T.box[2]].sort((a, b) => a - b), [z0, z1] = [T.box[1], T.box[3]].sort((a, b) => a - b);
      // A box this small on the screen is all corners, so a drag there starts a new one.
      if ((x1 - x0 + 1) * v.s < 32 || (z1 - z0 + 1) * v.s < 32) return null;
      const [x, z] = aimed(e), near = (a, b) => Math.abs(a - b) * v.s <= (e.pointerType === 'touch' ? 22 : 9);
      const ax = near(x, x0) ? x1 : near(x, x1 + 1) ? x0 : null, az = near(z, z0) ? z1 : near(z, z1 + 1) ? z0 : null;
      return ax == null || az == null ? null : [ax, az];
    };
    // Start from the lowest ground in the box and go up to the highest block, which fits most builds.
    const heights = () => {
      let lo = 255, hi = 0;
      const [x0, x1] = [T.box[0], T.box[2]].sort((a, b) => a - b), [z0, z1] = [T.box[1], T.box[3]].sort((a, b) => a - b);
      if (pic) for (let x = Math.max(x0, pic.x); x <= Math.min(x1, pic.x + pic.cv.width - 1); x++) for (let z = Math.max(z0, pic.z); z <= Math.min(z1, pic.z + pic.cv.height - 1); z++) {
        const t = pic.top(x, z);
        if (t >= 0) { lo = Math.min(lo, t); hi = Math.max(hi, t); }
      }
      // Editing starts on the lowest ground block; a building being copied starts above the ground, or at its own floor when it floats.
      T.y = hi >= lo ? [editing ? lo : PSE.handles.start(world, T.dim, [x0, z0, x1, z1], lo, hi), hi] : [0, 0];
    };
    // Where a building goes for its middle to be on a block, the same one that is marked on the map.
    const middle = ([x, y, z]) => [x - Math.floor((M.s.w - 1) / 2), y, z - Math.floor((M.s.l - 1) / 2)];
    // How high the building being placed is, worked out once for each place. quick: from fewer columns, while it is dragged.
    let height = { key: '' };
    const highUp = quick => {
      if (!importing || !M.s || !M.at) return null;
      const step = quick ? Math.max(1, Math.ceil(Math.sqrt(M.s.w * M.s.l / 2500))) : 1, key = [M.at, M.dim, world.lastEdit(), step].join();
      if (height.s !== M.s) height = { s: M.s, low: PSE.handles.lowest(M.s), key: '' };
      // A building that is moved leaves its old place, so what is there now is not under it.
      const f = M.from?.dim === M.dim && M.from, own = (x, y, z) => f && x >= f.a[0] && x <= f.b[0] && y >= f.a[1] && y <= f.b[1] && z >= f.a[2] && z <= f.b[2];
      const solid = (x, y, z) => !own(x, y, z) && world.get(M.dim, x, y, z).id !== 0;
      const top = (x, z) => { let t = topAt(x, z); if (own(x, t, z)) while (t >= 0 && !solid(x, t, z)) t--; return t; };
      if (height.key !== key) Object.assign(height, { key, is: PSE.handles.above(solid, top, M.s, height.low, M.at, step) });
      return height.is;
    };
    const putAt = (x, z) => {
      const t = topAt(x, z);
      if (t < 0) return UI.toast(UI.t('buildings.that_spot_is_outside_your_saved'), 'bad');
      M.at = middle([x, t + 1, z]); refresh();
    };
    // Whether the pointer is on the building being placed.
    const onBuild = e => { if (!importing || !M.s || !M.at) return false; const [x, z] = blockAt(e); return x >= M.at[0] && z >= M.at[2] && x < M.at[0] + M.s.w && z < M.at[2] + M.s.l; };
    let drag = null;
    // Forgets a drag that was not finished, and puts back the box or the building it was changing.
    const drop = () => { if (drag?.select) { [T.box, T.y] = drag.was; draw(); } else if (drag?.build && drag.moved) slide(drag.build); drag = null; };
    // Moves the building being placed along the ground. Its height stays. The rest of the page follows once it is let go.
    const slide = at => {
      M.at = at; draw();
      panel.querySelectorAll('.wm-xyz input').forEach((el, i) => { if (i < 3) el.value = at[i]; });
    };
    stage.oncontextmenu = e => e.preventDefault();
    stage.onpointerdown = e => {
      stage.setPointerCapture(e.pointerId);
      const select = !importing && !focus && e.button === 0;
      drag = { x: e.clientX, y: e.clientY, vx: v.x, vz: v.z, moved: false, select, button: e.button };
      if (e.button === 0 && onBuild(e)) Object.assign(drag, { build: M.at, from: blockAt(e) });
      if (!select) return;
      drag.was = [T.box && [...T.box], T.y && [...T.y]];
      drag.anchor = grabbed(e);
      if (!drag.anchor) { const p = blockAt(e); T.box = [...p, ...p]; T.y = null; draw(); }
    };
    stage.onpointermove = e => {
      if (editing && focus?.step) { pointer = blockAt(e); if (!drag) draw(); }
      if (!drag) { const q = editing && !focus && thingUnder(e) || null; if (q !== touched) { touched = q; draw(); } stage.style.cursor = q ? 'pointer' : focus && !focus.step ? 'grab' : onBuild(e) ? 'move' : ''; return; }
      if (drag.select) { T.box = [...(drag.anchor || T.box.slice(0, 2)), ...blockAt(e)]; return draw(); }
      const dx = e.clientX - drag.x, dz = e.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dz) < 5) return;
      drag.moved = true;
      if (drag.build) { const [x, z] = blockAt(e); return slide([drag.build[0] + x - drag.from[0], drag.build[1], drag.build[2] + z - drag.from[1]]); }
      v.x = drag.vx - dx / v.s; v.z = drag.vz - dz / v.s; draw();
    };
    stage.onpointercancel = drop;
    stage.onpointerleave = () => { if (pointer || touched) { pointer = touched = null; draw(); } };
    stage.onpointerup = e => {
      const d = drag; drag = null;
      if (!d) return;
      // A click, not a drag: on one of the marks it opens its controls, and with a step open it is what that step waits for.
      const still = Math.hypot(e.clientX - d.x, e.clientY - d.y) < 5, q = editing && !focus && still && d.button !== 1 && thingUnder(e);
      if (q) { if (d.select) [T.box, T.y] = d.was; focusOn(q.holo ? textAt(q.holo) : thingAt(q.pos)); return refresh(); }
      if (editing && focus) { if (focus.step && still && d.button !== 1) onTop(...blockAt(e)); return; }
      if (d.select && still && quick()) { [T.box, T.y] = d.was; add(...quick()); return onTop(...blockAt(e)); }
      if (d.select) {
        // A corner that was pulled keeps the heights the box had.
        if (!d.anchor) heights();
        refresh();
      } else if (d.build && d.moved) refresh();
      else if (importing && !d.moved && d.button === 0 && M.s) putAt(...blockAt(e));
    };
    UI.mapControls(stage, v, { max: 30, redraw: () => draw(), drop });
    stage.addEventListener('keydown', e => {
      if (e.key !== 'Enter') return;
      const x = Math.floor(v.x), z = Math.floor(v.z);
      if (editing && focus) { if (focus.step) onTop(x, z); } else if (importing) { if (M.s) putAt(x, z); } else { T.box = [x, z, x, z]; heights(); refresh(); }
    });

    const xyz = (value, set) => ['X', 'Y', 'Z'].map((t, k) => {
      const i = h('input', { type: 'number', step: 1, value: value[k] });
      i.onchange = () => { if (i.value !== '') set(k, Math.round(+i.value)); refresh(); };
      return UI.field(t, i);
    });
    const after = msg => {
      S.blocks.pictures = {}; if (msg) UI.toast(msg, 'ok');
      // In full screen only this tool has to follow, and the page waits until it is left.
      if (editing && UI.full3d()) { UI.late = true; refresh(); } else UI.render();
    };

    const site = () => h('a', { href: 'https://www.minecraft-schematics.com/', target: '_blank', rel: 'noopener noreferrer' }, 'minecraft-schematics.com');
    const highLine = up => up && h('li', {}, ...(up.high < 0 ? UI.partsN('buildings.into_the_ground', -up.high, h('b', {}, num(-up.high))) : up.high ? UI.partsN('buildings.above_the_ground', up.high, h('b', {}, num(up.high))) : [UI.t('buildings.on_the_ground')]),
      up.high > 0 && up.near < up.high ? [UI.t('gui.comma'), ...UI.partsN('buildings.above_closest', up.near, h('b', {}, num(up.near)))] : null);
    function importPanel() {
      const pickFile = h('input', { type: 'file', accept: '.schematic,.schem,.litematic', multiple: true, hidden: true });
      pickFile.onchange = async () => {
        let got = 0;
        for (const f of pickFile.files) try {
          const s = await F.read(new Uint8Array(await f.arrayBuffer()));
          if (s.blocks.length > MAX) throw new Error(UI.t('buildings.build_too_big', num(s.blocks.length), num(MAX)));
          if (!addBuild(s, f.name)) break;
          got++;
        } catch (e) { UI.toast(UI.said(e), 'bad'); }
        if (got) { UI.render(); UI.toast(UI.tn('buildings.builds_added', got), 'ok'); }
      };
      const out = [h('h2', {}, UI.t('gui.import_a_build')),
        h('button', { type: 'button', className: M.s ? '' : 'primary', onclick: () => pickFile.click() }, M.s ? UI.t('buildings.add_more_buildings') : UI.t('buildings.choose_building_files')), pickFile,
        M.builds.length > 1 ? h('div', { className: 'w3-hotbar b-builds' }, buildSlots(M.builds.length, null)) : null];
      if (!M.s) return [...out, h('p', {}, UI.parts('buildings.use_or_download', site())), h('p', { className: 'dim' }, UI.t('buildings.schematic_schem_and_litematic_work_a')), h('p', { className: 'dim' }, UI.t('buildings.nothing_changes_in_your_world_until'))];
      out.push(h('p', { className: 'b-file' }, M.file),
        h('div', { className: 'row' }, h('button', { type: 'button', onclick: () => { turnBuild(1); refresh(); } }, UI.t('buildings.turn_right')),
          h('button', { type: 'button', onclick: () => { turnBuild(3); refresh(); } }, UI.t('buildings.turn_left')),
          h('button', { type: 'button', className: 'danger', onclick: () => { const moved = M.from; dropBuild(); refresh(); UI.toast(moved ? UI.t('buildings.move_canceled') : UI.t('buildings.build_deleted'), 'ok'); } }, M.from ? UI.t('gui.cancel') : UI.t('gui.delete_2'))));
      const odd = (names, key) => { if (names?.length) out.push(h('p', { className: 'note', role: 'status' }, UI.t(key, UI.list(names.map(UI.thing), 8)))); };
      odd(M.s.converted?.unknown, 'buildings.became_stone');
      odd(M.s.converted?.gone, 'buildings.left_out');
      const big = M.s.converted?.from;
      if (big) out.push(h('p', { className: 'note', role: 'status' }, UI.t(M.s.converted.emptied ? 'buildings.made_smaller_emptied' : 'buildings.made_smaller', big.map(num).join(' x '), [M.s.w, M.s.h, M.s.l].map(num).join(' x '))));
      if (!M.at) return [...out, h('p', { className: 'note' }, M.from ? UI.t('buildings.now_click_the_map_where_it') : UI.t('buildings.now_click_the_map_where_it_2'))];
      out.push(h('div', { className: 'wm-xyz' }, xyz(M.at, (k, n) => { M.at[k] = n; })),
        h('label', { className: 'check' }, h('input', { type: 'checkbox', role: 'switch', checked: M.air, onchange: e => { M.air = e.target.checked; refresh(); } }), UI.t('buildings.clear_what_is_inside_its_empty')),
        h('label', { className: 'check' }, h('input', { type: 'checkbox', role: 'switch', checked: M.clear, onchange: e => { M.clear = e.target.checked; refresh(); } }), UI.t('buildings.see_through_preview')));
      const p = world.planPaste(M.dim, M.at, M.s, { air: M.air, reach: UI.reach() });
      const gone = Object.entries(p.replaced).sort((a, b) => b[1] - a[1]), lost = gone.reduce((t, r) => t + r[1], 0);
      const bad = counts(M.s).filter(([id]) => !onPs4(id)).reduce((t, r) => t + r[1], 0);
      out.push(h('h3', {}, UI.t('buildings.what_will_happen')),
        h('ul', { className: 'b-plan' },
          highLine(highUp()),
          h('li', {}, UI.partsN('buildings.plan_placed', p.placed, h('b', {}, num(p.placed)))),
          h('li', {}, UI.partsN('buildings.plan_replaced', lost, h('b', {}, num(lost)))),
          p.newChunks ? h('li', {}, UI.partsN('buildings.plan_new_chunks', p.newChunks, h('b', {}, num(p.newChunks)))) : null,
          M.s.tiles.length ? h('li', {}, UI.partsN('buildings.plan_tiles', M.s.tiles.length, h('b', {}, num(M.s.tiles.length)))) : null,
          bad ? h('li', {}, UI.partsN('buildings.plan_not_on_ps4', bad, h('b', {}, num(bad)))) : null),
        gone.length ? h('details', {}, h('summary', {}, UI.t('buildings.what_gets_replaced')), h('ul', { className: 'b-plan' }, gone.map(([id, n]) => h('li', {}, h('b', {}, num(n)), ' ' + UI.blockName(+id))))) : null,
        p.outside ? h('p', { className: 'note' }, UI.tn('buildings.outside', p.outside)) : null,
        h('div', { className: 'row' },
          h('button', { type: 'button', className: 'primary b-go', disabled: !!p.outside, onclick: async () => {
            const from = M.from, gates = [];
            // The building held here was copied from the world, so it is only good while that stays as it was.
            if (from && from.stamp !== world.stamp()) { dropBuild(); M.at = null; refresh(); return UI.toast(UI.t('buildings.the_world_has_changed_pick_the'), 'bad'); }
            // The whole teleport blocks in it, with where each one goes: a turn brings the far side of Z to the front of X.
            if (from) for (const t of M.s.tiles) if (/end_gateway/.test(t.v.id?.v)) {
              let [x, y, z] = [t.v.x.v, t.v.y.v, t.v.z.v], w = M.s.w, l = M.s.l;
              const to = [M.at[0] + x, M.at[1] + y, M.at[2] + z];
              // Back to where it was before it was turned.
              for (let n = (from.turns || 0) % 4; n > 0; n--) { [x, z] = [z, w - 1 - x]; [w, l] = [l, w]; }
              const was = [from.a[0] + x, from.a[1] + y, from.a[2] + z], g = world.gate(from.dim, ...was);
              if (g && g.pos.every((v, i) => v === was[i]) && was[1] + g.tall - 1 <= from.b[1]) gates.push([g, to]);
            }
            // Teleport blocks that stand where it goes. Their comments go when they do.
            const under = commented(M.at, M.at.map((n, i) => n + [M.s.w, M.s.h, M.s.l][i] - 1)).filter(g => !from || from.dim !== M.dim || !gates.some(([x]) => x.pos.join() === g.pos.join()));
            try {
              const options = { air: M.air, reach: UI.reach() };
              if (!await (from ? change(M.s, 'move', from.dim, from.a, from.b, M.dim, M.at, M.s, options) : change(M.s, 'paste', M.dim, M.at, M.s, options))) return UI.toast(UI.t('buildings.nothing_to_place_there'), 'bad');
            } catch (e) { return UI.toast(UI.said(e), 'bad'); }
            // A cut building has the comments of its teleport blocks with it.
            const said = from ? [] : M.s.tiles.filter(t => t.note).map(t => ({ ...t.note, pos: ['x', 'y', 'z'].map((k, i) => M.at[i] + t.v[k].v) })).filter(g => world.gate(M.dim, ...g.pos));
            const [gone, more] = settled(under, M.s.tiles.map(t => ['x', 'y', 'z'].map((k, i) => M.at[i] + t.v[k].v).join()));
            if (!from && UI.gateTag.can(M.dim) && said.length + gone.length + more.length) together(() => UI.gateTag.swap(M.dim, gone, [...more, ...said]));
            if (from) together(() => UI.gateTag.carry(from.dim, M.dim, gates, gone, more));
            if (from) { M.at = null; dropBuild(); return after(UI.tn('buildings.moved', p.placed)); }
            built();
            after(UI.tn('buildings.placed', p.placed));
          } }, M.from ? UI.t('buildings.move_building') : UI.t('buildings.place_building'))));
      return out;
    }
    // Changes the blocks of a box or a building, { w, h, l }: world[what](...job). So many blocks take a few seconds, light and all, and then
    // a loading screen is in front, also of a 3D view that fills the screen, and the page goes on in between.
    const change = async ({ w, h: tall, l }, what, ...job) => {
      if (w * tall * l <= 1e6) return world[what](...job);
      UI.screen('loading', UI.t('buildings.changing_the_blocks'));
      try { await UI.screen.painted(); return await world.gently(what, ...job); } finally { UI.screen.close('loading'); }
    };
    // The comments of the teleport blocks in a box, and taking away those whose block is gone.
    const commented = (a, b) => UI.gateTag.inside(T.dim, a.map((n, i) => Math.min(n, b[i])), a.map((n, i) => Math.max(n, b[i])));
    // Of these comments, those that have to go, and those to put above what is left of a teleport block that lost a half.
    // A teleport block that was put there just now (fresh) is another one, with its own comment.
    const settled = (said, fresh = []) => {
      const gone = [], more = [];
      for (const g of said) {
        const left = Array.from({ length: g.tall }, (_, i) => world.gate(T.dim, g.pos[0], g.pos[1] + i, g.pos[2])).find(Boolean);
        const other = left && fresh.includes(left.pos.join());
        if (!other && left?.pos.join() === g.pos.join() && left.tall === g.tall) continue;
        gone.push(g); if (left && !other) more.push({ pos: left.pos, tall: left.tall, name: g.name });
      }
      return [gone, more];
    };
    const uncomment = said => { const [gone, more] = settled(said); if (gone.length) together(() => UI.gateTag.swap(T.dim, gone, more)); };
    // Makes a change to the comments one step with the last block change. Comments that end up the same are no change, and then there is nothing to pair.
    const together = change => { const was = S.session.lastEdit(); change(); if (S.session.lastEdit() !== was) pairs.push([world.lastEdit(), S.session.lastEdit()]); };
    let cut = null;
    function exportPanel() {
      cut = null;
      if (editing && focus) return focusPanel();
      const out = [h('h2', {}, editing ? UI.t('gui.edit_blocks') : UI.t('gui.export_a_build'))];
      if (editing && (!T.box || !T.y)) return [...out, h('p', {}, in3d ? UI.t('buildings.left_click_one_corner_and_right') : UI.t('buildings.hold_left_click_on_the_map')), ...editTools()];
      if (!T.box || !T.y) return [...out, h('p', {}, UI.t('buildings.hold_left_click_on_the_map_2')), h('p', { className: 'dim' }, UI.t('buildings.right_click_and_drag_to_move'))];
      if (editing && T.y[0] > T.y[1]) T.y.reverse();
      const a = [Math.min(T.box[0], T.box[2]), T.y[0], Math.min(T.box[1], T.box[3])], b = [Math.max(T.box[0], T.box[2]), T.y[1], Math.max(T.box[1], T.box[3])];
      const setA = (k, n) => { if (k === 1) T.y[0] = Math.max(0, Math.min(255, n)); else T.box = [k ? a[0] : n, k ? n : a[2], b[0], b[2]]; };
      const setB = (k, n) => { if (k === 1) T.y[1] = Math.max(0, Math.min(255, n)); else T.box = [a[0], a[2], k ? b[0] : n, k ? n : b[2]]; };
      out.push(h('div', { className: 'b-group b-corners' }, h('h3', {}, UI.t('gui.from')), h('div', { className: 'wm-xyz' }, xyz(a, setA)), h('h3', {}, UI.t('gui.to')), h('div', { className: 'wm-xyz' }, xyz(b, setB))));
      const size = (b[0] - a[0] + 1) * (Math.abs(b[1] - a[1]) + 1) * (b[2] - a[2] + 1);
      if (size > MAX) return [...out, h('p', { className: 'note' }, UI.t('buildings.that_box_is_blocks_make_it', num(size), num(MAX))), ...(editing ? editTools() : [])];
      cut = src.copy(T.dim, a, b);
      const total = counts(cut).reduce((t, r) => t + r[1], 0);
      if (editing) return [...out, ...editTools(a, b)];
      out.push(h('h3', {}, UI.t('buildings.what_will_happen')),
        h('ul', { className: 'b-plan' },
          h('li', {}, UI.partsN('buildings.plan_saved', total, h('b', {}, num(total)))),
          cut.tiles.length ? h('li', {}, UI.partsN('buildings.plan_tiles_saved', cut.tiles.length, h('b', {}, num(cut.tiles.length)))) : null,
          h('li', {}, UI.t('buildings.your_world_is_not_changed'))));
      const name = h('input', { value: M.name });
      name.oninput = () => { M.name = name.value; };
      out.push(UI.field(UI.t('gui.file_name'), name),
        h('button', { type: 'button', className: 'primary b-go', disabled: !total, onclick: async () => {
          let file;
          try { file = await F.write(cut); } catch (e) { return UI.toast(UI.said(e), 'bad'); }
          UI.download(file, (M.name.trim().replace(/[\\/:*?"<>|]+/g, '-') || 'building') + '.schematic');
          UI.toast(UI.t('buildings.building_downloaded'), 'ok');
        } }, UI.t('buildings.export_building')));
      // Move takes it out when it is put down. Cut takes it out now and holds on to it.
      const hold = (file, from, s = cut) => { if (addBuild(s, file, from)) UI.mapTool('import'); };
      out.push(h('div', { className: 'row' },
        h('button', { type: 'button', disabled: !total, onclick: () => hold(UI.t('buildings.building_to_move'), { dim: T.dim, a, b, stamp: world.stamp() }) }, UI.t('buildings.move')),
        h('button', { type: 'button', className: 'danger', disabled: !total, onclick: async () => {
          if (M.builds.length >= SLOTS) return UI.toast(UI.tn('buildings.room_for', SLOTS), 'bad');
          const said = commented(a, b), taken = cut;
          for (const g of said) { const t = taken.tiles.find(t => ['x', 'y', 'z'].every((k, i) => t.v[k].v === g.pos[i] - Math.min(a[i], b[i]))); if (t) t.note = { tall: g.tall, name: g.name }; }
          try { await change(taken, 'fill', T.dim, a, b, 0, 0); } catch (e) { return UI.toast(UI.said(e), 'bad'); }
          uncomment(said);
          S.blocks.pictures = {};
          UI.toast(UI.tn('buildings.cut_blocks', total), 'ok');
          hold(UI.t('buildings.cut_building'), null, taken);
        } }, UI.t('buildings.cut'))));
      return out;
    }
    // Blocks without kinds are in the list under one number, whichever way they are turned.
    const listed = x => (lone(x) ? x : x.id && B.kind(x.id, x.data) == null ? { id: x.id, data: B.list.find(o => o.id === x.id)?.data ?? 0 } : x);
    const kindOf = (id, data) => { const k = B.kind(id, data), x = B.list.find(o => o.id === id && (k == null || B.kind(id, o.data) === k)); return x ? { id: x.id, data: x.data } : null; };
    // The whole mix, for the window that chooses its blocks. New ones get an even share and the others make room for them.
    const wholeMix = () => ({ blocks: M.mix.map(x => ({ ...listed(x), pct: x.pct })), set: list => {
      const like = x => kindIn(x) + JSON.stringify(x.gen?.items), had = new Set(M.mix.map(like)), added = list.filter(x => kindIn(x) && !had.has(like(x)));
      const blocks = list.filter(x => !lone(x)), fresh = blocks.filter(x => !x.pct), rest = blocks.filter(x => x.pct), each = Math.max(1, Math.floor(100 / blocks.length));
      for (const x of list) if (lone(x)) x.pct = 0;
      for (const x of fresh) x.pct = each;
      if (rest.length) even(rest, 100 - fresh.length * each); else even(fresh);
      M.mix = list; refresh();
      // The one that was just chosen is in hand at once: the next click on the world puts it there.
      if (added.length === 1 && !UI.full3d()) { M.slot = list.indexOf(added[0]); add(kindIn(added[0])); }
    } });
    // Builds a shape in the box out of a mix of blocks, or replaces or clears what is there in that shape. Without a box yet, everything can be set but nothing done.
    function editTools(a, b) {
      const value = (id, data) => (data == null ? String(id) : id + ':' + data);
      const inList = (id, data) => B.list.find(x => x.id === id && (data == null || B.kind(id, x.data) === data));
      const label = (id, data) => { const x = inList(id, data); return x ? UI.nm(x.name) : UI.blockName(id); };
      // A box can be millions of blocks, so they are counted by number first and named once for each number.
      const tally = new Uint32Array(2048 * 16), seen = [];
      for (let i = 0; cut && i < cut.blocks.length; i++) {
        const n = cut.blocks[i] * 16 + cut.data[i];
        if (!tally[n]++) seen.push(n);
      }
      // How many there are of each kind, air included.
      const there = new Map(), found = new Map(), english = new Map([['0', 'air']]);
      for (const n of seen) {
        const id = n >> 4, key = id ? value(id, B.kind(id, n & 15)) : '0';
        found.set(key, (found.get(key) || 0) + tally[n]);
        if (id && !there.has(key)) { there.set(key, label(id, B.kind(id, n & 15))); english.set(key, (inList(id, B.kind(id, n & 15))?.name || '').toLowerCase()); }
      }
      const group = (...kids) => h('div', { className: 'b-group' }, ...kids);
      const button = (text, onclick, more = {}) => h('button', { type: 'button', onclick, ...more }, text);
      const choice = (title, options, key) => {
        const s = UI.select(listOf(options), M[key]);
        s.onchange = () => { M[key] = s.value; refresh(); };
        return UI.field(title, s);
      };
      const amount = (title, key, max) => {
        const i = h('input', { type: 'number', min: 1, max, step: 1, value: M[key] });
        i.oninput = () => { const n = Math.round(+i.value); if (n >= 1) { M[key] = Math.min(max, n); soon(); } };
        i.onchange = () => { i.value = M[key]; };
        return UI.field(title, i);
      };
      const tick = (title, key, then) => h('label', { className: 'check' }, h('input', { type: 'checkbox', role: 'switch', checked: M[key], onchange: e => { M[key] = e.target.checked; then(); } }), title);

      const toggle = hollowSwitch(v => { M.hollow = v; refresh(); panel.querySelector('.b-switch [aria-pressed=true]')?.focus({ preventScroll: true }); });
      const shape = group(choice(UI.t('buildings.shape'), SHAPES(), 'shape'), toggle,
        h('div', { className: 'b-pair' }, M.hollow && amount(UI.t('buildings.thickness'), 'thick', 16), M.shape === 'cylinder' && choice(UI.t('buildings.direction'), WAYS(), 'dir')),
        // A cone and a pyramid end in a point, which has nothing to open.
        M.hollow && !['cone', 'pyramid'].includes(M.shape) && tick(UI.t('buildings.open_at_the_top'), 'noTop', soon), M.hollow && tick(UI.t('buildings.open_at_the_bottom'), 'noBottom', soon),
        M.hollow && tick(UI.t('buildings.empty_the_inside'), 'empty', soon), tick(UI.t('buildings.see_through_preview'), 'clear', soon));

      const keyOf = x => value(x.id, x.data);
      const blockChoice = (now, title, set, all) => UI.blockPick(title, listed(now), to => { set(to); refresh(); }, all);
      const mix = M.mix, many = solids().length > 1, several = mix.length > 1;
      const whole = wholeMix();
      const total = h('span', { role: 'status' }), fix = button(UI.t('buildings.make_it_100'), () => { even(solids()); refresh(); });
      const sum = () => { const n = Math.round(mix.reduce((t, x) => t + x.pct, 0) * 10) / 10; total.textContent = UI.t('buildings.total', n); fix.hidden = n === 100; };
      const rows = mix.map((x, i) => {
        const pct = h('input', { type: 'number', min: 0, max: 100, step: 1, value: x.pct, 'aria-label': UI.t('buildings.block_percentage', i + 1) });
        pct.oninput = () => { x.pct = Math.max(0, Math.min(100, +pct.value || 0)); sum(); soon(); };
        pct.onchange = () => { pct.value = x.pct; };
        return h('div', { className: 'b-mix' + (several ? ' many' : '') }, blockChoice(x, UI.t('buildings.block', i + 1), null, whole),
          many && !lone(x) && h('span', { className: 'b-pct' }, pct, '%'),
          several && button('×', () => { mix.splice(i, 1); even(solids()); refresh(); }, { className: 'b-gone', 'aria-label': UI.t('buildings.remove_block', i + 1) }));
      });
      sum();
      const blocks = group(h('h3', {}, UI.t('gui.blocks')), h('div', { className: 'b-mixes' }, rows), many && h('div', { className: 'row b-total' }, total, fix),
        h('div', { className: 'b-same' }, button(UI.t('buildings.add_blocks'), () => UI.chooseBlocks(whole)),
          button(UI.t('buildings.use_blocks_from_this_box'), () => { const got = PSE.shapes.shares(cut, kindOf).filter(x => !lone(x)); if (got.length) even(got); M.mix = [...got, ...mix.filter(lone)]; refresh(); }, { disabled: !there.size })));
      // The settings of the generator in hand, or else of the first one there is.
      const gen = mix[M.slot]?.gen ? mix[M.slot] : mix.find(x => x.gen);
      const making = gen && group(h('h3', {}, UI.shown(UI.namedBlock(gen))), ...generatorFields(() => gen.gen, (s, late) => { gen.gen = s; if (late) show3(); else refresh(); }));
      const pattern = many && group(h('div', { className: 'b-pair' }, choice(UI.t('buildings.pattern'), [['streaks', UI.t('buildings.streaks')], ['speckle', UI.t('buildings.speckle')], ['patches', UI.t('buildings.patches')], ['gradient', UI.t('buildings.gradient')]], 'pattern'),
        M.pattern === 'streaks' ? amount(UI.t('buildings.length'), 'length', 64) : M.pattern === 'patches' ? amount(UI.t('gui.size'), 'length', 64) : null,
        M.pattern === 'streaks' ? choice(UI.t('buildings.direction'), [1, 2, 0].map(k => WAYS()[k]), 'along') : M.pattern === 'gradient' ? choice(UI.t('buildings.direction'), WAYS(), 'rise') : null),
      h('div', { className: 'row' }, button(UI.t('buildings.shuffle'), () => { M.seed = 1 + Math.floor(Math.random() * 2 ** 31); soon(); }, { className: 'b-shuffle' })));
      const edges = M.shape === 'box' && group(tick(UI.t('buildings.edge_block'), 'edged', () => { M.edge ||= { id: 155, data: 0 }; refresh(); }),
        M.edged && h('div', { className: 'b-mix' }, blockChoice(M.edge, UI.t('buildings.edge_block'), to => { M.edge = to; })));

      // What to replace: any number of kinds, or All.
      const chosen = new Set([...(M.only || [])].filter(k => k === '0' || there.has(k)));
      const search = h('input', { type: 'search', placeholder: UI.t('buildings.type_to_find'), 'aria-label': UI.t('buildings.find_a_block_to_replace') });
      const ticks = [['all', UI.t('buildings.all')], ['0', UI.nm('Air')], ...[...there].sort((p, q) => found.get(q[0]) - found.get(p[0]))].map(([key, name]) => {
        const box = h('input', { type: 'checkbox', checked: key === 'all' ? !chosen.size : chosen.has(key) });
        box.onchange = () => {
          if (key === 'all') chosen.clear(); else box.checked ? chosen.add(key) : chosen.delete(key);
          M.only = [...chosen];
          for (const t of ticks) t.box.checked = t.key === 'all' ? !chosen.size : chosen.has(t.key);
        };
        const count = key === 'all' ? '' : num(found.get(key) || 0);
        return { key, name, box, row: h('label', { className: 'check' }, box, key === 'all' ? null : UI.blockTile(key), h('span', {}, name), h('span', { className: 'dim b-count' }, count)) };
      });
      search.oninput = () => { const q = PSE.fold(search.value.trim()); for (const t of ticks) t.row.hidden = !PSE.fold(t.name).includes(q) && !english.get(t.key)?.includes(q) && !t.key.includes(q); };
      const kinds = () => chosen.size ? [...chosen].map(k => { const [id, data] = k.split(':').map(Number); return { id, data: k.includes(':') ? data : null, mask: B.mask(id) }; }) : { id: null };
      const run = async (key, id, only) => {
        if (id == null && !solids().length) return UI.toast(UI.t('buildings.these_are_placed_one_at_a'), 'bad');
        const m = shaped([a, b]);
        const said = commented(a, b);
        let n;
        // A chunk has only so much room, and a fill that would not fit changes nothing.
        try { n = await change(m.s, 'fill', T.dim, a, b, id, 0, only, m.s); } catch (e) { return UI.toast(UI.said(e), 'bad'); }
        if (!n) return UI.toast(UI.t('buildings.nothing_to_change_there'), 'bad');
        uncomment(said);
        built();
        after(UI.tn('buildings.' + key, n));
      };
      // Alike things sit together, and every button is at the bottom.
      const placers = group(h('h3', {}, UI.t('buildings.place')), h('div', { className: 'b-placers' }, [['gate', UI.nm('Teleport block')], ['gen', UI.t('buildings.generator')], ['holo', UI.nm('Hologram')]]
        .map(([kind, name]) => h('button', { type: 'button', onclick: () => add(kind) }, UI.blockIcon(UI.namedBlock(kind === 'holo' ? { holo: true } : kind === 'gen' ? { id: 52, data: 0, gen: genInHand() } : { id: 209, data: 0 })), h('span', {}, name)))));
      return [placers, shape, blocks, making, pattern, edges,
        cut && group(h('h3', {}, UI.t('buildings.replace')), search, h('div', { className: 'b-ticks', role: 'group', 'aria-label': UI.t('buildings.replace') }, ticks.map(t => t.row))),
        h('div', { className: cut ? 'b-actions ready' : 'b-actions' },
          quick() ? button(UI.t('buildings.place'), () => add(...quick()), { className: 'primary b-go' }) : M.mix.length && !solids().length ? button(UI.t('buildings.place_it_in_3d'), () => { if (!in3d) UI.solidMap(spot3()); UI.go3d(); }, { className: 'primary b-go' })
            : button(UI.t('buildings.fill'), () => run('filled_n', null), { className: 'primary b-go', disabled: !cut, title: UI.t('buildings.enter_in_the_3d_view') }),
          button(UI.t('buildings.replace'), () => run('replaced_n', null, kinds()), { disabled: !cut }),
          button(UI.t('gui.undo'), undoLast, { disabled: !world.edits() && !mine(), title: UI.t('buildings.ctrl_z_in_the_3d_view') }),
          button(UI.t('gui.redo'), redoLast, { disabled: !world.redos() && !mineBack(), title: UI.t('buildings.ctrl_y_in_the_3d_view') }),
          button(UI.t('buildings.delete_blocks'), () => run('deleted_n', 0), { className: 'danger b-clear', disabled: !cut, title: UI.t('buildings.backspace_in_the_3d_view') }))];
    }
    const in3d = !!shared.see3d, wm = h('div', { className: 'wm' });
    const corners = () => T.box && T.y && [[Math.min(T.box[0], T.box[2]), T.y[0], Math.min(T.box[1], T.box[3])], [Math.max(T.box[0], T.box[2]), T.y[1], Math.max(T.box[1], T.box[3])]];
    // The box whose shape is shown before it is filled, if there is one.
    function previewed() {
      const c = editing && !focus && solids().length && corners();
      if (!c || c[0].some((n, i) => n > c[1][i]) || c[1].reduce((t, n, i) => t * (n - c[0][i] + 1), 1) > MAX) return null;
      return c;
    }
    // Typing and sliding wait a moment before the shape is made again.
    let waiting = 0;
    const soon = () => { clearTimeout(waiting); waiting = setTimeout(() => { if (panel.isConnected) { draw(); show3(); } }, 200); };
    const holder = h('div', {});
    // The shape that is not in the world yet. It goes along with the box while that is moved.
    let shown = null;
    // The building that is being placed, seen from above.
    let above = null;
    // on: what is pointed at. A teleport block in hand shows where it would go, before anything else that is being shaped.
    const framed = (kind, [x, y, z], tall = 1, ink = INK[kind]) => ({ at: [x, y + (tall - 1) / 2, z], size: [1, tall, 1], ink });
    // The kind that a click would put on the side pointed at, if any. In full screen that is the one in hand.
    const previewing = (on, placing) => (!editing || !on ? null : focus ? (focus.step === 'add' || focus.step === 'move' ? focus.kind : null) : placing && !standing().some(q => q.kind !== 'holo' && q.pos[0] === on.at[0] && q.pos[2] === on.at[2] && on.at[1] >= q.pos[1] && on.at[1] < q.pos[1] + q.tall) ? kindIn(M.mix[M.slot]) : null);
    const ghost = (on, placing) => {
      const kind = previewing(on, placing), at = kind && beside(on);
      if (kind && kind !== 'holo' && at[1] >= 0 && at[1] <= 255) { const s = kind === 'gen' ? SPAWNER : GATES[focus?.gate?.tall || tallAt(at)]; return { s, at, clear: true, strong: true, marks: [framed(kind, at, s.h)] }; }
      if (focus) return null;
      if (importing) return M.s && M.at ? { s: M.s, at: M.at, clear: M.clear, strong: true } : null;
      const c = shown && corners();
      return c ? { s: shown.s, at: c[1].every((n, i) => n - c[0][i] === shown.size[i]) ? c[0] : shown.at, clear: M.clear } : null;
    };
    const show3 = () => { if (!in3d) return; const c = previewed(); shown = c && { s: shaped(c).s, at: c[0], size: c[1].map((n, i) => n - c[0][i]) }; const el = view3(); if (holder.firstChild !== el && !(holder.firstChild && UI.full3d())) holder.replaceChildren(el); };
    // Left click puts one corner on the block, right click the other.
    const clicked = { from: null, to: null };
    const choose = (at, button) => {
      const [p, q] = T.ends = PSE.handles.click(T.ends, corners(), at, button === 2);
      T.box = [p[0], p[2], q[0], q[2]]; T.y = [Math.min(p[1], q[1]), Math.max(p[1], q[1])];
      refresh();
    };
    // In 3D a click picks the same thing as on the flat map: the corners of a box, or where a building goes.
    const pick3 = (hit, button) => {
      if (editing) {
        if (focus) { if (focus.step && !UI.full3d()) put(beside(hit)); return; }
        const f = !UI.full3d() && thingAt(hit.at);
        if (f) { focusOn(f); return refresh(); }
        if (!UI.full3d() && quick()) { add(...quick()); if (focus) put(beside(hit)); return; }
      }
      if (!importing) return choose(hit.at, button);
      if (!M.s) return UI.toast(UI.t('buildings.choose_a_building_file_first'), 'bad');
      M.at = middle(hit.at.map((n, i) => n + hit.face[i])); reveal(); UI.render();
    };
    // The 3D view turns to a building too big to be in the picture from where the camera is. In full screen you fly there yourself.
    const reveal = () => { if (in3d && !UI.full3d() && Math.max(M.s.w, M.s.h, M.s.l) > 32) shared.look3 = spot3(); };
    const footprint = () => focus ? null : importing ? (M.s && M.at ? [M.at, [M.at[0] + M.s.w - 1, M.at[1] + M.s.h - 1, M.at[2] + M.s.l - 1]] : null) : corners();
    // The box, or the building being placed, was dragged in 3D. The rest of the page follows once it is let go.
    const dragBox = (lo, hi, end) => {
      if (importing) { M.at = [...lo]; if (end) UI.render(); return; }
      T.box = [lo[0], lo[2], hi[0], hi[2]]; T.y = [lo[1], hi[1]];
      Object.assign(clicked, { from: lo, to: hi });
      if (end) refresh();
    };
    const paired = (list, a, b) => list.some(([x, y]) => x === a && y === b);
    // What is built needs its box no more, so the corners go. Undoing it brings them back, to try again.
    const PLACE = ['box', 'y', 'ends', 'at'], unplace = () => { for (const k of PLACE) M[k] = null; };
    const built = () => { M.last = { time: world.lastEdit(), spot: PLACE.map(k => M[k]) }; unplace(); };
    // Whether the last thing done, or the last thing undone, is a hologram.
    const mine = () => paired(pairs, null, S.session.lastEdit()) && S.session.lastEdit() >= world.lastEdit();
    const mineBack = () => paired(unpaired, null, S.session.lastUndo()) && (!world.redos() || S.session.lastUndo() > world.lastUndo());
    const undoLast = () => { focus = null;
      if (mine()) { const label = S.session.undo(); unpaired.push([null, S.session.lastUndo()]); return after(UI.t('gui.undid', UI.step(label))); }
      if (!world.edits()) return UI.toast(UI.t('gui.nothing_to_undo'), 'info');
      const two = paired(pairs, world.lastEdit(), S.session.lastEdit()), last = M.last?.time === world.lastEdit() && !M.box && !M.at && M.last;
      world.undo();
      if (last) { PLACE.forEach((k, i) => { M[k] = last.spot[i]; }); last.undone = world.lastUndo(); }
      if (two) { S.session.undo(); unpaired.push([world.lastUndo(), S.session.lastUndo()]); }
      after(UI.t('gui.undid_the_last_block_change'));
    };
    const redoLast = () => { focus = null;
      if (mineBack()) { const label = S.session.redo(); pairs.push([null, S.session.lastEdit()]); return after(UI.t('gui.redid', UI.step(label))); }
      if (!world.redos()) return UI.toast(UI.t('gui.nothing_to_redo'), 'info');
      const two = paired(unpaired, world.lastUndo(), S.session.lastUndo()), again = M.last?.undone && M.last.undone === world.lastUndo();
      world.redo();
      if (again) { M.last.time = world.lastEdit(); unplace(); }
      if (two) { S.session.redo(); pairs.push([world.lastEdit(), S.session.lastEdit()]); }
      after(UI.t('gui.redid_the_last_block_change'));
    };
    // Full screen has the whole panel at its side, and along the bottom the blocks in use, as the hotbar has them. "back" hands the keyboard to the 3D view again.
    // The order is the order of a gradient. What was in hand stays in hand.
    const reorder = (from, to, keys) => {
      const held = M.mix[M.slot];
      M.mix = PSE.shapes.moved(M.mix, from, to);
      if (held) M.slot = M.mix.indexOf(held);
      refresh(); UI.wake3d();
      if (keys) document.querySelector('.w3-hotbar')?.children[to]?.focus();
    };
    const hotbar = back => {
      const mix = M.mix, slots = slotCount(), c = corners(), held = mix[M.slot];
      const open = async from => { await UI.chooseBlocks(wholeMix(), from); back(); };
      return [h('p', { className: 'w3-now', role: 'status' }, focus?.step ? waits() : (held ? UI.shown(UI.namedBlock(listed(held))) : UI.t('pages.empty_map')) + '   ' + SHAPES().find(([id]) => id === M.shape)[1] + (c ? '  ' + c[1].map((n, i) => n - c[0][i] + 1).join(' x ') : '')),
        h('div', { className: 'w3-hotbar' }, Array.from({ length: slots }, (_, i) => {
          const x = mix[i], b = x && UI.namedBlock(listed(x)), name = b && UI.shown(b);
          const el = h('button', { type: 'button', className: UI.slotClass(x), 'aria-current': String(i === M.slot), 'aria-label': x ? UI.t('buildings.block_n_is', i + 1, name) + (lone(x) ? '' : UI.t('gui.comma') + x.pct + '%') : UI.t('buildings.block_n_empty', i + 1), onclick: () => { M.slot = i; open(b); } },
            x ? UI.blockIcon(b) : null, x && !lone(x) && solids().length > 1 ? h('span', { className: 'w3-pct' }, Math.round(x.pct) + '%') : null);
          UI.nameTip(el, name || UI.t('buildings.add_blocks'));
          return UI.sortSlot(el, i, mix.length, M, reorder);
        }))];
    };
    // The block that was pointed at becomes the one to build with.
    const blockThere = (x, y, z) => (y < 0 || y > 255 ? { id: 0, data: 0 } : world.get(T.dim, x, y, z));
    const sample = at => {
      // The lower half of a tall flower says which one it is.
      const [x, y, z] = blockThere(...at).data & 8 && PSE.placing.other(at, blockThere) || at;
      const one = world.copy(T.dim, [x, y, z], [x, y, z]), spawner = one.blocks[0] === 52 && world.spawnerAt(T.dim, x, y, z), gen = spawner && GN.read(spawner, [x, y, z]);
      const KIND = { 26: [26, 0, 'color', 14], 144: [144, 1, 'SkullType', 0], 176: [176, 0, 'Base', 0], 177: [176, 0, 'Base', 0] }[one.blocks[0]];
      const got = gen ? { id: 52, data: 0, gen } : KIND ? { id: KIND[0], data: KIND[1], kind: Number(one.tiles[0]?.v[KIND[2]]?.v ?? KIND[3]) } : one.blocks[0] && kindOf(one.blocks[0], one.data[0]);
      if (!got) return;
      // It is taken in hand if it is in the hotbar already, and else it takes the place of what is in hand.
      const has = M.mix.findIndex(x => { const b = listed(x); return b.id === got.id && b.data === got.data && b.kind === got.kind && JSON.stringify(b.gen) === JSON.stringify(got.gen); });
      if (has >= 0) M.slot = has;
      else if (M.mix[M.slot]) { const old = M.mix[M.slot]; M.mix[M.slot] = { ...got, pct: lone(got) ? 0 : old.pct }; if (lone(got) || lone(old)) { if (!lone(got)) M.mix[M.slot].pct = 100 / solids().length; even(solids()); } }
      else { const w = wholeMix(); M.slot = M.mix.length; return w.set([...w.blocks, { ...got }]); }
      refresh();
    };
    // The buildings at hand. An empty place brings in more of them.
    const buildSlots = (n, back) => Array.from({ length: n }, (_, i) => {
      const b = M.builds[i], el = h('button', { type: 'button', className: 'slot', 'aria-current': String(!!b && i === M.build), 'aria-label': b ? UI.t('buildings.building', i + 1, b.file) : UI.t('gui.import_a_build'), onclick: () => {
        if (!b) return panel.querySelector('input[type=file]').click();
        useBuild(i); refresh(); UI.wake3d(); back?.();
      } });
      if (b) {
        if (b.look?.s !== b.s) b.look = { s: b.s, cv: fromCorner(b.s) };
        const top = b.look.cv, k = 40 / Math.max(top.width, top.height), cv = h('canvas', { width: 40, height: 40 }), g = cv.getContext('2d');
        g.imageSmoothingEnabled = k < 1; g.drawImage(top, (40 - top.width * k) / 2, (40 - top.height * k) / 2, top.width * k, top.height * k); el.append(cv);
      }
      UI.nameTip(el, b?.file || UI.t('gui.import_a_build'));
      return el;
    });
    const buildBar = back => [h('p', { className: 'w3-now', role: 'status' }, M.s ? `${M.file}  ${[M.s.w, M.s.h, M.s.l].join(' x ')}` : label), h('div', { className: 'w3-hotbar' }, buildSlots(Math.max(9, Math.min(SLOTS, M.builds.length + 1)), back))];
    const holdBuild = (to, by) => { const n = M.builds.length, i = by ? (M.build + by + n) % (n || 1) : to; if (n && i < n && i !== M.build) { useBuild(i); refresh(); } };
    const slotCount = () => Math.max(9, Math.min(18, M.mix.length + 1));
    // The wheel goes round the hotbar, and a number goes to its slot.
    const hold = (to, by) => { if (focus?.step === 'add') { focus = null; refresh(); } const was = M.mix[M.slot]?.gen; M.slot = by ? (M.slot + by + slotCount()) % slotCount() : to; if (was !== M.mix[M.slot]?.gen) refresh(); };
    // Two halves are put down as a building of two blocks, so one undo takes both. A bed has its color saved beside each half: 14 is red.
    const both = (id, two, color = 14) => {
      const lo = two[0].at.map((n, i) => Math.min(n, two[1].at[i])), [w, h, l] = lo.map((n, i) => Math.max(two[0].at[i], two[1].at[i]) - n + 1), N = PSE.nbt;
      const s = { w, h, l, blocks: new Uint16Array(2).fill(id), data: new Uint8Array(2), tiles: [] };
      for (const { at, data } of two) {
        const [x, y, z] = at.map((n, i) => n - lo[i]);
        s.data[(y * l + z) * w + x] = data;
        if (id === 26) s.tiles.push(N.C({ id: N.Str('minecraft:bed'), x: N.I(x), y: N.I(y), z: N.I(z), color: N.I(color) }));
      }
      return !world.planPaste(T.dim, lo, s, {}).outside && world.paste(T.dim, lo, s, {});
    };
    // A head or a banner, with its sort or its color.
    const withKind = ({ id, data, kind }, p, at) => {
      const N = PSE.nbt, now = PSE.placing.hung(id, at.face), d = PSE.placing.data(now, data, at.face, at.look, at.high);
      if (id === 144) return world.tileBlock(T.dim, p, now, d, 'minecraft:skull', { SkullType: N.B(kind), Rot: N.B(d === 1 ? PSE.placing.headTurn(at.look) : 0), ExtraType: N.Str('') });
      return world.tileBlock(T.dim, p, now, d, 'minecraft:banner', { Base: N.I(kind), Type: N.I(0), Patterns: N.List(0, []) });
    };
    // Changes the block at p by hand.
    const byHand = (p, change) => {
      try { if (!change()) { UI.toast(UI.t('buildings.that_spot_is_outside_your_saved'), 'bad'); return false; } } catch (e) { UI.toast(UI.said(e), 'bad'); return false; }
      return true;
    };
    // Puts the comment above the teleport block that was just changed. Empty takes it away.
    const comment = (p, tall, text, was = tall) => {
      if (!UI.gateTag.can(T.dim) || (UI.gateTag.text(T.dim, p, was) === text && (was === tall || !text))) return;
      UI.gateTag.set(T.dim, p, tall, text, was);
      pairs.push([world.lastEdit(), S.session.lastEdit()]);
    };
    const beside = hit => hit.at.map((n, i) => n + hit.face[i]);
    // How far X, Y and Z go in this world.
    const limit = k => (k === 1 ? [0, 255] : PSE.world.span(PSE.world.readLevel(S.session.archive.get('level.dat')), T.dim));
    const titled = f => (f.kind === 'gen' ? UI.shown(UI.namedBlock({ id: 52, data: 0, gen: f.gen })) : UI.nm(f.kind === 'gate' ? 'Teleport block' : 'Hologram'));
    const spotOf = f => (f.kind === 'gate' ? f.gate.pos : f.kind === 'gen' ? f.pos : f.now.pos);
    const waits = () => UI.t(focus.step === 'send' ? 'buildings.click_where_it_sends_players' : 'buildings.click_where_it_goes');
    // What stands at a spot, or floats there, as something to focus on.
    const thingAt = at => {
      const { id } = blockThere(...at), tile = id === 52 && world.spawnerAt(T.dim, ...at), gen = tile && GN.read(tile, at);
      return gen ? { kind: 'gen', pos: at, gen, saved: gen } : id === 209 ? { kind: 'gate', gate: readGate(at) } : null;
    };
    const textAt = x => ({ kind: 'holo', was: x, now: { pos: [...x.pos], name: x.name.replace(/^(?!§[0-9a-f])/i, '§f') } });
    const look = () => { draw(); show3(); };
    const place = (pos, step, changed) => ['X', 'Y', 'Z'].map((t, k) => {
      const i = h('input', { type: 'number', step, required: true, min: limit(k)[0], max: limit(k)[1], value: pos[k] ?? '' });
      i.oninput = () => { changed(k, i.value === '' ? null : step === 1 ? Math.round(+i.value) : +i.value); look(); };
      return UI.field(t, i);
    });
    // The controls of each kind. again draws them anew, wait starts a step.
    const FIELDS = {
      gen: (f, again) => generatorFields(() => f.gen, (s, late) => { f.gen = s; if (!late) again(); look(); }),
      gate: ({ gate }, again, wait) => {
        const note = h('input', { placeholder: UI.t('buildings.shown_above_the_block'), maxLength: 60, value: gate.note });
        note.oninput = () => { gate.note = note.value; };
        const height = h('div', { className: 'b-switch', role: 'group', 'aria-label': UI.t('gui.height') }, [[1, UI.t('buildings.1_block')], [2, UI.t('buildings.2_blocks')]].map(([n, text]) =>
          h('button', { type: 'button', 'aria-pressed': String(gate.tall === n), onclick: () => { gate.tall = n; again('.b-switch [aria-pressed=true]'); look(); } }, text)));
        return [h('h3', {}, UI.t('buildings.sends_players_to')), h('div', { className: 'wm-xyz' }, place(gate.to, 1, (k, n) => { gate.to[k] = n; })),
          h('button', { type: 'button', onclick: () => wait('send') }, UI.t('buildings.pick_in_the_world')),
          h('h3', {}, UI.t('gui.height')), height, UI.gateTag.can(T.dim) && UI.field(UI.t('buildings.comment_optional'), note)];
      },
      holo: ({ now }) => {
        const words = h('input', { required: true, maxLength: 60, placeholder: UI.t('gui.text_to_show'), value: now.name.slice(2) }), color = UI.select(UI.holograms.COLORS, now.name.slice(0, 2).toLowerCase());
        words.oninput = color.onchange = () => { now.name = color.value + words.value.trim(); look(); };
        return [UI.field(UI.t('gui.text'), words), UI.field(UI.t('gui.color'), color), h('div', { className: 'wm-xyz' }, place(now.pos, 'any', (k, n) => { if (n != null) now.pos[k] = n; }))];
      },
    };
    // Saves what the controls say. False when it could not be done, after saying why.
    const saveIt = f => {
      if (f.kind === 'gate') return saveGate(f.gate);
      if (f.kind === 'gen') return JSON.stringify(f.gen) === JSON.stringify(f.saved) || byHand(f.pos, () => world.spawner(T.dim, f.pos, GN.fields(f.gen, f.pos)));
      return (f.was && textAt(f.was).now.name === f.now.name && f.now.pos.every((n, i) => n === f.was.pos[i])) || setHologram(f.was, { ...f.now });
    };
    const removeIt = f => {
      if (f.kind === 'holo') return setHologram(f.was, null);
      const { pos } = f.kind === 'gate' ? f.gate : f, tall = f.kind === 'gate' ? f.gate.saved.tall : 1;
      if (!byHand(pos, () => world.fill(T.dim, pos, [pos[0], pos[1] + tall - 1, pos[2]], 0, 0))) return false;
      if (f.kind === 'gate') comment(pos, tall, '');
      return true;
    };
    // Fills root with the controls of f. close is called with what to say once they are done with, or with nothing when a step takes over.
    const controls = (f, root, close) => {
      const wait = step => { f.step = step; close(); }, leave = said => { focus = null; close(said); };
      // Enter saves, as the button does. Leaving the box first keeps its number inside the world.
      root.onkeydown = e => {
        if (e.key !== 'Enter' || e.isComposing || e.target.localName !== 'input') return;
        e.preventDefault(); e.target.blur(); root.querySelector('.primary').click();
        if (root.isConnected && focus === f) e.target.focus();
      };
      const button = (text, onclick, className = '') => h('button', { type: 'button', className, onclick }, text);
      const again = to => {
        root.setAttribute('aria-label', titled(f));
        root.replaceChildren(h('h2', {}, titled(f)), ...FIELDS[f.kind](f, again, wait).filter(Boolean),
          h('div', { className: 'row' }, button(UI.t('buildings.save'), () => {
            if (![...root.querySelectorAll('input')].every(i => i.reportValidity())) return;
            // Only spaces are no text either.
            if (f.kind === 'holo' && !f.now.name.slice(2)) { const i = root.querySelector('input'); i.value = ''; i.reportValidity(); return; }
            if (saveIt(f)) leave(UI.t('buildings.saved', titled(f)));
          }, 'primary'), button(UI.t('gui.cancel'), () => leave(''))),
          h('div', { className: 'row' }, button(UI.t('buildings.move'), () => wait('move')),
            (f.kind !== 'holo' || f.was) && button(UI.t('gui.delete_2'), () => { if (removeIt(f)) leave(UI.t('kit.removed', titled(f))); }, 'danger')));
        if (to) root.querySelector(to)?.focus();
        if (root.open) UI.toast.stay();
      };
      again();
    };
    // In full screen the controls are a window over the view, which gets the mouse back afterwards. Else they are the panel, which follows by itself. Gives whether a window was opened.
    const show = back => {
      const f = focus;
      if (!UI.full3d()) return false;
      const d = h('dialog', { className: 'b-gen' });
      let said = '';
      f.window = true;
      controls(f, d, text => { said = text || ''; d.close(); });
      d.onclose = () => { f.window = false; if (focus === f && !f.step) focus = null; d.remove(); after(said); back?.(); };
      document.body.append(d); d.showModal(); d.querySelector('input:not([type=search])')?.focus(); show3();
      return true;
    };
    // Leaves a step, back to the controls, or the controls themselves.
    const stepBack = () => { if (focus.step && focus.step !== 'add') focus.step = null; else focus = null; refresh(); };
    function focusPanel() {
      const f = focus;
      if (f.window) return [h('h2', {}, titled(f))];
      if (f.step) return [h('h2', {}, titled(f)), h('p', { className: 'note', role: 'status' }, waits()), h('div', { className: 'row' }, h('button', { type: 'button', onclick: stepBack }, UI.t('gui.cancel')))];
      const root = h('div', { className: 'b-focus', role: 'group' });
      controls(f, root, said => { if (said) after(said); else refresh(); });
      return [root];
    }
    const genInHand = () => GN.clean((M.mix[M.slot]?.gen ? M.mix[M.slot] : M.mix.find(x => x.gen))?.gen || GN.DEFAULTS());
    // With nothing chosen to fill with but these, a click on the world places the one in hand: [its kind], or null.
    const quick = () => { const kind = editing && !solids().length && (kindIn(M.mix[M.slot]) || M.mix.map(kindIn).find(Boolean)); return kind ? [kind] : null; };
    // The next click puts one of these in the world. A generator is the one in hand, or else the first of them.
    const add = kind => {
      if (kind === 'holo' && !UI.holograms.can(T.dim)) return UI.toast(UI.t('buildings.your_save_has_no_file_for'), 'bad');
      focusOn({ kind, step: 'add', gen: kind === 'gen' ? genInHand() : null });
      refresh();
    };
    // Does what the step waits for, at a place in the world. Gives true when a window was opened, and null when the click is done with.
    const put = (to, back) => {
      const f = focus, text = [to[0] + .5, to[1], to[2] + .5], done = (next, said) => { focusOn(next); after(said); return show(back) || null; };
      if (to[1] < 0 || to[1] > 255) { UI.toast(UI.t('buildings.that_is_outside_the_world'), 'bad'); return null; }
      if (f.step === 'send') {
        f.gate.to = to; f.step = null;
        return saveGate(f.gate) ? done({ kind: 'gate', gate: readGate(f.gate.pos) }, UI.t('buildings.saved', titled(f))) : done(f);
      }
      if (f.step === 'move') {
        if (f.kind === 'holo') {
          f.now.pos = text; f.step = null;
          return f.was && f.now.name.slice(2) && setHologram(f.was, { ...f.now }) ? done(textAt({ ...f.now }), UI.t('buildings.saved', titled(f))) : done(f);
        }
        if (f.kind === 'gen') return byHand(to, () => world.moveSpawner(T.dim, f.pos, to, GN.fields(f.gen, to))) ? done({ kind: 'gen', pos: to, gen: f.gen, saved: f.gen }, UI.t('buildings.saved', titled(f))) : null;
        const { pos, tall } = f.gate, up = [to[0], to[1] + 1, to[2]];
        if (tall === 2 && (up[1] > 255 || (blockThere(...up).id && !(up[0] === pos[0] && up[2] === pos[2] && up[1] >= pos[1] && up[1] <= pos[1] + 1)))) { UI.toast(UI.t('buildings.there_is_no_room_above_it'), 'bad'); return null; }
        if (!saveGate(f.gate) || !byHand(to, () => world.moveTeleport(T.dim, pos, to))) return null;
        if (UI.gateTag.carry(T.dim, T.dim, [[{ pos, tall }, to]])) pairs.push([world.lastEdit(), S.session.lastEdit()]);
        return done({ kind: 'gate', gate: readGate(to) }, UI.t('buildings.saved', titled(f)));
      }
      if (f.kind === 'holo') return done({ kind: 'holo', was: null, now: { pos: text, name: '§f' } });
      if (f.kind === 'gen') return byHand(to, () => world.spawner(T.dim, to, GN.fields(f.gen, to))) ? done({ kind: 'gen', pos: to, gen: f.gen, saved: f.gen }) : null;
      // Text that floats there already becomes its comment, so it is not lost unseen.
      const tall = tallAt(to), note = UI.gateTag.text(T.dim, to, 1);
      if (!byHand(to, () => world.teleport(T.dim, to, to, tall))) return null;
      comment(to, tall, note, 1);
      focusOn({ kind: 'gate', gate: readGate(to), step: 'send' }); after();
      return null;
    };
    // The same from the map: on top of what stands there.
    const onTop = (x, z) => { const t = topAt(x, z); if (t < 0) UI.toast(UI.t('buildings.that_spot_is_outside_your_saved'), 'bad'); else put([x, t + 1, z]); };
    // The whole teleport block at a spot. One the game made may not say where it sends, and one that sends to itself was not told yet.
    const gateAt = at => { const g = world.gate(T.dim, ...at) || { pos: at, tall: 1, to: at }; return UI.gateTag.sends(g) ? g : { ...g, to: [null, null, null] }; };
    // Two blocks tall only where there is room for it.
    const tallAt = p => (M.tall === 2 && p[1] < 255 && !blockThere(p[0], p[1] + 1, p[2]).id ? 2 : 1);
    // gate is { pos, tall, to, note }: its lowest block, how tall it is, where it sends and its comment. saved is how the world has it.
    const readGate = at => { const g = gateAt(at), note = UI.gateTag.text(T.dim, g.pos, g.tall); return { ...g, note, saved: { to: [...g.to], tall: g.tall, note } }; };
    const saveGate = gate => {
      const text = gate.note.trim(), { saved } = gate, was = saved.tall, up = [gate.pos[0], gate.pos[1] + 1, gate.pos[2]];
      if (gate.tall === was && text === saved.note && gate.to.every((n, i) => n === saved.to[i])) return true;
      if (gate.tall > was && (up[1] > 255 || blockThere(...up).id)) { UI.toast(UI.t('buildings.there_is_no_room_above_it'), 'bad'); return false; }
      if (!byHand(gate.pos, () => world.teleport(T.dim, gate.pos, gate.to, gate.tall))) return false;
      comment(gate.pos, gate.tall, text, was);
      M.tall = gate.tall;
      return true;
    };
    // Holograms: was is the one there now, or null for a new one at pos.
    const setHologram = (was, now) => {
      try { UI.holograms.set(T.dim, was, now); } catch (e) { UI.toast(UI.said(e), 'bad'); return false; }
      pairs.push([null, S.session.lastEdit()]);
      return true;
    };
    // What floats in the world, with the one whose settings are open as it would be.
    const names = (on, placing) => {
      if (!editing) return [];
      const list = [...UI.holograms.list(T.dim)];
      if (previewing(on, placing) === 'holo') { const [x, y, z] = beside(on); list.push({ pos: [x + .5, y, z + .5], name: focus?.now?.name.slice(2) ? focus.now.name : '§f' + UI.nm('Hologram'), ghost: true }); }
      const f = focus?.kind === 'holo' && focus.now && focus;
      return f ? [...list.filter(x => !f.was || x.name !== f.was.name || x.pos.some((n, i) => n !== f.was.pos[i])), { ...f.now, chosen: true }] : list;
    };
    // A click on a hologram: left takes it away, right opens its settings. Gives true when a window was opened, and null when the click is meant for what is behind it.
    const onName = (x, button, back) => {
      if (focus?.step) return null;
      if (button === 2) { focusOn(textAt(x)); return show(back); }
      if (setHologram(x, null)) after(UI.t('buildings.hologram_removed'));
      return false;
    };
    // Right click on a generator or a teleport block opens its controls, as a chest opens in the game. The marks follow them until they are saved.
    // With one of them in hand it is placed, and the page is about that one from then on. Gives true when a window was opened, and null when the click is done with.
    const open = (hit, button, back) => {
      if (focus?.step) return put(beside(hit), back);
      focus = null;
      if (button !== 2) return false;
      const f = thingAt(hit.at), held = M.mix[M.slot], kind = kindIn(held);
      if (f) { focusOn(f); return show(back); }
      if (!kind) return false;
      add(kind);
      const opened = focus ? put(beside(hit), back) : null;
      // One that could not be placed is still in hand, for the next click.
      if (focus?.step === 'add') { focus = null; refresh(); }
      return opened;
    };
    // One block at a time, as in the game: left breaks the block pointed at, right puts the one in hand against it.
    const hit = (at, button) => {
      const place = button === 2, held = M.mix[M.slot], p = place ? at.at.map((n, i) => n + at.face[i]) : at.at;
      if (place && (!held?.id || held.holo)) return;
      if (p[1] < 0 || p[1] > 255) return UI.toast(UI.t('buildings.that_is_outside_the_world'), 'bad');
      const two = place && PSE.placing.halves(held.id, held.data ?? 0, p, at.look, blockThere, id => PSE.mesh.opaque[id] === 1, at.spot);
      if (two && (two[1].at[1] > 255 || blockThere(...two[1].at).id)) return UI.toast(UI.t('buildings.there_is_no_room_for_the'), 'bad');
      // A teleport block goes as a whole, with its comment.
      const gate = !place && blockThere(...p).id === 209 && gateAt(p);
      if (!byHand(p, () => gate ? world.fill(T.dim, gate.pos, [p[0], gate.pos[1] + gate.tall - 1, p[2]], 0, 0) : two ? both(held.id, two, held.kind) : place && held.kind != null ? withKind(held, p, at) : world.fill(T.dim, p, place ? p : PSE.placing.other(p, blockThere) || p, place ? PSE.placing.hung(held.id, at.face) : 0, place ? PSE.placing.data(PSE.placing.hung(held.id, at.face), held.data ?? 0, at.face, at.look, at.high) : 0))) return;
      if (gate) comment(gate.pos, gate.tall, '');
      after();
    };
    // A quarter turn: of the building, of a shape that can lie down, or else of the box around its middle.
    const turn = () => {
      if (focus) return;
      if (importing) { turnBuild(1); return refresh(); }
      if (editing && M.shape === 'cylinder') { const ways = ['y', 'x', 'z']; M.dir = ways[(ways.indexOf(M.dir) + 1) % ways.length]; return refresh(); }
      // Rounded one way going and the other way back, so turning again and again does not creep.
      const [a, b] = corners(), w = b[0] - a[0], l = b[2] - a[2], near = w > l ? Math.floor : Math.ceil, x = near((a[0] + b[0] - l) / 2), z = near((a[2] + b[2] - w) / 2);
      T.box = [x, z, x + l, z + w]; refresh();
    };
    // The generators to show: with one in hand all of those near the eye, and where the one in hand would go. Else only the one pointed at.
    let known = {};
    const zones = (on, placing, eye) => {
      if (!editing) return [];
      // Where a teleport block sends is marked green like a drop, as tall as the player who arrives, and has nothing red.
      const sends = (to, from) => (to?.every(n => n != null) ? [{ drop: to, center: to, range: 0, tall: 2, from }] : []);
      // While a click is waited for, the preview follows the mouse.
      if (focus?.step) { const to = on && beside(on); return !to || (focus.kind === 'gate' && focus.step !== 'send') ? [] : focus.kind === 'gen' ? [GN.reach(focus.gen, to)] : focus.kind === 'gate' ? sends(to, focus.gate.pos) : []; }
      if (focus) return focus.kind === 'holo' ? [] : focus.kind === 'gate' ? sends(focus.gate.to, focus.gate.pos) : [GN.reach(focus.gen, focus.pos)];
      if (on && blockThere(...on.at).id === 209) { const g = gateAt(on.at); return sends(g.to, g.pos); }
      const key = T.dim + '|' + world.stamp(), gen = M.mix[M.slot]?.gen;
      if (known.key !== key) known = { key, list: world.spawners(T.dim).map(({ pos, tile }) => { const s = GN.read(tile, pos); return s && GN.reach(s, pos); }).filter(Boolean) };
      if (!gen) return on ? known.list.filter(g => g.pos.every((n, i) => n === on.at[i])) : [];
      const far = g => Math.hypot(...g.center.map((n, i) => n - eye[i])), near = known.list.filter(g => far(g) < 160).sort((a, b) => far(a) - far(b)).slice(0, 7);
      // Pointing at a generator shows that one alone, without another on top of it.
      const spot = placing && on && !known.list.some(g => g.pos.every((n, i) => n === on.at[i])) && on.at.map((n, i) => n + on.face[i]);
      return spot ? [GN.reach(gen, spot), ...near] : near;
    };
    const KEYS = { edit: ['buildings.keys_edit', 'buildings.keys_box_edit', 'buildings.keys_handles'], import: ['buildings.keys_import', 'buildings.keys_handles_move'], export: ['buildings.keys_box_export', 'buildings.keys_handles'] };
    const label = importing ? UI.t('gui.import_a_build') : UI.t('gui.export_a_build');
    const worlds = () => { const dim = UI.select(dims, T.dim); dim.onchange = () => { Object.assign(T, { dim: +dim.value, box: null, y: null }); shared.view = null; if (T === M) { M.at = null; shared.dim = T.dim; } UI.render(); }; return dim; };
    const options = in3d && UI.mapOptions(T.dim, worlds());
    // Enter and Backspace press the button of the panel, and say why when it cannot be pressed.
    const press = what => { const b = panel.querySelector(what); if (b?.disabled) UI.toast(UI.t(importing ? 'buildings.nothing_to_place_there' : 'buildings.pick_two_corners_first'), 'info'); else b?.click(); };
    const view3 = () => UI.view3(T.dim, { options, box: clicked, area: footprint, gates: () => (editing ? standing().filter(q => q.kind !== 'holo').map(q => framed(q.kind, q.pos, q.tall)) : []), chosen: () => (focus && focus.step !== 'add' && focus.kind !== 'holo' ? framed(focus.kind, spotOf(focus), focus.gate?.tall, [1, .8, .1]) : null), pick: pick3, sides: !importing, drag: dragBox, undo: undoLast, redo: redoLast, reset: () => { if (footprint()) { unplace(); refresh(); } }, high: () => highUp(true), go: () => press('.b-go'), turn, zones, names, onName, ghost,
      bar: editing ? hotbar : importing ? buildBar : () => [h('p', { className: 'w3-now' }, label)], modes: UI.mapModes(M.mode), panel, keys: KEYS[M.mode].map(k => UI.t(k)).join('\n'), ...(editing ? { clear: () => press('.b-clear'), sample, hold, open, hit } : importing ? { hit: pick3, hold: holdBuild, stock: () => panel.querySelector('input[type=file]').click(), clear: () => { M.at = null; refresh(); } } : { hit: pick3 }),
      // A click on text in the window opens its controls. While a click is waited for, what is behind the text is meant.
      get choose() { return editing && !focus && !UI.full3d() ? x => { focusOn(textAt(x)); refresh(); } : undefined; },
      escape: back => { if (!focus) return false; stepBack(); return focus ? show(back) : null; },
      left: () => { if (panel.parentNode !== wm) wm.append(panel); } });
    // Where the 3D view opens: at what is being worked on, or where the flat map was.
    const spot3 = () => { const at = focus && focus.step !== 'add' && spotOf(focus), f = at ? [at, at] : footprint(); if (!f) return [v.x, Math.max(0, topAt(Math.floor(v.x), Math.floor(v.z))) + 1, v.z, 60]; const [a, b] = f; return [...a.map((n, i) => (n + b[i] + 1) / 2), Math.max(50, ...b.map((n, i) => (n - a[i] + 1) * 2))]; };
    // A building that was just added shows at once, in the middle of what is on the screen. One that is moved starts where it is.
    if (importing && M.fresh && M.s && !M.at) {
      const p = in3d && UI.place3d() || [v.x, v.z], x = Math.floor(p[0]), z = Math.floor(p[1]), t = topAt(x, z);
      if (M.from?.dim === M.dim) M.at = [...M.from.a]; else if (t >= 0) M.at = middle([x, t + 1, z]);
      // On the land there, not on top of what happens to stand in the middle.
      const up = !M.from && highUp();
      if (up) M.at[1] = up.ground + 1;
      if (M.at) reveal();
    }
    if (importing) M.fresh = false;
    const nameOf = el => el.getAttribute('aria-label') || el.closest('label')?.textContent || el.textContent;
    function refresh() {
      const had = panel.contains(document.activeElement) ? nameOf(document.activeElement) : null;
      panel.replaceChildren(...(importing ? importPanel() : exportPanel()).filter(Boolean));
      // The panel is made again, so the control that was in use gets the keyboard back.
      if (had) [...panel.querySelectorAll('button,input,select')].find(el => nameOf(el) === had)?.focus({ preventScroll: true });
      // The blue and red marks stay on the blocks that were clicked.
      const c = focus ? null : corners(), [a, b] = (PSE.handles.spans(T.ends, c) ? T.ends : c) || [];
      Object.assign(clicked, { from: a || null, to: b || null });
      showBlocks(in3d ? null : importing ? M.s : cut);
      draw(); show3();
      // What just came into focus gets the keyboard: its first box, or the world for the click it waits for.
      const now = focus && !UI.full3d() ? [focus.kind, focus.step].join() + spotKey() : null;
      if (now && now !== greeted) setTimeout(() => (focus && !focus.step ? panel.querySelector('.b-focus input:not([type=search])') : in3d ? holder.querySelector('canvas') : stage)?.focus({ preventScroll: true }));
      greeted = now;
    }
    const spotKey = () => (focus.step === 'add' ? '' : spotOf(focus).join());
    wm.addEventListener('keydown', e => { if (e.key === 'Escape' && focus && !UI.full3d() && !e.defaultPrevented) { e.preventDefault(); stepBack(); } });
    refresh();
    wm.append(
        h('div', {},
          in3d ? holder : h('div', { className: 'b-stage' }, stage, pins),
          in3d ? null : h('div', { className: 'row wm-zoom' },
            h('button', { type: 'button', 'aria-label': UI.t('gui.zoom_in'), onclick: () => zoom(1.5) }, '+'),
              h('button', { type: 'button', 'aria-label': UI.t('gui.zoom_out'), onclick: () => zoom(1 / 1.5) }, '−'),
            h('button', { type: 'button', onclick: () => UI.solidMap(spot3()) }, UI.t('gui.3d_view')))),
        panel);
    return h('div', {}, title,
      tabs(),
      dims.length ? h('div', { className: 'row' }, UI.field(UI.t('nav.world'), worlds()), UI.lidField(T.dim)) : null,
      wm, below);
  }
})();
