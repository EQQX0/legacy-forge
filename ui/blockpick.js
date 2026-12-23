// Choosing a block the way creative mode does it: a window with tabs, a search box and a grid of slots.
(() => {
  const PSE = globalThis.PSE, UI = PSE.ui, { h } = UI, B = PSE.blockInfo;
  const AIR = { id: 0, data: 0, name: 'Air' }, keyOf = b => b.id + ':' + b.data;
  const names = text => new Set(text.split(', '));
  // Every kind of block stands in one tab. What is in none of these is decoration.
  const TABS = [
    ['Building', '45:0', names('Stone, Cobblestone, Stone bricks, Bricks, Planks, Log, Stripped log, Wood, Sandstone, Red sandstone, Quartz, Prismarine, Purpur, Nether bricks, Slab, Double slab, Wooden slab, Double wooden slab, Stairs, Fence, Wall, Infested block, Lapis block, Gold block, Iron block, Diamond block, Emerald block, Coal block, Bookshelf, Obsidian, Glowstone, Sea lantern, End stone, End stone bricks, Hay bale, Bone block, Magma block, Nether wart block, Dried kelp block, Iron bars, Bedrock, Jack o\'lantern')],
    ['Colored', '35:14', names('Glass, Glass pane, Wool, Carpet, Concrete, Concrete powder, Terracotta, Glazed terracotta, Shulker box, Bed, Standing banner, Wall banner')],
    ['Nature', '2:0', names('Grass, Dirt, Leaves, Sapling, Sand, Gravel, Clay, Ice, Snow, Sponge, Tall grass, Flower, Tall flower, Mushroom, Water, Lava, Coral block, Coral, Coral fan, Coral wall fan, Gold ore, Iron ore, Coal ore, Lapis ore, Diamond ore, Redstone ore, Lit redstone ore, Emerald ore, Quartz ore, Cobweb, Dead bush, Wheat, Farmland, Cactus, Sugar cane, Pumpkin, Uncarved pumpkin, Netherrack, Soul sand, Melon, Pumpkin stem, Melon stem, Vines, Mycelium, Lily pad, Nether wart, Cocoa, Carrots, Potatoes, Chorus plant, Chorus flower, Beetroot, Grass path, Kelp, Seagrass, Sea pickle, Bubble column, Turtle egg, Bamboo, Bamboo sapling, Sweet berry bush, Fire')],
    ['Decoration', '58:0', null],
    ['Redstone', '152:0', names('Fence gate, Door, Trapdoor, Pressure plate, Button, Rail, Dispenser, Note block, Sticky piston, Piston, TNT, Redstone wire, Lever, Repeater, Powered repeater, Redstone lamp, Lit redstone lamp, Tripwire hook, Tripwire, Command block, Repeating command block, Chain command block, Trapped chest, Comparator, Powered comparator, Daylight sensor, Inverted daylight sensor, Redstone block, Hopper, Dropper, Slime block, Observer, Lectern')],
  ];
  const tabOf = f => { const i = TABS.findIndex(t => t[2]?.has(f.name)); return i < 0 ? 3 : i; };
  const all = [], place = new Map();
  for (const f of B.families) for (const v of f.variants) { all.push(v); place.set(v, tabOf(f)); }
  TABS[0].first = [AIR];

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
  function draw(g, key) {
    const T = PSE.blockTextures.map, t = T[key] || T[key.split(':')[0]], boxes = form.get(key);
    g.imageSmoothingEnabled = false;
    if (!t) return;
    if (!boxes) return g.drawImage(tile(t[1], 0), 4, 4, 56, 56);
    const A = 1.9, C = 2.1, D = .95, oy = 16 * C;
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
    const key = keyOf(b), item = b.name.toLowerCase().replace(/ \(.*/, '').replace(/ /g, '_'), T = PSE.blockTextures.map;
    if (!b.id) return h('i', { className: 'bp-air', 'aria-hidden': 'true' });
    if (!form.get(key) && PSE.textures.icons[item]) return UI.icon(item);
    if (!T[key] && !T[b.id]) return h('span', { className: 'noicon', 'aria-hidden': 'true' }, b.name.replace(/ \(.*/, ''));
    const cv = h('canvas', { width: 64, height: 64, 'aria-hidden': 'true' });
    load().then(() => {
      if (!pictures.has(key)) { const p = h('canvas', { width: 64, height: 64 }); draw(p.getContext('2d'), key); pictures.set(key, p); }
      cv.getContext('2d').drawImage(pictures.get(key), 0, 0);
    });
    return cv;
  };

  // --- The window ---
  let lastTab = 0;
  // Resolves to the block picked, or null. With many = { picks, from } a press adds or removes a block, and it resolves to the whole
  // list once Done is pressed. from is the block that was pressed to get here: the first other block picked takes its place.
  const MOST = 16;
  UI.chooseBlock = (title, now, many = null) => new Promise(done => {
    const current = now && (now.id ? all.find(b => keyOf(b) === keyOf(now)) : AIR);
    let tab = current?.id ? place.get(current) ?? lastTab : lastTab, picked = null, swap = many?.from || null;
    const picks = many ? [...many.picks] : [], chosen = b => (many ? picks.some(p => keyOf(p) === keyOf(b)) : b === current);
    const bar = many && h('div', { className: 'bp-bar', role: 'group', 'aria-label': 'Chosen blocks' }), ok = many && h('button', { type: 'button', className: 'primary', onclick: () => finish(picks) }, 'Done');
    const d = h('dialog', { className: 'bp', 'aria-label': title }), name = h('p', { className: 'bp-name', 'aria-hidden': 'true' });
    const search = h('input', { type: 'search', placeholder: 'Search', 'aria-label': 'Search blocks' });
    const grid = h('div', { className: 'bp-grid', role: 'group', 'aria-label': 'Blocks' });
    const tabs = TABS.map(([text, icon], i) => h('button', { type: 'button', onclick: () => { tab = i; search.value = ''; list(); } }, UI.blockIcon(all.find(b => keyOf(b) === icon)), h('span', {}, text)));
    const say = b => { name.textContent = (b || (many ? null : current))?.name || ''; };
    const finish = b => { picked = b; d.close(); };
    // What is chosen, as a row of slots under the grid. A press on one takes it out.
    const showBar = () => {
      bar.replaceChildren(...picks.map(b => h('button', { type: 'button', className: 'slot', title: b.name, 'aria-label': 'Remove ' + b.name, onclick: () => press(b) }, UI.blockIcon(b))));
      ok.disabled = !picks.length; ok.textContent = picks.length > 1 ? `Done (${picks.length})` : 'Done';
    };
    const press = b => {
      if (!many) return finish(b);
      const at = picks.findIndex(p => keyOf(p) === keyOf(b)), old = swap ? picks.indexOf(swap) : -1;
      if (at >= 0) picks.splice(at, 1);
      else if (old >= 0) picks[old] = Object.assign({ ...b }, { instead: swap });
      else if (picks.length >= MOST) return UI.toast(`${MOST} blocks at most`);
      else picks.push(b);
      swap = null;
      for (const s of grid.querySelectorAll('.slot')) s.setAttribute('aria-pressed', String(chosen(slots.get(s))));
      showBar();
    };
    const slots = new WeakMap(); // the block of each slot in the grid
    const slot = (b, el) => { slots.set(el, b); return el; };
    function list() {
      const words = search.value.toLowerCase().split(/\s+/).filter(Boolean), air = [AIR];
      const shown = words.length ? [...air, ...all].filter(b => words.every(w => b.name.toLowerCase().includes(w))) : [...(TABS[tab].first || []), ...all.filter(b => place.get(b) === tab)];
      tabs.forEach((b, i) => b.setAttribute('aria-pressed', String(!words.length && i === tab)));
      if (!words.length) lastTab = tab;
      grid.replaceChildren(...(shown.length ? shown.map(b => slot(b, h('button', { type: 'button', className: 'slot', tabIndex: -1, 'aria-label': b.name, 'aria-pressed': String(chosen(b)), onclick: () => press(b), ondblclick: () => { if (!many) return; if (!chosen(b)) press(b); finish(picks); }, onfocus: () => say(b), onpointerenter: () => say(b), onpointerleave: () => say(null) }, UI.blockIcon(b))))
        : [h('p', {}, 'No block with that name.')]));
      const on = grid.querySelector('[aria-pressed=true]') || grid.querySelector('button');
      if (on) on.tabIndex = 0;
      grid.scrollTop = 0;
      if (on) grid.scrollTop = on.offsetTop - grid.offsetTop - grid.clientHeight / 2 + on.offsetHeight / 2;
      say(null);
    }
    search.oninput = list;
    search.onkeydown = e => {
      if (e.key === 'Enter') { e.preventDefault(); if (search.value.trim()) { const hit = B.find([AIR, ...all], search.value); if (hit) press(hit); else grid.querySelector('button')?.click(); } }
      if (e.key === 'ArrowDown') { e.preventDefault(); grid.querySelector('button[tabindex="0"]')?.focus(); }
    };
    // The arrow keys walk over the slots.
    grid.onkeydown = e => {
      const slots = [...grid.querySelectorAll('button')], at = slots.indexOf(document.activeElement);
      if (at < 0) return;
      const wide = slots.filter(s => s.offsetTop === slots[0].offsetTop).length, step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -wide, ArrowDown: wide, Home: -at, End: slots.length - 1 - at }[e.key];
      if (step == null) return;
      e.preventDefault();
      if (at + step < 0) return search.focus();
      const to = slots[Math.min(slots.length - 1, at + step)];
      slots[at].tabIndex = -1; to.tabIndex = 0; to.focus();
    };
    d.append(h('div', { className: 'bp-top' }, h('h2', {}, title), search, h('button', { type: 'button', 'aria-label': 'Close', onclick: () => d.close() }, '×')),
      h('div', { className: 'bp-tabs', role: 'group', 'aria-label': 'Kinds of blocks' }, tabs), grid, many ? h('div', { className: 'bp-foot' }, bar, name, ok) : name);
    if (many) showBar();
    // A press on the dark part around the window closes it.
    d.onpointerdown = e => { if (e.target === d) { const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close(); } };
    d.onclose = () => { d.remove(); done(picked); };
    document.body.append(d);
    d.showModal(); list(); search.focus();
  });
  const named = b => (b.id ? all.find(x => keyOf(x) === keyOf(b)) || { id: b.id, data: b.data, name: B.name(b.id) } : AIR);
  // Chooses the blocks of a mix together. Those that stay keep their share of it, and one that takes the place of another gets its share.
  UI.chooseBlocks = async ({ blocks, set }, from = null) => {
    const picks = blocks.map(named), got = await UI.chooseBlock('Blocks', from, { picks, from: from && picks.find(p => keyOf(p) === keyOf(from)) });
    if (!got) return;
    const share = b => blocks.find(x => keyOf(named(x)) === keyOf(b.instead || b))?.pct;
    set(got.map(b => ({ id: b.id, data: b.data, pct: share(b) })));
  };
  // The button that shows the block in use and opens the window. onPick gets { id, data }.
  // mix, when given, is { blocks, set }: the window then chooses all of them together, and set gets the new list.
  UI.blockPick = (label, now, onPick, mix = null) => {
    const b = named(now);
    const button = h('button', { type: 'button', className: 'b-pick', 'aria-label': `${label}: ${b.name}`, 'aria-haspopup': 'dialog', onclick: async () => {
      if (mix) await UI.chooseBlocks(mix, b);
      const got = mix ? null : await UI.chooseBlock(label, b);
      if (got && got !== b) onPick({ id: got.id, data: got.data });
      // Picking makes the panel again, and the keyboard should stay on this block.
      (button.isConnected ? button : [...document.querySelectorAll('.b-pick')].find(x => x.getAttribute('aria-label').startsWith(label + ':')))?.focus({ preventScroll: true });
    } }, UI.blockIcon(b), h('span', {}, b.name));
    return button;
  };
})();
