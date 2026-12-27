// The tour: goes through every page of the site in a practice world, with one thing to try on each.
(() => {
  const PSE = globalThis.PSE, UI = PSE.ui, { h } = UI, S = UI.state;
  const $ = q => document.querySelector(q), button = text => [...document.querySelectorAll('#view button')].find(b => b.textContent.trim() === text);
  const field = text => [...document.querySelectorAll('#view label.f')].find(l => l.firstChild?.textContent.trim() === text);
  const stage = () => $('#view .w3-stage');
  const edits = () => S.session.edits() + (S.blocks?.world.stamp() ?? '') + JSON.stringify(UI.loot().get(), (k, v) => (typeof v === 'bigint' ? String(v) : v));
  const held = x => UI.hotbar().findIndex(b => (x === 'holo' ? b.holo : b.id === x)), key = x => { const n = held(x) + 1; return !n ? UI.t('tour.press_esc_and_choose') : n > 9 ? UI.t(x === 'holo' ? 'tour.wheel_for_hologram' : 'tour.wheel_for_teleport') : UI.t(x === 'holo' ? 'tour.press_for_hologram' : 'tour.press_for_teleport', n); };
  // What is still missing before one can be placed: [what to say, where].
  const ready = x => (S.map.tool !== 'edit' ? [UI.t('tour.click_edit_blocks'), button(UI.t('gui.edit_blocks'))] : !stage() ? [UI.t('tour.click_3d_view'), button(UI.t('gui.3d_view'))] : held(x) < 0 && !document.fullscreenElement ? [UI.t(x === 'holo' ? 'tour.choose_hologram' : 'tour.choose_teleport'), $('#view .b-pick')] : [UI.t('tour.click_full_screen'), wide()]);
  const placing = x => () => (!document.fullscreenElement ? ready(x)[0] : S.map.tool === 'edit' ? key(x) : UI.t('tour.press_esc_to_leave_full_screen'));
  const wide = () => $('#view .w3-full');
  // page: where it happens. full: goes on in full screen. at: what to use there. now: something that is another value once it is done. Without it there is only something to see.
  const STEPS = () => [
    { page: 'players', name: UI.t('nav.players'), title: UI.t('tour.give_yourself_an_item'), text: UI.t('tour.click_an_empty_slot_and_choose'), at: () => $('#view .slot[data-empty]'), now: edits },
    { page: 'map', name: UI.t('nav.map'), title: UI.t('tour.build_and_change_blocks'), text: UI.t('tour.click_edit_blocks'), at: () => button(UI.t('gui.edit_blocks')), now: () => S.map.tool === 'edit', done: () => S.map.tool === 'edit' },
    { page: 'map', name: UI.t('nav.map'), title: UI.t('tour.see_it_in_3d'), text: UI.t('tour.click_3d_view'), at: () => button(UI.t('gui.3d_view')) || stage(), now: () => !!stage(), done: () => !!stage() },
    { page: 'map', name: UI.t('nav.map'), title: UI.t('tour.look_around'), text: UI.t('tour.hold_the_mouse_on_the_world'), at: () => stage() || button(UI.t('gui.3d_view')), now: () => dragged },
    { page: 'map', name: UI.t('nav.map'), title: UI.t('tour.teleports_and_holograms'), text: UI.t('tour.click_the_block_in_the_last'), at: () => $('#view .b-pick') || button(UI.t('gui.edit_blocks')), now: () => held(209) >= 0 && held('holo') >= 0, done: () => held(209) >= 0 && held('holo') >= 0 },
    { page: 'map', name: UI.t('nav.map'), full: true, title: UI.t('tour.place_a_teleport_block'), text: placing(209), at: () => ready(209)[1], now: () => S.blocks.world.gateways(0).filter(g => UI.gateTag.sends(S.blocks.world.gate(0, ...g.pos))).length },
    { page: 'map', name: UI.t('nav.map'), full: true, title: UI.t('tour.place_a_hologram'), text: placing('holo'), at: () => ready('holo')[1], now: () => UI.holograms.list(0).length },
    { page: 'generators', name: UI.t('nav.generators'), title: UI.t('tour.endless_diamonds'), text: UI.t('tour.give_yourself_a_generator_it_drops'), at: () => button(UI.t('gui.give_generator')), now: edits },
    { page: 'loot', name: UI.t('nav.loot'), title: UI.t('tour.a_gift_for_new_players'), text: UI.t('tour.put_an_item_in_everyone_who'), at: () => $('#view .slot[data-empty]'), now: edits },
    { page: 'loadouts', name: UI.t('nav.loadouts'), title: UI.t('tour.ready_made_kits'), text: UI.t('tour.click_a_kit_to_see_what'), at: () => $('#view .list'), now: () => kits },
    { page: 'maps', name: UI.t('nav.maps'), title: UI.t('tour.your_picture_on_a_map'), text: UI.t('tour.make_a_new_map_then_any'), at: () => button(UI.t('gui.new_map')), now: edits },
    { page: 'world', name: UI.t('nav.world'), title: UI.t('tour.make_it_night'), text: UI.t('tour.choose_another_time_of_day'), at: () => field(UI.t('gui.time')), now: edits },
    { page: 'world', name: UI.t('nav.world'), title: UI.t('tour.changed_your_mind'), text: UI.t('tour.undo_takes_back_every_change_one'), at: () => $('#undo'), now: () => S.session.redos() + (S.blocks?.world.redos() || 0), done: () => $('#undo').disabled },
    { page: 'convert', name: UI.t('gui.convert_a_world'), title: UI.t('tour.any_version'), text: UI.t('tour.turns_a_world_into_another'), at: () => $('#view select') },
    { page: 'java', name: UI.t('gui.export_from_java'), title: UI.t('tour.buildings_from_java'), text: UI.t('tour.cuts_a_building_out_of_a'), at: () => button(UI.t('gui.choose_or_drop_world')) },
    { page: 'export', name: UI.t('gui.export'), title: UI.t('tour.back_to_your_ps4'), text: UI.t('tour.downloads_your_edited_world_and_shows'), at: () => $('#view .primary') },
  ];
  let i = -1, start = null, dragged = 0, kits = 0, shown = '', timer = null, leaving = null;
  const ring = h('div', { className: 'tour-ring', hidden: true, 'aria-hidden': 'true' });
  const count = h('span', { className: 'tour-count' }), title = h('h2', {}), text = h('p', {});
  const back = h('button', { type: 'button', onclick: () => go(i - 1) }, UI.t('gui.back')), next = h('button', { type: 'button', className: 'primary', onclick: () => forward() }, UI.t('tour.next'));
  const card = h('section', { className: 'tour', hidden: true, 'aria-label': UI.t('gui.tutorial') },
    h('div', { className: 'tour-top' }, count, h('button', { type: 'button', className: 'tour-x', 'aria-label': UI.t('tour.leave_the_tutorial'), onclick: () => UI.practice.close() }, '\u00d7')),
    h('div', { 'aria-live': 'polite' }, title, text), h('div', { className: 'row' }, back, next));
  document.body.append(ring, card);
  // What it says is looked up again by follow(), these are only written once.
  addEventListener('language', () => { back.textContent = UI.t('gui.back'); next.textContent = UI.t('tour.next'); card.setAttribute('aria-label', UI.t('gui.tutorial')); card.querySelector('.tour-x').setAttribute('aria-label', UI.t('tour.leave_the_tutorial')); shown = ''; });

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
    const s = STEPS()[i];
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
    const s = STEPS()[i], on = s && there(s), screen = document.fullscreenElement, busy = !!$('dialog[open]');
    // Only what is inside the full screen shows there.
    const home = screen || document.body;
    if (card.parentNode !== home) home.append(card);
    card.classList.toggle('full', !!screen);
    card.hidden = busy; if (busy) { ring.hidden = true; return; }
    const say = !s ? UI.t('tour.now_open_your_own_world') : screen && !s.full ? UI.t('tour.press_esc_to_leave_full_screen') : on ? typeof s.text === 'function' ? s.text() : s.text : link(s) ? UI.t('tour.click', s.name) : UI.t('tour.press_next_to_go_there');
    const key = i + (on ? 'on' : 'off') + say;
    const el = !s ? null : on ? s.at() : link(s);
    if (key !== shown) {
      shown = key; card.classList.remove('done');
      count.textContent = s ? `${i + 1} / ${STEPS().length}` : '';
      title.textContent = !s ? UI.t('tour.you_have_seen_it_all') : on ? s.title : s.name;
      text.textContent = say;
      back.hidden = !i; next.textContent = !s ? UI.t('tour.finish') : on && s.now && !s.done?.() ? UI.t('tour.skip') : UI.t('tour.next'); // done already, from trying things out or going back
      if (on && (start === null || !s.full)) start = s.now?.();
      if (el && !screen) { const r = el.getBoundingClientRect(); if (r.top < 90 || r.bottom > innerHeight - 40) { el.scrollIntoView({ block: r.height > innerHeight * .6 ? 'start' : 'center' }); const top = el.getBoundingClientRect().top; if (top < 130) scrollBy(0, top - 130); } }
    }
    if (on && s.now && !leaving && start !== null && s.now() !== start) {
      card.classList.add('done'); title.textContent = UI.t('tour.done'); next.textContent = UI.t('tour.next');
      leaving = setTimeout(() => go(i + 1), 1400);
    }
    if (screen) { ring.hidden = true; Object.assign(card.style, { left: '', top: '' }); } else place(el);
  }
  let own = null, builds = null;
  function stop() { if (own) { UI.hotbar(own); UI.builds(builds); own = null; } document.body.append(card); i = -1; clearTimeout(timer); clearTimeout(leaving); leaving = null; card.hidden = ring.hidden = true; }
  UI.tour = { start: () => { dragged = 0; if (!own) { own = UI.hotbar(); builds = [...UI.builds()]; } UI.hotbar([{ id: 1, data: 0, pct: 100 }]); S.map.tool = undefined; S.map.see3d = false; go(0); next.focus({ preventScroll: true }); }, stop, get steps() { return STEPS(); } };
})();
