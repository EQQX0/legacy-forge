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
    try { S.session.edit(label, fn, key, same); UI.toast(label, 'ok'); } catch (e) { UI.toast('That did not work: ' + e.message, 'bad'); }
    UI.render();
  };
  // The loot in the grid belongs to the open save.
  const grids = new WeakMap();
  UI.loot = () => { if (!grids.has(S.session)) grids.set(S.session, PSE.gamerules.grid(A())); return grids.get(S.session); };
  const number = (value, attrs = {}) => h('input', { type: 'number', value, step: 'any', ...attrs });
  // There are no save buttons: a changed field saves itself, once the focus has moved on.
  const auto = (fn, ...fields) => fields.forEach(f => f.addEventListener('change', () => setTimeout(fn)));

  // The game's own list, in its order and its words. One line there can be two switches in the save.
  const playerPrivs = [[['build', 'mine'], 'Can Build and Mine'], [['doors'], 'Can Use Doors and Switches'], [['chests'], 'Can Open Containers'], [['pvp'], 'Can Attack Players'], [['animals'], 'Can Attack Animals']];
  const modPrivs = [[['moderator'], 'Moderator'], [['canInvisible'], 'Can Become Invisible'], [['canFly'], 'Can Fly'], [['canNoHunger'], 'Can Disable Exhaustion'], [['teleport'], 'Can Teleport']];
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
      edit(`${name}: ${changes.moderator === true ? 'made moderator' : changes.moderator === false ? 'mod removed' : 'privileges changed'}`, a => a.set(n, P.setPrivileges(a.get(n), changes)));
    };
    const part = (title, list) => [h('h2', {}, title), h('div', { className: 'privs' }, h('div', { className: 'group', role: 'group', 'aria-label': title }, list.map(box)))];
    const out = [...part('Player privileges', playerPrivs), ...part('Moderator privileges', modPrivs)];
    auto(save, ...boxes.map(([, b]) => b));
    return out;
  }

  function playerList(all, current) {
    const last = P.latest(all, f => A().time(f)), copies = P.older(all, f => A().time(f)), older = copies.length;
    const count = `${older} older ${older === 1 ? 'copy' : 'copies'}`;
    const clearCopies = older && S.showOld ? h('button', { type: 'button', className: 'danger', onclick: async () => {
      if (!await UI.confirm(`Delete ${count}?`, 'The newest copy of each player stays. Someone who joins again from the account or console of a deleted copy starts as new. You can undo it.', 'Delete')) return;
      edit(`Deleted ${count}`, a => copies.forEach(f => a.remove(f)));
    } }, `Delete ${count}`) : null;
    const files = S.showOld ? all : all.filter(f => last.has(f));
    const toggle = older ? h('label', { className: 'check' },
      h('input', { type: 'checkbox', role: 'switch', checked: !!S.showOld, onchange: e => { S.showOld = e.target.checked; UI.render(); } }),
      `Show ${count}`) : null;
    const rows = files.map(f => {
      const r = P.read(A().get(f)), has = h('small', { hidden: true });
      const b = h('button', { type: 'button', ...(f === current ? { 'aria-current': 'true' } : {}), onclick: () => { S.file = f; UI.render(); } },
        h('span', { className: 'who' }, S.showOld ? label(f) : who(f), has), f === files[0] && who(f) === host ? h('span', { className: 'mod host' }, 'HOST') : null, r.priv.moderator ? h('span', { className: 'mod' }, 'MOD') : null, h('span', { title: 'Items in inventory', role: 'img', 'aria-label': r.items.length + ' items' }, String(r.items.length)));
      const where = (list, place) => list.map(i => ({ place, text: (UI.plain(i.name) ? UI.plain(i.name) + ', ' : '') + UI.itemName(i.id, i.damage, i), id: UI.short(i.id) }));
      return { b, has, name: (S.showOld ? label(f) : who(f)).toLowerCase(), mod: r.priv.moderator, items: [...where(r.items, 'has'), ...where(r.ender, 'ender chest')] };
    });
    const none = h('p', { hidden: true }, 'No player or item with that name.');
    const box = h('input', { type: 'search', value: S.query || '', placeholder: 'Player or item name', 'aria-label': 'Search players by name or by an item they have' });
    const run = () => {
      const q = (S.query = box.value).trim().toLowerCase();
      let shown = 0;
      for (const r of rows) {
        const byName = !q || r.name.includes(q) || (q === 'mod' && r.mod), hit = byName ? null : r.items.find(i => i.text.toLowerCase().includes(q) || i.id.includes(q));
        r.b.hidden = !byName && !hit;
        r.has.hidden = !hit;
        r.has.textContent = hit ? `${hit.place}: ${hit.text}` : '';
        shown += !r.b.hidden;
      }
      none.hidden = !!shown;
    };
    box.oninput = run; run();
    return [box, toggle, clearCopies, none, h('div', { className: 'list' }, rows.map(r => r.b))];
  }

  function players() {
    const files = playerFiles();
    if (!files.length) return h('div', {}, h('h1', {}, 'Players'), h('p', {}, 'There are no players in this save. Everyone joins as new. Press Undo to bring them back.'));
    const last = P.latest(files, f => A().time(f));
    if (!files.includes(S.file) || (!S.showOld && !last.has(S.file))) S.file = files.find(f => last.has(f));
    const n = S.file, b = A().get(n), p = P.read(b), name = who(n);
    const [min, max] = W.span(W.readLevel(A().get('level.dat')), p.dim);
    const [x, y, z] = [0, 1, 2].map(i => number(Math.round((p.pos[i] || 0) * 10) / 10, i === 1 ? { min: 0, max: 320 } : { min, max }));
    const hp = number(p.maxHealth / 2, { min: 1, max: 512 }), xp = number(p.xp, { min: 0, max: 21863, step: 1 });
    const fx = h('div', { className: 'lines' });
    const addFx = e => {
      const forever = e.ticks >= 2147483647;
      const row = h('div', { className: 'line' }, Object.assign(UI.select(PSE.catalog.effects, e.id), { ariaLabel: 'Effect' }),
        number(e.amp + 1, { min: 1, max: 255, 'aria-label': 'Level', title: 'Level' }),
        number(forever ? '' : Math.round(e.ticks / 20), { min: 1, max: 100000000, placeholder: 'forever', 'aria-label': 'Seconds, empty for forever', title: 'Seconds, empty for forever' }));
      row.append(h('button', { type: 'button', 'aria-label': 'Remove', onclick: () => { row.remove(); saveFx(); } }, '✕'));
      fx.append(row);
    };
    p.effects.forEach(addFx);
    const saveFx = () => edit(`${name}: effects changed`, a => a.set(n, P.setEffects(a.get(n), [...fx.children].map(r => ({ id: +r.children[0].value, amp: r.children[1].value - 1, ticks: r.children[2].value ? Math.min(2147483646, r.children[2].value * 20) : 2147483647 })))), 'fx:' + n);
    auto(saveFx, fx);
    auto(() => edit(`${name}: moved to ${+x.value} ${+y.value} ${+z.value}`, a => a.set(n, P.setPos(a.get(n), [+x.value, +y.value, +z.value])), 'pos:' + n), x, y, z);
    auto(() => edit(`${name}: ${+hp.value} ${+hp.value === 1 ? 'heart' : 'hearts'}, level ${xp.value = Math.round(+xp.value)}`, a => a.set(n, P.setStats(a.get(n), { health: hp.value * 2, maxHealth: hp.value * 2, xp: +xp.value })), 'stats:' + n), hp, xp);
    const items = key => next => edit(`${name}: ${next.label}`, a => a.set(n, P.setItems(a.get(n), key, next.items)));
    const inv = UI.inventory(p.items, (list, label) => items('Inventory')({ items: list, label }));
    const end = UI.inventory(p.ender, (list, label) => items('EnderItems')({ items: list, label }), { ender: true });
    const clearAll = async () => {
      if (!await UI.confirm('Clear all players?', `This removes all ${last.size} players from the save, you included. Each joins as a new player: empty inventory and ender chest, at spawn. You can undo it.`, 'Clear everyone')) return;
      edit(`Cleared all ${last.size} players`, a => files.forEach(f => a.remove(f)));
    };
    return h('div', {},
      h('h1', {}, 'Players'),
      h('div', { className: 'split' },
        h('div', {},
          playerList(files, n),
          h('p', {}), h('button', { type: 'button', className: 'danger', onclick: clearAll }, `Clear all ${last.size} players`)),
        h('div', { className: 'card' },
          h('div', { className: 'row p-head' }, h('h1', {}, S.showOld ? label(n) : name)),
          // What they carry on the left, everything about them on the right; one column when narrow.
          h('div', { className: 'p-cols' }, h('div', {},
          h('h2', {}, 'Inventory'), inv,
          h('h2', {}, 'Ender chest'), end), h('div', {},
          h('h2', {}, 'Teleport'),
          h('div', { className: 'wm-xyz' }, UI.field('X', x), UI.field('Y', y), UI.field('Z', z)),
          h('h2', {}, 'Hearts and levels'),
          h('div', { className: 'row' }, UI.field('Hearts', hp), UI.field('XP level', xp)),
          h('h2', {}, 'Effects'),
          fx,
          h('p', {}),
          h('div', { className: 'row' },
            h('button', { type: 'button', onclick: () => { addFx({ id: 1, amp: 1, ticks: 2147483647 }); saveFx(); } }, 'Add effect')),
          privileges(n, p, name),
          h('h2', {}, 'Ender chest and inventory'),
          h('button', { type: 'button', className: 'danger', onclick: async () => {
            if (await UI.confirm(`Clear ${name}?`, 'This removes them from the save. They join as a new player: empty inventory and ender chest, at spawn. You can undo it.', 'Clear player'))
              // Older copies go too, or the player would come back with one of them.
              edit(`Cleared ${name}`, a => files.filter(f => who(f) === name).forEach(f => a.remove(f)));
          } }, 'Clear this player'))))));
  }

  function loot() {
    const files = playerFiles(), people = new Set(files.map(who)).size;
    const R = PSE.gamerules;
    // The loot is what new players start with: the game's rules file follows it. A world with rules of its own is left alone.
    const syncNew = list => {
      const has = A().has(R.FILE), mine = has && R.ours(A().get(R.FILE));
      if (has && !mine) return list.length ? UI.toast('This world has its own game rules, so new players get nothing extra', 'bad') : null;
      const L = PSE.world.readLevel(A().get('level.dat')), { bytes, skipped, plain } = R.write(list, [L.SpawnX, L.SpawnY, L.SpawnZ]);
      if (skipped.length === list.length) { if (mine) edit('New players start with nothing again', a => a.remove(R.FILE)); }
      else edit('New players start with the loot', a => mine ? a.set(R.FILE, bytes) : a.add(R.FILE, bytes, 'level.dat'));
      // Last, because an edit shows a message of its own.
      const say = ids => [...new Set(ids.map(UI.short))].join(', ');
      const lost = [skipped.length && `New players cannot get: ${say(skipped)}`, plain.length && `Without name or powers for new players: ${say(plain)}`].filter(Boolean);
      if (lost.length) UI.toast(lost.join('. '), 'bad');
    };
    const loot = UI.loot().get();
    const grid = UI.inventory(loot, list => { syncNew(list); UI.loot().put(list); UI.render(); });
    const mode = UI.select([{ id: 'add', name: 'Keep their items, replace these slots only' }, { id: 'replace', name: 'Empty their inventory' }], S.lootMode);
    mode.onchange = () => { S.lootMode = mode.value; };
    const giveAll = async () => {
      // With no loot, emptying is the whole job.
      const bare = !loot.length;
      if (!people) return UI.toast('There are no players in this save', 'bad');
      if (mode.value === 'add' && bare) return UI.toast('Put at least one item in the loot first', 'bad');
      if (mode.value === 'replace' && !await UI.confirm('Empty everyone\'s inventory?', `All ${people} players will have ${bare ? 'nothing' : 'only this loot'}. You can undo it.`, bare ? 'Empty them' : 'Give to everyone')) return;
      edit(bare ? `Emptied the inventory of ${people} players` : `Items given to ${people} players`, a => files.forEach(f => {
        const b = a.get(f), mine = new Set(loot.map(i => i.slot));
        const keep = mode.value === 'add' ? P.read(b).items.filter(i => !mine.has(i.slot)) : [];
        a.set(f, P.setItems(b, 'Inventory', [...keep, ...structuredClone(loot)]));
      }));
    };
    return h('div', {},
      h('h1', {}, 'Spawn loot'),
      h('datalist', { id: 'items' }, PSE.catalog.items.map(v => h('option', { value: v }))),
      h('h2', {}, 'For new players'),
      h('div', { className: 'card' }, grid),
      h('h2', {}, 'For players who already joined'),
      h('div', { className: 'row' }, UI.field('How', mode), h('button', { type: 'button', onclick: giveAll }, `Give to all ${people}`)));
  }

  // Lines a picture up on a map before it is painted: the canvas shows the map's own colours while you move it.
  function pictureEditor(card, n, bmp) {
    const o = { fit: 'whole', zoom: 1, dx: 0, dy: 0 }, bgs = { None: null, Black: '#000', White: '#fff' };
    let bg = 'None', px;
    const cv = h('canvas', { className: 'map map-edit', width: 128, height: 128, tabIndex: 0, role: 'img', 'aria-label': 'Preview of the map. Drag or use the arrow keys to move the picture.' });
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
    const fits = [['whole', 'Whole picture'], ['fill', 'Fill the map']].map(([k, text]) =>
      h('button', { type: 'button', className: o.fit === k ? 'primary' : '', 'aria-pressed': String(o.fit === k), onclick: () => {
        Object.assign(o, { fit: k, zoom: 1, dx: 0, dy: 0 }); zoom.value = 1;
        fits.forEach(b => { const on = b.textContent === text; b.className = on ? 'primary' : ''; b.setAttribute('aria-pressed', String(on)); });
        paint();
      } }, text));
    const zoom = h('input', { type: 'range', min: .25, max: 6, step: .05, value: 1 });
    zoom.oninput = () => { const k = +zoom.value / o.zoom; o.zoom = +zoom.value; o.dx *= k; o.dy *= k; paint(); };
    const back = h('select', {}, Object.keys(bgs).map(k => h('option', {}, k)));
    back.onchange = () => { bg = back.value; paint(); };
    const title = n.slice(5, -4).replace('_', ' ');
    card.classList.add('map-editing');
    card.replaceChildren(cv, h('h2', {}, title), h('p', { className: 'dim' }, 'Drag the picture to move it.'),
      h('div', { className: 'row' }, fits), UI.field('Zoom', zoom), UI.field('Color around it', back),
      h('div', { className: 'row' },
        h('button', { type: 'button', className: 'primary', onclick: () => edit(`New picture on ${title}`, a => a.set(n, W.setMapPixels(a.get(n), px)), 'picture:' + n) }, 'Put it on the map'),
        h('button', { type: 'button', onclick: () => UI.render() }, 'Cancel')));
    paint();
    card.scrollIntoView({ block: 'nearest' });
  }

  // Pick who gets a map. One person can have two files in a save, so people are listed by name and every file of theirs gets it.
  function mapGiver(card, n) {
    const num = parseInt(n.match(/\d+/)), title = `map ${num}`, people = new Map();
    for (const f of playerFiles()) (people.get(who(f)) || people.set(who(f), []).get(who(f))).push(f);
    const rows = [...people].map(([name, files]) => {
      const has = files.every(f => P.hasMap(A().get(f), num)), box = h('input', { type: 'checkbox', checked: has, disabled: has });
      return { name, files, has, box, el: h('label', { className: 'check' }, box, h('span', {}, name, name === host ? h('span', { className: 'mod host' }, 'HOST') : null, has ? h('small', {}, ' has it') : null)) };
    });
    const picked = () => rows.filter(r => r.box.checked && !r.has);
    const go = h('button', { type: 'button', className: 'primary' });
    const count = () => { const k = picked().length; go.disabled = !k; go.textContent = k ? `Give to ${k} ${k === 1 ? 'player' : 'players'}` : 'Tick who gets it'; };
    go.onclick = () => {
      const chosen = picked(), full = [];
      edit(`Gave ${title} to ${chosen.length} ${chosen.length === 1 ? 'player' : 'players'}`, a => chosen.forEach(r => {
        let room = true;
        for (const f of r.files) {
          if (P.hasMap(a.get(f), num)) continue;
          const out = P.giveMap(a.get(f), num);
          if (out) a.set(f, out); else room = false;
        }
        if (!room) full.push(r.name);
      }));
      if (full.length) UI.toast(`No free slot: ${full.slice(0, 5).join(', ')}${full.length > 5 ? ` and ${full.length - 5} more` : ''}`, 'bad');
    };
    const search = h('input', { type: 'search', placeholder: 'Player name', 'aria-label': 'Search players by name' });
    search.oninput = () => { const q = search.value.trim().toLowerCase(); rows.forEach(r => { r.el.hidden = !!q && !r.name.toLowerCase().includes(q); }); };
    const all = on => () => { rows.forEach(r => { if (!r.has && !r.el.hidden) r.box.checked = on; }); count(); };
    const c = h('canvas', { className: 'map', width: 128, height: 128 });
    c.getContext('2d').putImageData(new ImageData(W.mapToRgba(A().get(n)), 128, 128), 0, 0);
    const list = h('div', { className: 'map-people' }, rows.map(r => r.el));
    list.onchange = count;
    card.classList.add('map-editing');
    card.replaceChildren(c, h('h2', {}, `Give ${title} to`), search,
      h('div', { className: 'row' }, h('button', { type: 'button', onclick: all(true) }, 'Tick all'), h('button', { type: 'button', onclick: all(false) }, 'Untick all')),
      list, h('p', { className: 'dim' }, 'It goes into their first empty slot.'),
      h('div', { className: 'row' }, go, h('button', { type: 'button', onclick: () => UI.render() }, 'Cancel')));
    count();
    card.scrollIntoView({ block: 'nearest' });
  }

  function newMap() {
    let id;
    try { S.session.edit('New map', a => { id = W.newMap(a); }); UI.render(); } catch (e) { return UI.toast(e.message, 'bad'); }
    if (id === undefined) return;
    const card = document.querySelector(`.maps .card[data-map="${id}"]`);
    card?.scrollIntoView({ block: 'center' });
    card?.querySelector('.put').focus({ preventScroll: true });
    UI.toast(`Map ${id} is ready. Put a picture on it, then give it to players.`, 'ok');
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
        try { bmp = await createImageBitmap(f); } catch { return UI.toast('That file is not a picture I can read. Try a PNG or JPG.', 'bad'); }
        pictureEditor(input.closest('.card'), n, bmp);
      };
      const locked = W.mapLocked(A().get(n)), title = n.slice(5, -4).replace('_', ' ');
      const num = parseInt(n.match(/\d+/)), owners = [...new Set(playerFiles().filter(f => P.hasMap(A().get(f), num)).map(who))];
      return h('div', { className: 'card', 'data-map': num }, c, h('h2', {}, title, locked ? h('span', { className: 'locked' }, 'Locked') : null), input,
        h('p', { className: 'dim map-owners' }, owners.length ? `${owners.slice(0, 3).join(', ')}${owners.length > 3 ? ` and ${owners.length - 3} more` : ''} ${owners.length === 1 ? 'has' : 'have'} it` : 'Nobody has it'),
        h('div', { className: 'row' },
          h('button', { type: 'button', className: 'primary', onclick: e => mapGiver(e.target.closest('.card'), n) }, 'Give'),
          h('button', { type: 'button', className: 'put', onclick: () => input.click() }, 'Add picture'),
          h('button', { type: 'button', onclick: () => edit(`${locked ? 'Unlocked' : 'Locked'} ${title}`, a => a.set(n, W.setMapLock(a.get(n), !locked)), 'lock:' + n, W.sameMap) }, locked ? 'Unlock' : 'Lock'),
          h('button', { type: 'button', disabled: W.mapColors(A().get(n)).every(v => !v), onclick: () => edit(`Emptied ${title}`, a => a.set(n, W.emptyMap(a.get(n))), 'empty:' + n) }, 'Empty')));
    });
    const open = files.filter(n => !W.mapLocked(A().get(n)));
    return h('div', {},
      h('h1', {}, 'Map pictures'),
      h('div', { className: 'row maps-lock' }, h('button', { type: 'button', className: 'primary', onclick: newMap }, 'New map'), h('button', { type: 'button', className: 'primary', disabled: !open.length, onclick: () => edit(`Locked ${open.length} maps`, a => open.forEach(n => a.set(n, W.setMapLock(a.get(n), true)))) }, open.length ? `Lock all ${open.length} unlocked maps` : 'All maps are locked')),
      h('div', { className: 'maps' }, cards));
  }

  // The folder links from the last upload to Google Drive.
  const drive = { links: null };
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
      more.setAttribute('aria-expanded', String(open)); more.textContent = open ? 'Show less' : `Show ${ch.length - 3} more`;
    } }, `Show ${ch.length - 3} more`);
    return h('div', {}, h('ol', { className: 'steps' }, items), more || null);
  }
  // The block files as they go out, packed once for each state of the world.
  let packed = null;
  function blockFiles(w) {
    const key = w.stamp();
    if (packed?.w !== w || packed.key !== key) { const p = packed = { w, key, files: w.export() }; p.files.catch(() => { if (packed === p) packed = null; }); }
    return packed.files;
  }
  function exportPage() {
    const s = S.session, ch = s.changes(), w = S.blocks?.world, half = !!ch.length || !!s.repairs().length;
    const sfo = S.sfo || [], main = sfo.find(f => f.slot === '0');
    let was = null;
    try { was = main && PSE.sfo.name(main.bytes); } catch { /* an unreadable name file just hides the box */ }
    let renamed = was != null && S.worldName != null;
    const blocks = !!w?.edits();
    const picture = half || blocks || renamed ? PSE.save.picture(S.thumb, W.readLevel(s.archive.get('level.dat'))) : null;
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
      heavy.textContent = grown ? `Your .1 files no longer fit in your save, so the download has a new .1 save of ${grown.mb} MB.` : tooBig(1, w.size(files)) || '';
      heavy.hidden = !heavy.textContent; fill();
    }, () => {}); // a download says what is wrong
    // Says it once more when the files are too big, and gives whether to go on.
    const goOn = async files => {
      const zero = files.filter(f => /\/(GAMEDATA|THUMB)$/.test(f.name)).reduce((n, f) => n + Math.ceil(f.bytes.length / 32768) * 32768, 0);
      const text = [tooBig(0, zero), blocks && !files.some(f => f.name.startsWith('new .1 save/')) && tooBig(1, w.size(await blockFiles(w)))].filter(Boolean).join(' ');
      return !text || new Promise(done => UI.screen('error', 'This may not fit in your save', { text, actions: [['Go on', () => done(true)], ['Back to editing', () => done(false)]] }));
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
    const lock = on => buttons.forEach(b => { b.disabled = on || (!zero && !one); });
    const go = h('button', { type: 'button', className: 'primary', disabled: !zero && !one, onclick: async () => {
      lock(true);
      try {
        UI.screen('loading', 'Saving world');
        await UI.screen.painted();
        const files = await collect();
        if (!files.length) { UI.screen.close(); UI.toast('There is nothing to download yet', 'bad'); }
        else if (await goOn(files)) {
          download(PSE.zip.make(files), 'My-edited-save.zip');
          UI.screen('success', 'Your save is ready', { text: 'My-edited-save.zip', actions: [['Put it on my PS4', () => document.getElementById('toPS4')?.scrollIntoView({ block: 'center' })], ['Back to editing'], ['HTOS Discord', () => open('https://discord.com/invite/htos', '_blank', 'noopener,noreferrer')]] });
        }
      } catch (e) { UI.screen('error', 'The download could not be made', { text: e.message, actions: [['OK']] }); }
      lock(false);
    } }, 'Download my edited save (.zip)');
    // The same files, put in the person's own Google Drive as folders the bot can open from a link.
    const up = h('button', { type: 'button', disabled: !zero && !one, onclick: async () => {
      lock(true);
      try {
        // Google's window only opens straight after the click, so signing in comes before the slow work.
        UI.screen('loading', 'Signing in to Google', { text: 'Allow it in the Google window.' });
        const token = await PSE.drive.signIn();
        UI.screen('loading', 'Saving world');
        await UI.screen.painted();
        const files = await collect();
        if (!files.length) { UI.screen.close(); return UI.toast('There is nothing to upload yet', 'bad'); }
        if (!await goOn(files)) return;
        const folder = f => f.name.slice(0, f.name.lastIndexOf('/')), titles = { 'send with your .0 files': 'Legacy Forge .0 files', 'send with your .1 files': 'Legacy Forge .1 files' };
        const groups = [...new Set(files.map(folder))].map(d => ({ name: titles[d] || 'Legacy Forge ' + d.replace('/', ' '), files: files.filter(f => folder(f) === d).map(f => ({ name: f.name.split('/').pop(), bytes: f.bytes })) }));
        const say = (n, total) => UI.screen('loading', 'Uploading to Google Drive', { text: `${n} / ${total}` });
        say(0, files.length);
        drive.links = await PSE.drive.send(token, groups, say);
        UI.screen.close();
        UI.render();
        UI.toast('Uploaded to Google Drive', 'ok');
      } catch (e) { UI.screen('error', 'The upload did not work', { text: e.message, actions: [['OK']] }); }
      lock(false);
    } }, 'Upload to Google Drive');
    buttons.push(go, up);
    const links = drive.links && h('div', { className: 'drive' }, drive.links.map(l => h('div', { className: 'row' },
      UI.field(`${l.name} (${l.count})`, h('input', { readOnly: true, value: l.link, onfocus: e => e.target.select() })),
      h('button', { type: 'button', onclick: () => navigator.clipboard.writeText(l.link).then(() => UI.toast('Link copied', 'ok'), () => UI.toast('Copy it by hand', 'bad')) }, 'Copy'))));
    let rename = null;
    if (was != null) {
      const box = h('input', { value: S.worldName ?? was, maxLength: 100 });
      const set = () => {
        const to = box.value.trim();
        if (!to) return UI.toast('Type a name first', 'bad');
        try { sfo.forEach(f => PSE.sfo.rename(f.bytes, to)); } catch (e) { return UI.toast(e.message, 'bad'); }
        S.worldName = to === was ? null : to;
        UI.toast(S.worldName == null ? `The name stays "${was}"` : `It will be called "${to}" after you export`, 'ok');
        renamed = S.worldName != null; zero = half || renamed || !!picture; one = blocks || (renamed && sfo.some(f => f.slot === '1')); lock(false);
        // A click on Download comes right after this: the page is made again once the mouse is up, so that the click still counts.
        const later = () => (document.querySelector('button:active') ? setTimeout(later, 50) : box.isConnected && UI.render());
        setTimeout(later);
      };
      box.onchange = set;
      rename = [h('h2', {}, 'World name'),
        h('div', { className: 'row' }, UI.field('Name shown on your PS4', box), 
          renamed ? h('button', { type: 'button', onclick: () => { S.worldName = null; UI.toast(`The name stays "${was}"`, 'ok'); UI.render(); } }, `Keep "${was}"`) : null)];
    }
    const part = (steps, slot, what) => {
      if (slot === 1 && grown) {
        const [first, ...more] = grown.folders, link = d => `put everything from the folder "new .1 save/${d}" in a Google Drive folder and send it the folder's link`;
        steps.push(h('li', {}, 'In your bot thread, run /createsave with savename ', h('code', {}, grown.name), ', savesize_mb ', h('code', {}, String(grown.mb)), ' and your PSN name as playstation_id.'),
          h('li', {}, 'When it asks for sce_sys files, send everything from the folder "new .1 save/sce_sys".'), h('li', {}, `When it asks for the save's files, ${link(first)}.`),
          ...more.map(d => h('li', {}, `Run /encrypt with both options False and send it the save you just got. When it asks for replacement files, ${link(d)}. Use the save it gives back.`)));
        return;
      }
      steps.push(h('li', {}, `In your bot thread, run /encrypt with both options False and send it your original .${slot} and .${slot}.bin files.`));
      // The bot turns away files the save did not have when they are attached in Discord, but not from a Drive link.
      if (slot === 1 && w?.addsFiles()) steps.push(h('li', {}, `When it asks for replacement files, put everything from the folder "send with your .1 files" in a Google Drive folder and send it the folder's link. Attaching them in Discord will not work. Use Upload to Google Drive above, or make the folder yourself.`));
      else steps.push(h('li', {}, `When it asks for replacement files, send everything from the folder "send with your .${slot} files" (${what}). Keep the names as they are.`));
    };
    const fill = () => {
      const steps = [];
      if (zero || !one) part(steps, 0, [half || !zero ? 'GAMEDATA' : null, picture ? 'THUMB' : null, renamed ? 'param.sfo' : null].filter(Boolean).join(' and '));
      if (one) part(steps, 1, [blocks ? 'the GAMEDATA_ files' : null, renamed ? 'param.sfo' : null].filter(Boolean).join(' and '));
      ways.replaceChildren(h('li', {}, 'Unzip My-edited-save.zip on your PC.'), ...steps,
        h('li', {}, zero && one ? 'Put both new saves the bot gives you on your USB.' : 'Put the new save the bot gives you on your USB, next to the files you did not change.'),
        h('li', {}, 'On the PS4: Settings, Application Saved Data Management, Saved Data on USB Storage Device, Copy to System Storage.'));
    };
    fill();
    const placed = S.blocks?.world.edits() || 0, all = ch.length + placed;
    return h('div', {},
      h('h1', {}, 'Export'),
      h('h2', {}, all ? `Your changes (${all})` : s.repairs().length ? 'The host has the right name now' : blocks || renamed ? 'No player or map changes' : 'No changes yet'),
      placed ? h('p', {}, `Block changes: ${placed}`) : '',
      ch.length ? changeList(ch) : placed || s.repairs().length ? '' : h('p', { className: 'dim' }, blocks ? 'You changed blocks. They are in the download below.' : renamed ? 'You renamed your world. That is in the download below.' : 'Edit something and it shows up here.'),
      rename,
      h('p', {}),
      heavy,
      h('div', { className: 'row pair' }, go, up),
      h('p', { className: 'dim' }, 'Anyone with the Google Drive link can open those files.'),
      links,
      h('h2', { id: 'toPS4' }, 'Then put it on your PS4'),
      ways);
  }

  function world() {
    const L = W.readLevel(A().get('level.dat'));
    const set = (label, patch) => {
      const loot = UI.loot().get();
      edit(`World: ${label}`, a => {
        a.set('level.dat', W.setLevel(a.get('level.dat'), patch));
        // The spawn loot says where new players start, so it moves along.
        const G = PSE.gamerules, to = W.readLevel(a.get('level.dat'));
        if (['SpawnX', 'SpawnY', 'SpawnZ'].some(k => k in patch) && a.has(G.FILE) && G.ours(a.get(G.FILE))) a.set(G.FILE, G.respawn(a.get(G.FILE), [to.SpawnX, to.SpawnY, to.SpawnZ]));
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
    const skies = [['clear', 'Clear', 0, 0], ['rain', 'Rain', 1, 0], ['thunder', 'Thunder', 1, 1]];
    const sky = L.raining ? (L.thundering ? 'thunder' : 'rain') : 'clear';
    const weather = UI.select(skies.map(([id, name]) => ({ id, name })), sky);
    auto(() => {
      const [, name, raining, thundering] = skies.find(([id]) => id === weather.value);
      // Without the timers the game could change the weather again the moment the world loads.
      set(`Weather ${name}`, { raining, thundering, rainTime: 12000, thunderTime: 12000, clearWeatherTime: raining ? 0 : 12000 });
    }, weather);
    const times = [['1000', 'Day'], ['6000', 'Noon'], ['13000', 'Night'], ['18000', 'Midnight']];
    const now = String(BigInt(L.DayTime || 0) % 24000n);
    const time = UI.select([...(times.some(([v]) => v === now) ? [] : [{ id: now, name: 'As saved' }]), ...times.map(([id, name]) => ({ id, name }))], now);
    auto(() => set('Time', { DayTime: W.atTimeOfDay(L.DayTime, time.value) }), time);
    const [first, last] = W.span(L, 0);
    const spawn = [['SpawnX', 'X', first, last], ['SpawnY', 'Y', 0, 255], ['SpawnZ', 'Z', first, last]].map(([key, label, min, max]) => {
      const el = number(L[key], { min, max, step: 1 });
      auto(() => el.value !== '' && set(`Spawn ${label}`, { [key]: Math.round(Number(el.value)) }), el);
      return UI.field(label, el);
    });
    // The seed is shown and never written: changing it would break the join between old and new ground.
    const seed = h('input', { value: L.RandomSeed ?? '', readOnly: true });
    const card = (title, ...body) => h('div', { className: 'card' }, h('h2', {}, title), ...body);
    // Older saves carry no size, and there is nothing to offer them.
    const bigger = W.sizes.filter(s => s.chunks >= L.XZSize), wide = s => `${s.name} (${s.chunks * 16} × ${s.chunks * 16})`;
    const size = L.XZSize && UI.select(bigger.map(s => ({ id: s.chunks, name: wide(s) })), L.XZSize);
    if (size) auto(async () => {
      const to = W.sizes.find(s => s.chunks === Number(size.value));
      if (!to || to.chunks <= L.XZSize) return;
      if (!await UI.confirm(`Make this world ${to.name}?`, 'The game cannot make it smaller again, and Nether portals may lead somewhere else. This has not been tried on a PS4, so keep a copy of your old save.', 'Make it bigger')) return UI.render();
      edit(`World: Size ${to.name}`, a => a.set('level.dat', W.grow(a.get('level.dat'), to.id)));
    }, size);
    return h('div', {},
      h('h1', {}, 'World'),
      h('div', { className: 'world-cards' },
        card('Game', pick('GameType', 'Game mode', ['Survival', 'Creative', 'Adventure']), pick('Difficulty', 'Difficulty', ['Peaceful', 'Easy', 'Normal', 'Hard'])),
        card('Weather and time', UI.field('Weather', weather), UI.field('Time', time)),
        card('Spawn point', h('div', { className: 'row' }, spawn)),
        card('Seed', Object.assign(seed, { ariaLabel: 'Seed' })),
        size && card('World size', Object.assign(size, { ariaLabel: 'World size' })),
        UI.chunkCard(L)));
  }

  UI.pages = { players: ['Players', players], loot: ['Spawn loot', loot], maps: ['Map pictures', maps], world: ['World', world], export: [null, exportPage] };
  UI.download = download;
  UI.kit2 = { edit, label, playerFiles };
})();
