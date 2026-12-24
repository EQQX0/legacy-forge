// The tour: goes through every page of the site in a practice world, with one thing to try on each.
(() => {
  const PSE = globalThis.PSE, UI = PSE.ui, { h } = UI, S = UI.state;
  const $ = q => document.querySelector(q), button = text => [...document.querySelectorAll('#view button')].find(b => b.textContent.trim() === text);
  const field = text => [...document.querySelectorAll('#view label.f')].find(l => l.firstChild?.textContent.trim() === text);
  const stage = () => $('#view .w3-stage');
  const edits = () => S.session.edits() + (S.blocks?.world.stamp() ?? '') + JSON.stringify(UI.loot().get(), (k, v) => (typeof v === 'bigint' ? String(v) : v));
  const held = x => UI.hotbar().findIndex(b => (x === 'holo' ? b.holo : b.id === x)), key = x => { const n = held(x) + 1; return n ? `${n > 9 ? 'Turn the mouse wheel to it' : `Press ${n}`}, then right click ${x === 'holo' ? 'another spot' : 'the ground'}.` : 'Press Esc and choose it under Blocks first.'; };
  // What is still missing before one can be placed: [what to say, where].
  const ready = x => (S.map.tool !== 'edit' ? ['Click Edit blocks.', button('Edit blocks')] : !stage() ? ['Click 3D view.', button('3D view')] : held(x) < 0 && !document.fullscreenElement ? [`Click the block. In the last tab choose ${x === 'holo' ? 'Hologram' : 'Teleport block'}, then Done.`, $('#view .b-pick')] : ['Click Full screen.', wide()]);
  const placing = (x, then) => () => (!document.fullscreenElement ? ready(x)[0] : S.map.tool === 'edit' ? key(x) + then : 'Press Esc to leave full screen.');
  const wide = () => [...document.querySelectorAll('#view .w3-stage button')].find(b => /^Full screen/.test(b.textContent.trim() || b.getAttribute('aria-label') || ''));
  // page: where it happens. full: goes on in full screen. at: what to use there. now: something that is another value once it is done. Without it there is only something to see.
  const STEPS = [
    { page: 'players', name: 'Players', title: 'Give yourself an item', text: 'Click an empty slot and choose something.', at: () => $('#view .slot[aria-label^="Empty slot"]'), now: edits },
    { page: 'map', name: 'World map', title: 'Build and change blocks', text: 'Click Edit blocks.', at: () => button('Edit blocks'), now: () => S.map.tool === 'edit', done: () => S.map.tool === 'edit' },
    { page: 'map', name: 'World map', title: 'See it in 3D', text: 'Click 3D view.', at: () => button('3D view') || stage(), now: () => !!stage(), done: () => !!stage() },
    { page: 'map', name: 'World map', title: 'Look around', text: 'Hold the mouse on the world and drag.', at: () => stage() || button('3D view'), now: () => dragged },
    { page: 'map', name: 'World map', title: 'Teleports and holograms', text: 'Click the block. In the last tab choose Teleport block and Hologram, then Done.', at: () => $('#view .b-pick') || button('Edit blocks'), now: () => held(209) >= 0 && held('holo') >= 0, done: () => held(209) >= 0 && held('holo') >= 0 },
    { page: 'map', name: 'World map', full: true, title: 'Place a teleport block', text: placing(209, ' Type where it sends players and save.'), at: () => ready(209)[1], now: () => S.blocks.world.gateways(0).length },
    { page: 'map', name: 'World map', full: true, title: 'Place a hologram', text: placing('holo', ' Type a text and save.'), at: () => ready('holo')[1], now: () => UI.holograms.list(0).length },
    { page: 'generators', name: 'Generators', title: 'Endless diamonds', text: 'Give yourself a generator. It drops items all the time.', at: () => button('Give generator'), now: edits },
    { page: 'loot', name: 'Spawn loot', title: 'A gift for new players', text: 'Put an item in. Everyone who joins starts with it.', at: () => $('#view .slot[aria-label^="Empty slot"]'), now: edits },
    { page: 'loadouts', name: 'Loadouts', title: 'Ready-made kits', text: 'Click a kit to see what is in it.', at: () => $('#view .list'), now: () => kits },
    { page: 'maps', name: 'Map pictures', title: 'Your picture on a map', text: 'Make a new map. Then any picture can go on it.', at: () => button('New map'), now: edits },
    { page: 'world', name: 'World', title: 'Make it night', text: 'Choose another time of day.', at: () => field('Time'), now: edits },
    { page: 'world', name: 'World', title: 'Changed your mind?', text: 'Undo takes back every change, one by one.', at: () => $('#undo'), now: () => S.session.redos() + (S.blocks?.world.redos() || 0), done: () => $('#undo').disabled },
    { page: 'convert', name: 'Convert a world', title: 'PS4 and Java', text: 'Turns a PS4 world into a Java one, and back.', at: () => $('#view select') },
    { page: 'java', name: 'Export from Java', title: 'Buildings from Java', text: 'Cuts a building out of a Java world for your PS4 world.', at: () => button('Choose or drop world') },
    { page: 'export', name: 'Export', title: 'Back to your PS4', text: 'Downloads your edited world and shows how to put it on your PS4.', at: () => $('#view .primary') },
  ];
  let i = -1, start = null, dragged = 0, kits = 0, shown = '', timer = null, leaving = null;
  const ring = h('div', { className: 'tour-ring', hidden: true, 'aria-hidden': 'true' });
  const count = h('span', { className: 'tour-count' }), title = h('h2', {}), text = h('p', {});
  const back = h('button', { type: 'button', onclick: () => go(i - 1) }, 'Back'), next = h('button', { type: 'button', className: 'primary', onclick: () => forward() }, 'Next');
  const card = h('section', { className: 'tour', hidden: true, 'aria-label': 'Tutorial' },
    h('div', { className: 'tour-top' }, count, h('button', { type: 'button', className: 'tour-x', 'aria-label': 'Leave the tutorial', onclick: () => UI.practice.close() }, '\u00d7')),
    h('div', { 'aria-live': 'polite' }, title, text), h('div', { className: 'row' }, back, next));
  document.body.append(ring, card);

  const here = () => location.hash.slice(1) || 'start';
  // On another page than the step's own, the step is to go there.
  const there = s => here() === s.page;
  const link = s => $(`#nav a[href="#${s.page}"]`) || (s.page === 'export' ? $('#exportLink') : null);
  function go(n) {
    i = Math.max(0, n); start = null; shown = ''; clearTimeout(leaving); leaving = null;
    // The keys go on working in the 3D view.
    if (document.fullscreenElement) stage()?.querySelector('canvas')?.focus({ preventScroll: true });
    follow();
  }
  function forward() {
    const s = STEPS[i];
    if (!s) return UI.practice.close(true);
    if (!there(s)) { location.hash = '#' + s.page; return; }
    go(i + 1);
  }
  addEventListener('click', e => { if (here() === 'loadouts' && e.target.closest?.('#view .list button')) kits++; }, true);
  addEventListener('pointerup', e => { if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 20) dragged++; down = null; }, true);
  let down = null;
  addEventListener('pointerdown', e => { down = e.target.closest?.('.w3-stage') ? [e.clientX, e.clientY] : null; }, true);

  function place(el) {
    const r = el?.getBoundingClientRect(), W = document.documentElement.clientWidth, H = innerHeight, w = card.offsetWidth, t = card.offsetHeight, gap = 14;
    ring.hidden = !r?.width;
    if (!r?.width) { Object.assign(card.style, { left: (W - w) / 2 + 'px', top: (H - t) / 2 + 'px' }); return; }
    Object.assign(ring.style, { left: r.left - 6 + 'px', top: r.top - 6 + 'px', width: r.width + 12 + 'px', height: r.height + 12 + 'px' });
    const fit = (v, most) => Math.max(gap, Math.min(most - gap, v)), mid = fit(r.left + r.width / 2 - w / 2, W - w);
    // Beside what it is about, wherever there is room: under it, over it, right or left of it, or else in its corner.
    const [x, y] = r.bottom + gap + t < H - 8 ? [mid, r.bottom + gap] : r.top - gap - t > 8 ? [mid, r.top - gap - t]
      : r.right + gap + w < W ? [r.right + gap, fit(r.top, H - t)] : r.left - gap - w > 0 ? [r.left - gap - w, fit(r.top, H - t)] : [fit(r.right - w - gap, W - w), fit(r.top + gap, H - t)];
    Object.assign(card.style, { left: x + 'px', top: y + 'px' });
  }
  function follow() {
    clearTimeout(timer);
    if (i < 0) return;
    if (!S.practice) return stop();
    timer = setTimeout(follow, 120);
    // A window that is open, or the full screen, has the floor.
    const s = STEPS[i], on = s && there(s), screen = document.fullscreenElement, busy = !!$('dialog[open]');
    // Only what is inside the full screen shows there.
    const home = screen || document.body;
    if (card.parentNode !== home) home.append(card);
    card.classList.toggle('full', !!screen);
    card.hidden = busy; if (busy) { ring.hidden = true; return; }
    const say = !s ? 'Now open your own world.' : screen && !s.full ? 'Press Esc to leave full screen.' : on ? typeof s.text === 'function' ? s.text() : s.text : link(s) ? `Click ${s.name}.` : 'Press Next to go there.';
    const key = i + (on ? 'on' : 'off') + say;
    const el = !s ? null : on ? s.at() : link(s);
    if (key !== shown) {
      shown = key; card.classList.remove('done');
      count.textContent = s ? `${i + 1} / ${STEPS.length}` : '';
      title.textContent = !s ? 'You have seen it all' : on ? s.title : s.name;
      text.textContent = say;
      back.hidden = !i; next.textContent = !s ? 'Finish' : on && s.now && !s.done?.() ? 'Skip' : 'Next'; // done already, from trying things out or going back
      if (on && (start === null || !s.full)) start = s.now?.();
      if (el && !screen) { const r = el.getBoundingClientRect(); if (r.top < 90 || r.bottom > innerHeight - 40) { el.scrollIntoView({ block: r.height > innerHeight * .6 ? 'start' : 'center' }); const top = el.getBoundingClientRect().top; if (top < 130) scrollBy(0, top - 130); } }
    }
    if (on && s.now && !leaving && start !== null && s.now() !== start) {
      card.classList.add('done'); title.textContent = 'Done!'; next.textContent = 'Next';
      leaving = setTimeout(() => go(i + 1), 1400);
    }
    if (screen) { ring.hidden = true; Object.assign(card.style, { left: '', top: '' }); } else place(el);
  }
  let own = null, builds = null;
  function stop() { if (own) { UI.hotbar(own); UI.builds(builds); own = null; } document.body.append(card); i = -1; clearTimeout(timer); clearTimeout(leaving); leaving = null; card.hidden = ring.hidden = true; }
  UI.tour = { start: () => { dragged = 0; if (!own) { own = UI.hotbar(); builds = [...UI.builds()]; } UI.hotbar([{ id: 1, data: 0, pct: 100 }]); S.map.tool = undefined; S.map.see3d = false; go(0); next.focus({ preventScroll: true }); }, stop, steps: STEPS };
})();
