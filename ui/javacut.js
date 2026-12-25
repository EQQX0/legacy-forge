// Export from Java: opens a Java world, shows a part of it, and saves what is in a box as a .schematic.
(() => {
  const PSE = globalThis.PSE, UI = PSE.ui, { h } = UI, S = UI.state, J = PSE.javacut, H = PSE.handles;
  const DIMS = [[0, 'overworld'], [-1, 'nether'], [1, 'end']].map(([id, key]) => ({ id, get name() { return UI.t('gui.' + key); } }));
  const SIZES = () => [256, 512, 1024].map(n => ({ id: n, name: UI.t('javacut.area_blocks', n) }));
  const num = UI.num;
  // The world that is open and the part of it on show. shown is { world, pictures, offset, low, high }: a place in the world is the place in it plus offset.
  // box is [lowest, highest] and ends the two blocks that were clicked, all in the world's own coordinates. view is the middle of the map, as shown.
  const P = { world: null, dim: 0, size: 512, base: 0, at: [0, 0], shown: null, view: null, box: null, ends: null, in3d: false, look: null, name: 'my-building' };
  let busy = false;
  const real = p => p.map((n, i) => n + P.shown.offset[i]), seen = p => p.map((n, i) => n - P.shown.offset[i]);

  // Runs something slow behind a loading screen with a Cancel button. Gives back what it made, or null.
  async function during(title, failed, work) {
    if (busy) return null;
    let stop = false;
    const show = text => UI.screen('loading', title, { text, actions: [[UI.t('gui.cancel'), () => { stop = true; }]] });
    busy = true;
    try {
      show();
      await UI.screen.painted();
      const made = await work({ cancelled: () => stop, onProgress: (n, total) => { if (!stop) show(UI.tn('gui.n_files', total, n)); } });
      if (stop) return null;
      UI.screen.close('loading');
      return made;
    } catch (e) {
      if (e.cancelled) UI.screen.close(); else UI.screen('error', failed, { text: UI.said(e.message), actions: [[UI.t('gui.ok')]] });
      return null;
    } finally { busy = false; }
  }
  // Where to look first: at the player, else at the spawn, else at some land there is.
  function places(world, dim) {
    const p = world.player, d = p?.Dimension, there = typeof d === 'string' ? (/nether/.test(d) ? -1 : /the_end/.test(d) ? 1 : /overworld/.test(d) ? 0 : null) : d ?? 0, out = [];
    if (p?.Pos && there === dim) out.push([p.Pos[0], p.Pos[2]]);
    out.push(dim === 0 ? [world.spawn[0], world.spawn[2]] : [0, 0]);
    const e = world.list(dim)[0];
    if (e) out.push(e.kind === 'region' ? [e.rx * 512 + 256, e.rz * 512 + 256] : [e.cx * 16 + 8, e.cz * 16 + 8]);
    return out.map(at => at.map(Math.floor));
  }
  // Reads the land around the first of these places that has any.
  const around = (world, dim, spots, base, run) => (async () => {
    for (const [x, z] of spots) {
      const a = await J.area(world, { dim, x, z, size: P.size, base, ...run });
      if (a.chunks) return { ...a, at: [x, z], pictures: {} };
    }
    throw new Error('There is no land there.');
  })();
  function put(world, dim, base, a, look) {
    UI.drop3d();
    if (world !== P.world || dim !== P.dim) P.box = P.ends = null;
    Object.assign(P, { world, dim, base, shown: a, at: a.at, look: null });
    if (look) P.view = { x: a.at[0] - a.offset[0], z: a.at[1] - a.offset[2], s: 3 };
    UI.render();
  }
  async function open(source) {
    const got = await during(UI.t('javacut.opening_the_world'), UI.t('javacut.that_world_could_not_be_opened'), async run => {
      const src = await source();
      if (src.files.some(f => /(^|\/)(db\/[^/]+|GAMEDATA)$/i.test(f.path))) throw new Error('Only Java worlds work here.');
      const world = await PSE.javaworld.open(src), dim = DIMS.find(d => world.list(d.id).length).id;
      return { world, dim, a: await around(world, dim, places(world, dim), 0, run) };
    });
    if (!got) return;
    P.name = got.world.name || 'my-building'; P.in3d = false;
    put(got.world, got.dim, 0, got.a, true);
    UI.toast(UI.t('gui.world_opened'), 'ok');
  }
  async function go({ dim = P.dim, spots = [P.at], base = P.base, look = true }) {
    const a = await during(UI.t('javacut.loading_the_land'), UI.t('javacut.that_could_not_be_shown'), run => around(P.world, dim, spots, base, run));
    // Whatever was picked goes back to what is still on show.
    if (a) put(P.world, dim, base, a, look); else UI.render();
  }

  const cutting = run => J.cut(P.world, { dim: P.dim, a: P.box[0], b: P.box[1], ...run });
  const fileName = () => P.name.trim().replace(/[\\/:*?"<>|]+/g, '-') || 'my-building';
  async function save() {
    const made = await during(UI.t('javacut.exporting_the_building'), UI.t('javacut.the_building_could_not_be_exported'), async run => { const c = await cutting(run); return { c, bytes: c.count ? await PSE.schematic.write(c) : null }; });
    if (!made) return;
    const { c, bytes } = made, name = fileName() + '.schematic';
    if (!c.count) return UI.toast(UI.t('javacut.there_are_no_blocks_in_that'), 'bad');
    UI.download(bytes, name);
    UI.screen('success', UI.t('javacut.building_exported'), { actions: [[UI.t('gui.ok')]], text: `${PSE.lang.file(name)}. ${UI.tn('javacut.count', c.count)}${c.unknown.length ? ' ' + UI.t('buildings.became_stone', UI.list(c.unknown.map(UI.thing), 8)) : ''}` });
  }
  async function bring() {
    const size = P.box[1].map((n, i) => n - P.box[0][i] + 1), all = size[0] * size[1] * size[2];
    if (all > PSE.schematic.MAX) return UI.toast(UI.t('javacut.that_box_is_blocks_the_most', num(all), num(PSE.schematic.MAX)), 'bad');
    if (size[1] > 256) return UI.toast(UI.t('javacut.that_box_is_high_the_most', size[1]), 'bad');
    const c = await during(UI.t('javacut.adding_the_building'), UI.t('javacut.the_building_could_not_be_added'), cutting);
    if (!c) return;
    const { count, unknown, ...s } = c;
    if (!count) return UI.toast(UI.t('javacut.there_are_no_blocks_in_that'), 'bad');
    if (!UI.addBuild({ ...s, converted: { from: null, unknown } }, fileName())) return;
    UI.mapTool('import'); location.hash = '#map';
  }

  // ---- The page ----
  const flat = () => { const at = UI.place3d(); if (at) [P.view.x, P.view.z] = at; P.in3d = false; UI.render(); };
  function explorer() {
    const { shown, dim, base } = P, v = P.view, world = shown.world, pic = UI.mapPicture(dim, shown), wm = h('div', { className: 'wm' });
    const panel = h('div', { className: 'card wm-panel b-panel' });
    const stage = h('canvas', { className: 'b-map', width: 640, height: 460, role: 'application', 'aria-label': UI.t('gui.world_seen_from_above') });
    // The box as it is on show, which has 256 blocks of height. A box above or below that is not there.
    const corners = () => {
      if (!P.box) return null;
      const [a, b] = P.box.map(seen);
      if (b[1] < 0 || a[1] > 255) return null;
      return [[a[0], Math.max(0, a[1]), a[2]], [b[0], Math.min(255, b[1]), b[2]]];
    };
    // Sets the box from the view. A side past the heights on show stays where it is, unless it was the one that moved.
    const setBox = (lo, hi) => {
      const [a, b] = [real(lo), real(hi)];
      if (P.box) { if (lo[1] === 0 && P.box[0][1] < base) a[1] = P.box[0][1]; if (hi[1] === 255 && P.box[1][1] > base + 255) b[1] = P.box[1][1]; }
      P.box = [a, b];
    };
    const size = () => (stage.clientWidth ? [stage.clientWidth, stage.clientHeight] : [640, 460]);
    new ResizeObserver(() => {
      const w = Math.round(stage.clientWidth * devicePixelRatio), tall = Math.round(stage.clientHeight * devicePixelRatio);
      if (w && tall && (w !== stage.width || tall !== stage.height)) { stage.width = w; stage.height = tall; draw(); }
    }).observe(stage);

    // While a new box is drawn it has no heights yet: [x, z, x, z] in the view.
    let drag = null, again = 0;
    function draw() {
      const g = stage.getContext('2d'), [wide, high] = size(), dots = stage.width / wide;
      g.setTransform(dots, 0, 0, stage.height / high, 0, 0);
      g.imageSmoothingEnabled = false;
      g.fillStyle = '#2b2b2b'; g.fillRect(0, 0, wide, high);
      const sx = x => wide / 2 + (x - v.x) * v.s, sz = z => high / 2 + (z - v.z) * v.s;
      if (pic) g.drawImage(pic.cv, sx(pic.x), sz(pic.z), pic.cv.width * v.s, pic.cv.height * v.s);
      g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
      if (UI.mapDetail(pic, g, v, stage.width, stage.height, v.s * dots) && !again) again = requestAnimationFrame(() => { again = 0; if (stage.isConnected) draw(); });
      g.restore();
      const b = P.box?.map(seen), r = drag?.rect || (b && [b[0][0], b[0][2], b[1][0], b[1][2]]);
      if (!r) return;
      const [x0, x1] = [r[0], r[2]].sort((p, q) => p - q), [z0, z1] = [r[1], r[3]].sort((p, q) => p - q), at = [sx(x0), sz(z0), (x1 - x0 + 1) * v.s, (z1 - z0 + 1) * v.s];
      g.fillStyle = 'rgba(255,200,30,.35)'; g.strokeStyle = '#ffc81e'; g.lineWidth = 2;
      g.fillRect(...at); g.strokeRect(...at);
    }
    // From just above the ground, or the floor of a build that floats, up to the highest block, which fits most builds.
    const raise = ([xa, za, xb, zb]) => {
      const [x0, x1] = [xa, xb].sort((p, q) => p - q), [z0, z1] = [za, zb].sort((p, q) => p - q);
      let lo = 255, hi = -1;
      if (pic) for (let x = Math.max(x0, pic.x); x <= Math.min(x1, pic.x + pic.cv.width - 1); x++) for (let z = Math.max(z0, pic.z); z <= Math.min(z1, pic.z + pic.cv.height - 1); z++) {
        const t = pic.top(x, z);
        if (t >= 0) { lo = Math.min(lo, t); hi = Math.max(hi, t); }
      }
      if (hi < 0) return UI.toast(UI.t('javacut.there_is_no_land_there'), 'bad');
      P.box = [real([x0, H.start(world, dim, [x0, z0, x1, z1], lo, hi), z0]), real([x1, hi, z1])]; P.ends = null;
    };
    const aimed = e => {
      const r = stage.getBoundingClientRect(), [wide, high] = size();
      return [v.x + (e.clientX - r.left - stage.clientLeft - wide / 2) / v.s, v.z + (e.clientY - r.top - stage.clientTop - high / 2) / v.s];
    };
    // The corner of the box under the pointer, as the corner across from it, which stays put.
    const grabbed = e => {
      if (!P.box) return null;
      const [[x0, , z0], [x1, , z1]] = P.box.map(seen);
      if ((x1 - x0 + 1) * v.s < 32 || (z1 - z0 + 1) * v.s < 32) return null;
      const [x, z] = aimed(e), near = (p, q) => Math.abs(p - q) * v.s <= (e.pointerType === 'touch' ? 22 : 9);
      const ax = near(x, x0) ? x1 : near(x, x1 + 1) ? x0 : null, az = near(z, z0) ? z1 : near(z, z1 + 1) ? z0 : null;
      return ax == null || az == null ? null : [ax, az];
    };
    const drop = () => { drag = null; draw(); };
    stage.oncontextmenu = e => e.preventDefault();
    stage.onpointerdown = e => {
      stage.setPointerCapture(e.pointerId);
      drag = { x: e.clientX, y: e.clientY, vx: v.x, vz: v.z };
      if (e.button !== 0) return;
      const p = aimed(e).map(Math.floor);
      drag.pulled = grabbed(e); drag.rect = [...(drag.pulled || p), ...p]; draw();
    };
    stage.onpointermove = e => {
      if (!drag) return;
      if (drag.rect) drag.rect = [...drag.rect.slice(0, 2), ...aimed(e).map(Math.floor)];
      else { v.x = drag.vx - (e.clientX - drag.x) / v.s; v.z = drag.vz - (e.clientY - drag.y) / v.s; }
      draw();
    };
    stage.onpointercancel = drop;
    stage.onpointerup = () => {
      const d = drag; drag = null;
      if (!d?.rect) return;
      const [xa, za, xb, zb] = d.rect, [ox, , oz] = shown.offset;
      // A corner that was pulled keeps the heights the box had.
      if (d.pulled) P.box = [[Math.min(xa, xb) + ox, P.box[0][1], Math.min(za, zb) + oz], [Math.max(xa, xb) + ox, P.box[1][1], Math.max(za, zb) + oz]];
      else raise(d.rect);
      refresh();
    };
    UI.mapControls(stage, v, { max: 30, redraw: draw, drop });
    stage.addEventListener('keydown', e => { if (e.key === 'Enter') { const x = Math.floor(v.x), z = Math.floor(v.z); raise([x, z, x, z]); refresh(); } });
    const zoom = k => { UI.mapZoom(stage, v, k, null, 30); draw(); };

    // ---- 3D ----
    const holder = h('div', {}), marks = { from: null, to: null };
    const choose = (hit, button) => {
      const [p, q] = P.ends = H.click(P.ends, P.box, real(hit.at), button === 2);
      P.box = [p.map((n, i) => Math.min(n, q[i])), p.map((n, i) => Math.max(n, q[i]))];
      refresh();
    };
    const lid = P.in3d && UI.lidField(dim, shown);
    const edit = {
      options: lid && h('div', { className: 'card w3-options' }, lid),
      box: marks, area: corners, gates: () => [], pick: choose, hit: choose, sides: true,
      drag: (lo, hi, end) => { setBox(lo, hi); Object.assign(marks, { from: lo, to: hi }); if (end) refresh(); },
      undo() {}, redo() {}, turn() {}, reset: () => { P.box = P.ends = null; refresh(); }, go: () => panel.querySelector('.b-go')?.click(),
      bar: () => [h('p', { className: 'w3-now' }, UI.t('gui.export_from_java'))], modes: '', panel,
      keys: UI.t('buildings.keys_box_export') + '\n' + UI.t('javacut.hold_left_click_on_a_handle'),
      left: () => { if (panel.parentNode !== wm) wm.append(panel); },
    };
    const spot = () => {
      const c = corners();
      if (c) return [...c[0].map((n, i) => (n + c[1][i] + 1) / 2), Math.max(50, ...c[1].map((n, i) => (n - c[0][i] + 1) * 2))];
      return [v.x, Math.max(0, pic ? pic.top(Math.floor(v.x), Math.floor(v.z)) : 64) + 1, v.z, 60];
    };
    const show3 = () => {
      if (!P.in3d) return;
      const look = P.look; P.look = null;
      const el = UI.world3d(world, dim, look || spot(), { look, edit, flat, lid: UI.lid(dim, shown) });
      if (holder.firstChild !== el && !(holder.firstChild && UI.full3d())) holder.replaceChildren(el);
    };

    // ---- The panel ----
    const xyz = k => ['X', 'Y', 'Z'].map((t, i) => {
      const el = h('input', { type: 'number', step: 1, value: P.box[k][i] });
      el.onchange = () => {
        if (el.value !== '' && Number.isFinite(+el.value)) {
          P.box[k][i] = Math.round(+el.value);
          // The two swap when one is put past the other.
          if (P.box[0][i] > P.box[1][i]) [P.box[0][i], P.box[1][i]] = [P.box[1][i], P.box[0][i]];
          P.ends = null;
        }
        refresh();
      };
      return UI.field(t, el);
    });
    function controls() {
      const out = [h('h2', {}, UI.t('gui.export_a_build'))];
      if (!P.box) return [...out, h('p', {}, P.in3d ? UI.t('javacut.left_click_one_corner_right_click') : UI.t('javacut.drag_a_box_around_the_building'))];
      const [w, tall, l] = P.box[1].map((n, i) => n - P.box[0][i] + 1), big = w * tall * l > PSE.schematic.MAX;
      const name = h('input', { value: P.name });
      name.oninput = () => { P.name = name.value; };
      return [...out, h('div', { className: 'b-group b-corners' }, h('h3', {}, UI.t('gui.from')), h('div', { className: 'wm-xyz' }, xyz(0)), h('h3', {}, UI.t('gui.to')), h('div', { className: 'wm-xyz' }, xyz(1))),
        h('p', { className: 'j-size' }, UI.t('javacut.size', [w, tall, l].map(num).join(' x '))),
        big ? h('p', { className: 'note' }, UI.t('javacut.that_box_is_blocks_the_most_2', num(w * tall * l), num(PSE.schematic.MAX))) : null,
        UI.field(UI.t('gui.file_name'), name),
        h('button', { type: 'button', className: 'primary b-go', disabled: big, onclick: save }, UI.t('javacut.export_schematic')),
        S.blocks ? h('button', { type: 'button', disabled: big, onclick: bring }, UI.t('javacut.add_to_my_world')) : null];
    }
    const nameOf = el => el.closest('.wm-xyz') ? [...panel.querySelectorAll('.wm-xyz input')].indexOf(el) : el.textContent || el.tagName;
    function refresh() {
      const at = panel.contains(document.activeElement) ? nameOf(document.activeElement) : null;
      panel.replaceChildren(...controls().filter(Boolean));
      // The panel is made again, so the control that was in use gets the keyboard back.
      if (at != null) [...panel.querySelectorAll('button,input')].find(el => nameOf(el) === at)?.focus({ preventScroll: true });
      const c = corners(), ends = P.ends && H.spans(P.ends, P.box) ? P.ends.map(seen) : c;
      Object.assign(marks, { from: ends?.[0] || null, to: ends?.[1] || null });
      draw(); show3();
    }
    refresh();
    wm.append(h('div', {}, P.in3d ? holder : stage, P.in3d ? '' : h('div', { className: 'row wm-zoom' },
      h('button', { type: 'button', 'aria-label': UI.t('gui.zoom_in'), onclick: () => zoom(1.5) }, '+'), h('button', { type: 'button', 'aria-label': UI.t('gui.zoom_out'), onclick: () => zoom(1 / 1.5) }, '−'),
      h('button', { type: 'button', onclick: () => { P.look = spot(); P.in3d = true; UI.render(); } }, UI.t('gui.3d_view')))), panel);
    return wm;
  }
  // Which part of the world is on show.
  function where() {
    const { world, shown } = P, dims = DIMS.filter(d => world.list(d.id).length);
    const dim = UI.select(dims, P.dim), size = UI.select(SIZES(), P.size), [x, z] = P.at.map(n => h('input', { type: 'number', step: 1, required: true, value: n }));
    dim.onchange = () => go({ dim: +dim.value, spots: places(world, +dim.value), base: 0 });
    size.onchange = () => { const was = P.size; P.size = +size.value; go({ look: false }).then(() => { if (P.shown === shown) { P.size = was; UI.render(); } }); };
    const tall = [0, ...(shown.low < 0 ? [-64] : []), ...(shown.high > 255 || P.base === 64 ? [64] : [])];
    const heights = (tall.length > 1 || P.base) && UI.select(tall.map(n => ({ id: n, name: UI.t('javacut.heights', n, n + 255) })), P.base);
    if (heights) heights.onchange = () => go({ base: +heights.value, look: false });
    return h('form', { className: 'row j-go', onsubmit: e => { e.preventDefault(); go({ spots: [[Math.round(+x.value), Math.round(+z.value)]] }); } },
      UI.field(UI.t('nav.world'), dim), UI.field(UI.t('javacut.area'), size), heights ? UI.field(UI.t('javacut.heights_2'), heights) : '', UI.field('X', x), UI.field('Z', z), h('button', { type: 'submit' }, UI.t('javacut.go_to')), UI.lidField(P.dim, shown) || '');
  }
  function page() {
    const file = h('input', { type: 'file', accept: '.zip,application/zip', hidden: true, onchange: () => { const f = file.files[0]; if (f) open(() => PSE.javaworld.fromZip(f)); } });
    const hasFiles = e => [...(e.dataTransfer?.types || [])].includes('Files');
    const drop = {
      ondragover: e => { if (hasFiles(e)) { e.preventDefault(); e.currentTarget.classList.add('over'); } },
      ondragleave: e => { if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.classList.remove('over'); },
      ondrop: e => {
        if (!hasFiles(e)) return;
        e.preventDefault(); e.currentTarget.classList.remove('over');
        // Both have to be read before the first await: the browser empties the drop after that.
        const { files, items } = e.dataTransfer, f = files[0], entry = items[0]?.webkitGetAsEntry?.();
        if (!f || busy || document.querySelector('dialog[open]')) return;
        if (files.length > 1) return UI.toast(UI.t('gui.drop_one_world_at_a_time'), 'bad');
        open(async () => (entry?.isDirectory ? PSE.javaworld.fromFiles(await UI.filesIn(entry)) : PSE.javaworld.fromZip(f)));
      },
    };
    const w = P.world;
    return h('div', drop, S.session ? '' : h('a', { className: 'btn back', href: '#start' }, UI.t('gui.back')), h('h1', {}, UI.t('gui.export_from_java')),
      h('div', { className: 'card convert' }, h('div', { className: 'row' }, h('button', { type: 'button', className: w ? '' : 'primary', onclick: () => file.click() }, w ? UI.t('javacut.choose_or_drop_another_world') : UI.t('gui.choose_or_drop_world'))),
        w ? h('p', {}, `${w.name || UI.t('gui.unnamed_world')}${w.version ? ': Java ' + w.version : ''}`) : '', file),
      w ? where() : '', w ? explorer() : '');
  }
  const { export: exporting, ...rest } = UI.pages;
  UI.pages = { ...rest, java: [null, page], export: exporting };
})();
