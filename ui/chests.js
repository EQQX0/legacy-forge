(() => {
  const PSE = globalThis.PSE, UI = PSE.ui, { h } = UI, P = PSE.players, W = PSE.world, S = UI.state;
  const { label, playerFiles } = UI.kit2, A = () => S.session.archive;
  const I = (slot, id, count = 1, ench = [], name = '') => ({ slot, id: 'minecraft:' + id, count, damage: 0, name, lore: [], unbreakable: false, potion: [],
    ench: ench.map(([id, lvl]) => ({ id, lvl })) });
  const gear = (mat, e) => ['helmet', 'chestplate', 'leggings', 'boots'].map((p, i) => I(i, `${mat}_${p}`, 1, e));
  const ready = {
    'Starter': [...gear('iron', []), I(9, 'iron_sword'), I(10, 'iron_pickaxe'), I(11, 'iron_axe'), I(12, 'iron_shovel'), I(18, 'cooked_beef', 32), I(19, 'torch', 64)],
    'PvP': [...gear('diamond', [[0, 4], [34, 3]]), I(9, 'diamond_sword', 1, [[16, 5], [20, 2], [34, 3]]), I(10, 'bow', 1, [[48, 5], [51, 1]]), I(11, 'arrow', 64),
      I(18, 'golden_apple', 64), I(19, 'ender_pearl', 16), I(20, 'cooked_beef', 64)],
    'Builder': [I(0, 'diamond_pickaxe', 1, [[32, 5], [34, 3]]), I(1, 'diamond_axe', 1, [[32, 5], [34, 3]]), I(2, 'diamond_shovel', 1, [[32, 5], [34, 3]]),
      ...['stone', 'stonebrick', 'planks', 'log', 'glass', 'brick_block', 'quartz_block', 'sandstone', 'glowstone'].map((b, i) => I(9 + i, b, 64)), I(18, 'torch', 64), I(19, 'ladder', 64), I(20, 'cooked_beef', 64)],
    'Modded OP': [...gear('diamond', [[0, 100], [7, 100], [34, 100]]), I(9, 'diamond_sword', 1, [[16, 1000], [20, 10], [21, 100]], 'OP Sword'), I(10, 'diamond_pickaxe', 1, [[32, 100], [35, 100]], 'OP Pickaxe'),
      I(11, 'bow', 1, [[48, 1000], [49, 10], [51, 1]], 'OP Bow'), I(12, 'arrow', 64), I(18, 'golden_apple', 64), I(19, 'ender_pearl', 16)],
  };
  const KEY = 'legacy-forge-loadouts';
  const load = () => { try { const v = JSON.parse(localStorage.getItem(KEY), (_, x) => (x && typeof x.$big === 'string' ? BigInt(x.$big) : x)); return v && typeof v === 'object' ? v : {}; } catch { return {}; } };
  const store = v => { try { localStorage.setItem(KEY, JSON.stringify(v, (_, x) => (typeof x === 'bigint' ? { $big: String(x) } : x))); return true; } catch { return false; } };
  const C = (S.chests = { tab: 'kits', items: structuredClone(ready.PvP), name: 'PvP', dim: 0, sel: null, to: '' });
  const DIMS = [{ id: 0, name: 'Overworld' }, { id: -1, name: 'Nether' }, { id: 1, name: 'The End' }];
  const kinds = { chest: ['Chest', 27], trapped_chest: ['Trapped chest', 27], shulker_box: ['Shulker box', 27], barrel: ['Barrel', 27], hopper: ['Hopper', 5], dispenser: ['Dispenser', 9], dropper: ['Dropper', 9], furnace: ['Furnace', 3], brewing_stand: ['Brewing stand', 5] };
  const kindOf = id => kinds[id.replace('minecraft:', '')] || [UI.short(id), 27];
  const tags = items => items.map(i => P.itemToTag(i));
  const done = msg => { S.blocks.pictures = {}; UI.toast(msg); UI.render(); };
  const attempt = fn => { try { fn(); } catch (e) { UI.toast('That did not work: ' + e.message); } };

  function kits() {
    const mine = load(), w = S.blocks.world;
    const names = [...Object.keys(ready).map(n => ({ id: 'r:' + n, name: n })), ...Object.keys(mine).map(n => ({ id: 'm:' + n, name: n + ' (yours)' }))];
    const pick = UI.select([{ id: '', name: 'Choose a loadout...' }, ...names], '');
    pick.onchange = () => {
      if (!pick.value) return;
      const n = pick.value.slice(2);
      C.items = structuredClone(pick.value[0] === 'r' ? ready[n] : mine[n]); C.name = n; UI.render();
    };
    const name = h('input', { value: C.name, placeholder: 'My loadout' });
    name.oninput = () => { C.name = name.value; };
    const save = async () => {
      const n = C.name.trim();
      if (!n) return UI.toast('Give the loadout a name first');
      if (Object.hasOwn(mine, n) && !await UI.confirm(`Replace "${n}"?`, 'You already saved a loadout with this name. This cannot be undone.', 'Replace')) return;
      if (!store({ ...mine, [n]: C.items })) return UI.toast('Your browser would not save it');
      UI.toast(`Saved "${n}"`); UI.render();
    };
    const del = async () => {
      if (!await UI.confirm(`Delete "${C.name}"?`, 'This removes the loadout from this browser. Chests you already placed stay.', 'Delete')) return;
      const rest = { ...mine }; delete rest[C.name]; store(rest); UI.render();
    };
    const players = playerFiles().map(f => ({ id: f, name: 'Next to ' + label(f) }));
    const to = UI.select([{ id: '', name: 'At world spawn' }, ...players, { id: 'xyz', name: 'At coordinates I type' }], C.to);
    to.onchange = () => { C.to = to.value; UI.render(); };
    const L = W.readLevel(A().get('level.dat'));
    const num = (v, k) => h('input', { type: 'number', step: 1, min: k === 1 ? 0 : -2560, max: k === 1 ? 255 : 2560, value: v });
    // Kept outside the fields, because editing a slot redraws the page.
    if (C.xyzFor !== S.session) Object.assign(C, { xyzFor: S.session, xyz: [L.SpawnX, L.SpawnY, L.SpawnZ], xyzDim: 0 });
    const [x, y, z] = C.xyz.map((v, k) => { const i = num(v, k); i.oninput = () => { C.xyz[k] = i.value; }; return i; }), dim = UI.select(DIMS, C.xyzDim);
    dim.onchange = () => { C.xyzDim = +dim.value; };
    const give = () => attempt(() => {
      if (!C.items.length) return UI.toast('Put at least one item in the chest first');
      let d = 0, pos;
      if (C.to === 'xyz') {
        d = +dim.value; pos = [x, y, z].map(i => Math.round(+i.value));
        if (w.get(d, ...pos).id) return UI.toast('There is already a block there. Try one higher.');
      } else {
        const p = C.to ? P.read(A().get(C.to)) : null;
        if (p && p.pos.length !== 3) return UI.toast('That player has no position saved. Type coordinates instead.');
        d = p ? p.dim : 0;
        pos = w.spotNear(d, p ? p.pos : [L.SpawnX, L.SpawnY, L.SpawnZ]);
        if (!pos) return UI.toast('No free spot found there. Type coordinates instead.');
      }
      if (!w.addChest(d, pos, tags(C.items))) return UI.toast('That spot is outside your saved world');
      done(`Chest with "${C.name || 'your loadout'}" placed at X ${pos[0]}, Y ${pos[1]}, Z ${pos[2]}`);
    });
    return [
      h('p', {}, 'Pick a loadout or build your own, then tap any slot to change the item, amount or enchantments.'),
      h('div', { className: 'row' }, UI.field('Loadout', pick), UI.field('Name', name),
        h('button', { type: 'button', onclick: save }, 'Save loadout'),
        h('button', { type: 'button', onclick: () => { C.items = []; C.name = ''; UI.render(); } }, 'New empty one'),
        Object.hasOwn(mine, C.name) ? h('button', { type: 'button', className: 'danger', onclick: del }, 'Delete loadout') : null),
      h('div', { className: 'card' }, UI.inventory(C.items, list => { C.items = list; UI.render(); }, { slots: 27 })),
      h('h2', {}, 'Get it in a chest'),
      h('div', { className: 'row' }, UI.field('Where', to),
        C.to === 'xyz' ? [UI.field('World', dim), UI.field('X', x), UI.field('Y', y), UI.field('Z', z)] : null,
        h('button', { type: 'button', className: 'primary', onclick: give }, 'Place chest')),
    ];
  }

  function inWorld() {
    const w = S.blocks.world, dim = UI.select(DIMS, C.dim);
    dim.onchange = () => { C.dim = +dim.value; C.sel = null; UI.render(); };
    const all = w.containers(C.dim), key = c => [c.x, c.y, c.z].join();
    const cur = all.find(c => key(c) === C.sel);
    const find = h('input', { type: 'search', value: C.find || '', placeholder: 'diamond, shulker, hopper...' });
    const list = h('div', { className: 'list' }), none = h('p', { className: 'dim', hidden: true }, 'No chest matches that.');
    const rows = all.map(c => {
      const b = h('button', { type: 'button', ...(c === cur ? { 'aria-current': 'true' } : {}), onclick: () => { C.sel = key(c); UI.render(); } },
        h('span', { className: 'who' }, kindOf(c.id)[0], h('small', {}, `X ${c.x}, Y ${c.y}, Z ${c.z}`)), h('span', {}, String(c.items.length)));
      return { b, text: [kindOf(c.id)[0], ...c.items.map(t => UI.short(t.v.id?.v || '') + ' ' + UI.plain(t.v.tag?.v.display?.v.Name?.v || ''))].join(' ').toLowerCase() };
    });
    const filter = () => {
      C.find = find.value;
      const q = find.value.toLowerCase().trim();
      for (const r of rows) r.b.hidden = !!q && !r.text.includes(q);
      none.hidden = rows.some(r => !r.b.hidden);
    };
    find.oninput = filter;
    list.append(...rows.map(r => r.b), none);
    filter();
    let right = h('div', { className: 'card' }, h('h2', {}, 'Nothing picked'), h('p', {}, all.length ? 'Pick a chest on the left to see and change what is inside.' : 'There are no chests or other containers in this world.'));
    if (cur) {
      const [kind, slots] = kindOf(cur.id), pos = [cur.x, cur.y, cur.z];
      const set = (items, msg) => attempt(() => { if (w.setContainer(C.dim, pos, tags(items))) done(msg); });
      const items = cur.items.map(P.itemFromTag);
      right = h('div', { className: 'card' },
        h('h2', {}, `${kind} at ${pos.join(' ')}`),
        UI.inventory(items, (next, msg) => set(next, msg), { slots }),
        h('div', { className: 'row chest-actions' },
          h('button', { type: 'button', onclick: async () => {
            if (items.length && !await UI.confirm(`Replace what is in this ${kind.toLowerCase()}?`, 'Everything inside is replaced by the loadout. Items that do not fit are left out. You can undo it.', 'Replace')) return;
            set(structuredClone(C.items).filter(i => i.slot < slots), `Put "${C.name || 'your loadout'}" in this ${kind.toLowerCase()}`);
          } }, `Fill with "${C.name || 'your loadout'}"`),
          h('button', { type: 'button', onclick: () => { C.items = structuredClone(items); C.name = ''; C.tab = 'kits'; UI.render(); } }, 'Use as a loadout'),
          h('button', { type: 'button', className: 'danger', onclick: async () => { if (await UI.confirm(`Empty this ${kind.toLowerCase()}?`, 'Everything inside is removed. You can undo it.', 'Empty it')) set([], `Emptied the ${kind.toLowerCase()}`); } }, 'Empty'),
          h('button', { type: 'button', className: 'danger', onclick: async () => {
            if (!await UI.confirm(`Delete this ${kind.toLowerCase()}?`, 'The block and everything inside are removed. You can undo it.', 'Delete')) return;
            attempt(() => { w.fill(C.dim, pos, pos, 0, 0); C.sel = null; done(`Deleted the ${kind.toLowerCase()}`); });
          } }, 'Delete')));
    }
    return [h('div', { className: 'row' }, UI.field('World', dim), UI.field('Find by item', find)),
      h('div', { className: 'split chest-split' }, list, right)];
  }

  function page() {
    if (!S.blocks) return h('div', {}, h('h1', {}, 'Chests'),
      h('p', {}, 'Chests are saved with your buildings, and this zip has no .1 files. Decrypt your .0 and .1 files together with the bot and open that zip.'));
    const w = S.blocks.world;
    return h('div', {},
      h('h1', {}, 'Chests'),
      h('p', { className: 'note' }, h('span', { className: 'badge' }, 'Not tested on a PS4 yet. '), 'Try one chest first and keep your original files.'),
      h('div', { className: 'row chest-tabs', role: 'group', 'aria-label': 'Section' },
        [['kits', 'Loadouts'], ['world', 'Chests in your world']].map(([k, t]) => h('button', { type: 'button', className: C.tab === k ? 'primary' : '', 'aria-pressed': String(C.tab === k), onclick: () => { C.tab = k; UI.render(); } }, t)),
        h('button', { type: 'button', disabled: !w.edits(), onclick: () => { w.undo(); done('Undid the last chest or block change'); } }, 'Undo chest or block change')),
      h('datalist', { id: 'items' }, PSE.catalog.items.map(v => h('option', { value: v }))),
      C.tab === 'kits' ? kits() : inWorld());
  }
  const { players, map, ...rest } = UI.pages;
  UI.pages = { players, map, chests: ['Chests', page], ...rest };
})();
