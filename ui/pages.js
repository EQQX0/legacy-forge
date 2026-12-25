(() => {
  const PSE = globalThis.PSE, UI = PSE.ui, { h } = UI, P = PSE.players, E = PSE.entities, W = PSE.world;
  const S = (UI.state = { session: null, file: null, dim: 'entities.dat' });
  const isPlayer = n => /^[PN]_.*\.dat$/.test(n);
  const who = n => n.replace(/^[PN]_[0-9a-f]+_\d+_/, '').replace(/\.dat$/, '');
  const A = () => S.session.archive;
  const label = f => A().names().filter(o => isPlayer(o) && who(o) === who(f)).length > 1 ? `${who(f)} (${f.split('_')[2].slice(-4)})` : who(f);
  // Who hosts the world, worked out from its files.
  let host = null;
  const findHost = () => P.guessHost(A().names().map(n => [n, A().time(n)]));
  const playerFiles = () => (host = findHost(), P.hostFirst(A().names().filter(isPlayer).sort((a, b) => (b[0] === 'P') - (a[0] === 'P') || who(a).localeCompare(who(b))), host, f => A().time(f)));
  const edit = (label, fn, key, same) => {
    try { S.session.edit(label, fn, key, same); UI.toast(label, 'ok'); } catch (e) { UI.toast(UI.t('pages.did_not_work', UI.said(e)), 'bad'); }
    UI.render();
  };
  // The loot in the grid belongs to the open save.
  const grids = new WeakMap();
  UI.loot = () => { if (!grids.has(S.session)) grids.set(S.session, PSE.gamerules.grid(A())); return grids.get(S.session); };
  const number = (value, attrs = {}) => h('input', { type: 'number', value, step: 'any', ...attrs });
  // There are no save buttons: a changed field saves itself, once the focus has moved on.
  const auto = (fn, ...fields) => fields.forEach(f => f.addEventListener('change', () => setTimeout(fn)));

  // The game's own list, in its order and its words. One line there can be two switches in the save.
  const playerPrivs = () => [[['build', 'mine'], UI.t('pages.can_build_and_mine')], [['doors'], UI.t('pages.can_use_doors_and_switches')], [['chests'], UI.t('pages.can_open_containers')], [['pvp'], UI.t('pages.can_attack_players')], [['animals'], UI.t('pages.can_attack_animals')]];
  const modPrivs = () => [[['moderator'], UI.t('pages.moderator')], [['canInvisible'], UI.t('pages.can_become_invisible')], [['canFly'], UI.t('pages.can_fly')], [['canNoHunger'], UI.t('pages.can_disable_exhaustion')], [['teleport'], UI.t('pages.can_teleport')]];
  function privileges(n, p, name) {
    const boxes = [];
    const box = ([keys, text]) => {
      const input = h('input', { type: 'checkbox', role: 'switch', checked: keys.every(k => p.priv[k]) });
      boxes.push([keys, input, input.checked]);
      return h('label', { className: 'check' }, input, text);
    };
    const save = () => {
      // Only what was clicked is written, so a line with two switches that differ is left as it was.
      const changes = Object.fromEntries(boxes.filter(([, b, was]) => b.checked !== was).flatMap(([keys, b]) => keys.map(k => [k, b.checked])));
      if (!Object.keys(changes).length) return;
      edit(UI.t(changes.moderator === true ? 'pages.made_moderator' : changes.moderator === false ? 'pages.mod_removed' : 'pages.privileges_changed', name), a => a.set(n, P.setPrivileges(a.get(n), changes)));
    };
    const part = (title, list) => [h('h2', {}, title), h('div', { className: 'privs' }, h('div', { className: 'group', role: 'group', 'aria-label': title }, list.map(box)))];
    const out = [...part(UI.t('pages.player_privileges'), playerPrivs()), ...part(UI.t('pages.moderator_privileges'), modPrivs())];
    auto(save, ...boxes.map(([, b]) => b));
    return out;
  }

  function playerList(all, current) {
    const last = P.latest(all, f => A().time(f)), copies = P.older(all, f => A().time(f)), older = copies.length;
    const clearCopies = older && S.showOld ? h('button', { type: 'button', className: 'danger', onclick: async () => {
      if (!await UI.confirm(UI.tn('pages.delete_copies_question', older), UI.t('pages.the_newest_copy_of_each_player'), UI.t('gui.delete_2'))) return;
      edit(UI.tn('pages.deleted_copies', older), a => copies.forEach(f => a.remove(f)));
    } }, UI.tn('pages.delete_copies', older)) : null;
    const files = S.showOld ? all : all.filter(f => last.has(f));
    const toggle = older ? h('label', { className: 'check' },
      h('input', { type: 'checkbox', role: 'switch', checked: !!S.showOld, onchange: e => { S.showOld = e.target.checked; UI.render(); } }),
      UI.tn('pages.show_copies', older)) : null;
    const rows = files.map(f => {
      const r = P.read(A().get(f)), has = h('small', { hidden: true });
      const b = h('button', { type: 'button', ...(f === current ? { 'aria-current': 'true' } : {}), onclick: () => { S.file = f; UI.render(); } },
        h('span', { className: 'who' }, S.showOld ? label(f) : who(f), has), f === files[0] && who(f) === host ? h('span', { className: 'mod host' }, UI.t('pages.host')) : null, r.priv.moderator ? h('span', { className: 'mod' }, UI.t('pages.mod')) : null, h('span', { title: UI.t('pages.items_in_inventory'), role: 'img', 'aria-label': UI.tn('gui.items', r.items.length) }, String(r.items.length)));
      const where = (list, place) => list.map(i => ({ place, text: (UI.plain(i.name) ? UI.plain(i.name) + ', ' : '') + UI.itemName(i.id, i.damage, i), id: UI.short(i.id) }));
      return { b, has, name: PSE.fold(S.showOld ? label(f) : who(f)), mod: r.priv.moderator, items: [...where(r.items, 'pages.has_item'), ...where(r.ender, 'pages.has_in_ender_chest')] };
    });
    const none = h('p', { hidden: true }, UI.t('pages.no_player_or_item_with_that'));
    const box = h('input', { type: 'search', value: S.query || '', placeholder: UI.t('pages.player_or_item_name'), 'aria-label': UI.t('pages.search_players_by_name_or_by') });
    const run = () => {
      const q = PSE.fold((S.query = box.value).trim());
      let shown = 0;
      for (const r of rows) {
        const byName = !q || r.name.includes(q) || (r.mod && (q === 'mod' || q === PSE.fold(UI.t('pages.mod')))), hit = byName ? null : r.items.find(i => PSE.fold(i.text).includes(q) || i.id.includes(q) || i.id.replace(/_/g, ' ').includes(q));
        r.b.hidden = !byName && !hit;
        r.has.hidden = !hit;
        r.has.textContent = hit ? UI.t(hit.place, hit.text) : '';
        shown += !r.b.hidden;
      }
      none.hidden = !!shown;
    };
    box.oninput = run; run();
    return [box, toggle, clearCopies, none, h('div', { className: 'list' }, rows.map(r => r.b))];
  }

  function players() {
    const files = playerFiles();
    if (!files.length) return h('div', {}, h('h1', {}, UI.t('nav.players')), h('p', {}, UI.t('pages.there_are_no_players_in_this')));
    const last = P.latest(files, f => A().time(f));
    if (!files.includes(S.file) || (!S.showOld && !last.has(S.file))) S.file = files.find(f => last.has(f));
    const n = S.file, b = A().get(n), p = P.read(b), name = who(n);
    const [min, max] = W.span(W.readLevel(A().get('level.dat')), p.dim);
    const [x, y, z] = [0, 1, 2].map(i => number(Math.round((p.pos[i] || 0) * 10) / 10, i === 1 ? { min: 0, max: 320 } : { min, max }));
    const hp = number(p.maxHealth / 2, { min: 1, max: 512 }), xp = number(p.xp, { min: 0, max: 21863, step: 1 });
    const fx = h('div', { className: 'lines' });
    const addFx = e => {
      const forever = e.ticks >= 2147483647;
      const row = h('div', { className: 'line' }, Object.assign(UI.select(UI.named(PSE.catalog.effects), e.id), { ariaLabel: UI.t('gui.effect') }),
        number(e.amp + 1, { min: 1, max: 255, 'aria-label': UI.t('gui.level'), title: UI.t('gui.level') }),
        number(forever ? '' : Math.round(e.ticks / 20), { min: 1, max: 100000000, placeholder: UI.t('pages.forever'), 'aria-label': UI.t('pages.seconds_empty_for_forever'), title: UI.t('pages.seconds_empty_for_forever') }));
      row.append(h('button', { type: 'button', 'aria-label': UI.t('villager.remove'), onclick: () => { row.remove(); saveFx(); } }, '✕'));
      fx.append(row);
    };
    p.effects.forEach(addFx);
    const saveFx = () => edit(UI.t('pages.effects_changed', name), a => a.set(n, P.setEffects(a.get(n), [...fx.children].map(r => ({ id: +r.children[0].value, amp: r.children[1].value - 1, ticks: r.children[2].value ? Math.min(2147483646, r.children[2].value * 20) : 2147483647 })))), 'fx:' + n);
    auto(saveFx, fx);
    auto(() => edit(UI.t('pages.moved_to', name, `${+x.value} ${+y.value} ${+z.value}`), a => a.set(n, P.setPos(a.get(n), [+x.value, +y.value, +z.value])), 'pos:' + n), x, y, z);
    auto(() => edit(UI.tn('pages.hearts_level', +hp.value, name, xp.value = Math.round(+xp.value)), a => a.set(n, P.setStats(a.get(n), { health: hp.value * 2, maxHealth: hp.value * 2, xp: +xp.value })), 'stats:' + n), hp, xp);
    const group = { save: (changes, label) => edit(`${name}: ${label}`, a => a.set(n, changes.reduce((b, [key, list]) => P.setItems(b, key, list), a.get(n)))) };
    const [inv, end] = [['Inventory', p.items], ['EnderItems', p.ender]].map(([key, list]) => UI.inventory(list, (next, label) => group.save([[key, next]], label), { ender: key === 'EnderItems', group, key }));
    const clearAll = async () => {
      if (!await UI.confirm(UI.t('pages.clear_all_players'), UI.tn('pages.clear_all_text', last.size), UI.t('pages.clear_everyone'))) return;
      edit(UI.tn('pages.cleared_all', last.size), a => files.forEach(f => a.remove(f)));
    };
    return h('div', {},
      h('h1', {}, UI.t('nav.players')),
      h('div', { className: 'split' },
        h('div', {},
          playerList(files, n),
          h('p', {}), h('button', { type: 'button', className: 'danger', onclick: clearAll }, UI.tn('pages.clear_all', last.size))),
        h('div', { className: 'card' },
          h('div', { className: 'row p-head' }, h('h1', {}, S.showOld ? label(n) : name)),
          // What they carry on the left, everything about them on the right; one column when narrow.
          h('div', { className: 'p-cols' }, h('div', {},
          h('h2', {}, UI.t('pages.inventory')), inv,
          h('h2', {}, UI.t('pages.ender_chest')), end), h('div', {},
          h('h2', {}, UI.t('pages.teleport')),
          h('div', { className: 'wm-xyz' }, UI.field('X', x), UI.field('Y', y), UI.field('Z', z)),
          h('h2', {}, UI.t('pages.hearts_and_levels')),
          h('div', { className: 'row' }, UI.field(UI.t('gui.hearts'), hp), UI.field(UI.t('pages.xp_level'), xp)),
          h('h2', {}, UI.t('pages.effects')),
          fx,
          h('p', {}),
          h('div', { className: 'row' },
            h('button', { type: 'button', onclick: () => { addFx({ id: 1, amp: 1, ticks: 2147483647 }); saveFx(); } }, UI.t('gui.add_effect'))),
          privileges(n, p, name),
          h('h2', {}, UI.t('pages.ender_chest_and_inventory')),
          h('button', { type: 'button', className: 'danger', onclick: async () => {
            if (await UI.confirm(UI.t('pages.clear', name), UI.t('pages.this_removes_them_from_the_save'), UI.t('pages.clear_player')))
              // Older copies go too, or the player would come back with one of them.
              edit(UI.t('pages.cleared', name), a => files.filter(f => who(f) === name).forEach(f => a.remove(f)));
          } }, UI.t('pages.clear_this_player')))))));
  }

  function loot() {
    const files = playerFiles(), people = new Set(files.map(who)).size;
    const R = PSE.gamerules;
    // The loot is what new players start with: the game's rules file follows it. A world with rules of its own is left alone.
    const syncNew = list => {
      const has = A().has(R.FILE), mine = has && R.ours(A().get(R.FILE));
      if (has && !mine) return list.length ? UI.toast(UI.t('pages.this_world_has_its_own_game'), 'bad') : null;
      const L = PSE.world.readLevel(A().get('level.dat'));
      let boxed = [], skipped = [], plain = [];
      if (list.length || mine) edit(UI.t(list.length ? 'pages.new_players_start_with_the_loot' : 'pages.new_players_start_with_nothing_again'), a => { ({ boxed, skipped, plain } = PSE.tickets.write(a, list, [L.SpawnX, L.SpawnY, L.SpawnZ], { on: byVillager(), world: S.blocks?.world, name: UI.t('nav.loot') })); });
      // Last, because an edit shows a message of its own.
      const say = ids => UI.list([...new Set(ids.map(id => UI.itemName(id)))]);
      const lost = [skipped.length && UI.t('pages.new_players_cannot_get', say(skipped)), plain.length && UI.t('pages.without_name_or_powers_for_new', say(plain))].filter(Boolean);
      if (lost.length) UI.toast(lost.join('. '), 'bad');
      else if (boxed.length) UI.toast(UI.t('pages.the_villager_at_spawn_has', say(boxed.map(i => i.id))), 'ok');
    };
    const byVillager = () => { try { return localStorage.getItem('loot-villager') !== 'off'; } catch { return true; } };
    const villager = h('input', { type: 'checkbox', role: 'switch', checked: byVillager(), onchange: () => {
      try { localStorage.setItem('loot-villager', villager.checked ? 'on' : 'off'); } catch { /* it holds until the page is closed */ }
      if (loot.length) { syncNew(loot); UI.loot().put(loot); UI.render(); } else UI.toast(UI.t(villager.checked ? 'pages.villager_on' : 'pages.villager_off'), 'ok');
    } });
    const loot = UI.loot().get();
    const grid = UI.inventory(loot, list => { syncNew(list); UI.loot().put(list); UI.render(); });
    const mode = UI.select([{ id: 'add', name: UI.t('pages.keep_their_items_replace_these_slots') }, { id: 'replace', name: UI.t('pages.empty_their_inventory') }], S.lootMode);
    mode.onchange = () => { S.lootMode = mode.value; };
    const giveAll = async () => {
      // With no loot, emptying is the whole job.
      const bare = !loot.length;
      if (!people) return UI.toast(UI.t('pages.there_are_no_players_in_this_2'), 'bad');
      if (mode.value === 'add' && bare) return UI.toast(UI.t('pages.put_at_least_one_item_in'), 'bad');
      if (mode.value === 'replace' && !await UI.confirm(UI.t('pages.empty_everyones_inventory'), UI.tn(bare ? 'pages.all_have_nothing' : 'pages.all_have_loot', people), bare ? UI.t('pages.empty_them') : UI.t('pages.give_to_everyone'))) return;
      edit(UI.tn(bare ? 'pages.emptied_inventories' : 'pages.items_given', people), a => files.forEach(f => {
        const b = a.get(f), mine = new Set(loot.map(i => i.slot));
        const keep = mode.value === 'add' ? P.read(b).items.filter(i => !mine.has(i.slot)) : [];
        a.set(f, P.setItems(b, 'Inventory', [...keep, ...structuredClone(loot)]));
      }));
    };
    return h('div', {},
      h('h1', {}, UI.t('nav.loot')),
      h('datalist', { id: 'items' }, PSE.catalog.items.map(v => h('option', { value: v }))),
      h('h2', {}, UI.t('pages.for_new_players')),
      h('div', { className: 'card' }, grid, h('label', { className: 'check' }, villager, UI.t('pages.villager_with_full_items'))),
      h('h2', {}, UI.t('pages.for_players_who_already_joined')),
      h('div', { className: 'row' }, UI.field(UI.t('pages.how'), mode), h('button', { type: 'button', onclick: giveAll }, UI.tn('pages.give_to_all', people))));
  }

  const mapName = n => UI.t('pages.map_n', parseInt(n.match(/\d+/)));
  const cardOf = n => document.querySelector(`.maps .card[data-map="${parseInt(n.match(/\d+/))}"]`);
  // Lines a picture up on a map before it is painted: the canvas shows the map's own colours while you move it.
  function pictureEditor(card, n, bmp, was) {
    const o = { fit: 'whole', zoom: 1, dx: 0, dy: 0, ...was?.o }, bgs = { none: null, black: '#000', white: '#fff' };
    let bg = was?.bg || 'none', px;
    const cv = h('canvas', { className: 'map map-edit', width: 128, height: 128, tabIndex: 0, role: 'img', 'aria-label': UI.t('pages.preview_of_the_map_drag_or') });
    cv.onkeydown = e => {
      const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (!d) return;
      e.preventDefault(); o.dx += d[0] * 2; o.dy += d[1] * 2; paint();
    };
    const t = h('canvas', { width: 128, height: 128 }), g = t.getContext('2d', { willReadFrequently: true });
    const paint = () => {
      g.clearRect(0, 0, 128, 128);
      if (bgs[bg]) { g.fillStyle = bgs[bg]; g.fillRect(0, 0, 128, 128); }
      g.imageSmoothingQuality = 'high';
      g.drawImage(bmp, ...PSE.pixelart.frame(bmp.width, bmp.height, o));
      px = g.getImageData(0, 0, 128, 128).data;
      cv.getContext('2d').putImageData(new ImageData(W.mapToRgba(W.setMapPixels(A().get(n), px)), 128, 128), 0, 0);
    };
    let drag = null;
    cv.onpointerdown = e => { cv.setPointerCapture(e.pointerId); drag = { x: e.clientX, y: e.clientY, dx: o.dx, dy: o.dy }; };
    cv.onpointerup = cv.onpointercancel = () => { drag = null; };
    cv.onpointermove = e => {
      if (!drag) return;
      const k = 128 / cv.getBoundingClientRect().width;
      o.dx = drag.dx + (e.clientX - drag.x) * k; o.dy = drag.dy + (e.clientY - drag.y) * k; paint();
    };
    const fits = [['whole', UI.t('pages.whole_picture')], ['fill', UI.t('pages.fill_the_map')]].map(([k, text]) =>
      h('button', { type: 'button', className: o.fit === k ? 'primary' : '', 'aria-pressed': String(o.fit === k), onclick: () => {
        Object.assign(o, { fit: k, zoom: 1, dx: 0, dy: 0 }); zoom.value = 1;
        fits.forEach(b => { const on = b.textContent === text; b.className = on ? 'primary' : ''; b.setAttribute('aria-pressed', String(on)); });
        paint();
      } }, text));
    const zoom = h('input', { type: 'range', min: .25, max: 6, step: .05, value: o.zoom });
    zoom.oninput = () => { const k = +zoom.value / o.zoom; o.zoom = +zoom.value; o.dx *= k; o.dy *= k; paint(); };
    const back = h('select', {}, Object.keys(bgs).map(k => h('option', { value: k }, UI.t('pages.around_' + k))));
    back.value = bg; back.onchange = () => { bg = back.value; paint(); };
    const title = mapName(n);
    card.classList.add('map-editing');
    card.replaceChildren(cv, h('h2', {}, title), h('p', { className: 'dim' }, UI.t('pages.drag_the_picture_to_move_it')),
      h('div', { className: 'row' }, fits), UI.field(UI.t('gui.zoom'), zoom), UI.field(UI.t('pages.color_around_it'), back),
      h('div', { className: 'row' },
        h('button', { type: 'button', className: 'primary', onclick: () => edit(UI.t('pages.new_picture_on', title), a => a.set(n, W.setMapPixels(a.get(n), px)), 'picture:' + n) }, UI.t('pages.put_it_on_the_map')),
        h('button', { type: 'button', onclick: () => UI.render() }, UI.t('gui.cancel'))));
    card.draft = () => () => pictureEditor(cardOf(n), n, bmp, { o, bg });
    paint();
    card.scrollIntoView({ block: 'nearest' });
  }

  // Pick who gets a map. One person can have two files in a save, so people are listed by name and every file of theirs gets it.
  function mapGiver(card, n, was) {
    const num = parseInt(n.match(/\d+/)), title = mapName(n), people = new Map();
    for (const f of playerFiles()) (people.get(who(f)) || people.set(who(f), []).get(who(f))).push(f);
    const rows = [...people].map(([name, files]) => {
      const has = files.every(f => P.hasMap(A().get(f), num)), box = h('input', { type: 'checkbox', checked: has, disabled: has });
      if (was?.names.includes(name)) box.checked = true;
      return { name, files, has, box, el: h('label', { className: 'check' }, box, h('span', {}, name, name === host ? h('span', { className: 'mod host' }, UI.t('pages.host')) : null, has ? h('small', {}, ' ' + UI.t('pages.has_it')) : null)) };
    });
    const picked = () => rows.filter(r => r.box.checked && !r.has);
    const go = h('button', { type: 'button', className: 'primary' });
    const count = () => { const k = picked().length; go.disabled = !k; go.textContent = k ? UI.tn('pages.give_to_n', k) : UI.t('pages.tick_who_gets_it'); };
    go.onclick = () => {
      const chosen = picked(), full = [];
      edit(UI.tn('pages.gave_map', chosen.length, title), a => chosen.forEach(r => {
        let room = true;
        for (const f of r.files) {
          if (P.hasMap(a.get(f), num)) continue;
          const out = P.giveMap(a.get(f), num);
          if (out) a.set(f, out); else room = false;
        }
        if (!room) full.push(r.name);
      }));
      if (full.length) UI.toast(UI.t('pages.no_free_slot', UI.list(full, 5)), 'bad');
    };
    const search = h('input', { type: 'search', placeholder: UI.t('pages.player_name'), 'aria-label': UI.t('pages.search_players_by_name') });
    search.oninput = () => { const q = PSE.fold(search.value.trim()); rows.forEach(r => { r.el.hidden = !!q && !PSE.fold(r.name).includes(q); }); };
    const all = on => () => { rows.forEach(r => { if (!r.has && !r.el.hidden) r.box.checked = on; }); count(); };
    const c = h('canvas', { className: 'map', width: 128, height: 128 });
    c.getContext('2d').putImageData(new ImageData(W.mapToRgba(A().get(n)), 128, 128), 0, 0);
    const list = h('div', { className: 'map-people' }, rows.map(r => r.el));
    list.onchange = count;
    if (was) { search.value = was.search; search.oninput(); }
    card.draft = () => { const now = { names: picked().map(r => r.name), search: search.value }; return () => mapGiver(cardOf(n), n, now); };
    card.classList.add('map-editing');
    card.replaceChildren(c, h('h2', {}, UI.t('pages.give_to', title)), search,
      h('div', { className: 'row' }, h('button', { type: 'button', onclick: all(true) }, UI.t('pages.tick_all')), h('button', { type: 'button', onclick: all(false) }, UI.t('pages.untick_all'))),
      list, h('p', { className: 'dim' }, UI.t('pages.it_goes_into_their_first_empty')),
      h('div', { className: 'row' }, go, h('button', { type: 'button', onclick: () => UI.render() }, UI.t('gui.cancel'))));
    count();
    card.scrollIntoView({ block: 'nearest' });
  }

  function newMap() {
    let id;
    try { S.session.edit(UI.t('gui.new_map'), a => { id = W.newMap(a); }); UI.render(); } catch (e) { return UI.toast(UI.said(e), 'bad'); }
    if (id === undefined) return;
    const card = document.querySelector(`.maps .card[data-map="${id}"]`);
    card?.scrollIntoView({ block: 'center' });
    card?.querySelector('.put').focus({ preventScroll: true });
    UI.toast(UI.t('pages.map_is_ready_put_a_picture', id), 'ok');
  }

  function maps() {
    const files = A().names().filter(n => /^data\/map_\d+\.dat$/.test(n)).sort((a, b) => parseInt(a.match(/\d+/)) - parseInt(b.match(/\d+/)));
    const cards = files.map(n => {
      const c = h('canvas', { className: 'map', width: 128, height: 128 });
      c.getContext('2d').putImageData(new ImageData(W.mapToRgba(A().get(n)), 128, 128), 0, 0);
      const input = h('input', { type: 'file', accept: 'image/*', hidden: true });
      input.onchange = async () => {
        const f = input.files[0]; if (!f) return;
        let bmp;
        try { bmp = await createImageBitmap(f); } catch { return UI.toast(UI.t('gui.that_file_is_not_a_picture'), 'bad'); }
        pictureEditor(input.closest('.card'), n, bmp);
      };
      const locked = W.mapLocked(A().get(n)), title = mapName(n);
      const num = parseInt(n.match(/\d+/)), owners = [...new Set(playerFiles().filter(f => P.hasMap(A().get(f), num)).map(who))];
      return h('div', { className: 'card', 'data-map': num }, c, h('h2', {}, title, locked ? h('span', { className: 'locked' }, UI.t('pages.locked')) : null), input,
        h('p', { className: 'dim map-owners' }, owners.length ? UI.t(owners.length === 1 ? 'pages.one_has_it' : 'pages.some_have_it', UI.list(owners, 3)) : UI.t('pages.nobody_has_it')),
        h('div', { className: 'row' },
          h('button', { type: 'button', className: 'primary', onclick: e => mapGiver(e.target.closest('.card'), n) }, UI.t('pages.give')),
          h('button', { type: 'button', className: 'put', onclick: () => input.click() }, UI.t('pages.add_picture')),
          h('button', { type: 'button', onclick: () => edit(UI.t(locked ? 'pages.unlocked_map' : 'pages.locked_map', title), a => a.set(n, W.setMapLock(a.get(n), !locked)), 'lock:' + n, W.sameMap) }, locked ? UI.t('pages.unlock') : UI.t('pages.lock')),
          h('button', { type: 'button', disabled: W.mapColors(A().get(n)).every(v => !v), onclick: () => edit(UI.t('pages.emptied', title), a => a.set(n, W.emptyMap(a.get(n))), 'empty:' + n) }, UI.t('pages.empty_map'))));
    });
    const open = files.filter(n => !W.mapLocked(A().get(n)));
    return h('div', {},
      h('h1', {}, UI.t('nav.maps')),
      h('div', { className: 'row maps-lock' }, h('button', { type: 'button', className: 'primary', onclick: newMap }, UI.t('gui.new_map')), h('button', { type: 'button', className: 'primary', disabled: !open.length, onclick: () => edit(UI.tn('pages.locked_maps', open.length), a => open.forEach(n => a.set(n, W.setMapLock(a.get(n), true)))) }, open.length ? UI.tn('pages.lock_all_maps', open.length) : UI.t('pages.all_maps_are_locked'))),
      h('div', { className: 'maps' }, cards));
  }

  function download(bytes, name) {
    const url = URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' }));
    h('a', { href: url, download: name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
  // Three changes are enough to recognise the work; the button shows the rest.
  function changeList(ch) {
    const items = ch.map((c, i) => h('li', { hidden: i >= 3 }, c.label));
    const more = ch.length > 3 && h('button', { type: 'button', 'aria-expanded': 'false', onclick: () => {
      const open = more.getAttribute('aria-expanded') !== 'true';
      items.forEach((li, i) => { li.hidden = !open && i >= 3; });
      more.setAttribute('aria-expanded', String(open)); more.textContent = open ? UI.t('pages.show_less') : UI.tn('pages.show_more', ch.length - 3);
    } }, UI.tn('pages.show_more', ch.length - 3));
    return h('div', {}, h('ol', { className: 'steps' }, items), more || null);
  }
  // The block files as they go out, packed once for each state of the world.
  let packed = null;
  function blockFiles(w) {
    const key = w.stamp();
    if (packed?.w !== w || packed.key !== key) { const p = packed = { w, key, files: w.export() }; p.files.catch(() => { if (packed === p) packed = null; }); }
    return packed.files;
  }
  // The name of the save, on the World and the Export page. Nothing when the zip has no name file. changed is called before the page is made again.
  function nameBox(changed = () => {}) {
    const sfo = S.sfo || [], main = sfo.find(f => f.slot === '0');
    let was = null;
    try { was = main && PSE.sfo.name(main.bytes); } catch { /* an unreadable name file just hides the box */ }
    if (was == null) return null;
    const box = h('input', { value: S.worldName ?? was, maxLength: 100 });
    box.onchange = () => {
      const to = box.value.trim();
      if (!to) return UI.toast(UI.t('pages.type_a_name_first'), 'bad');
      try { sfo.forEach(f => PSE.sfo.rename(f.bytes, to)); } catch (e) { return UI.toast(UI.said(e), 'bad'); }
      S.worldName = to === was ? null : to;
      UI.toast(S.worldName == null ? UI.t('pages.the_name_stays', was) : UI.t('pages.it_will_be_called_after_you', to), 'ok');
      changed();
      // A click on Download comes right after this: the page is made again once the mouse is up, so that the click still counts.
      const later = () => (document.querySelector('button:active') ? setTimeout(later, 50) : box.isConnected && UI.render());
      setTimeout(later);
    };
    return [h('h2', {}, UI.t('pages.world_name')),
      h('div', { className: 'row' }, UI.field(UI.t('pages.name_shown_on_your_ps4'), box),
        S.worldName != null ? h('button', { type: 'button', onclick: () => { S.worldName = null; UI.toast(UI.t('pages.the_name_stays', was), 'ok'); UI.render(); } }, UI.t('pages.keep', was)) : null)];
  }
  // The picture of the save in the game's load menu. Nothing when the zip has none.
  function pictureBox() {
    if (!S.thumb) return null;
    const cv = h('canvas', { width: 64, height: 64, className: 'save-pic', role: 'img', 'aria-label': UI.t('pages.save_picture') }), g = cv.getContext('2d', { willReadFrequently: true });
    createImageBitmap(new Blob([S.picture || S.thumb], { type: 'image/png' })).then(b => g.drawImage(b, 0, 0, 64, 64), () => {});
    const input = h('input', { type: 'file', accept: 'image/*', hidden: true });
    input.onchange = async () => {
      const f = input.files[0], session = S.session;
      if (!f) return;
      let bmp;
      try { bmp = await createImageBitmap(f); } catch { return UI.toast(UI.t('gui.that_file_is_not_a_picture'), 'bad'); }
      // Its middle, as a square. What is see-through becomes black.
      const side = Math.min(bmp.width, bmp.height);
      g.fillStyle = '#000'; g.fillRect(0, 0, 64, 64); g.imageSmoothingQuality = 'high';
      g.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, 64, 64);
      const made = await PSE.thumb.draw(g.getImageData(0, 0, 64, 64).data, S.thumb);
      // Another save may have been opened meanwhile.
      if (S.session !== session) return;
      S.picture = made; UI.toast(UI.t('pages.save_picture_changed'), 'ok'); UI.render();
    };
    return [h('h2', {}, UI.t('pages.save_picture')), cv, input,
      h('button', { type: 'button', onclick: () => input.click() }, UI.t('buildings.choose_a_picture')),
      S.picture ? h('button', { type: 'button', onclick: () => { S.picture = null; UI.toast(UI.t('pages.old_picture_kept'), 'ok'); UI.render(); } }, UI.t('pages.keep_old_picture')) : null];
  }
  function exportPage() {
    const s = S.session, ch = s.changes(), w = S.blocks?.world, half = !!ch.length || !!s.repairs().length;
    const sfo = S.sfo || [], main = sfo.find(f => f.slot === '0');
    let was = null;
    try { was = main && PSE.sfo.name(main.bytes); } catch { /* an unreadable name file just hides the box */ }
    let renamed = was != null && S.worldName != null;
    const blocks = !!w?.edits();
    const picture = half || blocks || renamed || S.picture ? PSE.save.picture(S.thumb, W.readLevel(s.archive.get('level.dat')), S.picture) : null;
    let zero = half || renamed || !!picture, one = blocks || (renamed && sfo.some(f => f.slot === '1'));
    const tooBig = (slot, used) => PSE.sfo.over(slot, used, sfo.find(f => f.slot === String(slot))?.bytes);
    const heavy = h('p', { className: 'note', role: 'status', hidden: true });
    // The whole .1 half as a new save, when its files no longer fit in the one from the game.
    const bigger = files => {
      if (!tooBig(1, w.size(files))) return null;
      const one = sfo.find(f => f.slot === '1')?.bytes, name = S.worldName ?? was ?? W.readLevel(s.archive.get('level.dat')).LevelName;
      return PSE.ps4save.bigger(S.half, one && renamed ? PSE.sfo.rename(one, S.worldName) : one, [...w.files(files), ...S.half?.odd || []], name);
    };
    const ways = h('ol', { className: 'steps' });
    let grown = null;
    if (blocks) blockFiles(w).then(files => {
      grown = bigger(files);
      heavy.textContent = grown ? UI.t('pages.new_bigger_save', grown.mb) : UI.said(tooBig(1, w.size(files)) || '');
      heavy.hidden = !heavy.textContent; fill();
    }, () => {}); // a download says what is wrong
    // Says it once more when the files are too big, and gives whether to go on.
    const goOn = async files => {
      const zero = files.filter(f => /\/(GAMEDATA|THUMB)$/.test(f.name)).reduce((n, f) => n + Math.ceil(f.bytes.length / 32768) * 32768, 0);
      const text = [tooBig(0, zero), blocks && !files.some(f => f.name.startsWith('new .1 save/')) && tooBig(1, w.size(await blockFiles(w)))].filter(Boolean).map(UI.said).join(' ');
      return !text || new Promise(done => UI.screen('error', UI.t('pages.this_may_not_fit_in_your'), { text, actions: [[UI.t('pages.go_on'), () => done(true)], [UI.t('pages.back_to_editing'), () => done(false)]] }));
    };
    // Every file the bot needs, named as the folder for its half of the save wants it.
    const collect = async () => {
      const files = [], add = (slot, name, bytes) => files.push({ name: `send with your .${slot} files/${name}`, bytes });
      if (half) add(0, 'GAMEDATA', await s.export());
      if (picture) add(0, 'THUMB', picture);
      const changed = blocks ? await blockFiles(w) : [], big = blocks && bigger(changed);
      if (big) files.push(...big.files); else for (const f of changed) add(1, f.name, f.bytes);
      if (renamed) for (const f of sfo) if (f.slot === '0' || (f.slot === '1' && !big)) add(f.slot, 'param.sfo', PSE.sfo.rename(f.bytes, S.worldName));
      return files;
    };
    const buttons = [];
    let locked = false;
    // One upload at a time: the next one waits until the folders of the last are deleted or their time is up.
    const follow = () => { up.disabled = locked || (!zero && !one) || UI.drive.up(); up.textContent = UI.t(!UI.drive.up() && UI.drive.again() ? 'drive.upload_again' : 'pages.upload_to_google_drive'); };
    const lock = on => { locked = on; buttons.forEach(b => { b.disabled = on || (!zero && !one); }); follow(); };
    const go = h('button', { type: 'button', className: 'primary', disabled: !zero && !one, onclick: async () => {
      lock(true);
      try {
        UI.screen('loading', UI.t('pages.saving_world'));
        await UI.screen.painted();
        const files = await collect();
        if (!files.length) { UI.screen.close(); UI.toast(UI.t('pages.there_is_nothing_to_download_yet'), 'bad'); }
        else if (await goOn(files)) {
          download(PSE.zip.make(files), 'My-edited-save.zip');
          UI.screen('success', UI.t('pages.your_save_is_ready'), { text: 'My-edited-save.zip', actions: [[UI.t('pages.put_it_on_my_ps4'), () => document.getElementById('toPS4')?.scrollIntoView({ block: 'center' })], [UI.t('pages.back_to_editing')], ['HTOS Discord', () => open('https://discord.com/invite/htos', '_blank', 'noopener,noreferrer')]] });
        }
      } catch (e) { UI.screen('error', UI.t('pages.the_download_could_not_be_made'), { text: UI.said(e), actions: [[UI.t('gui.ok')]] }); }
      lock(false);
    } }, UI.t('pages.download_my_edited_save_zip'));
    // The same files, put in the person's own Google Drive as folders the bot can open from a link.
    const up = h('button', { type: 'button', disabled: !zero && !one, onclick: async () => {
      lock(true);
      try {
        // Google's window only opens straight after the click, so signing in comes before the slow work.
        UI.screen('loading', UI.t('pages.signing_in_to_google'), { text: UI.t('pages.allow_it_in_the_google_window') });
        const token = await UI.drive.signIn();
        UI.screen('loading', UI.t('pages.saving_world'));
        await UI.screen.painted();
        const files = await collect();
        if (!files.length) { UI.screen.close(); return UI.toast(UI.t('pages.there_is_nothing_to_upload_yet'), 'bad'); }
        if (!await goOn(files)) return;
        const folder = f => f.name.slice(0, f.name.lastIndexOf('/')), titles = { 'send with your .0 files': 'Legacy Forge .0 files', 'send with your .1 files': 'Legacy Forge .1 files' };
        const groups = [...new Set(files.map(folder))].map(d => ({ name: titles[d] || 'Legacy Forge ' + d.replace('/', ' '), files: files.filter(f => folder(f) === d).map(f => ({ name: f.name.split('/').pop(), bytes: f.bytes })) }));
        const say = (n, total) => UI.screen('loading', UI.t('pages.uploading_to_google_drive'), { text: `${n} / ${total}` });
        say(0, files.length);
        UI.drive.add(await PSE.drive.send(token, groups, say));
        UI.screen.close();
        UI.render();
        UI.toast(UI.t('pages.uploaded_to_google_drive'), 'ok');
      } catch (e) { UI.screen('error', UI.t('pages.the_upload_did_not_work'), { text: UI.said(e), actions: [[UI.t('gui.ok')]] }); }
      lock(false);
    } }, UI.t('pages.upload_to_google_drive'));
    buttons.push(go, up); follow();
    const rename = nameBox(() => { renamed = S.worldName != null; zero = half || renamed || !!picture; one = blocks || (renamed && sfo.some(f => f.slot === '1')); lock(false); });
    // The name has to be exactly this one, or the PS4 takes the two halves for two saves.
    const copied = name => h('span', { className: 'copied' }, h('code', {}, name), h('button', { type: 'button', 'aria-label': `${UI.t('villager.copy')} ${name}`,
      onclick: () => navigator.clipboard.writeText(name).then(() => UI.toast(UI.t('pages.name_copied'), 'ok'), () => UI.toast(UI.t('pages.copy_it_by_hand'), 'bad')) }, UI.t('villager.copy')));
    const part = (steps, slot, what) => {
      if (slot === 1 && grown) {
        const [first, ...more] = grown.folders;
        steps.push(h('li', {}, UI.parts('pages.run_createsave', copied(grown.name), h('code', {}, String(grown.mb)))),
          h('li', {}, UI.t('pages.send_sce_sys')), h('li', {}, UI.t('pages.send_new_files', first)),
          ...more.map(d => h('li', {}, UI.t('pages.send_more_files', d))));
        return;
      }
      steps.push(h('li', {}, UI.t('pages.in_your_bot_thread_run_encrypt', slot, slot)));
      // The bot turns away files the save did not have when they are attached in Discord, but not from a Drive link.
      if (slot === 1 && w?.addsFiles()) steps.push(h('li', {}, UI.t('pages.when_it_asks_for_replacement_files')));
      else steps.push(h('li', {}, UI.t('pages.send_replacement_files', slot, UI.t(what.length > 2 ? 'pages.three_things' : what.length > 1 ? 'pages.two_things' : 'pages.one_thing', ...what))));
    };
    const fill = () => {
      const steps = [];
      if (zero || !one) part(steps, 0, [half || !zero ? 'GAMEDATA' : null, picture ? 'THUMB' : null, renamed ? 'param.sfo' : null].filter(Boolean));
      if (one) part(steps, 1, [blocks ? UI.t('pages.the_gamedata_files') : null, renamed ? 'param.sfo' : null].filter(Boolean));
      ways.replaceChildren(h('li', {}, UI.t('pages.unzip_my_edited_save_zip_on')), ...steps,
        h('li', {}, zero && one ? UI.t('pages.put_both_new_saves_the_bot') : UI.t('pages.put_the_new_save_the_bot')),
        h('li', {}, UI.t('pages.on_the_ps4_settings_application_saved')));
    };
    fill();
    const placed = S.blocks?.world.edits() || 0, all = ch.length + placed;
    return h('div', {},
      h('h1', {}, UI.t('gui.export')),
      h('h2', {}, all ? UI.t('pages.your_changes', all) : s.repairs().length ? UI.t('pages.host_right_name') : blocks || renamed ? UI.t('pages.no_player_or_map_changes') : UI.t('pages.no_changes_yet')),
      placed ? h('p', {}, UI.t('pages.block_changes', placed)) : '',
      ch.length ? changeList(ch) : placed || s.repairs().length ? '' : h('p', { className: 'dim' }, blocks ? UI.t('pages.you_changed_blocks_they_are_in') : renamed ? UI.t('pages.you_renamed_your_world_that_is') : UI.t('pages.edit_something_and_it_shows_up')),
      rename,
      h('p', {}),
      heavy,
      h('div', { className: 'row pair' }, go, up),
      h('p', { className: 'dim' }, UI.t('pages.anyone_with_the_google_drive_link')),
      UI.drive.box(follow),
      h('h2', { id: 'toPS4' }, UI.t('pages.then_put_it_on_your_ps4')),
      ways);
  }

  function world() {
    const L = W.readLevel(A().get('level.dat'));
    const set = (label, patch) => {
      const loot = UI.loot().get();
      edit(UI.t('pages.world', label), a => {
        a.set('level.dat', W.setLevel(a.get('level.dat'), patch));
        // The spawn loot says where new players start, so it moves along.
        const to = W.readLevel(a.get('level.dat'));
        if (['SpawnX', 'SpawnY', 'SpawnZ'].some(k => k in patch)) PSE.tickets.move(a, [to.SpawnX, to.SpawnY, to.SpawnZ], S.blocks?.world);
      });
      UI.loot().put(loot);
    };
    // The load menu starts from the save's picture, not from level.dat, so these two go to both. The LF tag marks the picture for rewriting at export.
    const menu = S.thumb && PSE.thumb.read(S.thumb);
    const pick = (key, label, names) => {
      const el = UI.select(names.map((name, id) => ({ id, name })), L['LF' + key] ?? menu?.[key] ?? L[key]);
      auto(() => set(label, { [key]: Number(el.value), ['LF' + key]: Number(el.value) }), el);
      return UI.field(label, el);
    };
    const skies = [['clear', UI.t('pages.sky_clear'), 0, 0], ['rain', UI.t('pages.rain'), 1, 0], ['thunder', UI.t('pages.thunder'), 1, 1]];
    const sky = L.raining ? (L.thundering ? 'thunder' : 'rain') : 'clear';
    const weather = UI.select(skies.map(([id, name]) => ({ id, name })), sky);
    auto(() => {
      const [, name, raining, thundering] = skies.find(([id]) => id === weather.value);
      // Without the timers the game could change the weather again the moment the world loads.
      set(UI.t('pages.weather', name), { raining, thundering, rainTime: 12000, thunderTime: 12000, clearWeatherTime: raining ? 0 : 12000 });
    }, weather);
    const times = [['1000', UI.t('pages.day')], ['6000', UI.t('pages.noon')], ['13000', UI.t('pages.night')], ['18000', UI.t('pages.midnight')]];
    const now = String(BigInt(L.DayTime || 0) % 24000n);
    const time = UI.select([...(times.some(([v]) => v === now) ? [] : [{ id: now, name: UI.t('pages.as_saved') }]), ...times.map(([id, name]) => ({ id, name }))], now);
    auto(() => set(UI.t('gui.time'), { DayTime: W.atTimeOfDay(L.DayTime, time.value) }), time);
    const [first, last] = W.span(L, 0);
    const spawn = [['SpawnX', 'X', first, last], ['SpawnY', 'Y', 0, 255], ['SpawnZ', 'Z', first, last]].map(([key, label, min, max]) => {
      const el = number(L[key], { min, max, step: 1 });
      auto(() => el.value !== '' && set(UI.t('pages.spawn', label), { [key]: Math.round(Number(el.value)) }), el);
      return UI.field(label, el);
    });
    const card = (title, ...body) => h('div', { className: 'card' }, h('h2', {}, title), ...body);
    // Older saves carry no size, and there is nothing to offer them.
    const bigger = W.sizes.filter(s => s.chunks >= L.XZSize), wide = s => `${UI.nm(s.name)} (${s.chunks * 16} × ${s.chunks * 16})`;
    const size = L.XZSize && UI.select(bigger.map(s => ({ id: s.chunks, name: wide(s) })), L.XZSize);
    if (size) auto(async () => {
      const to = W.sizes.find(s => s.chunks === Number(size.value));
      if (!to || to.chunks <= L.XZSize) return;
      if (!await UI.confirm(UI.t('pages.make_this_world', UI.nm(to.name)), UI.t('pages.the_game_cannot_make_it_smaller'), UI.t('pages.make_it_bigger'))) return UI.render();
      edit(UI.t('pages.world_size_set', UI.nm(to.name)), a => a.set('level.dat', W.grow(a.get('level.dat'), to.id)));
    }, size);
    const name = nameBox(), pictured = pictureBox();
    return h('div', {},
      h('h1', {}, UI.t('nav.world')),
      h('div', { className: 'world-cards' },
        name && h('div', { className: 'card save-name' }, name), pictured && h('div', { className: 'card' }, pictured),
        card(UI.t('pages.game'), pick('GameType', UI.t('pages.game_mode'), [UI.t('pages.survival'), UI.t('pages.creative'), UI.t('pages.adventure')]), pick('Difficulty', UI.t('pages.difficulty'), [UI.t('pages.peaceful'), UI.t('pages.easy'), UI.t('pages.difficulty_normal'), UI.t('pages.hard')])),
        card(UI.t('gui.weather_and_time'), UI.field(UI.t('pages.weather_2'), weather), UI.field(UI.t('gui.time'), time)),
        card(UI.t('gui.spawn_point'), h('div', { className: 'row' }, spawn)),
        size && card(UI.t('pages.world_size'), Object.assign(size, { ariaLabel: UI.t('pages.world_size') }))));
  }

  // The name of a page is the key of its text.
  UI.pages = { players: ['nav.players', players], loot: ['nav.loot', loot], maps: ['nav.maps', maps], world: ['nav.world', world], export: [null, exportPage] };
  UI.download = download;
  UI.kit2 = { edit, label, playerFiles };
})();
