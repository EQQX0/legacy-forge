(() => {
  const PSE = globalThis.PSE, UI = PSE.ui, { h } = UI, S = UI.state, P = PSE.players, E = PSE.entities, W = PSE.world;
  const { edit, label, playerFiles } = UI.kit2;
  const A = () => S.session.archive;
  const DIMS = [
    { id: 0, key: 'overworld', get name() { return UI.t('gui.overworld'); }, file: 'entities.dat' },
    { id: -1, key: 'nether', get name() { return UI.t('gui.nether'); }, file: 'DIM-1entities.dat' },
    { id: 1, key: 'end', get name() { return UI.t('gui.end'); }, file: 'DIM1/entities.dat' },
  ];
  const M = (S.map = { dim: 0, hide: new Set(), sel: null, view: null, tool: 'move' });
  const KINDS = () => [['player', UI.t('nav.players')], ['villager', UI.t('map.villagers')], ['animal', UI.t('map.animals')], ['monster', UI.t('map.monsters')], ['decor', UI.t('map.frames_and_paintings')], ['other', UI.t('gui.other')]];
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
  // b: the world and what is remembered with it, { world, pictures }. The open save, unless another page shows a world of its own.
  UI.lid = (dim, b = S.blocks) => {
    if (!b) return 255;
    const v = (b.lids ||= {})[dim] ??= b.world.under(dim);
    return v >= (b.highs?.[dim] ?? 255) ? 255 : v;
  };
  // The control for it. A world with a roof is 128 blocks high, any other 256. With b.offset it counts in the heights of the world that is shown.
  UI.lidField = (dim, b = S.blocks) => {
    if (!b?.world.count(dim)) return null;
    UI.lid(dim, b);
    const high = (b.highs ||= {})[dim] ??= b.lids[dim] === 255 ? 255 : 127, up = b.offset?.[1] || 0;
    const box = h('input', { type: 'number', min: 1 + up, max: high + up, step: 1, value: b.lids[dim] + up });
    const field = UI.slide(box, high, UI.t('map.hide_above_height')), el = h('div', { className: 'f wm-lid' }, UI.t('map.hide_above'), field);
    let timer = 0;
    field.addEventListener('change', e => {
      const v = Math.max(1, Math.min(high, box.value === '' ? b.lids[dim] : Math.round(+box.value) - up)), which = e.target.type;
      clearTimeout(timer);
      // Held arrow keys send many changes: the maps are drawn again after the last one.
      timer = setTimeout(() => {
        if (!el.isConnected || v === b.lids[dim]) return;
        b.lids[dim] = v; UI.render();
        (document.fullscreenElement || document).querySelector(`.wm-lid input[type=${which}]`)?.focus();
      }, 200);
    });
    return el;
  };
  // The terrain picture for one dimension, one pixel per block. Both flat maps draw it, and it is made again only when the blocks have changed.
  UI.mapPicture = (dim, b = S.blocks) => {
    if (!b || !b.world.count(dim)) return null;
    const lid = UI.lid(dim, b), stamp = b.world.stamp() + ':' + PSE.mappaint.version() + ':' + lid;
    if (b.pictures[dim]?.stamp === stamp) return b.pictures[dim];
    const map = PSE.mappaint.paint([...b.world.columns(dim, PSE.mappaint.hides, lid)]), { x, z, w, tops } = map;
    const cv = h('canvas', { className: 'wm-terrain', width: w, height: map.h });
    cv.getContext('2d').putImageData(new ImageData(map.pixels, w, map.h), 0, 0);
    map.pixels = null; // the canvas holds them now
    // The height of the highest block in a column, or -1 where there is none.
    const top = (px, pz) => (px >= x && pz >= z && px < x + w && pz < z + map.h ? tops[(pz - z) * w + px - x] : -1);
    return (b.pictures[dim] = { stamp, dim, world: b.world, cv, x, z, map, top, made: [...b.world.places(dim)].filter(p => p[2]).length, tiles: new Map() });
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
        const pixels = PSE.mappaint.detail(pic.map, cx, cz, (x, y, z) => pic.world.get(pic.dim, x, y, z));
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
      const [lo, hi] = W.span(L, dim);
      return [lo, lo, hi + 1, hi + 1];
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
      out.push({ key: `e${i}:${m.id}`, index: i, id: m.id, opts: E.options(m.ref), gear: E.gear(m.ref), villager: UI.villagers.isVillager(m.id) ? E.villager(m.ref) : null, title: (short === 'area_effect_cloud' ? UI.nm('Hologram') : UI.mob(m.id)) + (m.name ? ` "${UI.plain(m.name)}"` : ''), pos: m.pos, icon: short === 'giant' ? 'mob/zombie' : short === 'ender_crystal' ? 'end_crystal' : short === 'area_effect_cloud' ? 'name_tag' : PSE.textures.icons['mob/' + short] ? 'mob/' + short : short });
    });
    return out;
  }
  function move(d, t, pos) {
    pos = pos.map(round);
    const text = UI.t('map.moved_to', t.title, pos.join(' '));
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
    edit(UI.t('gui.deleted', t.title), a => {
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
  const GEAR = () => [['head', UI.t('map.helmet'), 103], ['chest', UI.t('map.chestplate'), 102], ['legs', UI.t('map.leggings'), 101], ['feet', UI.t('map.boots'), 100], ['hand', UI.t('map.main_hand'), 0], ['offhand', UI.t('gui.off_hand'), -106]];
  // Six slots for what a mob wears and holds. get() returns the current items, set(key, item or null) stores one.
  function gearSlots(get, set) {
    return h('div', { className: 'wm-gear', role: 'group', 'aria-label': UI.t('map.armor_and_held_items') }, GEAR().map(([k, text, slot]) => {
      const it = get()[k], what = it ? UI.plain(it.name) || UI.itemName(it.id, it.damage, it) : UI.t('pages.empty_map');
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
    const o = t.opts, name = h('input', { value: o.name, maxLength: 100, placeholder: UI.t('map.no_name') }), half = o.health == null ? '' : String(Math.round(o.health * 50) / 100), hp = h('input', { type: 'number', min: .5, max: 512, step: 'any', value: half, placeholder: UI.t('pages.difficulty_normal') });
    const boxes = {};
    const flags = [['Invulnerable', UI.t('map.cannot_be_hurt')], ['NoAI', UI.t('map.frozen_no_ai')], ['Silent', UI.t('map.silent')], ['NoGravity', UI.t('map.no_gravity')], ['CustomNameVisible', UI.t('map.always_show_name')], ['Invisible', UI.t('map.invisible')], ['Small', UI.t('map.small')], ['baby', UI.t('map.baby')], ['giant', UI.t('map.giant')]].filter(([k]) => (k !== 'baby' || E.canBaby(t.id)) && (k !== 'giant' || E.canGiant(t.id)) && (k !== 'Small' || t.id === 'minecraft:armor_stand'))
      .map(([k, text]) => h('label', { className: 'check' }, boxes[k] = h('input', { type: 'checkbox', role: 'switch', checked: o[k] }), text));
    const save = () => {
      const ch = {};
      if (name.value !== o.name) ch.name = name.value;
      if (hp.value !== '' && hp.value !== half) ch.health = hp.value * 2;
      for (const [k, b] of Object.entries(boxes)) if (b.checked !== o[k]) ch[k] = b.checked;
      if (!Object.keys(ch).length) return;
      change(d, t, UI.t('map.changed', t.title), (c, ref) => { E.setOptions(ref, ch); if ('giant' in ch) M.sel = `e${t.index}:${ref.v.id.v}`; });
    };
    for (const f of [name, hp, ...Object.values(boxes)]) f.onchange = () => setTimeout(save);
    return [UI.field(UI.t('gui.name'), name), ...(o.alive ? [heartsOf(o), UI.field(UI.t('gui.hearts'), hp)] : []), h('div', { className: 'wm-flags' }, flags),
      h('div', { className: 'row' },
        h('button', { type: 'button', onclick: () => change(d, t, UI.t('map.copied', t.title), (c, ref) => E.duplicate(c, ref)) }, UI.t('map.make_a_copy'))),
      ...(kindOf(t.id) === 'decor' && t.id !== 'minecraft:armor_stand' ? [] : [h('h3', {}, UI.t('map.armor_and_held_items')),
        gearSlots(() => t.gear, (k, item) => change(d, t, UI.t('map.changed_what_wears_or_holds', t.title), (c, ref) => E.setGear(ref, { ...E.gear(ref), [k]: item })))])];
  }
  // A teleport block can carry a comment: a hologram right above it, found again by its spot. One that is two blocks tall has it above the upper half.
  const tagSpot = (p, tall) => [p[0] + .5, p[1] + tall, p[2] + .5];
  // Two that were put on top of each other by hand can have it above the lower one still.
  const tagAt = (list, p, tall) => {
    const find = n => { const at = tagSpot(p, n); return list.find(e => e.id === 'minecraft:area_effect_cloud' && e.pos.every((v, i) => Math.abs(v - at[i]) < .01)); };
    return find(tall) || (tall === 2 ? find(1) : undefined);
  };
  // The comment now above the teleport block at p, without its color code.
  const gateTagText = (d, p, tall) => {
    const e = A().has(d.file) && tagAt(E.list(E.read(A().get(d.file))), p, tall);
    return e ? UI.plain(e.name) : '';
  };
  // was: how tall it was before, which is where its comment is now.
  function gateTag(d, p, tall, text, was) {
    if (!A().has(d.file)) return;
    const at = tagSpot(p, tall), found = c => tagAt(E.list(c), p, was);
    if (!text && !found(E.read(A().get(d.file)))) return;
    S.session.edit(UI.t(text ? 'map.comment_above' : 'map.comment_removed', p.join(' ')), a => {
      const c = E.read(a.get(d.file)), old = found(c);
      if (old) E.remove(c, old.ref);
      // The same words keep the color they had.
      if (text) E.add(c, { id: 'minecraft:area_effect_cloud', pos: at, name: old && UI.plain(old.name) === text ? old.name : '§f' + text, hologram: true });
      a.set(d.file, E.write(c));
    });
  }
  // For the building tools, which follow a change by themselves.
  UI.gateTag = {
    can: dim => A().has(DIMS.find(d => d.id === dim).file),
    text: (dim, p, tall) => gateTagText(DIMS.find(d => d.id === dim), p, tall),
    // Whether this teleport block, as world.gate gives it, was told where it sends. Until then it sends to itself.
    sends: g => g.to.some((n, i) => n !== g.pos[i]),
    set: (dim, p, tall, text, was) => gateTag(DIMS.find(d => d.id === dim), p, tall, text, was),
    // Of the teleport blocks in a box: [{ pos, tall, name, at }], those with a comment, which floats at "at".
    inside(dim, lo, hi) {
      const { file } = DIMS.find(d => d.id === dim), w = S.blocks.world, seen = new Set(), out = [];
      if (!A().has(file)) return out;
      const list = E.holograms(E.read(A().get(file))).map(e => ({ ...e, id: 'minecraft:area_effect_cloud' }));
      if (list.length) for (const { pos } of w.gateways(dim)) {
        if (!pos.every((v, i) => v >= lo[i] && v <= hi[i])) continue;
        const g = w.gate(dim, ...pos), key = g?.pos.join(), e = g && !seen.has(key) && tagAt(list, g.pos, g.tall);
        seen.add(key);
        if (e) out.push({ pos: g.pos, tall: g.tall, name: e.name, at: e.pos });
      }
      return out;
    },
    // Takes the first away, [{ at }], and puts the others above teleport blocks, [{ pos, tall, name }]. One step.
    swap(dim, gone, more) { const { file } = DIMS.find(d => d.id === dim); S.session.edit(more.length ? UI.t('map.teleport_comments_placed') : UI.t('map.teleport_comments_removed'), a => E.comments(a, file, gone.map(g => g.at), more.map(g => ({ pos: tagSpot(g.pos, g.tall), name: g.name })))); },
    // The comments above these teleport blocks go along to where the blocks went. gates: [[{ pos, tall }, its new place], ...].
    // gone and more, as swap has them, are what else the move did where the blocks went.
    carry(from, to, gates, gone = [], more = []) {
      const file = dim => DIMS.find(d => d.id === dim).file, list = A().has(file(from)) ? E.holograms(E.read(A().get(file(from)))).map(e => ({ ...e, id: 'minecraft:area_effect_cloud' })) : [];
      const spots = gates.map(([g, pos]) => [tagAt(list, g.pos, g.tall)?.pos, tagSpot(pos, g.tall)]).filter(([at]) => at);
      if (!spots.length && !gone.length) return false;
      S.session.edit(UI.t('map.teleport_comments_moved'), a => { if (gone.length) E.comments(a, file(to), gone.map(g => g.at), more.map(g => ({ pos: tagSpot(g.pos, g.tall), name: g.name }))); if (spots.length) E.moveHolograms(a, file(from), file(to), spots); });
      return true;
    },
  };
  // The colors a hologram can have, for a dropdown.
  const TEXT_COLORS = () => 'black dark_blue dark_green dark_aqua dark_red purple gold gray dark_gray blue green aqua red pink yellow white'.split(' ').map((k, i) => ({ id: PSE.catalog.colorCodes[i].code, name: UI.t('color.' + k) }));
  let seen = {};
  UI.holograms = {
    get COLORS() { return TEXT_COLORS(); }, can: UI.gateTag.can,
    // Read again only when the save has changed.
    list(dim) {
      const { file } = DIMS.find(d => d.id === dim), key = file + S.session.edits();
      if (seen.session !== S.session || seen.key !== key) seen = { session: S.session, key, list: A().has(file) ? E.holograms(E.read(A().get(file))).map(({ pos, name }) => ({ pos, name })) : [] };
      return seen.list;
    },
    set(dim, was, now) {
      const { file } = DIMS.find(d => d.id === dim), text = UI.plain((now || was).name);
      S.session.edit(UI.t(!was ? 'map.added_hologram' : now ? 'map.changed_hologram' : 'map.removed_hologram', text), a => { const c = E.read(a.get(file)); E.setHologram(c, was, now); a.set(file, E.write(c)); });
    },
  };

  // Health, size and gear for a mob that is about to be added. Returns the form and a reader for its values.
  function mobExtras(worn) {
    const num = (placeholder, min, max) => h('input', { type: 'number', min, max, placeholder });
    const health = num(UI.t('pages.difficulty_normal'), .5, 512), size = num(UI.t('pages.difficulty_normal'), 0, 16), row = h('div', {}), gear = { ...worn }, slots = h('div', {});
    const paint = () => slots.replaceChildren(gearSlots(() => gear, (k, item) => { gear[k] = item; paint(); }));
    paint();
    const sizeField = UI.field(UI.t('gui.size'), size);
    const form = h('details', { className: 'wm-more', open: true }, h('summary', {}, UI.t('map.armor_held_items_hearts')),
      h('div', { className: 'wm-more-fields' }, slots, row, UI.field(UI.t('gui.hearts'), health), sizeField));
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
  const TOOLS = () => [['move', UI.t('map.players_and_mobs')], ['edit', UI.t('gui.edit_blocks')], ['import', UI.t('gui.import_a_build')], ['export', UI.t('gui.export_a_build')], ['picture', UI.t('gui.image_to_pixel_art')], ['text', UI.t('gui.text')]];
  const BUILD = new Set(['edit', 'import', 'export', 'picture', 'text']);
  UI.mapTool = k => { M.tool = k; M.sel = null; UI.render(); };
  // One 3D view of the world for all tools, which stays on while you change them. look says where it opens, as X, Y, Z and how far from it.
  UI.solidMap = look => { M.look3 = look; M.see3d = true; UI.render(); };
  UI.flatMap = () => { const at = UI.place3d(); if (at && M.view) { M.view.x = at[0]; M.view.z = at[1]; } M.see3d = false; UI.render(); };
  UI.view3 = (dim, edit) => {
    const look = M.look3, L = W.readLevel(A().get('level.dat')); M.look3 = null;
    return UI.world3d(S.blocks.world, dim, dim === 0 ? [L.SpawnX, L.SpawnY, L.SpawnZ] : [0, 64, 0], { look, edit });
  };
  // The rest of the page's options for the menu of full screen: which world, how high it is shown, and going somewhere.
  UI.mapOptions = (dim, world, ...more) => {
    const to = (M.goto ||= { x: '', z: '' }), [x, z] = ['x', 'z'].map(k => h('input', { type: 'number', step: 1, value: to[k], oninput: e => { to[k] = e.target.value; } }));
    const go = e => {
      e.preventDefault();
      if (x.value === '' || z.value === '') return UI.toast(UI.t('map.type_x_and_z_first'), 'bad');
      const [bx, bz] = [x, z].map(i => Math.round(+i.value)), top = UI.mapPicture(dim)?.top(bx, bz) ?? -1;
      if (top < 0) return UI.toast(UI.t('map.there_are_no_blocks_there'), 'bad');
      M.look3 = [bx + .5, top + 1, bz + .5, 30]; UI.render();
    };
    return h('div', { className: 'card w3-options' }, UI.field(UI.t('nav.world'), world), UI.lidField(dim), ...more,
      h('form', { onsubmit: go }, UI.field('X', x), UI.field('Z', z), h('button', { type: 'submit' }, UI.t('map.go'))));
  };
  // The same tools in full screen, above the settings. Image to pixel art and text have no use for the world.
  UI.mapModes = tool => h('div', { className: 'card w3-modes', role: 'group', 'aria-label': UI.t('map.tool') }, TOOLS().filter(([k]) => k !== 'picture' && k !== 'text').map(([k, text]) =>
    h('button', { type: 'button', className: tool === k ? 'primary' : '', 'aria-pressed': String(tool === k), onclick: () => UI.mapTool(k) }, text)));
  const toolRow = tool => h('div', { className: 'row wm-tools', role: 'group', 'aria-label': UI.t('map.tool') }, TOOLS().map(([k, text]) =>
    h('button', { type: 'button', className: tool === k ? 'primary' : '', 'aria-pressed': String(tool === k), onclick: () => UI.mapTool(k) }, text)));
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
    const tool = hasBlocks ? M.tool : 'move', in3d = hasBlocks && !!M.see3d;
    const edge = edges(d.id, L), [first, last] = W.span(L, d.id), inside = n => Math.min(last, Math.max(first, n)), border = edge && h('span', { className: 'wm-edge' }, h('b', {}, UI.t('map.end_of_the_map')));
    if (border) world.append(border);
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
    const stage = h('div', { className: 'wm-stage', role: 'application', 'aria-label': UI.t('map.world_map_seen_from_above_drag') }, world);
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
      tip.replaceChildren(...[UI.t('map.block', x, z), UI.t('map.chunk', x >> 4, z >> 4), top && UI.t('map.block_at_y', UI.nm(PSE.blockState.variant(top.id, top.data)), top.y), state && UI.list(state.split(', ').map(UI.said)), biome && UI.t('map.biome', UI.nm(biome))].filter(Boolean).map(text => h('div', {}, text)));
      tip.hidden = false;
      const r = stage.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top, w = tip.offsetWidth, high = tip.offsetHeight;
      tip.style.left = `${px + 16 + w > r.width - 4 ? Math.max(4, px - 16 - w) : px + 16}px`;
      tip.style.top = `${py + 16 + high > r.height - 4 ? Math.max(4, py - 16 - high) : py + 16}px`;
    };
    stage.append(tip);
    // Goes to a block or a chunk and marks it.
    const L3 = (M.locate ||= { mode: 'block', x: '', z: '' });
    const kind = UI.select([{ id: 'block', name: UI.t('gui.block') }, { id: 'chunk', name: UI.t('map.chunk_2') }], L3.mode);
    kind.onchange = () => { L3.mode = kind.value; };
    const [lx, lz] = ['x', 'z'].map(k => h('input', { type: 'number', step: 1, value: L3[k], oninput: e => { L3[k] = e.target.value; } }));
    const locate = () => {
      if (lx.value === '' || lz.value === '') return UI.toast(UI.t('map.type_x_and_z_first'), 'bad');
      const size = kind.value === 'chunk' ? 16 : 1, [x, z] = [lx, lz].map(i => Math.round(+i.value) * size);
      if (hasBlocks && ![...S.blocks.world.places(d.id)].some(c => c[0] === x >> 4 && c[1] === z >> 4)) return UI.toast(UI.t('map.there_are_no_blocks_there'), 'bad');
      M.found = { dim: d.id, x, z, size };
      Object.assign(v, { x: x + size / 2, z: z + size / 2, s: Math.max(v.s, size > 1 ? 6 : 14) });
      draw();
    };
    for (const i of [lx, lz]) i.addEventListener('keydown', e => { if (e.key === 'Enter') locate(); });
    const finder = h('div', { className: 'row wm-locate', role: 'group', 'aria-label': UI.t('map.locate') }, UI.field(UI.t('map.locate'), kind), UI.field('X', lx), UI.field('Z', lz), h('button', { type: 'button', onclick: locate }, UI.t('map.go')));
    const where = h('p', { className: 'dim wm-where' }, UI.t('map.north_is_up_drag_a_head'));
    const marks = new Map();
    const place = (el, x, z) => {
      el.style.left = `calc(50% + ${(x - v.x) * v.s}px)`;
      el.style.top = `calc(50% + ${(z - v.z) * v.s}px)`;
    };
    const draw = () => {
      for (const [el, pos] of marks) {
        place(el, pos[0], pos[2]);
      }
      if (pic) { pic.cv.style.left = `calc(50% + ${(pic.x - v.x) * v.s}px)`; pic.cv.style.top = `calc(50% + ${(pic.z - v.z) * v.s}px)`; pic.cv.style.width = `${pic.cv.width * v.s}px`; }
      if (border) {
        place(border, edge[0], edge[1]);
        border.style.width = `${(edge[2] - edge[0]) * v.s}px`;
        border.style.height = `${(edge[3] - edge[1]) * v.s}px`;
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

    // What was being filled in when the language changed.
    let back = M.back, spot = back?.spot || null;
    M.back = null;
    const pin = h('span', { className: 'wm-pin', hidden: true });
    world.append(pin);
    if (d.id === 0) {
      const sp = h('span', { className: 'wm-spawn', title: UI.t('map.world_spawn') }, UI.t('map.spawn'));
      marks.set(sp, [L.SpawnX, 0, L.SpawnZ]);
      world.append(sp);
    }
    const panel = h('div', { className: 'card wm-panel' }), below = h('div', {});
    const num = (value, name, up = name === 'Y') => h('input', { type: 'number', step: 'any', ...(up ? { min: 0, max: 320 } : { min: first, max: last }), value: round(value), 'aria-label': name });
    const show = () => {
      panel.draft = null;
      for (const b of world.querySelectorAll('.wm-mark')) b.classList.toggle('on', b.dataset.key === M.sel);
      const t = all.find(t => t.key === M.sel);
      pin.hidden = !spot || !!t;
      below.replaceChildren(...(t?.villager ? [UI.villagers.editor(d, t)] : []));
      if (t) {
        const [x, y, z] = [num(t.pos[0], 'X'), num(t.pos[1], 'Y'), num(t.pos[2], 'Z')];
        const to = pos => () => move(d, t, pos());
        for (const f of [x, y, z]) f.onchange = () => setTimeout(to(() => [+x.value, +y.value, +z.value]));
        panel.replaceChildren(
          h('h2', {}, t.title),
          h('div', { className: 'wm-xyz' }, UI.field('X', x), UI.field('Y', y), UI.field('Z', z)),
          h('div', { className: 'row' },
            d.id === 0 ? h('button', { type: 'button', onclick: to(() => [L.SpawnX + .5, L.SpawnY, L.SpawnZ + .5]) }, UI.t('map.send_to_spawn')) : null,
            t.player
              ? h('button', { type: 'button', onclick: () => { S.file = t.file; S.query = ''; location.hash = 'players'; } }, UI.t('map.open_inventory_and_mod'))
              : h('button', { type: 'button', className: 'danger', onclick: () => remove(d, t) }, UI.t('gui.delete_2')),
            h('button', { type: 'button', onclick: () => { M.sel = null; show(); } }, UI.t('gui.close'))),
          t.villager ? h('button', { type: 'button', className: 'primary vl-jump', onclick: () => below.scrollIntoView({ block: 'start' }) }, UI.t('map.trades_and_loadouts')) : '',
          ...(t.player ? [heartsOf(t)] : entityOptions(d, t)));
      } else if (spot) {
        // The marker sits on the whole block that was pressed.
        const mid = [Math.floor(spot[0]) + .5, Math.floor(spot[1]) + .5];
        place(pin, ...mid);
        pin.style.width = pin.style.height = `${Math.max(10, v.s)}px`;
        marks.set(pin, [mid[0], 0, mid[1]]);
        const type = UI.select(PSE.catalog.mobs.map(m => ({ id: m, name: UI.mob(m) })), 'minecraft:villager');
        type.setAttribute('aria-label', UI.t('map.mob'));
        const x = num(spot[0], 'X'), y = num(spot[2] ?? L.SpawnY, 'Y'), z = num(spot[1], 'Z'), name = h('input', { maxLength: 100, placeholder: UI.t('map.optional') });
        const more = mobExtras(back?.gear);
        const baby = h('input', { type: 'checkbox', role: 'switch' }), babyField = h('label', { className: 'check' }, baby, UI.t('map.baby'));
        const giant = h('input', { type: 'checkbox', role: 'switch' }), giantField = h('label', { className: 'check' }, giant, UI.t('map.giant'));
        const unseen = h('input', { type: 'checkbox', role: 'switch' }), unseenField = h('label', { className: 'check' }, unseen, UI.t('map.invisible'));
        const mobId = () => (giant.checked && type.value === 'minecraft:zombie' ? 'minecraft:giant' : type.value);
        type.onchange = giant.onchange = () => {
          giantField.hidden = type.value !== 'minecraft:zombie';
          unseenField.hidden = mobId() !== 'minecraft:giant';
          babyField.hidden = !E.canBaby(mobId());
          more.sizeField.hidden = !/slime|magma_cube/.test(type.value);
          more.setMob(mobId());
        };
        type.onchange();
        const words = h('input', { placeholder: UI.t('gui.text_to_show'), maxLength: 60 });
        const color = UI.select(TEXT_COLORS(), '§f');
        const ground = hasBlocks && topAt(Math.floor(spot[0]), Math.floor(spot[1]));
        const height = num(spot[2] ?? (ground ? ground.y + 1 : L.SpawnY), UI.t('gui.height'), true);
        const addTag = () => {
          const text = words.value.trim();
          if (!text) return UI.toast(UI.t('map.type_the_text_for_the_hologram'), 'bad');
          const pos = [mid[0], +height.value, mid[1]];
          edit(UI.t('map.added_hologram_at', text, pos.join(' ')), a => {
            const c = E.read(a.get(d.file));
            const ref = E.add(c, { id: 'minecraft:area_effect_cloud', pos, name: color.value + text, hologram: true });
            M.sel = `e${E.list(c).findIndex(o => o.ref === ref)}:minecraft:area_effect_cloud`;
            a.set(d.file, E.write(c));
          });
        };
        const fields = [type, x, y, z, name, baby, giant, unseen, words, color, height, ...more.form.querySelectorAll('input')];
        if (back) { fields.forEach((f, i) => { [f.value, f.checked] = back.fields[i]; }); type.onchange(); back = null; }
        panel.draft = () => { M.back = { spot, gear: more.read().gear, fields: fields.map(f => [f.value, f.checked]) }; };
        const HOLOGRAMS = true;
        panel.replaceChildren(
          ...(HOLOGRAMS ? [h('h2', {}, UI.t('map.hologram')),
            UI.field(UI.t('gui.text'), words), UI.field(UI.t('gui.color'), color), UI.field(UI.t('gui.height'), height),
            h('div', { className: 'row' }, h('button', { type: 'button', className: 'primary', disabled: !A().has(d.file), onclick: addTag }, UI.t('map.add_hologram')))] : []),
          h('h2', {}, UI.t('map.add_a_mob_here')),
          PSE.thumb.starts(S.thumb, L, 'Difficulty') === 0 ? h('p', { className: 'note' }, UI.t('map.this_world_is_on_peaceful_so')) : '',
          UI.field(UI.t('map.mob'), type), giantField, unseenField, babyField, UI.field(UI.t('gui.name'), name),
          h('div', { className: 'wm-xyz' }, UI.field('X', x), UI.field('Y', y), UI.field('Z', z)),
          more.form,
          h('div', { className: 'row' },
            h('button', { type: 'button', className: 'primary', disabled: !A().has(d.file), onclick: () => edit(UI.t('map.added_mob_at', UI.mob(mobId()), `${+x.value} ${+y.value} ${+z.value}`), a => {
              const c = E.read(a.get(d.file));
              const ref = E.add(c, { id: mobId(), pos: [+x.value, +y.value, +z.value], name: name.value, baby: baby.checked, ...more.read() });
              if (unseen.checked && mobId() === 'minecraft:giant') E.setOptions(ref, { Invisible: true });
              M.sel = `e${E.list(c).findIndex(o => o.ref === ref)}:${mobId()}`;
              a.set(d.file, E.write(c));
            }) }, UI.t('map.add_mob')),
            h('button', { type: 'button', onclick: () => { spot = null; show(); } }, UI.t('gui.cancel'))));
      } else {
        panel.replaceChildren(h('h2', {}, UI.t('map.nothing_picked')), h('p', {}, UI.t('map.click_a_player_or_mob_on')));
      }
    };

    for (const t of all) {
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
        where.textContent = UI.t('map.at_x_z', t.title, round(x), round(z));
      };
      b.onpointercancel = () => { from = null; draw(); };
      b.onpointerup = e => {
        if (!from) return;
        const f = from; from = null;
        M.sel = t.key; spot = null;
        if (f.moved) move(d, t, [inside(t.pos[0] + (e.clientX - f.x) / v.s), t.pos[1], inside(t.pos[2] + (e.clientY - f.y) / v.s)]);
        else show();
      };
      b.onclick = e => { if (e.detail === 0) { M.sel = t.key; spot = null; show(); } };
      world.append(b);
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
    // A click on the map, or Enter for the middle of it, is a mob's spot.
    const press = at => { spot = at.map(n => inside(round(n))); M.sel = null; show(); };
    stage.onpointerup = e => {
      if (pan && !pan.moved && e.button === 0) press(aimed(e));
      pan = null;
    };
    UI.mapControls(stage, v, { redraw: draw, drop: () => { pan = null; draw(); } });
    stage.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target === stage) press([v.x, v.z], e.shiftKey ? 2 : 0); });

    const worlds = list => { const dim = UI.select(list, d.id); dim.onchange = () => { M.dim = +dim.value; M.view = null; M.sel = null; M.found = null; UI.render(); }; return dim; };
    const finding = () => {
      const pick = UI.select([{ id: '', name: UI.t('map.pick_one', all.length) }, ...all.map(t => ({ id: t.key, name: t.title }))], M.sel || '');
      pick.onchange = () => {
        const t = all.find(t => t.key === pick.value);
        M.sel = t ? t.key : null; spot = null;
        if (t) { v.x = t.pos[0]; v.z = t.pos[2]; draw(); if (in3d) { M.look3 = [...t.pos, 30]; return UI.render(); } }
        show();
      };
      return UI.field(UI.t('map.find'), pick);
    };
    const filters = () => h('div', { className: 'wm-filters', role: 'group', 'aria-label': UI.t('map.show_on_the_map') }, KINDS().map(([k, text]) =>
      h('label', { className: 'check' }, h('input', { type: 'checkbox', checked: !M.hide.has(k), onchange: e => { e.target.checked ? M.hide.delete(k) : M.hide.add(k); UI.render(); } }), h('i', { className: `wm-swatch wm-k-${k}` }), text)));
    const options = in3d && UI.mapOptions(d.id, worlds(dims.filter(x => S.blocks.world.count(x.id))), finding(), filters());
    const tools = hasBlocks
      ? toolRow(tool)
      : h('div', { className: 'note wm-need' },
        h('p', {}, S.blocks ? UI.t('map.your_save_has_no_blocks_for') : UI.t('map.your_zip_has_no_1_files')));
    draw(); show();
    let solid = null;
    if (in3d) {
      const press = id => () => document.getElementById(id).click();
      const picks = hit => { const next = hit.at.map((n, i) => n + hit.face[i]); spot = [next[0] + .5, next[2] + .5, next[1]]; M.sel = null; show(); UI.wake3d(); };
      const pickMob = x => { M.sel = x.key; spot = null; show(); UI.wake3d(); return true; };
      const edit = { panel, options, modes: UI.mapModes(tool), undo: press('undo'), redo: press('redo'), left: () => { if (panel.parentNode !== wm) wm.append(panel); },
        bar: () => [h('p', { className: 'w3-now' }, UI.t('map.players_and_mobs'))], keys: UI.t('map.left_click_choose_a_player_or'),
        clear: () => { const t = all.find(t => t.key === M.sel); if (t && !t.player) remove(d, t); },
        box: { get from() { return spot && M.sel == null ? [Math.floor(spot[0]), spot[2], Math.floor(spot[1])] : null; }, to: null }, pick: picks, hit: () => {}, gates: () => [],
        names: () => all.map(t => ({ name: t.title, icon: t.icon, pos: t.pos, key: t.key, chosen: t.key === M.sel, far: 128 })),
        // A left click in full screen is for who stands there, a right click for the spot. Their settings open beside it.
        choose: pickMob, onName: (x, button) => (button === 0 ? pickMob(x) : null), open: (hit, button) => { if (button !== 2) return false; picks(hit); return true; } };
      const wm = { append: el => solid.parentNode?.append(el) };
      solid = h('div', {}, UI.view3(d.id, edit));
    }
    return h('div', {},
      h('h1', {}, UI.t('nav.map')),
      h('datalist', { id: 'items' }, PSE.catalog.items.map(v => h('option', { value: v }))),
      h('div', { className: 'row' }, UI.field(UI.t('nav.world'), worlds(dims)), hasBlocks ? UI.lidField(d.id) : null, finding()),
      filters(), tools,
      in3d ? [h('div', { className: 'wm' }, solid, panel), below] : [
      h('div', { className: 'wm' },
        h('div', {},
          stage,
          h('div', { className: 'row wm-zoom' },
            h('button', { type: 'button', 'aria-label': UI.t('gui.zoom_in'), onclick: () => zoom(1.5) }, '+'),
            h('button', { type: 'button', 'aria-label': UI.t('gui.zoom_out'), onclick: () => zoom(1 / 1.5) }, '−'),
            h('button', { type: 'button', onclick: () => { Object.assign(v, fit(stage.clientWidth, stage.clientHeight)); draw(); } }, UI.t('map.show_everything')),
            hasBlocks ? h('button', { type: 'button', onclick: () => { const top = topAt(Math.floor(v.x), Math.floor(v.z)); UI.solidMap([v.x, top ? top.y + 1 : 64, v.z, 60]); } }, UI.t('gui.3d_view')) : null),
          finder, where,
          pic?.made ? h('ul', { className: 'gen-key' }, h('li', {}, h('i', { style: 'background:#22C55E' }), UI.t('map.generated_by_legacy_forge'))) : null),
        panel), below]);
  }
  const { players, ...rest } = UI.pages;
  UI.pages = { players, map: ['nav.map', page], ...rest };
})();
