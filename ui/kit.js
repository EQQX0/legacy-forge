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
  UI.plain = s => String(s).replace(/§./g, '');
  UI.short = id => String(id).replace('minecraft:', '').replace(/_/g, ' ');
  let timer, note = null;
  UI.toast = msg => {
    const t = (note ||= document.getElementById('toast')), home = document.fullscreenElement || document.body;
    // In full screen only what is inside that part of the page can be seen.
    if (t.parentNode !== home) home.append(t);
    t.textContent = msg; t.classList.add('on');
    clearTimeout(timer); timer = setTimeout(() => t.classList.remove('on'), 2600);
  };
  const T = PSE.textures;
  // Items that only differ by their damage number are often missing from the catalog, so the search would not find them.
  for (const k of PSE.variants.ids) if (!PSE.catalog.items.includes('minecraft:' + k)) PSE.catalog.items.push('minecraft:' + k);
  // Color and wood variants share an id and differ by damage value; tools use damage for wear, so fall back to the plain id.
  UI.icon = (id, damage = 0) => {
    const key = String(id).replace('minecraft:', ''), data = T.icons[key + ':' + damage] || T.icons[key];
    if (!data) return h('span', { className: 'noicon', 'aria-hidden': 'true' }, UI.short(id));
    return h('img', { src: 'data:image/png;base64,' + data, alt: '', draggable: false });
  };
  // Draws text with the game's own bitmap font. Falls back to normal text for characters it lacks.
  const font = new Image();
  const fontReady = new Promise(done => { font.onload = done; });
  font.src = 'data:image/png;base64,' + T.ui.font;
  let widths;
  UI.pixel = async (el, scale, color) => {
    const text = el.textContent;
    if (!text || !/^[\x20-\x7e]+$/.test(text)) return;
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
        h('button', { type: 'button', onclick: () => close(false) }, 'Cancel'),
        h('button', { type: 'button', className: 'danger solid', onclick: () => close(true) }, yes))));
    d.oncancel = () => done(false);
    d.showModal();
  });
  // A number typed past its box's min or max snaps to the nearest safe value, before anything reads it.
  document.addEventListener('change', e => {
    const i = e.target;
    if (i.type !== 'number' || i.value === '') return;
    const v = +i.value, safe = Math.min(i.max === '' ? Infinity : +i.max, Math.max(i.min === '' ? -Infinity : +i.min, v));
    if (safe === v) return;
    i.value = safe;
    i.dispatchEvent(new Event('input', { bubbles: true }));
    UI.toast(`Changed to ${safe}. That's the ${safe < v ? 'highest' : 'lowest'} safe number here.`);
  }, true);
  UI.field = (label, input) => h('label', { className: 'f' }, label, input);
  // A slider tied to a number box: drag for the usual range, type for anything up to the box's max.
  UI.slide = (input, sliderMax, label) => {
    input.setAttribute('aria-label', label);
    const r = h('input', { type: 'range', min: input.min, max: sliderMax, step: 1, value: input.value });
    r.setAttribute('aria-label', label + ' slider');
    r.oninput = () => { input.value = r.value; };
    input.addEventListener('input', () => { r.value = input.value; });
    return h('span', { className: 'slide' }, r, input);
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
  // Choosing a block works like choosing an item, folded into one button until you press it. .choice is what was picked.
  // extra: choices that only turn up when you search for them.
  UI.blockPick = (label, options, value, onPick, extra = [], shown = label) => {
    let chosen = options.find(o => String(o.id) === String(value)) || options[0];
    const search = h('input', { type: 'search', placeholder: 'stone, glass, wool...', 'aria-label': label + ': search' });
    const found = h('div', { className: 'picks' });
    const body = h('div', { className: 'b-pick-body', hidden: true }, search, found);
    const button = h('button', { type: 'button', className: 'b-pick', 'aria-label': label, 'aria-expanded': 'false', onclick: () => open(body.hidden) });
    const show = () => button.replaceChildren(UI.blockTile(chosen.tile ?? chosen.id), h('span', {}, chosen.name));
    const choose = o => { chosen = o; show(); open(false); button.focus(); onPick(o.id); };
    function list() {
      const q = search.value.trim().toLowerCase(), match = o => o.name.toLowerCase().includes(q), hits = options.filter(match);
      if (q) hits.push(...extra.filter(e => match(e) && !hits.some(o => o.name === e.name)));
      found.replaceChildren(...(hits.length ? hits.map(o => h('button', { type: 'button', 'aria-pressed': String(o === chosen), onclick: () => choose(o) }, UI.blockTile(o.tile ?? o.id), h('span', {}, o.name))) : [h('p', {}, 'No block with that name.')]));
    }
    function open(on) {
      body.hidden = !on; button.setAttribute('aria-expanded', String(on));
      if (on) { search.value = ''; list(); search.focus(); }
    }
    search.oninput = list;
    search.onkeydown = e => {
      if (e.key === 'Escape') { open(false); button.focus(); }
      if (e.key !== 'Enter') return;
      e.preventDefault();
      const hit = PSE.blockInfo.find([...options, ...extra], search.value);
      if (hit) choose(hit); else found.querySelector('button')?.click();
    };
    show();
    return { el: h('div', { className: 'f' }, shown, button, body), get choice() { return chosen.id; } };
  };
  UI.select = (options, value) => {
    const s = h('select', {}, options.map(o => h('option', { value: o.id }, o.name)));
    if (value != null) {
      if (!options.some(o => String(o.id) === String(value))) s.append(h('option', { value }, 'Unknown (' + value + ')'));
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
      (s.closest('dialog') || document.body).append(box);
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
          const from = [...sel.options].findIndex((o, i) => i > hot && o.textContent.toLowerCase().startsWith(k.toLowerCase()));
          const any = from >= 0 ? from : [...sel.options].findIndex(o => o.textContent.toLowerCase().startsWith(k.toLowerCase()));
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
  UI.itemDialog = (item, slot) => new Promise(done => {
    // Each item gets its own dialog, so an item inside a shulker can open on top of the shulker.
    const d = h('dialog', {}), C = PSE.catalog;
    const it = { count: 1, damage: 0, name: '', lore: [], ench: [], unbreakable: false, potion: [], inside: [], ...structuredClone(item || {}) };
    const inside = h('div', { className: 'inside', hidden: true });
    const syncInside = () => {
      const n = room(id.value);
      inside.hidden = !n;
      inside.replaceChildren(...(n ? [h('h2', {}, 'What is inside'), h('p', { className: 'dim' }, 'Tap a slot to add or change an item.'),
        UI.inventory(it.inside, list => { it.inside = list; syncInside(); }, { slots: n })] : []));
    };
    const id = h('input', { value: it.id || '', placeholder: 'minecraft:diamond_sword', required: true });
    id.setAttribute('list', 'items');
    const count = h('input', { type: 'number', value: it.count, min: 1, max: 127 });
    const damage = h('input', { type: 'number', value: it.damage, min: 0, max: 32767 });
    const name = h('input', { value: it.name, placeholder: 'Leave empty for the normal name' });
    const unb = h('input', { type: 'checkbox', checked: it.unbreakable });
    const unbRow = h('label', { className: 'check' }, unb, 'Unbreakable');
    const find = h('input', { type: 'search', placeholder: 'sword, apple, shulker...' });
    const found = h('div', { className: 'picks', hidden: true });
    find.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); found.querySelector('button')?.click(); } };
    find.oninput = () => {
      const words = find.value.toLowerCase().split(/\s+/).filter(Boolean);
      const hits = words.length ? C.items.filter(v => words.every(w => UI.short(v).includes(w))) : [];
      found.hidden = !words.length;
      found.replaceChildren(...(hits.length ? hits.slice(0, 40).map(v => h('button', { type: 'button', onclick: () => {
        id.value = v; find.value = ''; found.hidden = true; count.focus(); changed();
      } }, UI.icon(v), h('span', {}, UI.short(v)))) : [h('p', {}, 'No item with that name. You can still type its id below.')]));
    };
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
        return h('button', { type: 'button', value: n, onclick: () => { damage.value = n; mark(); } }, c, h('span', {}, `Map ${n}`));
      }));
      damage.oninput = mark;
      mapPick.replaceChildren('Which map', nums.length ? grid : h('p', { className: 'dim' }, 'This save has no maps yet. Craft a map in Minecraft, use it once, and save.'));
      mark();
    };
    // The damage number shown as what it means for this item.
    const kind = h('div', { className: 'f', hidden: true });
    const key = () => id.value.trim().replace('minecraft:', '');
    const syncKind = () => {
      const v = PSE.variants.of(id.value);
      kind.hidden = !v;
      if (!v) return kind.replaceChildren();
      if (v.max) {
        const said = h('span', { className: 'dim' });
        const bar = h('input', { type: 'range', min: 1, max: v.max, step: 1, value: Math.max(1, v.max - damage.value) });
        bar.setAttribute('aria-label', 'Durability');
        const show = () => { said.textContent = `${bar.value} of ${v.max} uses left` + (+bar.value === v.max ? ' (brand new)' : ''); };
        bar.oninput = () => { damage.value = v.max - bar.value; show(); };
        damage.oninput = () => { bar.value = Math.max(1, v.max - damage.value); show(); };
        show();
        return kind.replaceChildren('Durability', h('span', { className: 'dura' }, bar,
          h('button', { type: 'button', onclick: () => { bar.value = v.max; bar.oninput(); } }, 'Brand new')), said, unbRow);
      }
      const grid = h('div', { className: 'variants', role: 'group', 'aria-label': 'Variant' }, v.list.map(([n, label]) => {
        const data = T.icons[key() + ':' + n] || (n === 0 && T.icons[key()]);
        return h('button', { type: 'button', value: n, onclick: () => { damage.value = n; mark(); } },
          data ? h('img', { src: 'data:image/png;base64,' + data, alt: '' }) : null, h('span', {}, label));
      }));
      const mark = () => grid.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(+b.value === +damage.value)));
      damage.oninput = mark; mark();
      kind.replaceChildren('Which one', grid);
    };
    let was = key();
    const changed = () => {
      // A red wool's 14 means nothing on a sword, so the number starts over when the item changes.
      if (key() !== was && (PSE.variants.of(was) || PSE.variants.of(key()))) damage.value = 0;
      was = key();
      damage.oninput = null;
      syncMaps(); syncKind(); syncInside(); syncPotion();
    };
    id.oninput = changed;
    syncMaps(); syncKind(); syncInside();
    const V = PSE.variants, potSection = h('div', {}), attrs = h('div', { className: 'lines' });
    const syncPotion = () => { potSection.hidden = !V.isPotion(id.value); };
    const addAttr = a => {
      const what = UI.select(V.attributes, a.attr);
      const n = h('input', { type: 'number', step: 'any', required: true, value: V.fromAmount(a.attr, a.op, a.amount) });
      what.setAttribute('aria-label', 'Effect');
      const unit = h('span', { className: 'unit' });
      let op = a.op;
      const label = () => {
        const def = V.attributes.find(x => x.id === what.value);
        unit.textContent = def?.unit || '';
        [n.min, n.max] = (PSE.limits.amounts[what.value] || [-2048, 2048]).map(x => V.fromAmount(what.value, op, x));
        n.setAttribute('aria-label', 'Amount' + (def?.unit ? ' in percent' : ''));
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
      const slot = UI.select([{ id: '', name: 'Automatic' }, ...V.slots.filter(s => s.id)], a.slot || '');
      slot.setAttribute('aria-label', 'Works');
      row.append(h('details', { className: 'advanced', open: !!a.slot }, h('summary', {}, 'Advanced'), UI.field('Works', slot)));
      row.read = () => ({ ...a, attr: what.value, op, slot: slot.value,
        amount: what.value === a.attr && +n.value === V.fromAmount(a.attr, a.op, a.amount) ? a.amount : V.toAmount(what.value, op, +n.value) });
      attrs.append(row);
    };
    const ench = h('div', { className: 'lines' }), pot = h('div', { className: 'lines' });
    const x = row => h('button', { type: 'button', 'aria-label': 'Remove', onclick: () => row.remove() }, '✕');
    const addEnch = e => {
      const row = h('div', { className: 'line two' }, UI.select(C.enchants, e.id), UI.slide(h('input', { type: 'number', value: e.lvl, min: 1, max: 255 }), 255, 'Level'));
      const what = row.firstChild, lvl = row.querySelector('input[type=number]'), cap = () => {
        lvl.max = row.querySelector('input[type=range]').max = PSE.limits.level(+what.value, 1e9);
        if (+lvl.value > +lvl.max) { lvl.value = lvl.max; lvl.dispatchEvent(new Event('input')); }
      };
      what.addEventListener('change', cap);
      if (+what.value === 9) cap();
      row.append(x(row)); ench.append(row);
    };
    const addPot = e => {
      const row = h('div', { className: 'line' }, UI.select(C.effects, e.id),
        h('input', { type: 'number', value: e.amp + 1, min: 1, max: 255, 'aria-label': 'Level', title: 'Level' }),
        h('input', { type: 'number', value: Math.round(e.ticks / 20), min: 1, max: 100000000, 'aria-label': 'Seconds', title: 'Seconds' }));
      row.append(x(row)); pot.append(row);
    };
    it.ench.forEach(addEnch); it.potion.forEach(addPot); (it.attrs || []).forEach(addAttr);
    potSection.append(h('h2', {}, 'Potion effects'), h('p', { className: 'dim' }, 'Columns: effect, level, seconds.'), pot,
      h('button', { type: 'button', onclick: () => addPot({ id: 1, amp: 1, ticks: 36000 }) }, 'Add effect'));
    syncPotion();
    const close = v => { d.close(); d.remove(); done(v); };
    const form = h('form', { className: 'dlg' },
      h('h2', {}, item ? 'Edit item' : 'Add item'),
      UI.field('Look up an item by name', find), found,
      UI.field('Item id', id), mapPick, kind, inside,
      h('datalist', { id: 'items' }, C.items.map(v => h('option', { value: v }))),
      h('div', { className: 'f' }, 'Amount', UI.slide(count, 127, 'Amount')),
      h('details', { className: 'advanced' }, h('summary', {}, 'Advanced'), UI.field('Damage number', damage)),
      UI.field('Name', name),
      h('div', {}, h('h2', {}, 'Enchantments'), ench,
        h('button', { type: 'button', onclick: () => addEnch({ id: 16, lvl: 5 }) }, 'Add enchantment')),
      h('div', {}, h('h2', {}, 'Attributes'),
        attrs,
        h('button', { type: 'button', onclick: () => {
          // A sword keeps hitting for its own damage, so that damage shows as a row of its own that can be changed.
          if (!attrs.children.length) PSE.players.baseAttrs(id.value).forEach(addAttr);
          addAttr({ attr: 'generic.movementSpeed', amount: 1, op: 1, slot: '' });
        } }, 'Add attribute')),
      potSection,
      h('div', { className: 'foot' },
        item ? h('button', { type: 'button', className: 'danger', onclick: () => close({ remove: true }) }, 'Remove item') : null,
        h('button', { type: 'button', onclick: () => close(null) }, 'Cancel'),
        h('button', { type: 'button', className: 'primary', onclick: () => finish() }, 'Done')));
    const made = v => ({ ...it, slot, id: v, count: +count.value || 1, damage: +damage.value || 0, name: name.value,
        unbreakable: unb.checked && (!!PSE.variants.of(v)?.max || v === item?.id),
        ench: [...ench.children].map(r => ({ id: +r.children[0].value, lvl: +r.querySelector('input[type=number]').value })),
        potion: [...pot.children].map(r => ({ id: +r.children[0].value, amp: r.children[1].value - 1, ticks: r.children[2].value * 20 })),
        attrs: [...attrs.children].map(r => r.read()) });
    // What the window held when it opened, so that looking at an item is not an edit.
    const asText = o => JSON.stringify(o, (_, x) => (typeof x === 'bigint' ? String(x) : x));
    form.onsubmit = ev => {
      ev.preventDefault();
      let v = id.value.trim();
      if (!v) return;
      if (!v.includes(':')) v = 'minecraft:' + v;
      const out = made(v);
      close(item && asText(out) === opened ? null : out);
    };
    d.replaceChildren(form);
    // Closing the window keeps what is in it. With no item picked there is nothing to keep.
    const finish = () => id.value.trim() ? form.requestSubmit() : close(null);
    d.oncancel = e => { e.preventDefault(); finish(); };
    const opened = item && asText(made(id.value));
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
  const showTip = (at, it) => {
    hideTip();
    tip.replaceChildren(...PSE.variants.tooltip(it).map(l => h('div', { className: 't-' + l.kind + (l.kind === 'name' && it.ench?.length ? ' t-magic' : '') }, colored(l.text))));
    document.body.append(tip);
    tip.showPopover();
    const r = at.getBoundingClientRect(), w = tip.offsetWidth, ht = tip.offsetHeight;
    tip.style.left = Math.max(4, r.right + 8 + w > innerWidth ? r.left - w - 8 : r.right + 8) + 'px';
    tip.style.top = Math.max(4, Math.min(r.top, innerHeight - ht - 4)) + 'px';
  };
  addEventListener('scroll', hideTip, true);
  addEventListener('hashchange', hideTip);
  // The slot being dragged. Items move or swap inside the grid they came from.
  let drag = null;
  UI.inventory = (items, onChange, { ender = false, slots = 0 } = {}) => {
    const cell = (slot, hint) => {
      const it = items.find(i => i.slot === slot);
      const wear = it && PSE.variants.wear(it);
      const label = it ? (UI.plain(it.name) || UI.short(it.id)) + (it.count > 1 ? ', ' + it.count : '') + (wear ? `, ${wear.left} of ${wear.max} uses left` : '') : 'Empty ' + (hint || 'slot ' + (slot + 1));
      const b = h('button', { type: 'button', className: 'slot' + (it?.ench?.length ? ' ench' : ''), title: it ? '' : label, 'aria-label': label,
        onclick: async () => {
          hideTip();
          const r = await UI.itemDialog(it, slot);
          if (!r) return;
          const rest = items.filter(i => i !== it);
          onChange(r.remove ? rest : [...rest, r], r.remove ? 'Removed ' + UI.short(it.id) : (it ? 'Edited ' : 'Added ') + UI.short(r.id));
        } });
      // Drop on an empty slot to move the item there, or on a full one to swap the two.
      b.ondragover = e => { if (drag?.items === items && drag.slot !== slot) { e.preventDefault(); b.classList.add('over'); } };
      b.ondragleave = () => b.classList.remove('over');
      b.ondrop = e => {
        b.classList.remove('over');
        if (drag?.items !== items || drag.slot === slot) return;
        e.preventDefault();
        const from = items.find(i => i.slot === drag.slot), name = x => UI.short(x.id);
        if (!from) return;
        onChange(items.map(i => (i === from ? { ...i, slot } : i === it ? { ...i, slot: drag.slot } : i)), it ? `Swapped ${name(from)} and ${name(it)}` : `Moved ${name(from)}`);
      };
      if (it) {
        b.draggable = true;
        // Right-click deletes the item. Undo brings it back.
        b.oncontextmenu = e => { e.preventDefault(); hideTip(); onChange(items.filter(i => i !== it), 'Removed ' + UI.short(it.id)); };
        b.ondragstart = e => { hideTip(); drag = { items, slot }; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(slot)); };
        b.ondragend = () => { drag = null; };
        b.onpointerenter = b.onfocus = () => showTip(b, it);
        b.onpointerleave = b.onblur = hideTip;
        b.append(UI.icon(it.id, it.damage)); if (it.count > 1) b.append(h('span', { className: 'n' }, String(it.count)));
        if (wear) {
          const fill = h('i', {}), part = wear.left / wear.max;
          fill.style.width = part * 100 + '%';
          fill.style.background = `hsl(${Math.round(part * 120)} 100% 50%)`;
          b.append(h('span', { className: 'wear', 'aria-hidden': 'true' }, fill));
        }
      }
      else if (hint) b.append(h('span', { className: 'hint' }, hint));
      return b;
    };
    const range = (a, n) => Array.from({ length: n }, (_, i) => a + i);
    if (ender || slots) return h('div', { className: 'grid' }, range(0, slots || 27).map(s => cell(s)));
    return h('div', {},
      h('div', { className: 'gear' }, cell(103, 'Head'), cell(102, 'Chest'), cell(101, 'Legs'), cell(100, 'Feet'), cell(-106, 'Off hand')),
      h('div', { className: 'grid' }, range(9, 27).map(s => cell(s))),
      h('h2', {}, 'Hotbar'),
      h('div', { className: 'grid' }, range(0, 9).map(s => cell(s))));
  };
})();
