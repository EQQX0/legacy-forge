(() => {
  const PSE = globalThis.PSE, UI = (PSE.ui = {});
  function h(tag, props = {}, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k in el && k !== 'list') el[k] = v;
      else el.setAttribute(k, v);
    }
    el.append(...kids.flat().filter(x => x != null && x !== false));
    return el;
  }
  UI.h = h;
  // Texts by their key, see src/lang.js. nm: one of the game's names, from the English one. said: what src/ says in English.
  UI.t = PSE.t; UI.tn = PSE.tn; UI.parts = PSE.lang.parts; UI.partsN = PSE.lang.partsN; UI.nm = PSE.lang.name;
  // What went wrong. The browser's own errors about a file are in English, so those are said here.
  UI.said = e => (e instanceof DOMException && /^Not(Readable|Found)Error$/.test(e.name) ? UI.t('gui.file_not_readable') : PSE.lang.said(e?.message ?? e));
  UI.named = list => list.map(o => ({ ...o, name: UI.nm(o.name) }));
  UI.mob = id => { const words = UI.short(id), known = UI.nm(words); return known === words ? UI.thing(id) : known; };
  // The name of something in a picker. A kit someone made is called what they called it.
  UI.shown = b => (b.kit ? UI.kitName(b.kit) : UI.nm(b.name));
  UI.kitName = kit => (kit.ready ? PSE.lang.own(kit.name) : kit.name);
  UI.blockName = id => { const name = PSE.blockInfo.name(id); return /^Block \d+$/.test(name) ? UI.t('kit.block_n', id) : UI.nm(name); };
  // Names in a row, and how many more there are.
  UI.list = (names, most = Infinity) => { const all = names.slice(0, most).join(UI.t('gui.comma')); return names.length > most ? UI.tn('gui.and_more', names.length - most, all) : all; };
  // What a step of the history is called. The one of the converter has a fixed name inside the save's history.
  UI.step = label => (label === PSE.layers?.LABEL ? UI.t('kit.converted_a_world') : label);
  // Something a converter had no match for, from its id: the game's name for it when there is one.
  UI.thing = id => { const words = UI.short(id), known = UI.nm(words.charAt(0).toUpperCase() + words.slice(1)); return known.toLowerCase() === words ? words : known; };
  UI.num = v => v.toLocaleString(PSE.lang.locale);
  UI.plain = s => String(s ?? '').replace(/§./g, '');
  UI.short = id => String(id).replace('minecraft:', '').replace(/_/g, ' ');
  // Short messages at the bottom of the page. kind is ok, bad or info: what worked, what did not, and anything else worth knowing.
  const SHOWN = { ok: ['emerald', 3500], bad: ['tnt', 8000], info: ['paper', 5000] };
  let notes = null;
  // Only what is inside an open window or the full screen part can be seen and is read out, so that is where they go.
  const settle = () => {
    if (!notes) return;
    const home = [...document.querySelectorAll('dialog[open]')].pop() || document.fullscreenElement || document.body;
    if (notes.parentNode !== home) {
      home.append(notes);
      // A window that closes leaves the messages to the page.
      if (home.localName === 'dialog') home.addEventListener('close', () => { if (notes.parentNode === home || !notes.isConnected) settle(); }, { once: true });
    }
    // On top of everything, windows included.
    if (!notes.showPopover) return;
    if (notes.matches(':popover-open')) notes.hidePopover();
    if (notes.childElementCount) notes.showPopover();
  };
  UI.toast = (msg, kind = 'info') => {
    const [icon, time] = SHOWN[kind];
    notes ||= document.getElementById('toast');
    // The same message again takes the place of the first, and there are never more than three.
    for (const t of [...notes.children]) if (t.dataset.msg === String(msg)) t.remove();
    while (notes.childElementCount > 2) notes.firstElementChild.remove();
    const el = h('div', { className: 'toast ' + kind, 'data-msg': msg }, UI.icon(icon), h('span', {}, msg));
    const gone = () => {
      const home = notes.parentNode, had = el.contains(document.activeElement);
      el.remove(); if (!notes.childElementCount) settle();
      // Closed with the keyboard: the focus goes back to the window it was in.
      if (had && home?.localName === 'dialog') home.querySelector('.primary, button')?.focus();
    };
    if (kind === 'bad') el.append(h('button', { type: 'button', 'aria-label': UI.t('kit.close_message'), onclick: gone }, '\u00d7'));
    settle(); notes.append(el); settle();
    setTimeout(gone, time);
  };
  // For a window that draws itself again and so loses the messages in it.
  UI.toast.stay = settle;
  const T = PSE.textures;
  // Items that only differ by their damage number are often missing from the catalog, so the search would not find them.
  for (const k of PSE.variants.ids) if (!PSE.catalog.items.includes('minecraft:' + k)) PSE.catalog.items.push('minecraft:' + k);
  // Color and wood variants share an id and differ by damage value; tools use damage for wear, so fall back to the plain id.
  const picture = new Map();
  const loaded = data => { if (!picture.has(data)) picture.set(data, new Promise(done => { const i = new Image(); i.onload = () => done(i); i.src = 'data:image/png;base64,' + data; })); return picture.get(data); };
  // A bottle with its liquid in the color of the potion. plain: the arrow without a tip, to tell which part of a tipped one is colored.
  const bottle = (data, color, plain) => {
    const c = h('canvas', { width: 32, height: 32, 'aria-hidden': 'true' });
    Promise.all([loaded(data), plain && loaded(plain)]).then(([i, bare]) => {
      c.width = i.width; c.height = i.height;
      const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(i, 0, 0);
      const px = g.getImageData(0, 0, c.width, c.height), p = px.data;
      let q = null;
      if (bare) { g.clearRect(0, 0, c.width, c.height); g.drawImage(bare, 0, 0); q = g.getImageData(0, 0, c.width, c.height).data; }
      for (let n = 0; n < p.length; n += 4) if (q ? p[n + 3] && [0, 1, 2, 3].some(k => p[n + k] !== q[n + k]) : p[n] > p[n + 1] * 1.25 && p[n + 2] > p[n + 1] * 1.25) { const light = Math.max(p[n], p[n + 2]) / (q ? 255 : 230); for (let k = 0; k < 3; k++) p[n + k] = Math.min(255, (color >> (16 - 8 * k) & 255) * light); }
      g.putImageData(px, 0, 0);
    });
    return c;
  };
  // A spawn egg: the gray shell and spots, each in its own color of the mob.
  const egg = colors => {
    const c = h('canvas', { width: 16, height: 16, 'aria-hidden': 'true' });
    Promise.all([loaded(PSE.eggs.shell), loaded(PSE.eggs.spots)]).then(layers => {
      const g = c.getContext('2d', { willReadFrequently: true }), out = g.createImageData(16, 16);
      layers.forEach((l, i) => {
        g.clearRect(0, 0, 16, 16); g.drawImage(l, 0, 0);
        const p = g.getImageData(0, 0, 16, 16).data;
        for (let n = 0; n < p.length; n += 4) if (p[n + 3]) { for (let k = 0; k < 3; k++) out.data[n + k] = p[n + k] * (colors[i] >> (16 - 8 * k) & 255) / 255; out.data[n + 3] = 255; }
      });
      g.putImageData(out, 0, 0);
    });
    return c;
  };
  // of: the item itself, for the brew in a bottle and the mob in an egg.
  UI.icon = (id, damage = 0, of = null) => {
    const key = String(id).replace('minecraft:', ''), pic = PSE.itemList.picture(key, damage), data = T.icons[pic];
    const b = !data && PSE.itemList.block(key, damage);
    if (b && UI.blockIcon) return UI.blockIcon(b);
    if (data && of && /^((splash_|lingering_)?potion|tipped_arrow)$/.test(key)) return bottle(data, PSE.potions.color(of), key === 'tipped_arrow' ? T.icons.arrow : null);
    const shades = data && of?.mob && key === 'spawn_egg' && PSE.eggs.colors(of.mob);
    if (shades) return egg(shades);
    if (!data) return h('span', { className: 'noicon', 'aria-hidden': 'true' }, UI.short(id));
    // Plants that take their green from the biome have grey pictures.
    return h('img', { src: 'data:image/png;base64,' + data, alt: '', draggable: false, className: /^(tall_grass|fern|double_grass|double_fern|vine|waterlily)$/.test(pic) ? 'leafy' : '' });
  };
  // Draws text with the game's own bitmap font. Falls back to normal text for characters it lacks.
  const font = new Image();
  const fontReady = new Promise(done => { font.onload = done; });
  font.src = 'data:image/png;base64,' + T.ui.font;
  let widths;
  UI.pixel = async (el, scale, color) => {
    const text = el.textContent;
    if (!text) return;
    // The picture only has plain letters. The rest is written in the same font at the same size, so a title looks alike in every language.
    if (!/^[\x20-\x7e]+$/.test(text)) { el.classList.add('pixel'); Object.assign(el.style, { fontSize: 8 * scale + 'px', color }); return; }
    await fontReady;
    const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true });
    if (!widths) {
      c.width = c.height = 128; g.drawImage(font, 0, 0);
      const px = g.getImageData(0, 0, 128, 128).data;
      widths = Array.from({ length: 128 }, (_, n) => {
        if (n === 32) return 3;
        for (let x = 7; x >= 0; x--) for (let y = 0; y < 8; y++)
          if (px[(((n >> 4) * 8 + y) * 128 + (n & 15) * 8 + x) * 4 + 3]) return x + 1;
        return 3;
      });
    }
    const codes = [...text].map(x => x.charCodeAt(0));
    c.width = codes.reduce((w, n) => w + widths[n] + 1, 0); c.height = 9;
    let x = 0;
    for (const n of codes) { g.drawImage(font, (n & 15) * 8, (n >> 4) * 8, 8, 8, x, 0, 8, 8); x += widths[n] + 1; }
    g.globalCompositeOperation = 'source-in'; g.fillStyle = color; g.fillRect(0, 0, c.width, 9);
    c.className = 'px'; c.style.width = c.width * scale + 'px';
    c.setAttribute('aria-hidden', 'true');
    el.setAttribute('aria-label', text);
    el.replaceChildren(c);
  };
  const dlg = () => document.getElementById('dialog');
  // How many slots an item has inside it, or 0 when it is not a container.
  const room = id => {
    const k = String(id).trim().replace('minecraft:', ''), n = +k;
    if (/(^|_)shulker_box$/.test(k) || (n >= 219 && n <= 234)) return 27;
    if (['chest', 'trapped_chest', '54', '146'].includes(k)) return 27;
    if (['dispenser', 'dropper', '23', '158'].includes(k)) return 9;
    if (['hopper', '154'].includes(k)) return 5;
    return 0;
  };
  UI.confirm = (title, text, yes) => new Promise(done => {
    const d = dlg(), close = v => { d.close(); done(v); };
    d.replaceChildren(h('div', { className: 'dlg' }, h('h2', {}, title), h('p', {}, text),
      h('div', { className: 'foot' },
        h('button', { type: 'button', onclick: () => close(false) }, UI.t('gui.cancel')),
        h('button', { type: 'button', className: 'danger solid', onclick: () => close(true) }, yes))));
    d.oncancel = () => done(false);
    d.showModal();
  });
  // The number in a box when someone starts to change it.
  const typed = new WeakMap();
  document.addEventListener('focusin', e => { if (e.target.type === 'number' && e.target.value !== '') typed.set(e.target, e.target.value); });
  // A decimal comma, for a browser whose own language has a point: it would leave the comma out, and 8,5 would be 85.
  const comma = new Intl.NumberFormat(navigator.language).format(1.5)[1] === ',';
  document.addEventListener('beforeinput', e => {
    if (e.target.type !== 'number' || !(e.data === '٫' || e.data === ',' && !comma)) return;
    e.preventDefault();
    document.execCommand('insertText', false, comma ? ',' : '.');
  });
  // A number typed past its box's min or max snaps to the nearest safe value, before anything reads it.
  document.addEventListener('change', e => {
    const i = e.target;
    if (i.type !== 'number') return;
    // Emptied, or not a number: what was there comes back, unless empty has a meaning of its own there.
    if (i.value === '') {
      if (i.placeholder || !typed.has(i)) return;
      i.value = typed.get(i);
      i.dispatchEvent(new Event('input', { bubbles: true }));
      // Nothing was changed, so nothing is to be saved.
      e.stopImmediatePropagation();
      return;
    }
    const v = +i.value, safe = Math.min(i.max === '' ? Infinity : +i.max, Math.max(i.min === '' ? -Infinity : +i.min, v));
    typed.set(i, String(safe));
    if (safe === v) return;
    i.value = safe;
    i.dispatchEvent(new Event('input', { bubbles: true }));
    UI.toast(UI.t(safe < v ? 'kit.changed_to_highest' : 'kit.changed_to_lowest', safe), 'info');
  }, true);
  UI.field = (label, input) => h('label', { className: 'f' }, label, input);
  // A slider tied to a number box: drag for the usual range, type for anything up to the box's max.
  UI.slide = (input, sliderMax, label) => {
    input.setAttribute('aria-label', label);
    const r = h('input', { type: 'range', min: input.min, max: sliderMax, step: 1, value: input.value });
    r.setAttribute('aria-label', UI.t('kit.slider', label));
    r.oninput = () => { input.value = r.value; };
    input.addEventListener('input', () => { r.value = input.value; });
    return h('span', { className: 'slide' }, r, input);
  };
  // A slider with what it stands at written above it: name(value) gives the words. move(value) is called all the time while it is dragged and
  // pick(value) once it is let go. lines marks every stop, for a slider with only a few. set(value) moves it from outside.
  UI.slider = (label, { min = 0, max, name, lines, move, pick }) => {
    const r = h('input', { type: 'range', min, max, step: 1, 'aria-label': label }), says = h('b', { 'aria-hidden': 'true' });
    const say = () => { says.textContent = name(+r.value); r.setAttribute('aria-valuetext', says.textContent); };
    const el = h('label', { className: 'f slider' + (lines ? ' lines' : '') }, h('span', {}, label, says), r);
    r.style.setProperty('--gaps', max - min);
    r.oninput = () => { say(); move?.(+r.value); };
    r.onchange = () => pick?.(+r.value);
    // Not out of the hand that is dragging it.
    el.set = n => { if (r.matches?.(':active')) return; r.value = n; say(); };
    el.set(min);
    return el;
  };
  // A small picture of a block, cut out of the 3D view's texture strip.
  UI.blockTile = key => {
    const tex = PSE.blockTextures, [id, data = 0] = String(key).split(':'), t = tex && (tex.map[id + ':' + data] || tex.map[id]);
    const el = h('i', { className: 'b-tile' + (id === '0' ? ' air' : ''), 'aria-hidden': 'true' });
    if (t && id !== '0') {
      if (!UI.blockTile.ready) { document.documentElement.style.setProperty('--tiles', `url(data:image/png;base64,${tex.png})`); UI.blockTile.ready = true; }
      el.style.backgroundImage = 'var(--tiles)';
      el.style.backgroundSize = `100% ${tex.count * 100}%`;
      el.style.backgroundPosition = `0 ${t[1] / (tex.count - 1) * 100}%`;
    }
    return el;
  };
  UI.select = (options, value) => {
    const s = h('select', {}, options.map(o => h('option', { value: o.id }, o.name)));
    if (value != null) {
      if (!options.some(o => String(o.id) === String(value))) s.append(h('option', { value }, UI.t('kit.unknown', value)));
      s.value = value;
    }
    return s;
  };
  // The list under a select is drawn here instead of by the browser, so it looks like the rest of the page. The select stays where it is
  // and keeps its value, so every page that reads it works as before: choosing an entry sets the value and fires its events.
  (() => {
    let box = null, sel = null, hot = -1;
    const close = () => { box?.remove(); box = sel = null; };
    const light = i => {
      const rows = [...box.children];
      rows[hot]?.classList.remove('hot');
      hot = Math.max(0, Math.min(rows.length - 1, i));
      rows[hot]?.classList.add('hot');
      rows[hot]?.scrollIntoView({ block: 'nearest' });
    };
    const pick = i => {
      const s = sel, o = s.options[i];
      close();
      if (!o || s.selectedIndex === i) return s.focus();
      s.selectedIndex = i;
      s.dispatchEvent(new Event('input', { bubbles: true }));
      s.dispatchEvent(new Event('change', { bubbles: true }));
      s.focus();
    };
    const open = s => {
      close();
      sel = s;
      const at = s.getBoundingClientRect(), list = [...s.options];
      box = h('div', { className: 'dd', role: 'listbox', style: `min-width:${Math.round(at.width)}px` },
        list.map((o, i) => h('div', { role: 'option', 'aria-selected': String(i === s.selectedIndex), onmousedown: e => { e.preventDefault(); pick(i); }, onmousemove: () => { if (hot !== i) light(i); } }, o.textContent)));
      (s.closest('dialog') || document.fullscreenElement || document.body).append(box);
      // In a window, the list stops above the buttons pinned at its foot.
      const floor = s.closest('dialog')?.querySelector('.foot')?.getBoundingClientRect().top ?? innerHeight;
      const room = floor - at.bottom - 8, h2 = Math.min(box.scrollHeight, 340);
      const below = room >= Math.min(h2, 160) || room >= at.top - 8;
      box.style.left = Math.round(Math.min(at.left, innerWidth - box.offsetWidth - 8)) + 'px';
      box.style.maxHeight = Math.max(100, Math.min(340, below ? room : at.top - 8)) + 'px';
      box.style.top = below ? Math.round(at.bottom - 2) + 'px' : Math.round(at.top - box.offsetHeight + 2) + 'px';
      hot = -1; light(Math.max(0, s.selectedIndex));
    };
    document.addEventListener('mousedown', e => {
      const s = e.target.closest?.('select');
      if (box && !box.contains(e.target) && s !== sel) close();
      if (!s || s.disabled || e.button) return;
      e.preventDefault();
      s.focus();
      if (box && sel === s) close(); else open(s);
    });
    document.addEventListener('keydown', e => {
      if (box) {
        const k = e.key;
        if (k === 'Escape') { e.preventDefault(); e.stopPropagation(); const s = sel; close(); s.focus(); }
        else if (k === 'Enter' || k === ' ') { e.preventDefault(); pick(hot); }
        else if (k === 'ArrowDown') { e.preventDefault(); light(hot + 1); }
        else if (k === 'ArrowUp') { e.preventDefault(); light(hot - 1); }
        else if (k === 'Home') { e.preventDefault(); light(0); }
        else if (k === 'End') { e.preventDefault(); light(1e9); }
        else if (k === 'Tab') close();
        else if (k.length === 1 && !e.ctrlKey && !e.metaKey) {
          const from = [...sel.options].findIndex((o, i) => i > hot && PSE.fold(o.textContent).startsWith(PSE.fold(k)));
          const any = from >= 0 ? from : [...sel.options].findIndex(o => PSE.fold(o.textContent).startsWith(PSE.fold(k)));
          if (any >= 0) light(any);
        }
        return;
      }
      const s = e.target;
      if (s?.tagName === 'SELECT' && !s.disabled && (e.key === 'Enter' || e.key === ' ' || (e.altKey && e.key === 'ArrowDown'))) { e.preventDefault(); open(s); }
    }, true);
    addEventListener('hashchange', close);
    addEventListener('resize', close);
    addEventListener('blur', close);
    document.addEventListener('scroll', e => { if (box && !box.contains(e.target)) close(); }, true);
  })();
  // The window for one item. With no item yet, it is chosen first, and what needs nothing more is done with that.
  UI.itemDialog = async (item, slot) => {
    if (item) return itemWindow(item, slot);
    const { picked, amount } = await UI.chooseItem(UI.t('kit.add_item'), null, { amount: slot >= 100 ? null : 1, tab: slot >= 100 ? 5 : null });
    if (!picked) return null;
    const made = { ...UI.plainItem(picked, amount), slot };
    return UI.needsMore(made) ? itemWindow(made, slot, true) : made;
  };
  // fresh: the item was only just chosen, so closing the window keeps it.
  const itemWindow = (item, slot, fresh = false) => new Promise(done => {
    // Each item gets its own dialog, so an item inside a shulker can open on top of the shulker.
    const d = h('dialog', {}), C = PSE.catalog;
    const it = { count: 1, damage: 0, name: '', lore: [], ench: [], unbreakable: false, potion: [], inside: [], ...structuredClone(item) };
    const inside = h('div', { className: 'inside', hidden: true });
    const syncInside = () => {
      const n = room(id.value);
      inside.hidden = !n;
      inside.replaceChildren(...(n ? [h('h2', {}, UI.t('gui.what_is_inside')),
        UI.inventory(it.inside, list => { it.inside = list; syncInside(); }, { slots: n })] : []));
    };
    const id = h('input', { value: it.id || '', maxLength: 100, placeholder: 'minecraft:diamond_sword' });
    const count = h('input', { type: 'number', value: it.count, min: 1, max: 127 });
    const damage = h('input', { type: 'number', value: it.damage, min: 0, max: 32767 });
    const name = h('input', { value: it.name, maxLength: 100, placeholder: UI.t('kit.leave_empty_for_the_normal_name') });
    const unb = h('input', { type: 'checkbox', role: 'switch', checked: it.unbreakable });
    const unbRow = h('label', { className: 'check' }, unb, UI.t('kit.unbreakable'));
    const pot = h('div', { className: 'lines' });
    const what = h('button', { type: 'button', className: 'b-pick', 'aria-haspopup': 'dialog', onclick: async () => {
      const { picked } = await UI.chooseItem(UI.t('kit.item'), { ...it, id: id.value, damage: +damage.value });
      if (picked && (picked.id !== 'minecraft:' + key() || !PSE.variants.of(picked.id)?.max && !/filled_map$/.test(picked.id))) { id.value = picked.id; changed(); damage.value = picked.damage; it.brew = picked.brew || ''; it.mob = picked.mob || ''; it.spawns = picked.spawns || ''; if (picked.kit) { it.inside = UI.plainItem(picked).inside; name.value = picked.name; syncInside(); } showWhat(); }
      what.focus();
    } });
    // The item with the effects as they are typed in now, and the color those give it.
    const effects = () => [...pot.children].map(r => ({ id: +r.children[0].value, amp: r.children[1].value - 1, ticks: r.children[2].value * 20, ...(r.quiet && { quiet: true }) }));
    const colored = () => PSE.potions.tinted({ ...it, id: id.value, potion: effects() }, { ...item, brew: item.brew || '' });
    const showWhat = () => what.replaceChildren(UI.icon(id.value, +damage.value, colored()), h('span', {}, UI.itemName(id.value, +damage.value, it)));
    // A map's number is its damage value. When the item is a map, the save's maps are shown to pick from.
    const mapPick = h('div', { className: 'f', hidden: true });
    const syncMaps = () => {
      const on = /^(minecraft:)?(filled_map|358)$/.test(id.value.trim());
      mapPick.hidden = !on;
      if (!on) return mapPick.replaceChildren();
      const A = UI.state?.session?.archive;
      const nums = (A ? A.names() : []).map(n => /^data\/map_(\d+)\.dat$/.exec(n)?.[1]).filter(x => x != null).map(Number).sort((a, b) => a - b);
      const mark = () => grid.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(+b.value === +damage.value)));
      const grid = h('div', { className: 'map-pick' }, nums.map(n => {
        const c = h('canvas', { width: 128, height: 128, 'aria-hidden': 'true' });
        c.getContext('2d').putImageData(new ImageData(PSE.world.mapToRgba(A.get(`data/map_${n}.dat`)), 128, 128), 0, 0);
        return h('button', { type: 'button', value: n, onclick: () => { damage.value = n; mark(); } }, c, h('span', {}, UI.t('kit.map_n', n)));
      }));
      damage.oninput = mark;
      mapPick.replaceChildren(UI.t('kit.which_map'), nums.length ? grid : h('p', { className: 'dim' }, UI.t('kit.this_save_has_no_maps_yet')));
      mark();
    };
    // The damage number shown as what it means for this item.
    const kind = h('div', { className: 'f', hidden: true });
    const key = () => id.value.trim().replace('minecraft:', '');
    const syncKind = () => {
      const v = PSE.variants.of(id.value);
      // Colors and kinds are chosen with the item itself.
      kind.hidden = !v?.max;
      if (!v?.max) { damage.oninput = damage.oninput || showWhat; return kind.replaceChildren(); }
      const said = h('span', { className: 'dim' });
      const bar = h('input', { type: 'range', min: 1, max: v.max, step: 1, value: Math.max(1, v.max - damage.value) });
      bar.setAttribute('aria-label', UI.t('kit.durability'));
      const show = () => { said.textContent = UI.t(+bar.value === v.max ? 'kit.uses_left_new' : 'kit.uses_left', bar.value, v.max); };
      bar.oninput = () => { damage.value = v.max - bar.value; show(); };
      damage.oninput = () => { bar.value = Math.max(1, v.max - damage.value); show(); };
      show();
      return kind.replaceChildren(UI.t('kit.durability'), h('span', { className: 'dura' }, bar,
        h('button', { type: 'button', onclick: () => { bar.value = v.max; bar.oninput(); } }, UI.t('kit.brand_new'))), said, unbRow);
    };
    let was = key();
    const changed = () => {
      // A red wool's 14 means nothing on a sword, so the number starts over when the item changes.
      if (key() !== was && (PSE.variants.of(was) || PSE.variants.of(key()))) damage.value = 0;
      if (key() !== was) it.brew = it.mob = it.spawns = '';
      was = key();
      damage.oninput = null;
      syncMaps(); syncKind(); syncInside(); syncPotion(); showWhat();
    };
    id.oninput = changed;
    syncMaps(); syncKind(); syncInside(); showWhat();
    const V = PSE.variants, potSection = h('div', {}), attrs = h('div', { className: 'lines' });
    const syncPotion = () => { potSection.hidden = !V.isPotion(id.value); };
    const addAttr = a => {
      const what = UI.select(UI.named(V.attributes), a.attr);
      const n = h('input', { type: 'number', step: 'any', required: true, value: V.fromAmount(a.attr, a.op, a.amount) });
      what.setAttribute('aria-label', UI.t('gui.effect'));
      const unit = h('span', { className: 'unit' });
      let op = a.op;
      const label = () => {
        const def = V.attributes.find(x => x.id === what.value);
        unit.textContent = def?.unit || '';
        [n.min, n.max] = (PSE.limits.amounts[what.value] || [-2048, 2048]).map(x => V.fromAmount(what.value, op, x));
        n.setAttribute('aria-label', UI.t(def?.unit ? 'kit.amount_in_percent' : 'gui.amount'));
      };
      what.onchange = () => {
        const def = V.attributes.find(x => x.id === what.value);
        if (def) { op = def.op; n.value = def.start; }
        label();
      };
      label();
      const row = h('div', { className: 'line attr' }, what, h('span', { className: 'num' }, n, unit));
      row.append(x(row));
      // Automatic (no slot) lets the game apply it wherever the item is held or worn. Advanced pins it to one place.
      const slot = UI.select([{ id: '', name: UI.t('kit.automatic') }, ...UI.named(V.slots.filter(s => s.id))], a.slot || '');
      slot.setAttribute('aria-label', UI.t('kit.works'));
      row.append(h('details', { className: 'advanced', open: !!a.slot }, h('summary', {}, UI.t('kit.advanced')), UI.field(UI.t('kit.works'), slot)));
      row.read = () => ({ ...a, attr: what.value, op, slot: slot.value,
        amount: what.value === a.attr && +n.value === V.fromAmount(a.attr, a.op, a.amount) ? a.amount : V.toAmount(what.value, op, +n.value) });
      attrs.append(row);
    };
    const ench = h('div', { className: 'lines' });
    const x = row => h('button', { type: 'button', 'aria-label': UI.t('villager.remove'), onclick: () => row.remove() }, '✕');
    const addEnch = e => {
      const row = h('div', { className: 'line two' }, UI.select(UI.named(C.enchants), e.id), UI.slide(h('input', { type: 'number', value: e.lvl, min: 1, max: 255 }), 255, UI.t('gui.level')));
      const what = row.firstChild, lvl = row.querySelector('input[type=number]'), cap = () => {
        lvl.max = row.querySelector('input[type=range]').max = PSE.limits.level(+what.value, 1e9);
        if (+lvl.value > +lvl.max) { lvl.value = lvl.max; lvl.dispatchEvent(new Event('input')); }
      };
      what.addEventListener('change', cap);
      if (+what.value === 9) cap();
      row.append(x(row)); ench.append(row);
    };
    const addPot = e => {
      const row = h('div', { className: 'line' }, UI.select(UI.named(C.effects), e.id),
        h('input', { type: 'number', value: e.amp + 1, min: 1, max: 255, 'aria-label': UI.t('gui.level'), title: UI.t('gui.level') }),
        h('input', { type: 'number', value: Math.round(e.ticks / 20), min: 1, max: 100000000, 'aria-label': UI.t('kit.seconds'), title: UI.t('kit.seconds') }));
      row.append(x(row)); row.quiet = e.quiet; pot.append(row);
    };
    it.ench.forEach(addEnch); it.potion.forEach(addPot); (it.attrs || []).forEach(addAttr); showWhat();
    potSection.append(h('h2', {}, UI.t('kit.potion_effects')), h('p', { className: 'dim' }, UI.t('kit.columns_effect_level_seconds')), pot,
      h('button', { type: 'button', onclick: () => addPot({ id: 1, amp: 1, ticks: 36000 }) }, UI.t('gui.add_effect')));
    syncPotion();
    for (const e of ['input', 'change', 'click']) potSection.addEventListener(e, () => { if (V.isPotion(id.value)) showWhat(); });
    const close = v => { d.close(); d.remove(); done(v); };
    const form = h('form', { className: 'dlg' },
      h('h2', {}, fresh ? UI.t('kit.add_item') : UI.t('kit.edit_item')),
      h('div', { className: 'f' }, UI.t('kit.item'), what), mapPick, kind, inside,
      h('div', { className: 'f' }, UI.t('gui.amount'), UI.slide(count, 127, UI.t('gui.amount'))),
      UI.field(UI.t('gui.name'), name),
      h('div', {}, h('h2', {}, UI.t('kit.enchantments')), ench,
        h('button', { type: 'button', onclick: () => addEnch({ id: 16, lvl: 5 }) }, UI.t('kit.add_enchantment'))),
      h('details', { className: 'advanced' }, h('summary', {}, UI.t('kit.advanced')), UI.field(UI.t('kit.item_id'), id), UI.field(UI.t('kit.damage_number'), damage)),
      h('div', {}, h('h2', {}, UI.t('kit.attributes')),
        attrs,
        h('button', { type: 'button', onclick: () => {
          // A sword keeps hitting for its own damage, so that damage shows as a row of its own that can be changed.
          if (!attrs.children.length) PSE.players.baseAttrs(id.value).forEach(addAttr);
          addAttr({ attr: 'generic.movementSpeed', amount: 1, op: 1, slot: '' });
        } }, UI.t('kit.add_attribute'))),
      potSection,
      h('div', { className: 'foot' },
        !fresh ? h('button', { type: 'button', className: 'danger', onclick: () => close({ remove: true }) }, UI.t('kit.remove_item')) : null,
        h('button', { type: 'button', onclick: () => close(null) }, UI.t('gui.cancel')),
        h('button', { type: 'button', className: 'primary', onclick: () => finish() }, UI.t('gui.done'))));
    const made = v => ({ ...it, slot, id: v, count: +count.value || 1, damage: +damage.value || 0, name: name.value,
        unbreakable: unb.checked && (!!PSE.variants.of(v)?.max || v === item.id),
        ench: [...ench.children].map(r => ({ id: +r.children[0].value, lvl: +r.querySelector('input[type=number]').value })),
        potion: effects(), ...(PSE.variants.isPotion(v) && { tint: colored().tint }),
        attrs: [...attrs.children].map(r => r.read()) });
    // What the window held when it opened, so that looking at an item is not an edit.
    const asText = o => JSON.stringify(o, (_, x) => (typeof x === 'bigint' ? String(x) : x));
    form.onsubmit = ev => {
      ev.preventDefault();
      let v = id.value.trim();
      if (!v) return;
      if (!v.includes(':')) v = 'minecraft:' + v;
      const out = made(v);
      close(!fresh && asText(out) === opened ? null : out);
    };
    d.replaceChildren(form);
    // Closing the window keeps what is in it. With no item picked there is nothing to keep.
    const finish = () => id.value.trim() ? form.requestSubmit() : close(null);
    d.oncancel = e => { e.preventDefault(); finish(); };
    const opened = asText(made(id.value));
    document.body.append(d);
    d.showModal();
  });
  // One tooltip for the whole page. A popover, so it also shows above an open item window.
  const tip = h('div', { className: 'item-tip', popover: 'manual', role: 'tooltip' });
  const hideTip = () => { if (tip.matches(':popover-open')) tip.hidePopover(); tip.remove(); };
  // Text with the game's color codes, as colored spans.
  const colored = text => String(text).split(/(?=§.)/).map(part => {
    const hex = part[0] === '§' && PSE.catalog.colorCodes.find(c => c.code === part.slice(0, 2).toLowerCase())?.hex;
    const el = h('span', {}, part.replace(/§./g, ''));
    if (hex) el.style.color = hex;
    return el;
  });
  UI.colored = colored;
  // Health as a row of hearts with "5/10" beside it. Both are health, two to a heart. More than ten hearts are shown as ten, filled by the share that is left.
  const HEART = ['.XXX.XXX.', 'XRRRXRRRX', 'XRWRRRRRX', 'XRRRRRRRX', 'XRRRRRRRX', '.XRRRRRX.', '..XRRRX..', '...XRX...', '....X....'];
  UI.hearts = (now, max = null) => {
    const n = x => String(Math.round(x * 50) / 100), all = max ?? now, count = Math.max(1, Math.min(10, Math.ceil(all / 2))), full = Math.min(count, all > 20 ? Math.ceil(now / all * 20) / 2 : Math.ceil(now) / 2);
    const cv = h('canvas', { width: count * 8 + 1, height: 9, 'aria-hidden': 'true' }), g = cv.getContext('2d');
    for (let i = 0; i < count; i++) HEART.forEach((row, y) => [...row].forEach((c, x) => {
      if (c === '.') return;
      g.fillStyle = c === 'X' ? '#000' : i + (x < 5 ? .5 : 1) > full ? '#4a3a3a' : c === 'W' ? '#ffc8c8' : '#ff1313';
      g.fillRect(i * 8 + x, y, 1, 1);
    }));
    cv.style.width = cv.width * 2 + 'px';
    const text = max == null ? n(now) : `${n(now)}/${n(max)}`;
    return h('div', { className: 'hearts', role: 'img', 'aria-label': UI.t('kit.hearts', text) }, cv, h('span', {}, text));
  };
  const showTip = (at, it) => {
    hideTip();
    tip.replaceChildren(...PSE.variants.tooltip(it).map(l => h('div', { className: 't-' + l.kind + (l.kind === 'name' && it.ench?.length ? ' t-magic' : '') }, colored(l.text))));
    putTip(at);
  };
  const putTip = at => {
    document.body.append(tip);
    tip.showPopover();
    const r = at.getBoundingClientRect(), w = tip.offsetWidth, ht = tip.offsetHeight;
    tip.style.left = Math.max(4, r.right + 8 + w > innerWidth ? r.left - w - 8 : r.right + 8) + 'px';
    tip.style.top = Math.max(4, Math.min(r.top, innerHeight - ht - 4)) + 'px';
  };
  UI.hideTip = hideTip;
  const tipOn = (el, show) => {
    el.addEventListener('pointerenter', show);
    el.addEventListener('focus', () => { if (el.matches(':focus-visible')) show(); });
    el.addEventListener('pointerleave', hideTip); el.addEventListener('blur', hideTip);
  };
  // A slot in a bar whose order can be changed: drag it onto another, or Shift and an arrow key. count is how many slots are filled, bar is what tells one bar from another.
  let sorting = null;
  UI.sorting = () => !!sorting;
  UI.sortSlot = (el, i, count, bar, move) => {
    const to = Math.min(i, count - 1), off = () => el.classList.remove('to-left', 'to-right'), here = () => sorting?.bar === bar && sorting.i !== to;
    el.ondragover = e => { if (!here()) return; e.preventDefault(); e.dataTransfer.dropEffect = 'move'; el.classList.add(to < sorting.i || i >= count ? 'to-left' : 'to-right'); };
    el.ondragleave = off;
    el.ondrop = e => { off(); if (!here()) return; e.preventDefault(); const from = sorting.i; sorting = null; move(from, to); };
    if (i >= count) return el;
    el.draggable = count > 1;
    el.ondragstart = e => { hideTip(); sorting = { bar, i }; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(i)); };
    el.ondragend = () => { sorting = null; UI.wake3d?.(); };
    el.addEventListener('keydown', e => {
      const next = i + ({ ArrowLeft: -1, ArrowRight: 1 }[e.key] || 0);
      if (!e.shiftKey || e.ctrlKey || e.altKey || e.metaKey || next === i) return;
      e.preventDefault(); e.stopPropagation();
      if (next >= 0 && next < count) move(i, next, true);
    });
    return el;
  };
  // The game's own tooltip, with just a name in it.
  UI.nameTip = (el, name) => tipOn(el, () => { hideTip(); if (sorting) return; tip.replaceChildren(h('div', { className: 't-name' }, name)); putTip(el); });
  // The same with everything there is to say about an item. get gives the item, or null for none.
  UI.itemTip = (el, get) => { tipOn(el, () => { const it = get(); if (it) showTip(el, it); }); return el; };
  addEventListener('scroll', hideTip, true);
  addEventListener('hashchange', hideTip);
  // The slot being dragged. Items move or swap inside their grid, or go to another grid of the same group.
  // With Shift held, every free slot the mouse goes over gets a copy at once. All of them are saved as one step when the mouse button is let go,
  // because drawing the page again would end the drag.
  // group: { save(changes, label) }, shared by the grids of a page. changes is [key, items] for each grid that changed, saved as one step.
  let drag = null;
  // A slot's button, to what puts a copy of the dragged item in it.
  const paints = new WeakMap();
  // The mouse can jump over slots, so the whole way from where it was is walked.
  document.addEventListener('dragover', e => {
    if (!drag) return;
    const [x, y] = (e.shiftKey && drag.last) || [e.clientX, e.clientY], dx = e.clientX - x, dy = e.clientY - y, steps = Math.ceil(Math.hypot(dx, dy) / 8) || 1;
    drag.last = e.shiftKey && [e.clientX, e.clientY];
    if (e.shiftKey) for (let i = 1; i <= steps; i++) paints.get(document.elementFromPoint(x + dx * i / steps, y + dy * i / steps)?.closest('.slot'))?.();
  });
  const endDrag = () => {
    const d = drag; drag = null;
    if (!d?.filled.size) return;
    const done = [...d.filled].map(([grid, slots]) => ({ grid, ...PSE.slots.fill(d.from, grid.items, slots) }));
    const label = UI.tn('kit.added_items', done.reduce((n, r) => n + r.count, 0));
    if (d.group) d.group.save(done.map(r => [r.grid.key, r.to]), label); else done[0].grid.onChange(done[0].to, label);
  };
  UI.inventory = (items, onChange, { ender = false, slots = 0, group = null, key = '' } = {}) => {
    const grid = { items, onChange, key };
    const fits = () => drag && (drag.items === items || (group && drag.group === group));
    const range = (a, n) => Array.from({ length: n }, (_, i) => a + i);
    // The slots that take anything, in the order they are shown.
    const places = ender || slots ? range(0, slots || 27) : [...range(9, 27), ...range(0, 9)];
    const show = (b, it) => {
      const wear = PSE.variants.wear(it);
      b.classList.toggle('ench', !!it.ench?.length);
      b.append(UI.icon(it.id, it.damage, it)); if (it.count > 1) b.append(h('span', { className: 'n' }, String(it.count)));
      if (!wear) return;
      const fill = h('i', {}), part = wear.left / wear.max;
      fill.style.width = part * 100 + '%';
      fill.style.background = `hsl(${Math.round(part * 120)} 100% 50%)`;
      b.append(h('span', { className: 'wear', 'aria-hidden': 'true' }, fill));
    };
    const cell = (slot, hint) => {
      const it = items.find(i => i.slot === slot);
      const wear = it && PSE.variants.wear(it);
      const label = it ? (PSE.lang.own(UI.plain(it.name) || '') || UI.itemName(it.id, it.damage, it)) + (it.count > 1 ? ', ' + it.count : '') + (wear ? UI.t('gui.comma') + UI.t('kit.uses_left', wear.left, wear.max) : '') : hint ? UI.t('kit.empty_place', hint) : UI.t('kit.empty_slot', slot + 1);
      const b = h('button', { type: 'button', className: 'slot', title: it ? '' : label, 'aria-label': label, ...(!it && !hint && { 'data-empty': '' }),
        onclick: async () => {
          hideTip();
          // Several items can be chosen for the free slots: this one first, then the ones after it.
          if (!it && places.includes(slot)) {
            const at = places.indexOf(slot), free = [...places.slice(at), ...places.slice(0, at)].filter(s => !items.some(i => i.slot === s));
            const { picked, amount } = await UI.chooseItem(UI.t('kit.add_items'), null, { many: { picks: [], most: free.length }, amount: 1 });
            if (!picked?.length) return;
            const added = picked.map((x, i) => ({ ...UI.plainItem(x, amount), slot: free[i] }));
            if (added.length > 1 || !UI.needsMore(added[0])) return onChange([...items, ...added], added.length > 1 ? UI.tn('kit.added_items', added.length) : UI.t('gui.added', UI.shown(picked[0])));
            const one = await itemWindow(added[0], slot, true);
            if (one) onChange([...items, one], UI.t('gui.added', UI.shown(picked[0])));
            return;
          }
          const r = await UI.itemDialog(it, slot);
          if (!r) return;
          const rest = items.filter(i => i !== it);
          onChange(r.remove ? rest : [...rest, r], r.remove ? UI.t('kit.removed', UI.itemName(it.id, it.damage, it)) : UI.t(it ? 'kit.edited' : 'gui.added', UI.itemName(r.id, r.damage, r)));
        } });
      // Drop on an empty slot to move the item there, or on a full one to swap the two.
      // Once a slot was filled in this drag, letting go does not move the item as well.
      const drops = e => fits() && !e.shiftKey && !drag.filled.size && !(drag.items === items && drag.slot === slot);
      b.ondragover = e => {
        b.classList.toggle('over', !!drops(e));
        if (!fits() || (!e.shiftKey && !drops(e))) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = e.shiftKey ? 'copy' : 'move';
      };
      b.ondragleave = () => b.classList.remove('over');
      if (!it && places.includes(slot)) paints.set(b, () => {
        if (!fits() || drag.filled.get(grid)?.includes(slot)) return;
        drag.filled.set(grid, [...(drag.filled.get(grid) || []), slot]);
        b.removeAttribute('data-empty');
        show(b, drag.from);
      });
      b.ondrop = e => {
        b.classList.remove('over');
        if (fits()) e.preventDefault();
        if (!drops(e)) return;
        const d = drag, { from } = d, name = x => UI.itemName(x.id, x.damage, x);
        const r = PSE.slots.move(d.items, d.slot, items, slot), label = it ? UI.t('kit.swapped_and', name(from), name(it)) : UI.t('kit.moved', name(from));
        if (d.items === items) onChange(r.to, label); else group.save([[d.key, r.from], [key, r.to]], label);
      };
      if (it) {
        b.draggable = true;
        // Right-click deletes the item. Undo brings it back.
        b.oncontextmenu = e => { e.preventDefault(); hideTip(); onChange(items.filter(i => i !== it), UI.t('kit.removed', UI.itemName(it.id, it.damage, it))); };
        b.ondragstart = e => { hideTip(); drag = { items, slot, group, key, from: it, filled: new Map() }; e.dataTransfer.effectAllowed = 'copyMove'; e.dataTransfer.setData('text/plain', String(slot)); };
        b.ondragend = endDrag;
        b.onpointerenter = b.onfocus = () => showTip(b, it);
        b.onpointerleave = b.onblur = hideTip;
        show(b, it);
      }
      else if (hint) b.append(h('span', { className: 'hint' }, hint));
      return b;
    };
    if (ender || slots) return h('div', { className: 'grid' }, range(0, slots || 27).map(s => cell(s)));
    return h('div', {},
      h('div', { className: 'gear' }, cell(103, UI.t('kit.head')), cell(102, UI.t('kit.chest')), cell(101, UI.t('kit.legs')), cell(100, UI.t('kit.feet')), cell(-106, UI.t('kit.off_hand_slot'))),
      h('div', { className: 'grid' }, range(9, 27).map(s => cell(s))),
      h('h2', {}, UI.t('kit.hotbar')),
      h('div', { className: 'grid' }, range(0, 9).map(s => cell(s))));
  };
})();
