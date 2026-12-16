(() => {
  const PSE = globalThis.PSE, UI = PSE.ui, { h } = UI, P = PSE.players, E = PSE.entities, W = PSE.world;
  const S = (UI.state = { session: null, file: null, loot: [], dim: 'entities.dat' });
  const isPlayer = n => /^[PN]_.*\.dat$/.test(n);
  const who = n => n.replace(/^[PN]_[0-9a-f]+_\d+_/, '').replace(/\.dat$/, '');
  const A = () => S.session.archive;
  const label = f => A().names().filter(o => isPlayer(o) && who(o) === who(f)).length > 1 ? `${who(f)} (${f.split('_')[2].slice(-4)})` : who(f);
  // Who "me" is: the name picked with the button (remembered in this browser), or else whoever the save says was hosting.
  let host = null, picked = null, denied = null;
  try { picked = localStorage.getItem('legacy-forge-host'); } catch {}
  const findHost = () => {
    const files = A().names().filter(isPlayer);
    if (files.some(f => who(f) === picked)) return picked;
    return denied === S.session ? null : P.guessHost(A().names().map(n => [n, A().time(n)]));
  };
  const setHost = name => {
    picked = name; denied = name ? null : S.session;
    try { if (name) localStorage.setItem('legacy-forge-host', name); else localStorage.removeItem('legacy-forge-host'); } catch {}
    UI.toast(name ? `${name} is now at the top` : 'Host cleared');
    UI.render();
  };
  const playerFiles = () => (host = findHost(), P.hostFirst(A().names().filter(isPlayer).sort((a, b) => (b[0] === 'P') - (a[0] === 'P') || who(a).localeCompare(who(b))), host, f => A().time(f)));
  const edit = (label, fn) => {
    try { S.session.edit(label, fn); UI.toast(label); } catch (e) { UI.toast('That did not work: ' + e.message); }
    UI.render();
  };
  const number = (value, attrs = {}) => h('input', { type: 'number', value, step: 'any', ...attrs });
  const untested = t => h('p', { className: 'note' }, h('span', { className: 'badge' }, 'Not tested on a PS4 yet. '), t);

  const privGroups = [
    ['Can do', [['build', 'Place blocks'], ['mine', 'Break blocks'], ['doors', 'Use doors and switches'], ['chests', 'Open chests'], ['pvp', 'Hit players'], ['mobs', 'Hit mobs'], ['animals', 'Hit animals']]],
    ['Powers', [['creative', 'Creative mode'], ['fly', 'Flying'], ['invisible', 'Invisible'], ['invulnerable', 'Cannot be hurt'], ['noHunger', 'No hunger']]],
    ['As a moderator, can', [['teleport', 'Teleport'], ['canFly', 'Turn flying on and off'], ['canInvisible', 'Turn invisibility on and off'], ['canNoHunger', 'Turn hunger on and off']]],
  ];
  const presets = {
    'Give mod': { moderator: true, build: true, mine: true, doors: true, chests: true, pvp: true, mobs: true, animals: true, teleport: true, canFly: true, canInvisible: true, canNoHunger: true },
    'Normal player': { moderator: false, creative: false, build: true, mine: true, doors: true, chests: true, pvp: true, mobs: true, animals: true, fly: false, invisible: false, invulnerable: false, noHunger: false, teleport: false, canFly: false, canInvisible: false, canNoHunger: false },
    'Visitor (look only)': { moderator: false, creative: false, build: false, mine: false, doors: false, chests: false, pvp: false, mobs: false, animals: false, fly: false, invisible: false, invulnerable: false, noHunger: false, teleport: false, canFly: false, canInvisible: false, canNoHunger: false },
  };
  function privileges(n, p, name) {
    const boxes = {};
    const box = (k, text) => h('label', { className: 'check' }, boxes[k] = h('input', { type: 'checkbox', checked: p.priv[k] }), text);
    const top = box('moderator', 'Moderator');
    const groups = privGroups.map(([title, list]) => h('div', { className: 'group', role: 'group', 'aria-label': title }, h('strong', {}, title), list.map(([k, t]) => box(k, t))));
    const set = v => { for (const k in v) boxes[k].checked = v[k]; };
    const save = () => {
      const changes = Object.fromEntries(Object.entries(boxes).filter(([k, b]) => b.checked !== p.priv[k]).map(([k, b]) => [k, b.checked]));
      if (!Object.keys(changes).length) return UI.toast('Nothing changed');
      edit(`${name}: ${changes.moderator === true ? 'made moderator' : changes.moderator === false ? 'mod removed' : 'privileges changed'}`, a => a.set(n, P.setPrivileges(a.get(n), changes)));
    };
    return [h('h2', {}, 'Mod and privileges'),
      untested('These are read from your save correctly. Changing them needs one test load.'),
      h('div', { className: 'row' }, Object.entries(presets).map(([t, v]) => h('button', { type: 'button', onclick: () => set(v) }, t))),
      h('div', { className: 'privs' }, top, groups),
      h('button', { type: 'button', className: 'primary', onclick: save }, 'Save privileges')];
  }

  function playerList(all, current) {
    const last = P.latest(all, f => A().time(f)), older = all.length - last.size;
    const files = S.showOld ? all : all.filter(f => last.has(f));
    const toggle = older ? h('label', { className: 'check' },
      h('input', { type: 'checkbox', checked: !!S.showOld, onchange: e => { S.showOld = e.target.checked; UI.render(); } }),
      `Show ${older} older ${older === 1 ? 'copy' : 'copies'}`) : null;
    const rows = files.map(f => {
      const r = P.read(A().get(f)), has = h('small', { hidden: true });
      const b = h('button', { type: 'button', ...(f === current ? { 'aria-current': 'true' } : {}), onclick: () => { S.file = f; UI.render(); } },
        h('span', { className: 'who' }, S.showOld ? label(f) : who(f), has), f === files[0] && who(f) === host ? h('span', { className: 'mod host' }, 'HOST') : null, r.priv.moderator ? h('span', { className: 'mod' }, 'MOD') : null, h('span', {}, String(r.items.length)));
      const where = (list, place) => list.map(i => ({ place, text: (UI.plain(i.name) ? UI.plain(i.name) + ', ' : '') + UI.short(i.id) }));
      return { b, has, name: (S.showOld ? label(f) : who(f)).toLowerCase(), mod: r.priv.moderator, items: [...where(r.items, 'has'), ...where(r.ender, 'ender chest')] };
    });
    const none = h('p', { hidden: true }, 'No player or item with that name.');
    const box = h('input', { type: 'search', value: S.query || '', placeholder: 'Player or item name', 'aria-label': 'Search players by name or by an item they have' });
    const run = () => {
      const q = (S.query = box.value).trim().toLowerCase();
      let shown = 0;
      for (const r of rows) {
        const byName = !q || r.name.includes(q) || (q === 'mod' && r.mod), hit = byName ? null : r.items.find(i => i.text.toLowerCase().includes(q));
        r.b.hidden = !byName && !hit;
        r.has.hidden = !hit;
        r.has.textContent = hit ? `${hit.place}: ${hit.text}` : '';
        shown += !r.b.hidden;
      }
      none.hidden = !!shown;
    };
    box.oninput = run; run();
    return [box, toggle, none, h('div', { className: 'list' }, rows.map(r => r.b))];
  }

  function players() {
    const files = playerFiles();
    const last = P.latest(files, f => A().time(f));
    if (!files.includes(S.file) || (!S.showOld && !last.has(S.file))) S.file = files.find(f => last.has(f));
    const n = S.file, b = A().get(n), p = P.read(b), name = who(n);
    const [x, y, z] = [0, 1, 2].map(i => number(Math.round((p.pos[i] || 0) * 10) / 10));
    const hp = number(p.maxHealth / 2, { min: 1 }), xp = number(p.xp, { min: 0, step: 1 });
    const fx = h('div', { className: 'lines' });
    const addFx = e => {
      const forever = e.ticks >= 2147483647;
      const row = h('div', { className: 'line' }, UI.select(PSE.catalog.effects, e.id),
        number(e.amp + 1, { min: 1, max: 128, 'aria-label': 'Level', title: 'Level' }),
        number(forever ? '' : Math.round(e.ticks / 20), { min: 1, placeholder: 'forever', 'aria-label': 'Seconds, empty for forever', title: 'Seconds, empty for forever' }));
      row.append(h('button', { type: 'button', 'aria-label': 'Remove', onclick: () => row.remove() }, '✕'));
      fx.append(row);
    };
    p.effects.forEach(addFx);
    const items = key => next => edit(`${name}: ${next.label}`, a => a.set(n, P.setItems(a.get(n), key, next.items)));
    const inv = UI.inventory(p.items, (list, label) => items('Inventory')({ items: list, label }));
    const end = UI.inventory(p.ender, (list, label) => items('EnderItems')({ items: list, label }), { ender: true });
    const clearAll = async () => {
      if (!await UI.confirm('Clear all players?', `This empties the inventory and armor of all ${files.length} players. Ender chests stay. You can undo it.`, 'Clear everyone')) return;
      edit(`Cleared all ${files.length} players`, a => files.forEach(f => a.set(f, P.clear(a.get(f), { ender: false }))));
    };
    return h('div', {},
      h('h1', {}, 'Players'),
      h('div', { className: 'split' },
        h('div', {},
          playerList(files, n),
          h('p', {}), h('button', { type: 'button', className: 'danger', onclick: clearAll }, `Clear all ${files.length} players`)),
        h('div', { className: 'card' },
          h('h1', {}, S.showOld ? label(n) : name),
          h('div', { className: 'row' }, name === host
            ? h('button', { type: 'button', onclick: () => setHost(null) }, 'This is not me')
            : h('button', { type: 'button', className: 'primary', onclick: () => setHost(name) }, 'This is me (host)')),
          h('p', { className: 'dim' }, name === host ? 'You. This player stays at the top of the list.' : 'Press it on your own name to keep yourself at the top of the list.'),
          h('h2', {}, 'Inventory'), inv,
          h('p', { className: 'dim' }, 'Tap any slot to add or edit.'),
          h('h2', {}, 'Ender chest'), end,
          h('h2', {}, 'Teleport'),
          h('div', { className: 'row' }, UI.field('X', x), UI.field('Y', y), UI.field('Z', z),
            h('button', { type: 'button', onclick: () => edit(`${name}: moved to ${+x.value} ${+y.value} ${+z.value}`, a => a.set(n, P.setPos(a.get(n), [+x.value, +y.value, +z.value]))) }, 'Move player')),
          h('h2', {}, 'Hearts and levels'),
          h('div', { className: 'row' }, UI.field('Hearts', hp), UI.field('XP level', xp),
            h('button', { type: 'button', onclick: () => edit(`${name}: ${+hp.value} hearts, level ${+xp.value}`, a => a.set(n, P.setStats(a.get(n), { health: hp.value * 2, maxHealth: hp.value * 2, xp: +xp.value }))) }, 'Save')),
          h('h2', {}, 'Effects'),
          h('p', { className: 'dim' }, 'Effect, level, seconds. Leave seconds empty for forever.'), fx,
          h('p', {}),
          h('div', { className: 'row' },
            h('button', { type: 'button', onclick: () => addFx({ id: 1, amp: 1, ticks: 2147483647 }) }, 'Add effect'),
            h('button', { type: 'button', onclick: () => edit(`${name}: effects changed`, a => a.set(n, P.setEffects(a.get(n), [...fx.children].map(r => ({ id: +r.children[0].value, amp: r.children[1].value - 1, ticks: r.children[2].value ? Math.min(2147483647, r.children[2].value * 20) : 2147483647 }))))) }, 'Save effects')),
          privileges(n, p, name),
          h('h2', {}, 'Ender chest and inventory'),
          h('button', { type: 'button', className: 'danger', onclick: async () => {
            if (await UI.confirm(`Clear ${name}?`, 'This empties their inventory, armor and ender chest. You can undo it.', 'Clear player'))
              edit(`Cleared ${name}`, a => a.set(n, P.clear(a.get(n), { ender: true })));
          } }, 'Clear this player'))));
  }

  function loot() {
    const files = playerFiles();
    const grid = UI.inventory(S.loot, list => { S.loot = list; UI.render(); });
    const mode = UI.select([{ id: 'replace', name: 'Replace what they have' }, { id: 'add', name: 'Keep their items, fill these slots only' }]);
    const giveAll = async () => {
      if (!S.loot.length) return UI.toast('Put at least one item in the loot first');
      if (mode.value === 'replace' && !await UI.confirm('Replace everyone\'s inventory?', `All ${files.length} players will have exactly this loot. You can undo it.`, 'Give to everyone')) return;
      edit(`Join loot given to ${files.length} players`, a => files.forEach(f => {
        const b = a.get(f), mine = new Set(S.loot.map(i => i.slot));
        const keep = mode.value === 'add' ? P.read(b).items.filter(i => !mine.has(i.slot)) : [];
        a.set(f, P.setItems(b, 'Inventory', [...keep, ...structuredClone(S.loot)]));
      }));
    };
    const L = W.readLevel(A().get('level.dat'));
    const cost = h('input', { value: 'minecraft:dirt' }); cost.setAttribute('list', 'items');
    const shop = () => {
      if (!S.loot.length) return UI.toast('Put at least one item in the loot first');
      edit('Join loot villager added at spawn', a => {
        const c = E.read(a.get('entities.dat'));
        E.add(c, { id: 'minecraft:villager', pos: [L.SpawnX + .5, L.SpawnY, L.SpawnZ + .5], name: '§bFree loot', health: 1000,
          trades: S.loot.map(i => ({ buy: { id: cost.value, count: 1 }, sell: { ...i, raw: undefined } })) });
        a.set('entities.dat', E.write(c));
      });
    };
    return h('div', {},
      h('h1', {}, 'Join loot'),
      h('datalist', { id: 'items' }, PSE.catalog.items.map(v => h('option', { value: v }))),
      h('p', {}, 'Build what people get, like a glass block helmet with your server name on it. Tap a slot.'),
      h('div', { className: 'card' }, grid),
      h('h2', {}, 'For players who already joined'),
      h('div', { className: 'row' }, UI.field('How', mode), h('button', { type: 'button', className: 'primary', onclick: giveAll }, `Give to all ${files.length}`)),
      h('h2', {}, 'For brand new players'),
      h('p', {}, `Adds a villager at world spawn (${L.SpawnX}, ${L.SpawnY}, ${L.SpawnZ}) who sells each item above for one of the item below, as many times as people want.`),
      h('div', { className: 'row' }, UI.field('They pay', cost), h('button', { type: 'button', onclick: shop }, 'Add villager at spawn')));
  }

  let tipId = 0;
  const tip = text => {
    const id = 'tip' + ++tipId;
    const b = h('button', { type: 'button', 'aria-label': 'Help', 'aria-expanded': 'false', 'aria-describedby': id }, '?');
    const w = h('span', { className: 'tip' }, b, h('span', { role: 'tooltip', id }, text));
    const set = on => { w.classList.toggle('open', on); b.setAttribute('aria-expanded', String(on)); };
    b.onclick = () => set(!w.classList.contains('open'));
    w.onkeydown = e => { if (e.key === 'Escape') set(false); };
    w.addEventListener('focusout', () => set(false));
    return w;
  };
  function mapGuide() {
    const step = (what, help) => h('li', {}, what, tip(help));
    return h('details', { className: 'guide', open: true },
      h('summary', {}, 'How to put your picture on a map (about 5 minutes)'),
      h('h3', {}, 'On this site'),
      h('ol', {},
        step('Find your map in the list below.', 'No maps? In Minecraft, craft a map, use it once, save the world, and decrypt the save again. This site can only paint maps that already exist.'),
        step('Press "Put a picture on it".', 'Any PNG or JPG, any shape. Choose the whole picture or fill the map, zoom, and drag it into place. Big shapes and strong colors look best.'),
        step('Line it up and press "Put it on the map".', 'The preview is close to what the PS4 shows. Wrong picture? Press Undo at the top.'),
        step('Press Export, then "Download new GAMEDATA".', 'Keep the file name exactly GAMEDATA. If your browser saved it as GAMEDATA (1), rename it.')),
      h('h3', {}, 'On Discord and your PS4'),
      h('ol', { start: 5 },
        h('li', {}, 'Open the ', h('a', { href: 'https://discord.com/invite/htos', target: '_blank', rel: 'noopener noreferrer' }, 'HTOS Discord'), ' and run /encrypt.', tip('Set both options to False. Send your original .0 and .0.bin first. When the bot asks for replacement files, send your new GAMEDATA.')),
        step('Put the bot\'s files on your USB.', 'Unzip it. The .0 and .0.bin go in PS4 / SAVEDATA / your ID / your game ID, next to your original .1 and .1.bin. You need all 4.'),
        step('On the PS4, copy the save from USB.', 'Settings > Application Saved Data Management > Saved Data on USB Storage Device > Copy to System Storage. This replaces the world, so keep a copy of your original 4 files.'),
        step('Load the world and hold the map.', 'Map not in your inventory? Before you export, press "Give to players" on that map and tick your name.')));
  }

  // Lines a picture up on a map before it is painted: the canvas shows the map's own colours while you move it.
  function pictureEditor(card, n, bmp) {
    const o = { fit: 'whole', zoom: 1, dx: 0, dy: 0 }, bgs = { None: null, Black: '#000', White: '#fff' };
    let bg = 'None', px;
    const cv = h('canvas', { className: 'map map-edit', width: 128, height: 128, role: 'img', 'aria-label': 'Preview of the map. Drag to move the picture.' });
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
    const fits = [['whole', 'Whole picture in 1x1'], ['fill', 'Fill the map']].map(([k, text]) =>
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
        h('button', { type: 'button', className: 'primary', onclick: () => edit(`New picture on ${title}`, a => a.set(n, W.setMapPixels(a.get(n), px))) }, 'Put it on the map'),
        h('button', { type: 'button', onclick: () => UI.render() }, 'Cancel')));
    paint();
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
      if (full.length) UI.toast(`No free slot: ${full.slice(0, 5).join(', ')}${full.length > 5 ? ` and ${full.length - 5} more` : ''}`);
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
        try { bmp = await createImageBitmap(f); } catch { return UI.toast('That file is not a picture I can read. Try a PNG or JPG.'); }
        pictureEditor(input.closest('.card'), n, bmp);
      };
      const locked = W.mapLocked(A().get(n)), title = n.slice(5, -4).replace('_', ' ');
      const num = parseInt(n.match(/\d+/)), owners = [...new Set(playerFiles().filter(f => P.hasMap(A().get(f), num)).map(who))];
      return h('div', { className: 'card' }, c, h('h2', {}, title, locked ? h('span', { className: 'locked' }, 'Locked') : null), input,
        h('p', { className: 'dim map-owners' }, owners.length ? `${owners.slice(0, 3).join(', ')}${owners.length > 3 ? ` and ${owners.length - 3} more` : ''} ${owners.length === 1 ? 'has' : 'have'} it` : 'Nobody has it'),
        h('div', { className: 'row' },
          h('button', { type: 'button', className: 'primary', onclick: e => mapGiver(e.target.closest('.card'), n) }, 'Give to players'),
          h('button', { type: 'button', onclick: () => input.click() }, 'Put a picture on it'),
          h('button', { type: 'button', onclick: () => edit(`${locked ? 'Unlocked' : 'Locked'} ${title}`, a => a.set(n, W.setMapLock(a.get(n), !locked))) }, locked ? 'Unlock' : 'Lock picture')));
    });
    const open = files.filter(n => !W.mapLocked(A().get(n)));
    return h('div', {},
      h('h1', {}, 'Map pictures'),
      mapGuide(),
      untested('A locked map should keep its picture when people walk around holding it. New pictures are locked for you.'),
      h('div', { className: 'row maps-lock' }, h('button', { type: 'button', className: 'primary', disabled: !open.length, onclick: () => edit(`Locked ${open.length} maps`, a => open.forEach(n => a.set(n, W.setMapLock(a.get(n), true)))) }, open.length ? `Lock all ${open.length} unlocked maps` : 'All maps are locked')),
      h('div', { className: 'maps' }, cards));
  }

  function world() {
    const L = W.readLevel(A().get('level.dat'));
    const opt = a => a.map((name, id) => ({ id, name }));
    const onoff = [{ id: 0, name: 'Off' }, { id: 1, name: 'On' }];
    const f = {
      GameType: UI.select(opt(['Survival', 'Creative', 'Adventure']), L.GameType),
      Difficulty: UI.select(opt(['Peaceful', 'Easy', 'Normal', 'Hard']), L.Difficulty),
      DifficultyLocked: UI.select(onoff, L.DifficultyLocked), allowCommands: UI.select(onoff, L.allowCommands),
      raining: UI.select(onoff, L.raining), thundering: UI.select(onoff, L.thundering),
      DayTime: number(L.DayTime), SpawnX: number(L.SpawnX, { step: 1 }), SpawnY: number(L.SpawnY, { step: 1 }), SpawnZ: number(L.SpawnZ, { step: 1 }),
      RandomSeed: h('input', { value: L.RandomSeed }),
    };
    const labels = { GameType: 'Game mode', Difficulty: 'Difficulty', DifficultyLocked: 'Difficulty locked', allowCommands: 'Cheats', raining: 'Rain', thundering: 'Thunder', DayTime: 'Time (1000 morning, 13000 night)', SpawnX: 'Spawn X', SpawnY: 'Spawn Y', SpawnZ: 'Spawn Z', RandomSeed: 'Seed (new land only)' };
    const saveIt = () => {
      const patch = {};
      for (const [k, el] of Object.entries(f)) if (String(el.value) !== String(L[k] ?? '')) patch[k] = el.value;
      const keys = Object.keys(patch);
      if (!keys.length) return UI.toast('Nothing changed');
      edit('World: ' + keys.map(k => labels[k]).join(', '), a => a.set('level.dat', W.setLevel(a.get('level.dat'), patch)));
    };
    return h('div', {},
      h('h1', {}, 'World'),
      h('div', { className: 'card' },
        h('div', { className: 'row' }, Object.entries(f).map(([k, el]) => UI.field(labels[k], el))),
        h('p', {}), h('p', { className: 'dim' }, 'The PS4 uses the difficulty you pick in the game when you load the world, so change that one there.'),
        h('button', { type: 'button', className: 'primary', onclick: saveIt }, 'Save world settings')));
  }

  function download(bytes, name) {
    const url = URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' }));
    h('a', { href: url, download: name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
  function exportPage() {
    const s = S.session, ch = s.changes();
    const before = h('div', {}), blocks = h('div', {}), compare = h('div', {});
    const areas = S.blocks?.world.changed() || [], area = areas.find(a => a.dim === 0) || areas[0];
    if (area) {
      const span = Math.max(area.hi[0] - area.lo[0], area.hi[1] - area.lo[1]);
      compare.append(h('h2', {}, 'Your world before and after'), UI.beforeAfter('export', S.blocks.world, {
        dim: area.dim, jump: 'Go to your changes',
        center: [(area.lo[0] + area.hi[0]) / 2, 30, (area.lo[1] + area.hi[1]) / 2], dist: Math.max(90, span * 1.3), key: area.dim + '|' + S.blocks.world.stamp() }));
    }
    if (S.blocks?.world.edits()) {
      blocks.append(h('h2', {}, 'Your block changes'), h('p', {}, 'Getting the files ready...'));
      S.blocks.world.export().then(files => blocks.replaceChildren(h('h2', {}, 'Your block changes'),
        h('p', {}, `${files.length} block ${files.length === 1 ? 'file' : 'files'} changed. Download each one and keep the names exactly as they are.`),
        h('div', { className: 'row' }, files.map(f => h('button', { type: 'button', className: 'primary', onclick: () => download(f.bytes, f.name) }, 'Download ' + f.name))),
        h('ol', { className: 'steps' },
          h('li', {}, 'In your bot thread, run /encrypt with both options False.'),
          h('li', {}, 'Send it your original .1 and .1.bin files. Blocks live in .1, players and items live in .0.'),
          h('li', {}, 'When it asks for replacement files, send the block files you just downloaded.'),
          h('li', {}, 'Put the new .1 and .1.bin on your USB next to your .0 and .0.bin, then copy the save to your PS4.')),
        h('p', { className: 'note' }, h('span', { className: 'badge' }, 'Not tested on a PS4 yet. '), 'Keep your original 4 files somewhere safe before you load this.')),
        e => blocks.replaceChildren(h('p', { className: 'note' }, 'The block files could not be made: ' + e.message)));
    }
    PSE.archive.open(s.original).then(o => {
      const touched = [...new Set(ch.flatMap(c => c.files))].filter(isPlayer);
      if (!touched.length) return;
      const show = l => l.length ? l.map(i => (UI.plain(i.name) || UI.short(i.id)) + (i.count > 1 ? ' ×' + i.count : '')).join(', ') : 'empty';
      before.append(h('h2', {}, 'Before and after'), h('div', { className: 'scroll' }, h('table', {},
        h('thead', {}, h('tr', {}, ['Player', 'Inventory before', 'Inventory after'].map(t => h('th', {}, t)))),
        h('tbody', {}, touched.map(n => h('tr', {}, h('td', {}, who(n)), h('td', {}, show(P.read(o.get(n)).items)), h('td', {}, show(P.read(s.archive.get(n)).items))))))));
    });
    const go = async () => {
      download(await s.export(), 'GAMEDATA');
      UI.toast('Downloaded GAMEDATA');
    };
    return h('div', {},
      h('h1', {}, 'Export'),
      h('h2', {}, ch.length ? `Your changes (${ch.length})` : 'No changes yet'),
      ch.length ? h('ol', { className: 'steps' }, ch.map(c => h('li', {}, c.label))) : h('p', { className: 'dim' }, 'Edit something and it shows up here.'),
      before, compare, blocks, h('p', {}),
      h('div', { className: 'row' },
        h('button', { type: 'button', className: 'primary', disabled: !ch.length, onclick: go }, 'Download new GAMEDATA'),
        h('button', { type: 'button', onclick: () => download(s.original, 'GAMEDATA') }, 'Download the original back')),
      h('h2', {}, 'Then put it on your PS4'),
      h('ol', { className: 'steps' },
        h('li', {}, 'In your bot thread, run /encrypt with both options False.'),
        h('li', {}, 'Send it your original .0 and .0.bin files.'),
        h('li', {}, 'When it asks for replacement files, send the GAMEDATA you just downloaded. The name must stay GAMEDATA.'),
        h('li', {}, 'Download the new zip. It has a new name each time. Copy it to your USB with your .1 and .1.bin.'),
        h('li', {}, 'On the PS4: Settings, Application Saved Data Management, Saved Data on USB Storage Device, Copy to System Storage.')),
      h('h2', {}, 'Switching between EU and US'),
      h('p', {}, 'The region is in the locked save, so GAMEDATA stays the same. Export here as normal, then use the re-region command on your bot with a save from the region you want.'));
  }
  UI.pages = { players: ['Players', players], loot: ['Join loot', loot], maps: ['Maps', maps], world: ['World', world], export: [null, exportPage] };
  UI.download = download;
  UI.kit2 = { edit, label, playerFiles };
})();
