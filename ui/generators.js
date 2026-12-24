// The Generators page: pick what a generator gives, how fast, how close you must be and where it drops,
// watch it work in a small view, and give it to a player.
(() => {
  const PSE = globalThis.PSE, UI = PSE.ui, { h } = UI, S = UI.state, GN = PSE.generators, LIM = GN.LIMITS;
  const { edit, label, playerFiles } = UI.kit2, P = PSE.players;
  const G = { s: GN.DEFAULTS(), session: null, who: '' };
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

  function page() {
    if (G.session !== S.session) Object.assign(G, { s: GN.DEFAULTS(), session: S.session });
    const files = playerFiles();
    if (!files.length) return h('div', {}, h('h1', {}, UI.t('nav.generators')), h('div', { className: 'note' }, h('p', {}, UI.t('generators.there_are_no_players_in_this'))));
    const s = G.s;

    // ---- the view
    const SIZE = 460;
    const far = h('canvas', { width: SIZE, height: SIZE, role: 'img', 'aria-label': UI.t('generators.top_view_the_circle_is_how') });
    const fg = far.getContext('2d');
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
      fg.font = '16px "Legacy Pixel", "Unifont Arabic", sans-serif'; fg.textBaseline = 'middle'; fg.fillStyle = '#000';
      const label = UI.tn('gui.blocks', s.range), lw = fg.measureText(label).width;
      const lx = Math.min(SIZE - lw - 14, Math.max(6, hx - lw / 2)), ly = hy > 40 ? hy + 30 : hy + 40;
      fg.fillStyle = '#100010'; fg.fillRect(lx - 4, ly - 12, lw + 8, 24); fg.fillStyle = '#fff'; fg.fillText(label, lx, ly);
      if (t != null) for (const p of pops(t, .7)) popItems(fg, p, dx, dz, box);
    };
    function draw(now) { const t = (now - T0) / 1000; drawFar(still ? null : t); }
    const loop = now => { if (!far.isConnected) return; draw(now); requestAnimationFrame(loop); };
    requestAnimationFrame(still ? now => draw(now) : loop);
    const redraw = () => { if (still) draw(performance.now()); };

    // ---- the settings
    // The page speaks in seconds between drops. The game counts 20 ticks to a second, so these are whole ticks.
    const secs = perSecond => GN.ticks(perSecond) / 20, lo = 1 / LIM.perSecond[1], hi = 1 / LIM.perSecond[0];
    const speed = h('input', { type: 'number', min: lo, max: hi, step: 0.05, value: secs(s.perSecond), 'aria-label': UI.t('gui.seconds_per_drop') });
    const speedBar = h('input', { type: 'range', min: lo, max: hi, step: 0.05, value: secs(s.perSecond), 'aria-label': UI.t('generators.seconds_per_drop_slider') });
    const range = h('input', { type: 'number', min: LIM.range[0], max: LIM.range[1], step: 1, value: s.range, 'aria-label': UI.t('generators.works_within_in_blocks') });
    const rangeBar = h('input', { type: 'range', min: LIM.range[0], max: LIM.range[1], step: 1, value: s.range, 'aria-label': UI.t('generators.distance_slider') });
    const drop = [0, 1, 2].map(k => h('input', { type: 'number', step: 1, value: s.drop[k], min: k === 1 ? -LIM.below : -LIM.side, max: k === 1 ? LIM.above : LIM.side }));
    const dropBar = h('input', { type: 'range', min: -LIM.below, max: LIM.above, step: 1, value: s.drop[1], 'aria-label': UI.t('generators.height_slider') });
    const summary = h('p', { className: 'gn-sum' });
    const sum = () => {
      const total = s.items.reduce((n, i) => n + i.count, 0), per = s.perSecond * total, f = n => (Math.round(n * 10) / 10).toString();
      const what = s.items.length > 1 ? UI.t('generators.items_kinds', total, s.items.length) : `${total} × ${UI.itemName(s.items[0].id, s.items[0].damage)}`;
      summary.textContent = UI.t('generators.summary', what, f(per), f(per * 60));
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

    // Drag the player on the circle to change the distance.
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
    // ---- give it to a player as a spawner item
    if (!files.includes(G.who) && G.who !== '*') G.who = files[0] || '';
    const who = UI.select([...files.map(f => ({ id: f, name: label(f) })), ...(files.length > 1 ? [{ id: '*', name: UI.tn('generators.all_players', files.length) }] : [])], G.who);
    who.onchange = () => { G.who = who.value; };
    const give = () => {
      const targets = G.who === '*' ? files : files.filter(f => f === G.who), full = [], at = {};
      for (const f of targets) {
        const used = new Set(P.read(S.session.archive.get(f)).items.map(i => i.slot)), slot = Array.from({ length: 36 }, (_, i) => i).find(i => !used.has(i));
        if (slot == null) full.push(f); else at[f] = slot;
      }
      const ok = targets.filter(f => f in at);
      if (!ok.length) return UI.toast(targets.length > 1 ? UI.t('generators.everyones_inventory_is_full') : UI.t('generators.s_inventory_is_full', label(targets[0])), 'bad');
      edit(ok.length > 1 ? UI.tn('generators.given_to_n', ok.length) : UI.t('generators.generator_given_to', label(ok[0])), a => ok.forEach(f => {
        const b = a.get(f), tag = GN.held(s, at[f]), it = { ...P.itemFromTag(structuredClone(tag)), raw: structuredClone(tag) };
        a.set(f, P.setItems(b, 'Inventory', [...P.read(b).items, it]));
      }));
      if (full.length) UI.toast(UI.t('generators.inventory_full', UI.list(full.map(label))), 'bad');
    };
    sum(); redraw();
    const item = UI.inventory(s.items, (list, label) => {
      if (!list.length) { UI.render(); return UI.toast(UI.t('generators.a_generator_needs_at_least_one'), 'bad'); }
      G.s = GN.clean({ ...s, items: list }); UI.render(); UI.toast(label, 'ok');
    }, { slots: GN.LIMITS.kinds });
    return h('div', {},
      h('h1', {}, UI.t('nav.generators')),
      h('datalist', { id: 'items' }, PSE.catalog.items.map(v => h('option', { value: v }))),
      h('div', { className: 'gn' },
        h('div', { className: 'card gn-set' },
          h('h2', {}, UI.t('generators.gives')), item, summary,
          h('h2', {}, UI.t('gui.seconds_per_drop')), h('div', { className: 'slide' }, speedBar, speed),
          h('h2', {}, UI.t('gui.works_within_blocks')), h('div', { className: 'slide' }, rangeBar, range),
          h('h2', {}, UI.t('gui.drops_at')), h('div', { className: 'wm-xyz' }, UI.field('X', drop[0]), UI.field('Y', drop[1]), UI.field('Z', drop[2])), h('div', { className: 'slide' }, dropBar),
          h('h2', {}, UI.t('generators.give_to_a_player')), h('div', { className: 'row' }, UI.field(UI.t('generators.player'), who), h('button', { type: 'button', className: 'primary', onclick: give }, UI.t('gui.give_generator')))),
        h('div', { className: 'gn-views' },
          h('div', { className: 'card' }, far))));
  }
  const { players, map, ...rest } = UI.pages;
  UI.pages = { players, map, generators: ['nav.generators', page], ...rest };
})();
