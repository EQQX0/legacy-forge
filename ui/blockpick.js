// Choosing a block the way creative mode does it: a window with tabs, a search box and a grid of slots.
(() => {
  const PSE = globalThis.PSE, UI = PSE.ui, { h } = UI, B = PSE.blockInfo;
  const AIR = { id: 0, data: 0, name: 'Air' }, keyOf = b => b.id + ':' + b.data + (b.gen ? ':' + JSON.stringify(b.gen) : b.holo ? ':holo' : b.kind != null ? ':' + b.kind : '');
  // A hologram is not a block: it floats at a spot. In the window and the hotbar it goes with the blocks, under a number it never gets in the world.
  const HOLOGRAM = { id: 217, data: 0, holo: true, name: 'Hologram' };
  const names = text => new Set(text.split(', '));
  // Those that carry more than a number and are put down one at a time: generators, holograms, teleport blocks, and beds, heads and banners with their color or sort.
  UI.loneBlock = b => !!(b?.gen || b?.holo || b?.id === 209 || b?.kind != null);
  // The blocks in the tabs and the order of the game's own menu, by the names it gives them. What cannot be placed has "item" but no id.
  // Blocks that no item stands for, such as fire or the double slabs, come after the others in the last tab.
  let stock_ = null;
  const stock = () => {
    if (stock_) return stock_;
    const { all: items, placed, unlisted, OTHER } = PSE.itemList, by = new Map(), list = [], none = [], names = new Map(B.list.map(v => [v.id + ':' + v.data, v.name]));
    for (const x of items()) {
      const p = placed(x), b = { ...(p || { off: true }), name: x.name, tab: x.tab, item: x, say: `${x.id.slice(10).replace(/_/g, ' ')} ${p ? (names.get(p.id + ':' + p.data) || '').toLowerCase() : ''}` };
      if (p && !by.has(keyOf(b))) by.set(keyOf(b), b);
      (x.tab === OTHER && !p ? none : list).push(b);
    }
    for (const v of B.list) if (!by.has(keyOf(v)) && ![26, 144, 176].includes(v.id)) { const b = { ...v, tab: OTHER }; by.set(keyOf(b), b); if (!unlisted(v)) list.push(b); }
    return (stock_ = { list: [...list, ...none], by });
  };

  // A generator is a monster spawner with settings of its own, and goes by what it gives.
  const generator = gen => ({ id: 52, data: 0, gen, get name() { return UI.t('blockpick.generator', UI.itemName(gen.items[0].id, gen.items[0].damage)) + (gen.items.length > 1 ? ` +${gen.items.length - 1}` : ''); } });
  // One is enough to choose from, as its settings change what it gives.
  let first_ = null;
  const starter = () => (first_ ||= generator(PSE.generators.READY[0]));

  // What only this site makes stands out from the plain blocks: a color of its own wherever it is in a slot, and a place at the top of its tab.
  const special = b => (b?.gen ? 'gen' : b?.holo ? 'holo' : b?.id === 209 ? 'gate' : '');
  UI.slotClass = b => 'slot' + (special(b) ? ' own own-' + special(b) : '');
  const PARTS = () => [[UI.t('blockpick.special'), b => !!special(b)], [UI.t('gui.blocks'), b => !special(b)]];

  // --- Pictures of blocks, as they look in an inventory ---
  // The parts of a block that is not a whole cube, in sixteenths: x, y, z from and to. Farthest from the eye first.
  const POSTS = [[0, 0, 6, 4, 16, 10], [4, 5, 7, 12, 8, 9], [4, 12, 7, 12, 15, 9], [12, 0, 6, 16, 16, 10]];
  const low = (n, in_ = 0) => [[in_, 0, in_, 16 - in_, n, 16 - in_]];
  const FORMS = { Slab: low(8), 'Wooden slab': low(8), Stairs: [[0, 0, 0, 16, 8, 16], [0, 8, 0, 8, 16, 16]], Fence: POSTS, 'Fence gate': POSTS, Wall: [[5, 0, 0, 11, 13, 4], [4, 0, 4, 12, 16, 12], [5, 0, 12, 11, 13, 16]],
    Carpet: low(1), 'Pressure plate': low(1, 1), Trapdoor: low(3), Button: [[5, 6, 6, 11, 10, 10]], Farmland: low(15), 'Grass path': low(15), Chest: low(14, 1), 'Trapped chest': low(14, 1), 'Ender chest': low(14, 1),
    'Daylight sensor': low(6), 'Inverted daylight sensor': low(6), 'Enchanting table': low(12), 'End portal frame': low(13), Cake: low(8, 1), Cactus: low(16, 1) };
  const CUBES = names('Leaves, Glass, Ice, Slime block, Monster spawner, Beacon, Shulker box, Magma block');
  const form = new Map();
  for (const f of B.families) for (const v of f.variants) form.set(keyOf(v), FORMS[f.name] || (PSE.mesh.opaque[v.id] === 1 || CUBES.has(f.name) ? low(16) : null));
  const strip = new Image(), pictures = new Map();
  let ready = null;
  const load = () => (ready ||= new Promise(done => { strip.onload = done; strip.src = 'data:image/png;base64,' + PSE.blockTextures.png; }));
  // One tile, darker by "dark".
  const shaded = new Map();
  function tile(n, dark) {
    const key = n + '/' + dark;
    if (!shaded.has(key)) {
      const cv = h('canvas', { width: 16, height: 16 }), g = cv.getContext('2d');
      g.drawImage(strip, 0, n * 16, 16, 16, 0, 0, 16, 16);
      if (dark) { g.globalCompositeOperation = 'source-atop'; g.fillStyle = `rgba(0,0,0,${dark})`; g.fillRect(0, 0, 16, 16); }
      shaded.set(key, cv);
    }
    return shaded.get(key);
  }
  function draw(g, name) {
    const T = PSE.blockTextures.map, [key, look] = name.split('/'), own = T[key] || T[key.split(':')[0]];
    // look: the block it is made of when that is not its own number, or 'top' for the top on every side.
    const t = look === 'top' ? [own[0], own[0]] : look ? T[look] : own, boxes = form.get(key) || form.get(key.split(':')[0] + ':0');
    g.imageSmoothingEnabled = false;
    if (!t) return;
    if (!boxes) return g.drawImage(tile(t[1], 0), 4, 4, 56, 56);
    // As big as the game's own pictures of blocks, which stand beside these.
    const A = 1.75, C = 2.165, D = .875, oy = 16 * C + .7;
    const face = (n, dark, m, x, y, w, l) => { if (w <= 0 || l <= 0) return; g.setTransform(...m); g.drawImage(tile(n, dark), x, y, w, l, x, y, w, l); };
    for (const [x0, y0, z0, x1, y1, z1] of boxes) {
      face(t[1], .2, [A, D, 0, C, 32 - z1 * A, oy + z1 * D - 16 * C], x0, 16 - y1, x1 - x0, y1 - y0);
      face(t[1], .4, [A, -D, 0, C, 32 + (x1 - 16) * A, oy + (x1 + 16) * D - 16 * C], 16 - z1, 16 - y1, z1 - z0, y1 - y0);
      face(t[0], 0, [A, D, -A, D, 32, oy - y1 * C], x0, z0, x1 - x0, z1 - z0);
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
  }
  // A block as its item looks. Flat things use the item's own picture where there is one.
  UI.blockIcon = b => {
    if (b.holo) return UI.icon('name_tag');
    if (b.gen) return h('span', { className: 'bp-gen', 'aria-hidden': 'true' }, UI.blockIcon({ id: 52, data: 0, name: 'Monster spawner' }), UI.icon(b.gen.items[0].id, b.gen.items[0].damage, b.gen.items[0]));
    // A block that came from an item looks like it. The pictures of items come here for blocks as well, with a "look", and are drawn.
    const own = !('look' in b) && stock().by.get(keyOf(b))?.item;
    if (own) return UI.icon(own.id, own.damage, own);
    const key = b.look ? keyOf(b) + '/' + b.look : keyOf(b), item = b.name.toLowerCase().replace(/ \(.*/, '').replace(/ /g, '_'), T = PSE.blockTextures.map;
    if (!b.id) return h('i', { className: 'bp-air', 'aria-hidden': 'true' });
    if ((!form.get(keyOf(b)) || item === 'lit_furnace') && PSE.textures.icons[item]) return UI.icon(item);
    if (!T[keyOf(b)] && !T[b.id]) return h('span', { className: 'noicon', 'aria-hidden': 'true' }, UI.shown(b).replace(/ \(.*/, ''));
    const cv = h('canvas', { width: 64, height: 64, 'aria-hidden': 'true' });
    load().then(() => {
      if (!pictures.has(key)) { const p = h('canvas', { width: 64, height: 64 }); draw(p.getContext('2d'), key); pictures.set(key, p); }
      cv.getContext('2d').drawImage(pictures.get(key), 0, 0);
    });
    return cv;
  };

  // --- The window ---
  // Laid out like the PS4's creative inventory: big picture tabs on top, the name of the open one under them, ten slots to a row and the
  // chosen things in a row of their own at the foot. what = { label, tabs: [{ text, icon }], icon(x), tabOf(x), all, first, current, at, key(x), opened(tab) }.
  // Resolves to { picked, amount }; picked is one thing, or a list with many = { picks, from, most }, or null when it was closed.
  // With many a press adds or takes out, and Done ends it. from is what was pressed to get here: the first other thing picked takes its place.
  UI.slotWindow = ({ label, tabs, icon, tip = (el, b) => UI.nameTip(el, UI.shown(b)), tabOf, all, parts = () => null, slotClass = () => 'slot', first = [], current = null, at = 0, key, off = () => false, opened = () => {} }, many = null, amount = null) => new Promise(done => {
    let tab = at, picked = null, swap = many?.from || null;
    const picks = many ? [...many.picks] : [], chosen = b => (many ? picks.some(p => key(p) === key(b)) : !!current && key(b) === key(current));
    const d = h('dialog', { className: 'bp', 'aria-label': label }), title = h('h2', { 'aria-live': 'polite' });
    const search = h('input', { type: 'search', placeholder: UI.t('blockpick.search'), 'aria-label': UI.t('blockpick.search') });
    const grid = h('div', { className: 'bp-grid', role: 'group', 'aria-label': UI.t('blockpick.choices') });
    const bar = many && h('div', { className: 'bp-bar', role: 'group', 'aria-label': UI.t('blockpick.chosen') }), ok = many && h('button', { type: 'button', className: 'primary', onclick: () => finish(picks) }, UI.t('gui.done'));
    const count = amount && h('input', { type: 'number', min: 1, max: 127, value: amount });
    const heads = tabs.map((t, i) => { const el = h('button', { type: 'button', 'aria-label': t.text, onclick: () => { tab = i; search.value = ''; list(); } }, t.icon()); UI.nameTip(el, t.text); return el; });
    const finish = b => { picked = b; d.close(); };
    const reorder = (from, to, keys) => { picks.splice(0, picks.length, ...PSE.shapes.moved(picks, from, to)); showBar(); if (keys) bar.children[to].focus(); };
    // What is chosen, in slots like the hotbar's. A press on one takes it out, and dragging one changes the order.
    const showBar = () => {
      const full = picks.map((b, i) => { const el = h('button', { type: 'button', className: slotClass(b), 'aria-label': UI.t('blockpick.remove', UI.shown(b)), onclick: () => press(b) }, icon(b)); tip(el, b); return UI.sortSlot(el, i, picks.length, picks, reorder); });
      bar.replaceChildren(...full, ...Array.from({ length: Math.max(0, Math.min(9, many.most) - full.length) }, (_, i) => UI.sortSlot(h('span', { className: 'slot', 'aria-hidden': 'true' }), full.length + i, full.length, picks, reorder)));
      ok.disabled = !picks.length; ok.textContent = picks.length > 1 ? UI.t('blockpick.done', picks.length) : UI.t('gui.done');
    };
    const press = b => {
      if (off(b)) return;
      if (!many) return finish(b);
      const had = picks.findIndex(p => key(p) === key(b)), old = swap ? picks.indexOf(swap) : -1;
      if (had >= 0) picks.splice(had, 1);
      else if (old >= 0) picks[old] = Object.assign({ ...b }, { instead: swap });
      else if (picks.length >= many.most) { title.textContent = UI.tn('blockpick.at_most', many.most); return; }
      else picks.push(b);
      swap = null;
      for (const s of grid.querySelectorAll('.slot')) s.setAttribute('aria-pressed', String(chosen(slots.get(s))));
      UI.hideTip(); showBar();
    };
    const slots = new WeakMap(); // what each slot in the grid holds
    const slot = b => {
      const el = h('button', { type: 'button', className: slotClass(b), tabIndex: -1, 'aria-label': UI.shown(b), 'aria-pressed': String(chosen(b)), 'aria-disabled': String(off(b)), onclick: () => press(b), ondblclick: () => { if (!many || off(b)) return; if (!chosen(b)) press(b); finish(picks); } }, icon(b));
      slots.set(el, b); tip(el, b);
      return el;
    };
    function list() {
      const words = search.value.toLowerCase().split(/\s+/).filter(Boolean);
      const shown = words.length ? [...first, ...all].filter(b => words.every(w => b.name.toLowerCase().includes(w) || UI.shown(b).toLowerCase().includes(w) || b.say?.includes(w))) : [...(tab === 0 ? first : []), ...all.filter(b => tabOf(b) === tab)];
      heads.forEach((b, i) => b.setAttribute('aria-pressed', String(!words.length && i === tab)));
      title.textContent = words.length ? UI.t('blockpick.search') : tabs[tab].text;
      if (!words.length) opened(tab);
      UI.hideTip();
      const split = !words.length && parts(tab);
      grid.replaceChildren(...(split ? split.flatMap(([text, is]) => { const some = shown.filter(is); return some.length ? [h('h3', {}, text), ...some.map(slot)] : []; }) : shown.length ? shown.map(slot) : [h('p', {}, UI.t('blockpick.nothing_with_that_name'))]));
      const on = grid.querySelector('[aria-pressed=true]') || grid.querySelector('button');
      if (on) on.tabIndex = 0;
      grid.scrollTop = 0;
      if (on) grid.scrollTop = on.offsetTop - grid.offsetTop - grid.clientHeight / 2 + on.offsetHeight / 2;
    }
    search.oninput = list;
    search.onkeydown = e => {
      if (e.key === 'Enter') { e.preventDefault(); if (search.value.trim()) { const can = [...first, ...all].filter(b => !off(b)), hit = B.find(can, search.value) || B.find(can.map(b => ({ name: UI.shown(b), b })), search.value)?.b; if (hit) press(hit); else grid.querySelector('button:not([aria-disabled=true])')?.click(); } }
      if (e.key === 'ArrowDown') { e.preventDefault(); grid.querySelector('button[tabindex="0"]')?.focus(); }
    };
    // The arrow keys walk over the slots.
    grid.onkeydown = e => {
      const slots = [...grid.querySelectorAll('button')], at = slots.indexOf(document.activeElement);
      if (at < 0) return;
      // Up and down go to the slot nearest above or below, as a part of the tab can end in the middle of a row.
      const row = way => {
        const here = slots[at], tops = slots.map(s => s.offsetTop).filter(t => (t - here.offsetTop) * way > 0), top = way > 0 ? Math.min(...tops) : Math.max(...tops);
        if (!tops.length) return way > 0 ? 0 : -at - 1;
        const off = s => Math.abs(s.offsetLeft - here.offsetLeft);
        return slots.indexOf(slots.filter(s => s.offsetTop === top).reduce((a, b) => (off(b) < off(a) ? b : a))) - at;
      };
      const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: row(-1), ArrowDown: row(1), Home: -at, End: slots.length - 1 - at }[e.key];
      if (step == null) return;
      e.preventDefault();
      if (at + step < 0) return search.focus();
      const to = slots[Math.min(slots.length - 1, at + step)];
      slots[at].tabIndex = -1; to.tabIndex = 0; to.focus();
    };
    d.append(h('div', { className: 'bp-tabs', role: 'group', 'aria-label': UI.t('blockpick.groups') }, heads),
      h('div', { className: 'bp-panel' }, h('div', { className: 'bp-top' }, search, title, h('button', { type: 'button', 'aria-label': UI.t('gui.close'), onclick: () => d.close() }, '×')), grid,
        many || count ? h('div', { className: 'bp-foot' }, bar, count && h('label', {}, UI.t('gui.amount'), count), ok) : null));
    if (many) showBar();
    // A press on the dark part around the window closes it.
    const outside = e => [...d.children].every(el => { const r = el.getBoundingClientRect(); return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom; });
    d.onpointerdown = e => { if (e.target === d && outside(e)) d.close(); };
    d.onclose = () => { UI.hideTip(); d.remove(); done({ picked, amount: count ? Math.max(1, Math.min(127, Math.round(+count.value) || 1)) : 1 }); };
    document.body.append(d);
    d.showModal(); list(); search.focus();
  });

  let lastTab = 0;
  // Resolves to the block picked, or null. With many = { picks, from } it is a list of blocks.
  UI.chooseBlock = async (title, now, many = null) => {
    const made = many?.gens ? [HOLOGRAM, starter()] : [];
    const current = now && (now.gen || now.holo ? now : now.id ? stock().by.get(keyOf(now)) : AIR), last = L.TABS.length - 1;
    const { picked } = await UI.slotWindow({ label: title, tabs: groups(), icon: b => (b.off ? itemIcon(b.item) : UI.blockIcon(b)), parts: t => (t === last ? PARTS() : null), slotClass: UI.slotClass, tabOf: b => b.tab ?? last, all: [...stock().list, ...made], first: [],
      off: b => !!b.off || (!many && UI.loneBlock(b)),
      current, at: current?.gen || current?.holo ? last : current?.tab ?? lastTab, key: keyOf, opened: t => { lastTab = t; } }, many && { most: 16, ...many });
    return picked;
  };
  const named = b => (b.holo ? HOLOGRAM : b.gen ? generator(b.gen) : b.id ? stock().by.get(keyOf(b)) || { id: b.id, data: b.data, name: B.name(b.id) } : AIR);
  // Chooses the blocks of a mix together. Those that stay keep their share of it, and one that takes the place of another gets its share.
  UI.chooseBlocks = async ({ blocks, set }, from = null) => {
    const picks = blocks.map(named), got = await UI.chooseBlock(UI.t('gui.blocks'), from, { gens: true, picks, from: from && picks.find(p => keyOf(p) === keyOf(from)) });
    if (!got) return;
    const share = b => blocks.find(x => keyOf(named(x)) === keyOf(b.instead || b))?.pct;
    set(got.map(b => ({ id: b.id, data: b.data, pct: share(b), ...(b.gen && { gen: structuredClone(b.gen) }), ...(b.holo && { holo: true }), ...(b.kind != null && { kind: b.kind }) })));
  };
  UI.namedBlock = named;
  // The button that shows the block in use and opens the window. onPick gets { id, data }.
  // mix, when given, is { blocks, set }: the window then chooses all of them together, and set gets the new list.
  UI.blockPick = (label, now, onPick, mix = null) => {
    const b = named(now);
    const button = h('button', { type: 'button', className: 'b-pick', 'aria-label': `${label}: ${UI.shown(b)}`, 'aria-haspopup': 'dialog', onclick: async () => {
      if (mix) await UI.chooseBlocks(mix, b);
      const got = mix ? null : await UI.chooseBlock(label, b);
      if (got && got !== b) onPick({ id: got.id, data: got.data });
      // Picking makes the panel again, and the keyboard should stay on this block.
      (button.isConnected ? button : [...document.querySelectorAll('.b-pick')].find(x => x.getAttribute('aria-label').startsWith(label + ':')))?.focus({ preventScroll: true });
    } }, UI.blockIcon(b), h('span', {}, UI.shown(b)));
    return button;
  };

  // --- Items ---
  const L = PSE.itemList, V = PSE.variants, K = PSE.villagerkits, itemKey = x => x.id + ':' + x.damage + ':' + (x.brew || x.mob || x.spawns || x.kit?.id || ''), small = id => String(id).replace('minecraft:', '');
  let itemTab = 0;
  // The tabs of the game's menu, for blocks and for items.
  const groups = () => L.TABS.map(([text, id]) => ({ text: UI.nm(text), icon: () => UI.icon(id, 0, { brew: 'water' }) }));
  const itemIcon = x => (x.kit ? UI.icon(x.kit.icon.id, x.kit.icon.damage) : UI.icon(x.id, x.damage, x));
  UI.itemName = (id, damage = 0, of = null) => UI.nm(L.find(id, V.of(id)?.max ? 0 : damage, of)?.name || UI.short(id));
  // Resolves to { picked, amount }: picked is one { id, damage, name }, a list of them with many, or null.
  UI.chooseItem = (label, now, { many = null, amount = null, tab = null } = {}) => {
    // Head, chest, legs and feet open on a tab of their own, and have no use for a chest with a kit.
    const kits = tab == null ? K.picks().map(x => ({ ...x, tab: L.OTHER })) : [], all = [...kits, ...L.all()], current = now?.inside?.length && kits.find(x => x.id === now.id && x.name === now.name) || (now?.id ? L.find(now.id, V.of(now.id)?.max ? 0 : now.damage, now) : null);
    for (const x of all) x.say ||= small(x.id).replace(/_/g, ' ');
    return UI.slotWindow({ label, tabs: groups(), icon: itemIcon, tip: (el, x) => UI.itemTip(el, () => UI.plainItem(x)), tabOf: x => x.tab, all, current, parts: t => (t === L.OTHER && kits.length ? [[UI.t('nav.loadouts'), x => x.kit], [UI.t('gui.other'), x => !x.kit]] : null),
      at: current?.tab ?? tab ?? itemTab, key: itemKey, opened: t => { if (tab == null) itemTab = t; } }, many, amount);
  };
  // An item with nothing special about it. Tools and armor come one to a slot.
  UI.plainItem = (x, count = 1) => (x.kit ? { ...K.chest(x.kit), count } : { id: x.id, damage: x.damage, count: V.of(x.id)?.max ? 1 : count, name: '', lore: [], ench: [], unbreakable: false, potion: [], attrs: [], inside: [], ...(x.brew && { brew: x.brew }), ...(x.mob && { mob: x.mob }), ...(x.spawns && { spawns: x.spawns }) });
  // These mean little until more is said about them, so their own window opens next.
  UI.needsMore = x => /^(minecraft:)?(filled_map|enchanted_book)$/.test(x.id) || (V.isPotion(x.id) && !x.brew);
})();
