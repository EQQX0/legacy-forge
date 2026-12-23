(() => {
  const PSE = globalThis.PSE, UI = PSE.ui, { h } = UI, S = UI.state, P = PSE.players, E = PSE.entities, W = PSE.world;
  const { edit, label, playerFiles } = UI.kit2;
  const A = () => S.session.archive;
  const DIMS = [
    { id: 0, name: 'Overworld', file: 'entities.dat' },
    { id: -1, name: 'Nether', file: 'DIM-1entities.dat' },
    { id: 1, name: 'The End', file: 'DIM1/entities.dat' },
  ];
  const M = (S.map = { dim: 0, hide: new Set(), sel: null, view: null, tool: 'move' });
  const KINDS = [['player', 'Players'], ['villager', 'Villagers'], ['animal', 'Animals'], ['monster', 'Monsters'], ['decor', 'Frames and paintings'], ['other', 'Other']];
  const kindOf = id => {
    const s = id.replace('minecraft:', '');
    if (/villager(?!_golem)/.test(s) && !/zombie/.test(s)) return 'villager';
    if (/^(item_frame|painting|armor_stand|leash_knot)$/.test(s)) return 'decor';
    if (/giant|zombie|skeleton|creeper|spider|slime|magma|witch|blaze|ghast|enderman|endermite|silverfish|guardian|husk|stray|drowned|phantom|shulker|wither|dragon|vex|evok|vindicat|illager/.test(s)) return 'monster';
    if (/pig|cow|sheep|chicken|horse|donkey|mule|wolf|ocelot|cat|rabbit|llama|parrot|bat|squid|polar|mooshroom|cod|salmon|fish|turtle|dolphin|panda|fox|bee|golem|snowman/.test(s)) return 'animal';
    return 'other';
  };
  // The block textures the map draws close up, the same strip the 3D view uses.
  if (PSE.blockTextures && globalThis.Image) {
    const img = new Image();
    img.onload = () => {
      const g = h('canvas', { width: 16, height: img.height }).getContext('2d', { willReadFrequently: true });
      g.drawImage(img, 0, 0);
      PSE.mappaint.textures(g.getImageData(0, 0, 16, img.height).data);
    };
    img.src = 'data:image/png;base64,' + PSE.blockTextures.png;
  }
  // Both maps leave out what is above this height, so a roof such as the Nether's does not cover the world. 255 leaves out nothing.
  // The control at its top leaves out nothing either: a save can have blocks on top of the roof.
  UI.lid = dim => {
    const b = S.blocks;
    if (!b) return 255;
    const v = (b.lids ||= {})[dim] ??= b.world.under(dim);
    return v >= (b.highs?.[dim] ?? 255) ? 255 : v;
  };
  // The control for it. A world with a roof is 128 blocks high, any other 256.
  UI.lidField = dim => {
    const b = S.blocks;
    if (!b?.world.count(dim)) return null;
    UI.lid(dim);
    const high = (b.highs ||= {})[dim] ??= b.lids[dim] === 255 ? 255 : 127;
    const box = h('input', { type: 'number', min: 1, max: high, step: 1, value: S.blocks.lids[dim] });
    const field = UI.slide(box, high, 'Hide above height'), el = h('div', { className: 'f wm-lid' }, 'Hide above', field);
    let timer = 0;
    field.addEventListener('change', e => {
      const v = Math.max(1, Math.min(high, Math.round(+box.value) || S.blocks.lids[dim])), which = e.target.type;
      clearTimeout(timer);
      // Held arrow keys send many changes: the maps are drawn again after the last one.
      timer = setTimeout(() => {
        if (!el.isConnected || v === S.blocks?.lids[dim]) return;
        S.blocks.lids[dim] = v; UI.render();
        document.querySelector(`.wm-lid input[type=${which}]`)?.focus();
      }, 200);
    });
    return el;
  };
  // The terrain picture for one dimension, one pixel per block. Both flat maps draw it, and it is made again only when the blocks have changed.
  UI.mapPicture = dim => {
    const b = S.blocks;
    if (!b || !b.world.count(dim)) return null;
    const lid = UI.lid(dim), stamp = b.world.stamp() + ':' + PSE.mappaint.version() + ':' + lid;
    if (b.pictures[dim]?.stamp === stamp) return b.pictures[dim];
    const map = PSE.mappaint.paint([...b.world.columns(dim, PSE.mappaint.hides, lid)]), { x, z, w, tops } = map;
    const cv = h('canvas', { className: 'wm-terrain', width: w, height: map.h });
    cv.getContext('2d').putImageData(new ImageData(map.pixels, w, map.h), 0, 0);
    map.pixels = null; // the canvas holds them now
    // The height of the highest block in a column, or -1 where there is none.
    const top = (px, pz) => (px >= x && pz >= z && px < x + w && pz < z + map.h ? tops[(pz - z) * w + px - x] : -1);
    return (b.pictures[dim] = { stamp, dim, cv, x, z, map, top, made: [...b.world.places(dim)].filter(p => p[2]).length, tiles: new Map() });
  };
  // Close up, the chunks in view are drawn with their textures over the plain picture, a few at a time so that moving stays smooth.
  // g is a canvas of the given size, with "scale" of its pixels to a block and the block v.x, v.z in its middle. Says whether some are still to be made.
  UI.mapDetail = (pic, g, v, wide, high, scale) => {
    if (!pic || !PSE.blockTextures || !PSE.mappaint.version() || scale < 10 || v.s < 6) return false;
    const sx = x => Math.round(wide / 2 + (x - v.x) * scale), sz = z => Math.round(high / 2 + (z - v.z) * scale), from = performance.now();
    const x0 = Math.floor((v.x - wide / 2 / scale) / 16), x1 = Math.floor((v.x + wide / 2 / scale) / 16), z0 = Math.floor((v.z - high / 2 / scale) / 16), z1 = Math.floor((v.z + high / 2 / scale) / 16);
    g.imageSmoothingEnabled = scale < 16;
    let waiting = false, made = 0;
    for (let cz = z0; cz <= z1; cz++) for (let cx = x0; cx <= x1; cx++) {
      const key = cx + ',' + cz;
      if (!pic.map.at.has(key)) continue;
      let tile = pic.tiles.get(key);
      if (!tile) {
        if (made && performance.now() - from > 12) { waiting = true; continue; }
        const pixels = PSE.mappaint.detail(pic.map, cx, cz, (x, y, z) => S.blocks.world.get(pic.dim, x, y, z));
        tile = h('canvas', { width: 256, height: 256 });
        tile.getContext('2d').putImageData(new ImageData(pixels, 256, 256), 0, 0);
        made++;
      }
      // The ones drawn longest ago go first when there are too many.
      pic.tiles.delete(key); pic.tiles.set(key, tile);
      g.drawImage(tile, sx(cx * 16), sz(cz * 16), sx(cx * 16 + 16) - sx(cx * 16), sz(cz * 16 + 16) - sz(cz * 16));
    }
    for (const key of pic.tiles.keys()) { if (pic.tiles.size <= Math.max(200, (x1 - x0 + 1) * (z1 - z0 + 1))) break; pic.tiles.delete(key); }
    return waiting;
  };
  // How far the pointer is from the middle of a map.
  const fromMiddle = (el, e) => { const r = el.getBoundingClientRect(); return [e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2]; };
  // Closer or farther, keeping the block under the pointer (e) where it is. Without a pointer the middle stays.
  UI.mapZoom = (stage, v, k, e, max = 40) => {
    const s = Math.max(.15, Math.min(max, v.s * k));
    if (e) { const [x, z] = fromMiddle(stage, e); v.x += x / v.s - x / s; v.z += z / v.s - z / s; }
    v.s = s;
  };
  // The wheel, two fingers and the keyboard, the same on both flat maps. drop() forgets a one finger drag when a second finger lands.
  UI.mapControls = (stage, v, { max, redraw, drop }) => {
    const zoom = (k, e) => { UI.mapZoom(stage, v, k, e, max); redraw(); };
    stage.addEventListener('wheel', e => {
      e.preventDefault();
      // A notch of a mouse wheel is 100; a pinch on a touchpad comes as many small steps with Ctrl.
      const d = e.deltaY * (e.deltaMode ? 33 : 1) * (e.ctrlKey ? 5 : 1);
      if (d) zoom(1.2 ** (-Math.max(-300, Math.min(300, d)) / 100), e);
    }, { passive: false });
    const fingers = new Map();
    let two = false;
    const both = () => { const [a, b] = [...fingers.values()]; return { clientX: (a.clientX + b.clientX) / 2, clientY: (a.clientY + b.clientY) / 2, gap: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) }; };
    // Caught on the way in, so that nothing on the map takes two fingers for a drag of its own.
    stage.addEventListener('pointerdown', e => {
      if (e.pointerType !== 'touch') return;
      if (e.isPrimary) { fingers.clear(); two = false; }
      fingers.set(e.pointerId, e);
      if (fingers.size < 2) return;
      if (!two) { two = true; drop(); }
      e.stopImmediatePropagation();
    }, true);
    stage.addEventListener('pointermove', e => {
      if (!fingers.has(e.pointerId)) return;
      const was = fingers.size > 1 && both();
      fingers.set(e.pointerId, e);
      if (!two) return;
      e.stopImmediatePropagation();
      if (!was) return;
      const now = both();
      v.x -= (now.clientX - was.clientX) / v.s; v.z -= (now.clientY - was.clientY) / v.s;
      zoom(now.gap / (was.gap || 1), now);
    }, true);
    for (const type of ['pointerup', 'pointercancel']) stage.addEventListener(type, e => { if (fingers.delete(e.pointerId) && two) e.stopImmediatePropagation(); }, true);
    stage.tabIndex = 0;
    stage.addEventListener('keydown', e => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (d) { e.preventDefault(); v.x += d[0] * 40 / v.s; v.z += d[1] * 40 / v.s; redraw(); }
      else if (e.key === '+' || e.key === '=') zoom(1.5);
      else if (e.key === '-') zoom(1 / 1.5);
    });
  };
  const round = n => Math.round(n * 10) / 10;
  // Where the world ends, in blocks: [west, north, east, south]. The End has no size in the save, so its saved chunks are used.
  function edges(dim, L) {
    if (dim !== 1 && L.XZSize) {
      const chunks = dim === -1 ? Math.ceil(L.XZSize / (L.HellScale || 3)) : L.XZSize, lo = -Math.floor(chunks / 2) * 16;
      return [lo, lo, lo + chunks * 16, lo + chunks * 16];
    }
    if (!S.blocks?.world.count(dim)) return null;
    const c = [...S.blocks.world.surfaces(dim)], xs = c.map(k => k.x), zs = c.map(k => k.z);
    return [Math.min(...xs) * 16, Math.min(...zs) * 16, (Math.max(...xs) + 1) * 16, (Math.max(...zs) + 1) * 16];
  }

  function things(d) {
    const out = [];
    if (!M.hide.has('player')) for (const f of playerFiles()) {
      const p = P.read(A().get(f));
      if (p.dim === d.id && p.pos.length === 3) out.push({ key: f, file: f, player: true, title: label(f), health: p.health, maxHealth: p.maxHealth, pos: p.pos, icon: 'mob/player' });
    }
    if (A().has(d.file)) E.list(E.read(A().get(d.file))).forEach((m, i) => {
      if (m.pos.length !== 3 || M.hide.has(kindOf(m.id))) return;
      const short = m.id.replace('minecraft:', '');
      out.push({ key: `e${i}:${m.id}`, index: i, id: m.id, opts: E.options(m.ref), gear: E.gear(m.ref), villager: UI.villagers.isVillager(m.id) ? E.villager(m.ref) : null, title: (short === 'area_effect_cloud' ? 'Hologram' : UI.short(m.id)) + (m.name ? ` "${UI.plain(m.name)}"` : ''), pos: m.pos, icon: short === 'giant' ? 'mob/zombie' : short === 'ender_crystal' ? 'end_crystal' : short === 'area_effect_cloud' ? 'name_tag' : PSE.textures.icons['mob/' + short] ? 'mob/' + short : short });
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

  function change(d, t, label, fn) {
    edit(label, a => {
      const c = E.read(a.get(d.file));
      fn(c, E.list(c)[t.index].ref);
      a.set(d.file, E.write(c));
    });
  }
  const GEAR = [['head', 'Helmet', 103], ['chest', 'Chestplate', 102], ['legs', 'Leggings', 101], ['feet', 'Boots', 100], ['hand', 'Main hand', 0], ['offhand', 'Off hand', -106]];
  // Six slots for what a mob wears and holds. get() returns the current items, set(key, item or null) stores one.
  function gearSlots(get, set) {
    return h('div', { className: 'wm-gear', role: 'group', 'aria-label': 'Armor and held items' }, GEAR.map(([k, text, slot]) => {
      const it = get()[k], what = it ? UI.plain(it.name) || UI.itemName(it.id, it.damage, it) : 'Empty';
      const b = h('button', { type: 'button', className: 'slot' + (it?.ench?.length ? ' ench' : ''), title: it ? '' : `${text}: ${what}`, 'aria-label': `${text}: ${what}`,
        onclick: async () => {
          const r = await UI.itemDialog(it || undefined, slot);
          if (r) set(k, r.remove ? null : r);
        } }, it ? UI.icon(it.id, it.damage, it) : null);
      UI.itemTip(b, () => it);
      return h('div', { className: 'wm-gear-cell' }, b, h('span', {}, text));
    }));
  }
  const heartsOf = o => (o.health ?? o.maxHealth) != null ? UI.hearts(o.health ?? o.maxHealth, o.maxHealth) : '';
  function entityOptions(d, t) {
    const o = t.opts, name = h('input', { value: o.name, placeholder: 'No name' }), half = o.health == null ? '' : String(Math.round(o.health * 50) / 100), hp = h('input', { type: 'number', min: .5, max: 512, step: 'any', value: half, placeholder: 'Normal' });
    const boxes = {};
    const flags = [['Invulnerable', 'Cannot be hurt'], ['NoAI', 'Frozen (no AI)'], ['Silent', 'Silent'], ['NoGravity', 'No gravity'], ['CustomNameVisible', 'Always show name'], ['Invisible', 'Invisible'], ['Small', 'Small'], ['baby', 'Baby']].filter(([k]) => (k !== 'baby' || E.canBaby(t.id)) && (k !== 'Small' || t.id === 'minecraft:armor_stand'))
      .map(([k, text]) => h('label', { className: 'check' }, boxes[k] = h('input', { type: 'checkbox', role: 'switch', checked: o[k] }), text));
    const save = () => {
      const ch = {};
      if (name.value !== o.name) ch.name = name.value;
      if (hp.value !== '' && hp.value !== half) ch.health = hp.value * 2;
      for (const [k, b] of Object.entries(boxes)) if (b.checked !== o[k]) ch[k] = b.checked;
      if (!Object.keys(ch).length) return;
      change(d, t, `Changed ${t.title}`, (c, ref) => E.setOptions(ref, ch));
    };
    for (const f of [name, hp, ...Object.values(boxes)]) f.onchange = () => setTimeout(save);
    return [UI.field('Name', name), ...(o.alive ? [heartsOf(o), UI.field('Hearts', hp)] : []), h('div', { className: 'wm-flags' }, flags),
      h('div', { className: 'row' },
        h('button', { type: 'button', onclick: () => change(d, t, `Copied ${t.title}`, (c, ref) => E.duplicate(c, ref)) }, 'Make a copy')),
      ...(kindOf(t.id) === 'decor' && t.id !== 'minecraft:armor_stand' ? [] : [h('h3', {}, 'Armor and held items'),
        gearSlots(() => t.gear, (k, item) => change(d, t, `Changed what ${t.title} wears or holds`, (c, ref) => E.setGear(ref, { ...E.gear(ref), [k]: item })))])];
  }
  // A teleport block can carry a comment: a hologram one block above it, found again by its spot.
  const tagSpot = p => [p[0] + .5, p[1] + 1, p[2] + .5];
  // The comment now above the teleport block at p, without its color code.
  const gateTagText = (d, p) => {
    const at = tagSpot(p), e = A().has(d.file) && E.list(E.read(A().get(d.file))).find(e => e.id === 'minecraft:area_effect_cloud' && e.pos.every((n, i) => Math.abs(n - at[i]) < .01));
    return e ? UI.plain(e.name) : '';
  };
  function gateTag(d, p, text, to, change = edit) {
    if (!A().has(d.file)) return;
    const at = tagSpot(p), end = to && tagSpot(to);
    const found = c => E.list(c).find(e => e.id === 'minecraft:area_effect_cloud' && e.pos.every((n, i) => Math.abs(n - at[i]) < .01));
    if (!text && !E.list(E.read(A().get(d.file))).some(e => e.id === 'minecraft:area_effect_cloud' && e.pos.every((n, i) => Math.abs(n - at[i]) < .01))) return;
    change(end ? `Moved the comment above the teleport block to ${to.join(' ')}` : text ? `Comment above the teleport block at ${p.join(' ')}` : `Removed the comment above the teleport block at ${p.join(' ')}`, a => {
      const c = E.read(a.get(d.file)), old = found(c);
      if (end) { if (old) E.move(c, old.ref, end); }
      else {
        if (old) E.remove(c, old.ref);
        if (text) E.add(c, { id: 'minecraft:area_effect_cloud', pos: at, name: '§f' + text, hologram: true });
      }
      a.set(d.file, E.write(c));
    });
  }
  // The same for the full screen editor, which follows a change by itself: making the page again would end full screen.
  UI.gateTag = {
    can: dim => A().has(DIMS.find(d => d.id === dim).file),
    text: (dim, p) => gateTagText(DIMS.find(d => d.id === dim), p),
    set: (dim, p, text) => gateTag(DIMS.find(d => d.id === dim), p, text, null, (label, fn) => S.session.edit(label, fn)),
  };
  // The colors a hologram can have, for a dropdown.
  const TEXT_COLORS = 'Black,Dark blue,Dark green,Dark aqua,Dark red,Purple,Gold,Gray,Dark gray,Blue,Green,Aqua,Red,Pink,Yellow,White'.split(',').map((name, i) => ({ id: PSE.catalog.colorCodes[i].code, name }));
  let seen = {};
  UI.holograms = {
    COLORS: TEXT_COLORS, can: UI.gateTag.can,
    // Read again only when the save has changed.
    list(dim) {
      const { file } = DIMS.find(d => d.id === dim), key = file + S.session.edits();
      if (seen.session !== S.session || seen.key !== key) seen = { session: S.session, key, list: A().has(file) ? E.holograms(E.read(A().get(file))).map(({ pos, name }) => ({ pos, name })) : [] };
      return seen.list;
    },
    set(dim, was, now) {
      const { file } = DIMS.find(d => d.id === dim), text = UI.plain((now || was).name);
      S.session.edit(`${!was ? 'Added' : now ? 'Changed' : 'Removed'} hologram "${text}"`, a => { const c = E.read(a.get(file)); E.setHologram(c, was, now); a.set(file, E.write(c)); });
    },
  };
  function blockPanel(d, box, redraw) {
    const b = S.blocks, w = b.world, B = PSE.blockInfo;
    // What is typed or clicked lives in box, so a click on the map does not wipe the other point.
    const fields = key => [0, 1, 2].map(k => {
      const i = h('input', { type: 'number', step: 1, min: k === 1 ? 0 : -2560, max: k === 1 ? 255 : 2560, value: box[key]?.[k] ?? '' });
      i.oninput = () => { (box[key] ||= [null, null, null])[k] = i.value === '' ? null : Math.round(+i.value); redraw(); };
      return i;
    });
    const at = fields('from'), to = fields('to');
    const on = !!box.from && box.from.every(v => v != null) && w.get(d.id, ...box.from).id === 209;
    const comment = h('input', { placeholder: 'Shown above the block', maxLength: 60, value: on ? gateTagText(d, box.from) : box.comment || '' });
    comment.oninput = () => { if (!on) box.comment = comment.value; };
    // A block that is already placed saves its comment as soon as you leave the box. Empty removes it.
    if (on) comment.onchange = () => gateTag(d, box.from, comment.value.trim());
    const read = list => (list.some(i => i.value === '') ? null : list.map(i => Math.round(+i.value)));
    const done = msg => { b.pictures = {}; UI.toast(msg); UI.render(); };
    const place = () => {
      const p = read(at), q = read(to);
      if (!p) return UI.toast('Click the map where the teleport block goes');
      if (!q) return UI.toast('Type where it should send you: X, Y and Z');
      const here = w.get(d.id, ...p).id;
      if (here && here !== 209) return UI.toast(`There is ${B.name(here).toLowerCase()} there already. Try one block higher.`);
      try {
        if (!w.teleport(d.id, p, q)) return UI.toast('That spot is outside your saved world');
      } catch (e) { return UI.toast(e.message); }
      gateTag(d, p, comment.value.trim());
      done(`Teleport block placed. It sends you to ${q.join(' ')}`);
    };
    const remove = () => {
      const p = read(at);
      if (!p || w.get(d.id, ...p).id !== 209) return UI.toast('There is no teleport block at those coordinates');
      try { w.fill(d.id, p, p, 0, 0); } catch (e) { return UI.toast(e.message); }
      gateTag(d, p, '');
      done('Teleport block removed');
    };
    const dest = on ? w.destination(d.id, ...box.from) : null;
    return [h('h2', {}, 'Teleport blocks'),
      h('p', {}, on ? `There is a teleport block here${dest ? `. It sends players to ${dest.join(' ')}` : ''}.` : !box.from ? 'Left click the map for the start (blue).' : !box.to ? 'Now right click where it should send players (red).' : 'Both points are set. Press Place teleport block.'),
      h('ul', { className: 'wm-keys' }, h('li', {}, h('i', { className: 'wm-dot wm-dot-a' }), 'Left click: start'), h('li', {}, h('i', { className: 'wm-dot wm-dot-b' }), 'Right click: end')),
      h('h3', {}, 'Teleport block at'),
      h('div', { className: 'wm-xyz' }, UI.field('X', at[0]), UI.field('Y', at[1]), UI.field('Z', at[2])),
      h('h3', {}, 'Sends players to'),
      h('div', { className: 'wm-xyz' }, UI.field('X', to[0]), UI.field('Y', to[1]), UI.field('Z', to[2])),
      UI.field('Comment (optional)', comment),
      h('div', { className: 'row wm-tp-actions' },
        on ? null : h('button', { type: 'button', className: 'primary', onclick: place }, 'Place teleport block'),
        h('button', { type: 'button', className: 'danger', onclick: remove }, 'Remove teleport block'),
        h('button', { type: 'button', disabled: !w.edits(), onclick: () => { w.undo(); done('Undid the last change'); } }, 'Undo'))];
  }

  // Left click is the start, right click the end. p is the block clicked, next is the empty spot beside it.
  function choose(d, box, p, next, button) {
    const w = S.blocks.world;
    if (button === 2) box.to = next;
    else if (w.get(d.id, ...p).id === 209) { box.from = p; box.to = w.destination(d.id, ...p); }
    else box.from = next;
  }

  // Health, size and gear for a mob that is about to be added. Returns the form and a reader for its values.
  function mobExtras() {
    const num = (placeholder, min, max) => h('input', { type: 'number', min, max, placeholder });
    const health = num('Normal', .5, 512), size = num('Normal', 0, 16), row = h('div', {}), gear = {}, slots = h('div', {});
    const paint = () => slots.replaceChildren(gearSlots(() => gear, (k, item) => { gear[k] = item; paint(); }));
    paint();
    const sizeField = UI.field('Size', size);
    const form = h('details', { className: 'wm-more', open: true }, h('summary', {}, 'Armor, held items, hearts'),
      h('div', { className: 'wm-more-fields' }, slots, row, UI.field('Hearts', health), sizeField));
    health.step = 'any';
    // The hearts it will have: the ones typed, or the normal ones of this mob.
    let mob = '';
    const count = () => { const hp = +health.value > 0 ? PSE.limits.health(health.value * 2) : E.normalHealth(mob, size.value === '' ? null : +size.value); row.replaceChildren(hp == null ? '' : UI.hearts(hp, hp)); };
    health.oninput = size.oninput = count;
    const setMob = id => { mob = id; count(); };
    const read = () => ({ health: +health.value * 2 || null, size: size.value === '' ? null : +size.value, gear });
    return { form, read, sizeField, setMob };
  }

  // Buildings are worked on from this page too: the same row of tools switches to them.
  const TOOLS = [['move', 'Players and mobs'], ['blocks', 'Teleport blocks'], ['edit', 'Edit blocks'], ['import', 'Add a building'], ['export', 'Copy a building'], ['picture', 'Image converter']];
  const BUILD = new Set(['edit', 'import', 'export', 'picture']);
  UI.mapTool = k => { M.tool = k; M.sel = null; UI.render(); };
  // The 3D view stays on while you change tools. Players and mobs have no 3D view, so that one goes back to the flat map.
  const toolRow = tool => h('div', { className: 'row wm-tools', role: 'group', 'aria-label': 'Tool' }, TOOLS.map(([k, text]) =>
    h('button', { type: 'button', className: tool === k ? 'primary' : '', 'aria-pressed': String(tool === k), onclick: () => {
      const in3d = M.tool === '3d' || (BUILD.has(M.tool) && M.see3d);
      M.see3d = in3d && BUILD.has(k);
      if (in3d && k === 'blocks') { M.back = 'blocks'; return UI.mapTool('3d'); }
      UI.mapTool(k);
    } }, text)));
  function page() {
    if (BUILD.has(M.tool) && S.blocks?.world) return UI.buildPage(M.tool, toolRow(M.tool), M);
    const dims = DIMS.filter(d => d.id === 0 || A().has(d.file));
    const d = dims.find(x => x.id === M.dim) || dims[0];
    const all = things(d), L = W.readLevel(A().get('level.dat'));
    if (!all.some(t => t.key === M.sel)) M.sel = null;

    const pic = UI.mapPicture(d.id);
    // Everything there is to see: the ground and whoever stands on it.
    const fit = (wide = 380, tall = 380) => {
      const xs = all.map(t => t.pos[0]), zs = all.map(t => t.pos[2]);
      if (pic) { xs.push(pic.x, pic.x + pic.cv.width); zs.push(pic.z, pic.z + pic.cv.height); }
      if (!xs.length) return { x: 0, z: 0, s: 4 };
      // A spread of thousands of entities is too long to hand to Math.min in one go.
      const lo = list => list.reduce((a, b) => Math.min(a, b)), hi = list => list.reduce((a, b) => Math.max(a, b));
      const [a, b, c, e] = [lo(xs), hi(xs), lo(zs), hi(zs)];
      return { x: (a + b) / 2, z: (c + e) / 2, s: Math.max(.15, Math.min(12, wide / (b - a + 16), tall / (e - c + 16))) };
    };
    const v = (M.view ||= d.id === 0 ? { x: L.SpawnX, z: L.SpawnZ, s: 4 } : fit());
    const world = h('div', { className: 'wm-world' });
    const close = h('canvas', { className: 'wm-detail', 'aria-hidden': 'true' });
    if (pic) world.append(pic.cv, close);
    const hasBlocks = !!S.blocks?.world.count(d.id);
    const tool = hasBlocks ? M.tool : 'move';
    const edge = edges(d.id, L), border = edge && h('span', { className: 'wm-edge' }, h('b', {}, 'End of the map'));
    if (border) world.append(border);
    const box = ((M.box ||= {})[d.id] ||= {}), ends = { from: h('span', { className: 'wm-end wm-end-a', hidden: true }, h('b', {}, 'Start')), to: h('span', { className: 'wm-end wm-end-b', hidden: true }, h('b', {}, 'End')) };
    world.append(ends.from, ends.to);
    const cursor = h('span', { className: 'wm-cursor', hidden: true });
    world.append(cursor);
    // The chunk under the pointer, and what Locate found.
    const chunkBox = h('span', { className: 'wm-chunk', hidden: true }), foundBox = h('span', { className: 'wm-found', hidden: true });
    world.append(chunkBox, foundBox);
    let over = null;
    const topAt = (x, z) => {
      const y = pic ? pic.top(x, z) : -1;
      return y < 0 ? null : { y, ...S.blocks.world.get(d.id, x, y, z) };
    };
    const aimed = e => {
      const r = stage.getBoundingClientRect();
      return [v.x + (e.clientX - r.left - r.width / 2) / v.s, v.z + (e.clientY - r.top - r.height / 2) / v.s];
    };
    const outline = () => {
      const f = M.found?.dim === d.id ? M.found : null;
      foundBox.hidden = !f;
      if (f) { place(foundBox, f.x + f.size / 2, f.z + f.size / 2); foundBox.style.width = foundBox.style.height = `${Math.max(14, f.size * v.s)}px`; }
      cursor.hidden = chunkBox.hidden = !over;
      if (!over) return;
      place(chunkBox, (over[0] >> 4) * 16 + 8, (over[1] >> 4) * 16 + 8);
      chunkBox.style.width = chunkBox.style.height = `${16 * v.s}px`;
      place(cursor, over[0] + .5, over[1] + .5);
      cursor.style.width = cursor.style.height = `${Math.max(8, v.s)}px`;
    };
    const stage = h('div', { className: 'wm-stage', role: 'application', 'aria-label': 'World map seen from above. Drag to look around.' }, world);
    // What the pointer is over: its chunk and block, the top block there and the biome.
    const tip = h('div', { className: 'wm-tip', hidden: true });
    let grid = null, gridOf = '';
    const biomeAt = (x, z) => {
      const key = (x >> 4) + ',' + (z >> 4);
      if (key !== gridOf) { gridOf = key; grid = S.blocks?.world.biomes(d.id, x >> 4, z >> 4) || null; }
      const n = grid ? grid[(z & 15) * 16 + (x & 15)] : 255; // 255: not worked out by the game yet
      return n === 255 ? null : PSE.biomes.name(n);
    };
    const showTip = (e, top) => {
      const [x, z] = over, state = top && PSE.blockState.describe(top.id, top.data), biome = top && biomeAt(x, z);
      tip.replaceChildren(...[`Block ${x}, ${z}`, `Chunk ${x >> 4}, ${z >> 4}`, top && `${PSE.blockState.variant(top.id, top.data)}, Y ${top.y}`, state, biome && `Biome: ${biome}`].filter(Boolean).map(text => h('div', {}, text)));
      tip.hidden = false;
      const r = stage.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top, w = tip.offsetWidth, high = tip.offsetHeight;
      tip.style.left = `${px + 16 + w > r.width - 4 ? Math.max(4, px - 16 - w) : px + 16}px`;
      tip.style.top = `${py + 16 + high > r.height - 4 ? Math.max(4, py - 16 - high) : py + 16}px`;
    };
    stage.append(tip);
    // Goes to a block or a chunk and marks it.
    const L3 = (M.locate ||= { mode: 'block', x: '', z: '' });
    const kind = UI.select([{ id: 'block', name: 'Block' }, { id: 'chunk', name: 'Chunk' }], L3.mode);
    kind.onchange = () => { L3.mode = kind.value; };
    const [lx, lz] = ['x', 'z'].map(k => h('input', { type: 'number', step: 1, value: L3[k], oninput: e => { L3[k] = e.target.value; } }));
    const locate = () => {
      if (lx.value === '' || lz.value === '') return UI.toast('Type X and Z first');
      const size = kind.value === 'chunk' ? 16 : 1, [x, z] = [lx, lz].map(i => Math.round(+i.value) * size);
      M.found = { dim: d.id, x, z, size };
      Object.assign(v, { x: x + size / 2, z: z + size / 2, s: Math.max(v.s, size > 1 ? 6 : 14) });
      draw();
    };
    for (const i of [lx, lz]) i.addEventListener('keydown', e => { if (e.key === 'Enter') locate(); });
    const finder = h('div', { className: 'row wm-locate', role: 'group', 'aria-label': 'Locate' }, UI.field('Locate', kind), UI.field('X', lx), UI.field('Z', lz), h('button', { type: 'button', onclick: locate }, 'Go'));
    const where = h('p', { className: 'dim wm-where' }, tool === 'blocks' ? 'North is up. Left click for the start, right click for where it sends players.' : 'North is up. Drag a head to move it. Tap an empty spot to add a mob there.');
    const marks = new Map();
    const place = (el, x, z) => {
      el.style.left = `calc(50% + ${(x - v.x) * v.s}px)`;
      el.style.top = `calc(50% + ${(z - v.z) * v.s}px)`;
    };
    const draw = () => {
      for (const [el, pos] of marks) {
        place(el, pos[0], pos[2]);
        if (el.className === 'wm-gate') el.style.width = el.style.height = `${Math.max(12, v.s)}px`;
      }
      if (pic) { pic.cv.style.left = `calc(50% + ${(pic.x - v.x) * v.s}px)`; pic.cv.style.top = `calc(50% + ${(pic.z - v.z) * v.s}px)`; pic.cv.style.width = `${pic.cv.width * v.s}px`; }
      if (border) {
        place(border, edge[0], edge[1]);
        border.style.width = `${(edge[2] - edge[0]) * v.s}px`;
        border.style.height = `${(edge[3] - edge[1]) * v.s}px`;
      }
      for (const [k, el] of Object.entries(ends)) {
        const q = box[k];
        el.hidden = tool !== 'blocks' || !q || q[0] == null || q[2] == null;
        if (!el.hidden) { place(el, q[0] + .5, q[2] + .5); el.style.width = el.style.height = `${Math.max(10, v.s)}px`; }
      }
      if (spot) pin.style.width = pin.style.height = `${Math.max(10, v.s)}px`;
      const g = 16 * v.s;
      stage.style.backgroundImage = g < 6 ? 'none' : ''; // lines this close together are only noise
      stage.style.backgroundSize = `${g}px ${g}px`;
      stage.style.backgroundPosition = `calc(50% + ${g / 2 - v.x * v.s}px) calc(50% + ${g / 2 - v.z * v.s}px)`;
      outline();
      textured();
    };
    let again = 0;
    const textured = () => {
      const wide = Math.round(stage.clientWidth * devicePixelRatio), high = Math.round(stage.clientHeight * devicePixelRatio);
      if (!pic || !wide || !high) return;
      if (close.width !== wide || close.height !== high) { close.width = wide; close.height = high; }
      const g = close.getContext('2d');
      g.clearRect(0, 0, wide, high);
      if (UI.mapDetail(pic, g, v, wide, high, v.s * devicePixelRatio) && !again) again = requestAnimationFrame(() => { again = 0; if (stage.isConnected) textured(); });
    };
    // The page is put together after this runs, and can change size at any time.
    new ResizeObserver(textured).observe(stage);
    const zoom = k => { UI.mapZoom(stage, v, k); draw(); };

    let spot = null;
    const pin = h('span', { className: 'wm-pin', hidden: true });
    world.append(pin);
    if (d.id === 0) {
      const sp = h('span', { className: 'wm-spawn', title: 'World spawn' }, 'Spawn');
      marks.set(sp, [L.SpawnX, 0, L.SpawnZ]);
      world.append(sp);
    }
    const panel = h('div', { className: 'card wm-panel' }), below = h('div', {});
    const num = (value, name) => h('input', { type: 'number', step: 'any', ...(name === 'Y' || name === 'Height' ? { min: 0, max: 320 } : { min: -2560, max: 2560 }), value: round(value), 'aria-label': name });
    const show = () => {
      for (const b of world.querySelectorAll('.wm-mark')) b.classList.toggle('on', b.dataset.key === M.sel);
      const t = all.find(t => t.key === M.sel);
      pin.hidden = !spot || !!t || tool === 'blocks';
      below.replaceChildren(...(t?.villager && tool !== 'blocks' ? [UI.villagers.editor(d, t)] : []));
      if (tool === 'blocks') {
        panel.replaceChildren(...blockPanel(d, box, draw));
      } else if (t) {
        const [x, y, z] = [num(t.pos[0], 'X'), num(t.pos[1], 'Y'), num(t.pos[2], 'Z')];
        const to = pos => () => move(d, t, pos());
        for (const f of [x, y, z]) f.onchange = () => setTimeout(to(() => [+x.value, +y.value, +z.value]));
        panel.replaceChildren(
          h('h2', {}, t.title),
          h('div', { className: 'wm-xyz' }, UI.field('X', x), UI.field('Y', y), UI.field('Z', z)),
          h('div', { className: 'row' },
            d.id === 0 ? h('button', { type: 'button', onclick: to(() => [L.SpawnX + .5, L.SpawnY, L.SpawnZ + .5]) }, 'Send to spawn') : null,
            t.player
              ? h('button', { type: 'button', onclick: () => { S.file = t.file; S.query = ''; location.hash = 'players'; } }, 'Open inventory and mod')
              : h('button', { type: 'button', className: 'danger', onclick: () => remove(d, t) }, 'Delete'),
            h('button', { type: 'button', onclick: () => { M.sel = null; show(); } }, 'Close')),
          t.villager ? h('button', { type: 'button', className: 'primary vl-jump', onclick: () => below.scrollIntoView({ block: 'start' }) }, 'Trades and loadouts') : '',
          ...(t.player ? [heartsOf(t)] : entityOptions(d, t)));
      } else if (spot) {
        // The marker sits on the whole block that was pressed.
        const mid = [Math.floor(spot[0]) + .5, Math.floor(spot[1]) + .5];
        place(pin, ...mid);
        pin.style.width = pin.style.height = `${Math.max(10, v.s)}px`;
        marks.set(pin, [mid[0], 0, mid[1]]);
        const type = UI.select(PSE.catalog.mobs.map(m => ({ id: m, name: UI.short(m) })), 'minecraft:villager');
        type.setAttribute('aria-label', 'Mob');
        const x = num(spot[0], 'X'), y = num(L.SpawnY, 'Y'), z = num(spot[1], 'Z'), name = h('input', { placeholder: 'Optional' });
        const more = mobExtras();
        const baby = h('input', { type: 'checkbox', role: 'switch' }), babyField = h('label', { className: 'check' }, baby, 'Baby');
        type.onchange = () => {
          babyField.hidden = !E.canBaby(type.value);
          more.sizeField.hidden = !/slime|magma_cube/.test(type.value);
          more.setMob(type.value);
        };
        type.onchange();
        const words = h('input', { placeholder: 'Text to show', maxLength: 60 });
        const color = UI.select(TEXT_COLORS, '§f');
        const ground = hasBlocks && topAt(Math.floor(spot[0]), Math.floor(spot[1]));
        const height = num(ground ? ground.y + 1 : L.SpawnY, 'Height');
        const addTag = () => {
          const text = words.value.trim();
          if (!text) return UI.toast('Type the text for the hologram first');
          const pos = [mid[0], +height.value, mid[1]];
          edit(`Added hologram "${text}" at ${pos.join(' ')}`, a => {
            const c = E.read(a.get(d.file));
            const ref = E.add(c, { id: 'minecraft:area_effect_cloud', pos, name: color.value + text, hologram: true });
            M.sel = `e${E.list(c).findIndex(o => o.ref === ref)}:minecraft:area_effect_cloud`;
            a.set(d.file, E.write(c));
          });
        };
        const HOLOGRAMS = true;
        panel.replaceChildren(
          ...(HOLOGRAMS ? [h('h2', {}, 'Hologram'),
            UI.field('Text', words), UI.field('Color', color), UI.field('Height', height),
            h('div', { className: 'row' }, h('button', { type: 'button', className: 'primary', disabled: !A().has(d.file), onclick: addTag }, 'Add hologram'))] : []),
          h('h2', {}, 'Add a mob here'),
          L.Difficulty === 0 ? h('p', { className: 'note' }, 'This world is on Peaceful, so hostile mobs disappear as soon as it loads. Choose Easy or higher in the game before you load it.') : '',
          UI.field('Mob', type), babyField, UI.field('Name', name),
          h('div', { className: 'wm-xyz' }, UI.field('X', x), UI.field('Y', y), UI.field('Z', z)),
          more.form,
          h('div', { className: 'row' },
            h('button', { type: 'button', className: 'primary', disabled: !A().has(d.file), onclick: () => edit(`Added ${UI.short(type.value)} at ${+x.value} ${+y.value} ${+z.value}`, a => {
              const c = E.read(a.get(d.file));
              const ref = E.add(c, { id: type.value, pos: [+x.value, +y.value, +z.value], name: name.value, baby: baby.checked, ...more.read() });
              M.sel = `e${E.list(c).findIndex(o => o.ref === ref)}:${type.value}`;
              a.set(d.file, E.write(c));
            }) }, 'Add mob'),
            h('button', { type: 'button', onclick: () => { spot = null; show(); } }, 'Cancel')));
      } else {
        panel.replaceChildren(h('h2', {}, 'Nothing picked'), h('p', {}, 'Tap a player or mob on the map, or pick one from the list.'));
      }
    };

    for (const t of tool === 'blocks' ? [] : all) {
      const b = h('button', { type: 'button', className: `wm-mark wm-k-${t.player ? 'player' : kindOf(t.id)}` + (t.player ? ' wm-player' : ''), title: t.title, 'aria-label': t.title }, UI.icon(t.icon), t.player ? h('span', {}, t.title) : null);
      b.dataset.key = t.key;
      marks.set(b, t.pos);
      let from = null;
      b.onpointerdown = e => { e.stopPropagation(); if (e.button !== 0) return; b.setPointerCapture(e.pointerId); from = { x: e.clientX, y: e.clientY, moved: false }; };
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

    // Moves a teleport block, keeping where it sends players.
    const moveGate = (from, to) => {
      if (to.every((n, i) => n === from[i])) return;
      try {
        if (!S.blocks.world.moveTeleport(d.id, from, to)) return UI.toast('It cannot go there. Pick an empty spot inside your world.');
      } catch (e) { return UI.toast(e.message); }
      gateTag(d, from, null, to);
      if (box.from?.every((n, i) => n === from[i])) box.from = to;
      S.blocks.pictures = {};
      UI.toast(`Teleport block moved to ${to.join(' ')}`);
      UI.render();
    };
    for (const g of tool === 'blocks' ? S.blocks.world.gateways(d.id) : []) {
      const tip = `Teleport block at ${g.pos.join(' ')}, sends to ${g.to.join(' ')}. Hold and drag to move it.`;
      const el = h('button', { type: 'button', className: 'wm-gate', title: tip, 'aria-label': tip });
      const mid = [g.pos[0] + .5, 0, g.pos[2] + .5];
      marks.set(el, mid);
      const select = () => { box.from = [...g.pos]; box.to = [...g.to]; draw(); show(); };
      let from = null;
      el.onpointerdown = e => { e.stopPropagation(); if (e.button !== 0) return; el.setPointerCapture(e.pointerId); from = { x: e.clientX, y: e.clientY, moved: false }; };
      el.onpointermove = e => {
        if (!from) return;
        const dx = e.clientX - from.x, dz = e.clientY - from.y;
        if (!from.moved && Math.hypot(dx, dz) < 5) return;
        from.moved = true;
        const x = Math.floor(mid[0] + dx / v.s), z = Math.floor(mid[2] + dz / v.s);
        place(el, x + .5, z + .5);
        where.textContent = `Teleport block to X ${x}, Z ${z}`;
      };
      el.onpointercancel = () => { from = null; draw(); };
      el.onpointerup = e => {
        e.stopPropagation();
        const f = from; from = null;
        if (!f) return;
        if (!f.moved) return select();
        const x = Math.floor(mid[0] + (e.clientX - f.x) / v.s), z = Math.floor(mid[2] + (e.clientY - f.y) / v.s), top = topAt(x, z);
        if (!top) UI.toast('That spot is outside your saved world');
        // On its own column it stays at its own height; anywhere else it sits on top of the ground there.
        else moveGate(g.pos, [x, x === g.pos[0] && z === g.pos[2] ? g.pos[1] : top.y + 1, z]);
        draw();
      };
      el.onclick = e => { if (e.detail === 0) select(); };
      world.append(el);
    }

    let pan = null;
    stage.onpointerdown = e => { stage.setPointerCapture(e.pointerId); pan = { x: e.clientX, y: e.clientY, vx: v.x, vz: v.z, moved: false }; };
    stage.onpointerleave = () => { over = null; tip.hidden = true; outline(); };
    stage.onpointermove = e => {
      over = aimed(e).map(Math.floor); outline();
      const top = S.blocks && topAt(...over);
      if (!pan) return showTip(e, top);
      const dx = e.clientX - pan.x, dz = e.clientY - pan.y;
      if (!pan.moved && Math.hypot(dx, dz) < 5) return;
      pan.moved = true; tip.hidden = true;
      v.x = pan.vx - dx / v.s; v.z = pan.vz - dz / v.s;
      draw();
    };
    stage.onpointercancel = () => { pan = null; };
    // A click on the map, or Enter for the middle of it: a mob's spot, or an end of a teleport.
    const press = (at, button) => {
      if (tool === 'blocks') {
        const p = at.map(Math.floor), top = topAt(...p);
        if (!top) UI.toast('That spot is outside your saved world');
        else choose(d, box, [p[0], top.y, p[1]], [p[0], top.y + 1, p[1]], button);
        draw(); show();
      } else { spot = at.map(round); M.sel = null; show(); }
    };
    stage.onpointerup = e => {
      if (pan && !pan.moved && (e.button === 0 || (e.button === 2 && tool === 'blocks'))) press(aimed(e), e.button);
      pan = null;
    };
    stage.oncontextmenu = e => { if (tool === 'blocks') e.preventDefault(); };
    UI.mapControls(stage, v, { redraw: draw, drop: () => { pan = null; draw(); } });
    stage.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target === stage) press([v.x, v.z], e.shiftKey ? 2 : 0); });

    const dim = UI.select(dims, d.id);
    dim.onchange = () => { M.dim = +dim.value; M.view = null; M.sel = null; M.found = null; UI.render(); };
    const pick = UI.select([{ id: '', name: `Pick one (${all.length})` }, ...all.map(t => ({ id: t.key, name: t.title }))], M.sel || '');
    pick.onchange = () => {
      const t = all.find(t => t.key === pick.value);
      M.sel = t ? t.key : null; spot = null;
      if (t) { v.x = t.pos[0]; v.z = t.pos[2]; draw(); }
      show();
    };
    const filters = h('div', { className: 'wm-filters', role: 'group', 'aria-label': 'Show on the map' }, KINDS.map(([k, text]) =>
      h('label', { className: 'check' }, h('input', { type: 'checkbox', checked: !M.hide.has(k), onchange: e => { e.target.checked ? M.hide.delete(k) : M.hide.add(k); UI.render(); } }), h('i', { className: `wm-swatch wm-k-${k}` }), text)));
    const tools = hasBlocks
      ? toolRow(tool === '3d' ? M.back || 'blocks' : tool)
      : h('div', { className: 'note wm-need' },
        h('p', {}, S.blocks ? 'Your save has no blocks for this dimension.' : 'Your zip has no .1 files, so there are no buildings to show. Decrypt your .0 and .1 files together with the bot and open that zip.'));
    draw(); show();
    if (tool === '3d') {
      // Reached from under the map, and goes back to whichever tool it was opened from.
      const side = h('div', { className: 'card wm-panel' });
      let view = null;
      const list = () => side.replaceChildren(...blockPanel(d, box, () => view.wake?.()));
      // Both views stay on the same spot: the 3D view opens where the flat map was, and the flat map comes back where the 3D view was.
      const to = M.look3, top = to && topAt(Math.floor(to[0]), Math.floor(to[1])); M.look3 = null;
      view = UI.world3d(S.blocks.world, d.id, d.id === 0 ? [L.SpawnX, L.SpawnY, L.SpawnZ] : [0, 64, 0], {
        look: to && [to[0], top ? top.y + 1 : 64, to[1]],
        extra: h('button', { type: 'button', onclick: () => { const at = UI.place3d(); if (at) { v.x = at[0]; v.z = at[1]; } UI.mapTool(M.back || 'move'); } }, 'Top view'),
        edit: { box, pick: (hit, button) => { choose(d, box, hit.at, hit.at.map((n, i) => n + hit.face[i]), button); list(); },
          gates: () => S.blocks.world.gateways(d.id).map(g => g.pos), move: moveGate },
      });
      list();
      return h('div', {},
        h('h1', {}, 'Map'), h('div', { className: 'row' }, UI.field('World', dim), UI.lidField(d.id)), tools,
        h('p', { className: 'dim' }, 'Point at a block to outline it. Left click beside it for the start, right click for the end.'),
        h('div', { className: 'wm' }, h('div', {}, view), side));
    }
    return h('div', {},
      h('h1', {}, 'Map'),
      h('datalist', { id: 'items' }, PSE.catalog.items.map(v => h('option', { value: v }))),
      h('div', { className: 'row' }, UI.field('World', dim), hasBlocks ? UI.lidField(d.id) : null, tool === 'blocks' ? null : UI.field('Find', pick)),
      tool === 'blocks' ? null : filters, tools,
      h('div', { className: 'wm' },
        h('div', {},
          stage,
          h('div', { className: 'row wm-zoom' },
            h('button', { type: 'button', 'aria-label': 'Zoom in', onclick: () => zoom(1.5) }, '+'),
            h('button', { type: 'button', 'aria-label': 'Zoom out', onclick: () => zoom(1 / 1.5) }, '−'),
            h('button', { type: 'button', onclick: () => { Object.assign(v, fit(stage.clientWidth, stage.clientHeight)); draw(); } }, 'Show everything'),
            hasBlocks ? h('button', { type: 'button', onclick: () => { M.back = tool; M.look3 = [v.x, v.z]; UI.mapTool('3d'); } }, '3D view') : null),
          finder, where,
          pic?.made ? h('ul', { className: 'gen-key' }, h('li', {}, h('i', { style: 'background:#22C55E' }), 'Generated by Legacy Forge')) : null),
        panel), below);
  }
  const { players, ...rest } = UI.pages;
  UI.pages = { players, map: ['World map', page], ...rest };
})();
