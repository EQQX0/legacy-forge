(() => {
  const PSE = globalThis.PSE, UI = PSE.ui, { h } = UI, S = UI.state, P = PSE.players, E = PSE.entities, W = PSE.world;
  const { edit, label, playerFiles } = UI.kit2;
  const A = () => S.session.archive;
  const DIMS = [
    { id: 0, name: 'Overworld', file: 'entities.dat' },
    { id: -1, name: 'Nether', file: 'DIM-1entities.dat' },
    { id: 1, name: 'The End', file: 'DIM1/entities.dat' },
  ];
  const M = (S.map = { dim: 0, players: true, sel: null, view: null });
  const round = n => Math.round(n * 10) / 10;

  function things(d) {
    const out = [];
    if (M.players) for (const f of playerFiles()) {
      const p = P.read(A().get(f));
      if (p.dim === d.id && p.pos.length === 3) out.push({ key: f, file: f, player: true, title: label(f), pos: p.pos, icon: 'mob/player' });
    }
    if (A().has(d.file)) E.list(E.read(A().get(d.file))).forEach((m, i) => {
      if (m.pos.length !== 3) return;
      const short = m.id.replace('minecraft:', '');
      out.push({ key: `e${i}:${m.id}`, index: i, id: m.id, title: UI.short(m.id) + (m.name ? ` "${UI.plain(m.name)}"` : ''), pos: m.pos, icon: PSE.textures.icons['mob/' + short] ? 'mob/' + short : short });
    });
    return out;
  }
  function move(d, t, pos) {
    pos = pos.map(round);
    const text = `Moved ${t.title} to ${pos.join(' ')}`;
    if (t.player) return edit(text, a => a.set(t.file, P.setPos(a.get(t.file), pos)));
    edit(text, a => {
      const c = E.read(a.get(d.file)), ref = E.list(c)[t.index].ref;
      E.move(c, ref, pos);
      a.set(d.file, E.write(c));
      M.sel = `e${E.list(c).findIndex(m => m.ref === ref)}:${t.id}`;
      UI.render();
    });
  }
  function remove(d, t) {
    M.sel = null;
    edit(`Deleted ${t.title}`, a => {
      const c = E.read(a.get(d.file));
      E.remove(c, E.list(c)[t.index].ref);
      a.set(d.file, E.write(c));
    });
  }

  function page() {
    const dims = DIMS.filter(d => d.id === 0 || A().has(d.file));
    const d = dims.find(x => x.id === M.dim) || dims[0];
    const all = things(d), L = W.readLevel(A().get('level.dat'));
    if (!all.some(t => t.key === M.sel)) M.sel = null;

    const fit = () => {
      const xs = all.map(t => t.pos[0]), zs = all.map(t => t.pos[2]);
      if (!xs.length) return { x: 0, z: 0, s: 4 };
      const [a, b, c, e] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
      return { x: (a + b) / 2, z: (c + e) / 2, s: Math.max(1, Math.min(12, 380 / Math.max(b - a + 16, e - c + 16))) };
    };
    const v = (M.view ||= d.id === 0 ? { x: L.SpawnX, z: L.SpawnZ, s: 4 } : fit());
    const world = h('div', { className: 'wm-world' });
    const stage = h('div', { className: 'wm-stage', role: 'application', 'aria-label': 'World map seen from above. Drag to look around.' }, world);
    const where = h('p', { className: 'dim wm-where' }, 'North is up. Drag a head to move it. Tap an empty spot to add a mob there.');
    const marks = new Map();
    const place = (el, x, z) => {
      el.style.left = `calc(50% + ${(x - v.x) * v.s}px)`;
      el.style.top = `calc(50% + ${(z - v.z) * v.s}px)`;
    };
    const draw = () => {
      for (const [el, pos] of marks) place(el, pos[0], pos[2]);
      const g = 16 * v.s;
      stage.style.backgroundSize = `${g}px ${g}px`;
      stage.style.backgroundPosition = `calc(50% + ${g / 2 - v.x * v.s}px) calc(50% + ${g / 2 - v.z * v.s}px)`;
    };
    const zoom = k => { v.s = Math.max(.5, Math.min(40, v.s * k)); draw(); };

    let spot = null;
    const pin = h('span', { className: 'wm-pin', hidden: true });
    world.append(pin);
    if (d.id === 0) {
      const sp = h('span', { className: 'wm-spawn', title: 'World spawn' }, 'Spawn');
      marks.set(sp, [L.SpawnX, 0, L.SpawnZ]);
      world.append(sp);
    }
    const panel = h('div', { className: 'card wm-panel' });
    const num = (value, name) => h('input', { type: 'number', step: 'any', value: round(value), 'aria-label': name });
    const show = () => {
      for (const b of world.querySelectorAll('.wm-mark')) b.classList.toggle('on', b.dataset.key === M.sel);
      const t = all.find(t => t.key === M.sel);
      pin.hidden = !spot || !!t;
      if (t) {
        const [x, y, z] = [num(t.pos[0], 'X'), num(t.pos[1], 'Y'), num(t.pos[2], 'Z')];
        const to = pos => () => move(d, t, pos());
        panel.replaceChildren(
          h('h2', {}, t.title),
          h('div', { className: 'wm-xyz' }, UI.field('X', x), UI.field('Height', y), UI.field('Z', z)),
          h('div', { className: 'row' },
            h('button', { type: 'button', className: 'primary', onclick: to(() => [+x.value, +y.value, +z.value]) }, 'Move here'),
            d.id === 0 ? h('button', { type: 'button', onclick: to(() => [L.SpawnX + .5, L.SpawnY, L.SpawnZ + .5]) }, 'Send to spawn') : null,
            t.player
              ? h('button', { type: 'button', onclick: () => { S.file = t.file; S.query = ''; location.hash = 'players'; } }, 'Open inventory and mod')
              : h('button', { type: 'button', className: 'danger', onclick: () => remove(d, t) }, 'Delete'),
            h('button', { type: 'button', onclick: () => { M.sel = null; show(); } }, 'Close')));
      } else if (spot) {
        place(pin, spot[0], spot[1]);
        marks.set(pin, [spot[0], 0, spot[1]]);
        const type = UI.select(PSE.catalog.mobs.map(m => ({ id: m, name: UI.short(m) })), 'minecraft:villager');
        type.setAttribute('aria-label', 'Mob');
        const x = num(spot[0], 'X'), y = num(L.SpawnY, 'Y'), z = num(spot[1], 'Z'), name = h('input', { placeholder: 'Optional' });
        panel.replaceChildren(
          h('h2', {}, 'Add a mob here'),
          UI.field('Mob', type), UI.field('Name', name),
          h('div', { className: 'wm-xyz' }, UI.field('X', x), UI.field('Height', y), UI.field('Z', z)),
          h('div', { className: 'row' },
            h('button', { type: 'button', className: 'primary', disabled: !A().has(d.file), onclick: () => edit(`Added ${UI.short(type.value)} at ${+x.value} ${+y.value} ${+z.value}`, a => {
              const c = E.read(a.get(d.file));
              E.add(c, { id: type.value, pos: [+x.value, +y.value, +z.value], name: name.value });
              a.set(d.file, E.write(c));
            }) }, 'Add mob'),
            h('button', { type: 'button', onclick: () => { spot = null; show(); } }, 'Cancel')));
      } else {
        panel.replaceChildren(h('h2', {}, 'Nothing picked'), h('p', {}, 'Tap a player or mob on the map, or pick one from the list.'));
      }
    };

    for (const t of all) {
      const b = h('button', { type: 'button', className: 'wm-mark' + (t.player ? ' wm-player' : ''), title: t.title, 'aria-label': t.title }, UI.icon(t.icon), t.player ? h('span', {}, t.title) : null);
      b.dataset.key = t.key;
      marks.set(b, t.pos);
      let from = null;
      b.onpointerdown = e => { e.stopPropagation(); b.setPointerCapture(e.pointerId); from = { x: e.clientX, y: e.clientY, moved: false }; };
      b.onpointermove = e => {
        if (!from) return;
        const dx = e.clientX - from.x, dz = e.clientY - from.y;
        if (!from.moved && Math.hypot(dx, dz) < 5) return;
        from.moved = true;
        const x = t.pos[0] + dx / v.s, z = t.pos[2] + dz / v.s;
        place(b, x, z);
        where.textContent = `${t.title}: X ${round(x)}, Z ${round(z)}`;
      };
      b.onpointercancel = () => { from = null; draw(); };
      b.onpointerup = e => {
        if (!from) return;
        const f = from; from = null;
        M.sel = t.key; spot = null;
        if (f.moved) move(d, t, [t.pos[0] + (e.clientX - f.x) / v.s, t.pos[1], t.pos[2] + (e.clientY - f.y) / v.s]);
        else show();
      };
      b.onclick = e => { if (e.detail === 0) { M.sel = t.key; spot = null; show(); } };
      world.append(b);
    }

    let pan = null;
    stage.onpointerdown = e => { stage.setPointerCapture(e.pointerId); pan = { x: e.clientX, y: e.clientY, vx: v.x, vz: v.z, moved: false }; };
    stage.onpointermove = e => {
      if (!pan) return;
      const dx = e.clientX - pan.x, dz = e.clientY - pan.y;
      if (!pan.moved && Math.hypot(dx, dz) < 5) return;
      pan.moved = true;
      v.x = pan.vx - dx / v.s; v.z = pan.vz - dz / v.s;
      draw();
    };
    stage.onpointercancel = () => { pan = null; };
    stage.onpointerup = e => {
      if (pan && !pan.moved) {
        const r = stage.getBoundingClientRect();
        spot = [round(v.x + (e.clientX - r.left - r.width / 2) / v.s), round(v.z + (e.clientY - r.top - r.height / 2) / v.s)];
        M.sel = null; show();
      }
      pan = null;
    };
    stage.addEventListener('wheel', e => { e.preventDefault(); zoom(e.deltaY < 0 ? 1.2 : 1 / 1.2); }, { passive: false });

    const dim = UI.select(dims, d.id);
    dim.onchange = () => { M.dim = +dim.value; M.view = null; M.sel = null; UI.render(); };
    const pick = UI.select([{ id: '', name: `Pick one (${all.length})` }, ...all.map(t => ({ id: t.key, name: t.title }))], M.sel || '');
    pick.onchange = () => {
      const t = all.find(t => t.key === pick.value);
      M.sel = t ? t.key : null; spot = null;
      if (t) { v.x = t.pos[0]; v.z = t.pos[2]; draw(); }
      show();
    };
    const players = h('label', { className: 'check' }, h('input', { type: 'checkbox', checked: M.players, onchange: e => { M.players = e.target.checked; UI.render(); } }), 'Show players');
    draw(); show();
    return h('div', {},
      h('h1', {}, 'Map'),
      h('div', { className: 'row' }, UI.field('World', dim), UI.field('Find', pick), players),
      h('div', { className: 'wm' },
        h('div', {},
          stage,
          h('div', { className: 'row wm-zoom' },
            h('button', { type: 'button', 'aria-label': 'Zoom in', onclick: () => zoom(1.5) }, '+'),
            h('button', { type: 'button', 'aria-label': 'Zoom out', onclick: () => zoom(1 / 1.5) }, '−'),
            h('button', { type: 'button', onclick: () => { Object.assign(v, fit()); draw(); } }, 'Show everything')),
          where),
        panel));
  }
  const { players, ...rest } = UI.pages;
  UI.pages = { players, map: ['Map', page], ...rest };
})();
