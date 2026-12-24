// The Generators page: pick what a generator gives, how fast, how close you must be and where it drops,
// watch it work in two small views, and put it in the world.
(() => {
  const PSE = globalThis.PSE, UI = PSE.ui, { h } = UI, S = UI.state, GN = PSE.generators, LIM = GN.LIMITS;
  const DIMS = [{ id: 0, name: 'Overworld' }, { id: -1, name: 'Nether' }, { id: 1, name: 'The End' }];
  const { edit, label, playerFiles } = UI.kit2, P = PSE.players;
  const G = { s: GN.DEFAULTS(), at: null, dim: 0, session: null, who: '' };
  const SPAWNER = 52;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const pics = {};
  // A game picture for the canvas. Draws nothing until it has loaded.
  const pic = (id, damage = 0, redraw) => {
    const key = id + ':' + damage;
    if (!(key in pics)) {
      const el = UI.icon(id, damage);
      pics[key] = el.tagName === 'IMG' ? el : null;
      if (pics[key] && !pics[key].complete) pics[key].addEventListener('load', () => redraw?.(), { once: true });
    }
    return pics[key];
  };
  const stamp = (g, img, x, y, size, alpha = 1) => {
    if (!img?.complete || !img.naturalWidth) return;
    g.globalAlpha = alpha; g.drawImage(img, Math.round(x - size / 2), Math.round(y - size / 2), size, size); g.globalAlpha = 1;
  };

  const topAt = (w, dim, x, z) => {
    for (let y = 255; y >= 0; y--) if (w.get(dim, x, y, z).id) return y;
    return null;
  };
  // Starts beside the world spawn, one block above the ground.
  const start = w => {
    const L = PSE.world.readLevel(S.session.archive.get('level.dat')), x = L.SpawnX + 3, z = L.SpawnZ, top = topAt(w, 0, x, z);
    return [x, (top ?? L.SpawnY - 1) + 1, z];
  };

  function page() {
    const w = S.blocks?.world;
    if (G.session !== S.session) { Object.assign(G, { s: GN.DEFAULTS(), at: null, dim: 0, session: S.session }); }
    const dims = w ? DIMS.filter(d => w.count(d.id)) : [];
    if (!dims.length) return h('div', {}, h('h1', {}, 'Generators'),
      h('div', { className: 'note wm-need' }, h('p', {}, 'Your zip has no .1 files, so there is no world to put a generator in. Decrypt your .0 and .1 files together with the bot and open that zip.')));
    if (!dims.some(d => d.id === G.dim)) G.dim = dims[0].id;
    if (!G.at) G.at = start(w);
    const s = G.s;
    const done = msg => { S.blocks.pictures = {}; UI.toast(msg, 'ok'); UI.render(); };
    const read = list => (list.some(i => i.value === '') ? null : list.map(i => Math.round(+i.value)));

    // ---- the two views
    const SIZE = 460, REACH = LIM.side, CELLS = REACH * 2 + 1, CELL = 18;
    const far = h('canvas', { width: SIZE, height: SIZE, role: 'img', 'aria-label': 'Top view: the circle is how close a player must be' });
    const near = h('canvas', { width: CELLS * CELL, height: CELLS * CELL, role: 'img', 'aria-label': 'Top view: the green block is where the items drop' });
    const fg = far.getContext('2d'), ng = near.getContext('2d');
    const T0 = performance.now();
    const rate = () => s.perSecond;
    // Each drop pops up from the drop block and fades. They are worked out from the clock, so a changed speed shows at once.
    const pops = (t, life) => {
      const out = [], k0 = Math.floor(t * rate());
      for (let k = k0; k > k0 - 40 && k >= 0; k--) { const age = t - k / rate(); if (age > life) break; if (age >= 0) out.push(age / life); }
      return out;
    };
    // Every item of a drop pops up side by side, so a generator with three items shows all three.
    const popItems = (g, p, x, y, size, redraw) => s.items.forEach((it, i) => stamp(g, pic(it.id, it.damage, redraw), x + (i - (s.items.length - 1) / 2) * size * .9, y - p * size * 1.2, size * .8, 1 - p));
    const grid = (g, px, c, size) => {
      g.fillStyle = '#4c7a34'; g.fillRect(0, 0, size, size);
      if (px < 6) return;
      g.strokeStyle = 'rgba(0,0,0,.16)'; g.lineWidth = 1; g.beginPath();
      for (let o = ((c % px) + px) % px; o <= size; o += px) { g.moveTo(Math.round(o) + .5, 0); g.lineTo(Math.round(o) + .5, size); g.moveTo(0, Math.round(o) + .5); g.lineTo(size, Math.round(o) + .5); }
      g.stroke();
    };
    const drawFar = t => {
      const E = Math.max(s.range + 2, 10), px = SIZE / (2 * E), c = SIZE / 2, box = Math.max(px, 12);
      grid(fg, px, c - px / 2, SIZE);
      fg.beginPath(); fg.arc(c, c, s.range * px, 0, Math.PI * 2);
      fg.fillStyle = 'rgba(255,225,77,.22)'; fg.fill(); fg.lineWidth = 3; fg.strokeStyle = '#ffe14d'; fg.setLineDash([8, 6]); fg.stroke(); fg.setLineDash([]);
      const dx = c + s.drop[0] * px, dz = c + s.drop[2] * px;
      fg.strokeStyle = 'rgba(255,255,255,.6)'; fg.lineWidth = 2; fg.beginPath(); fg.moveTo(c, c); fg.lineTo(dx, dz); fg.stroke();
      fg.fillStyle = '#2f2f2f'; fg.fillRect(c - box / 2, c - box / 2, box, box);
      stamp(fg, pic('mob_spawner', 0, () => draw(performance.now())), c, c, box);
      fg.strokeStyle = '#7CFC00'; fg.lineWidth = 3; fg.strokeRect(dx - box / 2, dz - box / 2, box, box);
      // The player stands on the circle: drag them to change how close you must be.
      const a = -Math.PI / 4, hx = c + Math.cos(a) * s.range * px, hy = c + Math.sin(a) * s.range * px;
      fg.fillStyle = '#fff'; fg.beginPath(); fg.arc(hx, hy, 17, 0, Math.PI * 2); fg.fill(); fg.strokeStyle = '#000'; fg.lineWidth = 2; fg.stroke();
      stamp(fg, pic('mob/player', 0, () => draw(performance.now())), hx, hy, 24);
      fg.font = '16px "Legacy Pixel", sans-serif'; fg.textBaseline = 'middle'; fg.fillStyle = '#000';
      const label = `${s.range} blocks`, lw = fg.measureText(label).width;
      const lx = Math.min(SIZE - lw - 14, Math.max(6, hx - lw / 2)), ly = hy > 40 ? hy + 30 : hy + 40;
      fg.fillStyle = '#100010'; fg.fillRect(lx - 4, ly - 12, lw + 8, 24); fg.fillStyle = '#fff'; fg.fillText(label, lx, ly);
      if (t != null) for (const p of pops(t, .7)) popItems(fg, p, dx, dz, box);
    };
    const drawNear = t => {
      const mid = REACH * CELL + CELL / 2, at = (v) => mid + v * CELL;
      grid(ng, CELL, 0, CELLS * CELL);
      ng.fillStyle = '#2f2f2f'; ng.fillRect(mid - CELL / 2, mid - CELL / 2, CELL, CELL);
      stamp(ng, pic('mob_spawner', 0, () => draw(performance.now())), mid, mid, CELL);
      const dx = at(s.drop[0]), dz = at(s.drop[2]);
      ng.strokeStyle = '#7CFC00'; ng.lineWidth = 3; ng.strokeRect(dx - CELL / 2 + 1, dz - CELL / 2 + 1, CELL - 2, CELL - 2);
      for (const it of s.items) pic(it.id, it.damage, () => draw(performance.now()));
      if (t != null) for (const p of pops(t, .7)) popItems(ng, p, dx, dz, CELL - 4);
      // How high the drop is above the spawner, which a top view cannot show.
      const up = s.drop[1], label = up > 0 ? `${up} up` : up < 0 ? `${-up} down` : 'level';
      ng.font = '14px "Legacy Pixel", sans-serif'; ng.textBaseline = 'top';
      const lw = ng.measureText(label).width;
      ng.fillStyle = '#100010'; ng.fillRect(6, 6, lw + 10, 22); ng.fillStyle = '#fff'; ng.fillText(label, 11, 10);
    };
    function draw(now) { const t = (now - T0) / 1000; drawFar(still ? null : t); drawNear(still ? null : t); }
    const loop = now => { if (!far.isConnected) return; draw(now); requestAnimationFrame(loop); };
    requestAnimationFrame(still ? now => draw(now) : loop);
    const redraw = () => { if (still) draw(performance.now()); };

    // ---- the settings
    // The page speaks in seconds between drops. The game counts 20 ticks to a second, so these are whole ticks.
    const secs = perSecond => GN.ticks(perSecond) / 20, lo = 1 / LIM.perSecond[1], hi = 1 / LIM.perSecond[0];
    const speed = h('input', { type: 'number', min: lo, max: hi, step: 0.05, value: secs(s.perSecond), 'aria-label': 'Seconds per drop' });
    const speedBar = h('input', { type: 'range', min: lo, max: hi, step: 0.05, value: secs(s.perSecond), 'aria-label': 'Seconds per drop slider' });
    const range = h('input', { type: 'number', min: LIM.range[0], max: LIM.range[1], step: 1, value: s.range, 'aria-label': 'Works within, in blocks' });
    const rangeBar = h('input', { type: 'range', min: LIM.range[0], max: LIM.range[1], step: 1, value: s.range, 'aria-label': 'Distance slider' });
    const drop = [0, 1, 2].map(k => h('input', { type: 'number', step: 1, value: s.drop[k], min: k === 1 ? -LIM.below : -LIM.side, max: k === 1 ? LIM.above : LIM.side }));
    const dropBar = h('input', { type: 'range', min: -LIM.below, max: LIM.above, step: 1, value: s.drop[1], 'aria-label': 'Height slider' });
    const summary = h('p', { className: 'gn-sum' });
    const sum = () => {
      const total = s.items.reduce((n, i) => n + i.count, 0), per = s.perSecond * total, f = n => (Math.round(n * 10) / 10).toString();
      const what = s.items.length > 1 ? `${total} items (${s.items.length} kinds)` : `${total} × ${UI.short(s.items[0].id)}`;
      summary.textContent = `${what} each drop, ${f(per)} per second, ${f(per * 60)} per minute`;
    };
    const apply = (patch, from) => {
      Object.assign(s, GN.clean({ ...s, ...patch }));
      if (from !== speed) speed.value = secs(s.perSecond); if (from !== speedBar) speedBar.value = secs(s.perSecond);
      if (from !== range) range.value = s.range; if (from !== rangeBar) rangeBar.value = s.range;
      drop.forEach((d, k) => { if (from !== d) d.value = s.drop[k]; }); if (from !== dropBar) dropBar.value = s.drop[1];
      sum(); redraw();
    };
    // A number that is still being typed is left alone until it is a whole value.
    speed.oninput = () => +speed.value > 0 && apply({ perSecond: 1 / +speed.value }, speed);
    speedBar.oninput = () => apply({ perSecond: 1 / +speedBar.value }, speedBar);
    range.oninput = () => range.value !== '' && apply({ range: +range.value }, range);
    rangeBar.oninput = () => apply({ range: +rangeBar.value }, rangeBar);
    drop.forEach((d, k) => { d.oninput = () => d.value !== '' && apply({ drop: s.drop.map((v, i) => (i === k ? +d.value : v)) }, d); });
    dropBar.oninput = () => apply({ drop: [s.drop[0], +dropBar.value, s.drop[2]] }, dropBar);
    for (const i of [speed, range, ...drop]) i.onchange = () => { i.value = i === speed ? secs(s.perSecond) : i === range ? s.range : s.drop[drop.indexOf(i)]; };

    // Drag the player on the circle to change the distance. Click a block in the small view to move the drop.
    const point = (el, e) => { const r = el.getBoundingClientRect(); return [(e.clientX - r.left) * el.width / r.width, (e.clientY - r.top) * el.height / r.height]; };
    let grab = false;
    far.onpointerdown = e => {
      const [x, y] = point(far, e), E = Math.max(s.range + 2, 10), px = SIZE / (2 * E), c = SIZE / 2, a = -Math.PI / 4;
      if (Math.hypot(x - (c + Math.cos(a) * s.range * px), y - (c + Math.sin(a) * s.range * px)) > 28) return;
      grab = true; far.setPointerCapture(e.pointerId);
    };
    far.onpointermove = e => {
      far.style.cursor = grab ? 'grabbing' : 'default';
      if (!grab) return;
      const [x, y] = point(far, e), E = Math.max(s.range + 2, 10), px = SIZE / (2 * E);
      // The player sits on a diagonal, so the distance is how far along it the pointer has gone.
      apply({ range: Math.round(Math.hypot(x - SIZE / 2, y - SIZE / 2) / px) }, null);
    };
    far.onpointerup = far.onpointercancel = () => { grab = false; };
    near.onpointerdown = e => {
      const [x, y] = point(near, e);
      apply({ drop: [Math.floor(x / CELL) - REACH, s.drop[1], Math.floor(y / CELL) - REACH] }, null);
    };

    // ---- the world
    const [first, last] = PSE.world.span(PSE.world.readLevel(S.session.archive.get('level.dat')), G.dim);
    const at = [0, 1, 2].map(k => { const i = h('input', { type: 'number', step: 1, min: k === 1 ? 0 : first, max: k === 1 ? 255 : last, value: G.at[k] ?? '' }); i.oninput = () => { G.at[k] = i.value === '' ? null : Math.round(+i.value); }; return i; });
    const dim = UI.select(dims, G.dim);
    dim.onchange = () => { G.dim = +dim.value; G.at = null; UI.render(); };
    const placed = w.spawners(G.dim).map(p => ({ pos: p.pos, s: GN.read(p.tile, p.pos) })).filter(p => p.s);
    const here = (() => { const p = read(at); return p && placed.some(g => g.pos.join() === p.join()); })();
    const pick = UI.select([{ id: '', name: `Pick one (${placed.length})` }, ...placed.map((g, i) => ({ id: i, name: `${UI.short(g.s.items[0].id)}${g.s.items.length > 1 ? ` +${g.s.items.length - 1}` : ''} at ${g.pos.join(' ')}` }))], '');
    pick.onchange = () => {
      const g = placed[+pick.value];
      if (!g) return;
      G.s = g.s; G.at = [...g.pos]; UI.render();
    };
    const place = () => {
      const p = read(at);
      if (!p) return UI.toast('Type where the generator goes: X, Y and Z', 'bad');
      const id = w.get(G.dim, ...p).id;
      if (id && id !== SPAWNER) return UI.toast(`There is ${PSE.blockInfo.name(id).toLowerCase()} there already. Try one block higher.`, 'bad');
      try { if (!w.spawner(G.dim, p, GN.fields(s, p))) return UI.toast('That spot is outside your saved world', 'bad'); } catch (e) { return UI.toast(e.message, 'bad'); }
      done(here ? 'Generator updated' : 'Generator placed');
    };
    const remove = () => {
      const p = read(at);
      if (!p || w.get(G.dim, ...p).id !== SPAWNER) return UI.toast('There is no generator at those coordinates', 'bad');
      try { w.fill(G.dim, p, p, 0, 0); } catch (e) { return UI.toast(e.message, 'bad'); }
      done('Generator removed');
    };
    // ---- give it to a player as a spawner item
    const files = playerFiles();
    if (!files.includes(G.who) && G.who !== '*') G.who = files[0] || '';
    const who = UI.select([...files.map(f => ({ id: f, name: label(f) })), ...(files.length > 1 ? [{ id: '*', name: `All ${files.length} players` }] : [])], G.who);
    who.onchange = () => { G.who = who.value; };
    const give = () => {
      const targets = G.who === '*' ? files : files.filter(f => f === G.who), full = [], at = {};
      for (const f of targets) {
        const used = new Set(P.read(S.session.archive.get(f)).items.map(i => i.slot)), slot = Array.from({ length: 36 }, (_, i) => i).find(i => !used.has(i));
        if (slot == null) full.push(f); else at[f] = slot;
      }
      const ok = targets.filter(f => f in at);
      if (!ok.length) return UI.toast(targets.length > 1 ? 'Everyone\'s inventory is full' : `${label(targets[0])}'s inventory is full`, 'bad');
      edit(ok.length > 1 ? `Generator given to ${ok.length} players` : `Generator given to ${label(ok[0])}`, a => ok.forEach(f => {
        const b = a.get(f), tag = GN.held(s, at[f]), it = { ...P.itemFromTag(structuredClone(tag)), raw: structuredClone(tag) };
        a.set(f, P.setItems(b, 'Inventory', [...P.read(b).items, it]));
      }));
      if (full.length) UI.toast(`${full.map(label).join(', ')}: inventory full, so no generator`, 'bad');
    };
    sum(); redraw();
    const item = UI.inventory(s.items, list => { G.s = GN.clean({ ...s, items: list }); UI.render(); }, { slots: GN.LIMITS.kinds });
    return h('div', {},
      h('h1', {}, 'Generators'),
      h('datalist', { id: 'items' }, PSE.catalog.items.map(v => h('option', { value: v }))),
      h('div', { className: 'gn' },
        h('div', { className: 'card gn-set' },
          h('h2', {}, 'Gives'), item, summary,
          h('h2', {}, 'Seconds per drop'), h('div', { className: 'slide' }, speedBar, speed),
          h('h2', {}, 'Works within (blocks)'), h('div', { className: 'slide' }, rangeBar, range),
          h('h2', {}, 'Drops at'), h('div', { className: 'wm-xyz' }, UI.field('X', drop[0]), UI.field('Y', drop[1]), UI.field('Z', drop[2])), h('div', { className: 'slide' }, dropBar),
          h('h2', {}, 'Place at'),
          dims.length > 1 ? h('div', { className: 'row' }, UI.field('World', dim)) : null,
          h('div', { className: 'wm-xyz' }, UI.field('X', at[0]), UI.field('Y', at[1]), UI.field('Z', at[2])),
          h('div', { className: 'row pair' },
            h('button', { type: 'button', className: 'primary', onclick: place }, here ? 'Update generator' : 'Place generator'),
            h('button', { type: 'button', className: 'danger', onclick: remove }, 'Remove generator'),
            h('button', { type: 'button', disabled: !w.edits(), onclick: () => { w.undo(); done('Undid the last change'); } }, 'Undo')),
          placed.length ? h('div', { className: 'row' }, UI.field('Placed generators', pick)) : null,
          files.length ? [h('h2', {}, 'Give to a player'), h('div', { className: 'row' }, UI.field('Player', who), h('button', { type: 'button', onclick: give }, 'Give generator'))] : null),
        h('div', { className: 'gn-views' },
          h('div', { className: 'card' }, far),
          h('div', { className: 'card' }, near))));
  }
  const { players, map, ...rest } = UI.pages;
  UI.pages = { players, map, generators: ['Generators', page], ...rest };
})();
