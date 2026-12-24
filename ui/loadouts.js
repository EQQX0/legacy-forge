// The Loadouts page: change the kits, hand them to players as a chest, and have villagers sell them.
(() => {
  const PSE = globalThis.PSE, UI = PSE.ui, { h } = UI, S = UI.state, P = PSE.players, E = PSE.entities, K = PSE.villagerkits;
  const { edit, playerFiles, who } = UI.kit2;
  const A = () => S.session.archive;
  const DIMS = [{ name: 'Overworld', file: 'entities.dat' }, { name: 'Nether', file: 'DIM-1entities.dat' }, { name: 'The End', file: 'DIM1/entities.dat' }];
  // What stands for each kit in the list. Kits made here are a chest.
  const ICONS = { 'Arabic UHC': 'lava_bucket', 'Classic PvP': 'diamond_sword', Gapple: 'golden_apple', 'Build UHC': 'diamond_pickaxe', 'Pot PvP': 'ender_pearl' };
  // What is chosen on the page, kept while it is drawn again.
  const on = { kit: null, player: '', seller: null, price: null };
  const icon = id => UI.icon('minecraft:' + (ICONS[id] || 'chest'), id === 'Gapple' ? 1 : 0);

  function page() {
    const kits = K.list(), kit = kits.find(k => k.id === on.kit) || kits[0];
    on.price ||= K.trade(kit).buy;
    const keep = (changes, label) => {
      UI.toast(K.save(kit.id, { ...kit, ...changes }) ? label : 'Your browser would not save it');
      UI.render();
    };
    const filled = () => kit.items.length > 0 || (UI.toast('Put at least one item in the kit first'), false);

    const list = h('div', { className: 'list' }, kits.map(k => h('button', { type: 'button', ...(k === kit ? { 'aria-current': 'true' } : {}), onclick: () => { on.kit = k.id; UI.render(); } },
      h('span', { className: 'who' }, k.name), icon(k.id))));
    const add = () => {
      const id = K.add('New kit');
      if (!id) return UI.toast('Your browser would not save it');
      on.kit = id;
      UI.render();
      const name = document.querySelector('.lo-name');
      name?.focus(); name?.select();
    };
    const name = h('input', { value: kit.name, maxLength: 40, className: 'lo-name' });
    name.onchange = () => setTimeout(() => keep({ name: name.value.trim() || kit.name }, 'Name saved'));
    const drop = async () => {
      const [title, text, yes] = kit.ready ? [`Put back ${kit.id}?`, 'Your changes to this kit are lost.', 'Put it back'] : [`Delete ${kit.name}?`, 'This cannot be undone. Chests and trades already in the save stay.', 'Delete kit'];
      if (!await UI.confirm(title, text, yes)) return;
      if (!K.remove(kit.id)) return UI.toast('Your browser would not save it');
      UI.toast(kit.ready ? `${kit.id} is back` : `Deleted ${kit.name}`);
      UI.render();
    };

    // Each player once: the file the game wrote last is the one it opens.
    const all = playerFiles(), last = P.latest(all, f => A().time(f)), files = all.filter(f => last.has(f));
    if (!files.includes(on.player)) on.player = '';
    const player = UI.select([{ id: '', name: `Everyone (${files.length})` }, ...files.map(f => ({ id: f, name: who(f) }))], on.player);
    player.onchange = () => { on.player = player.value; };
    const give = () => {
      if (!filled()) return;
      const got = [], full = [];
      for (const f of on.player ? [on.player] : files) {
        const items = K.give(P.read(A().get(f)).items, kit);
        if (items) got.push([f, items]); else full.push(who(f));
      }
      const skipped = full.length === 1 ? `${full[0]} has no free slot` : `${full.length} players have no free slot`;
      if (!got.length) return UI.toast(skipped);
      edit(`${kit.name} given to ${got.length === 1 ? who(got[0][0]) : got.length + ' players'}`, a => got.forEach(([f, items]) => a.set(f, P.setItems(a.get(f), 'Inventory', items))));
      if (full.length) UI.toast(skipped);
    };

    const L = PSE.world.readLevel(A().get('level.dat')), dims = DIMS.filter(d => A().has(d.file));
    const villagers = dims.flatMap(d => E.list(E.read(A().get(d.file))).map((m, at) => ({ id: d.file + '|' + at, d, at, m })).filter(v => K.isVillager(v.m.id)));
    const sellers = [
      ...(A().has('entities.dat') ? [{ id: 'new', name: 'New villager at spawn' }] : []),
      ...(villagers.length ? [{ id: 'all', name: `All villagers (${villagers.length})` }] : []),
      ...villagers.map(v => ({ id: v.id, name: `${UI.plain(v.m.name) || 'Villager'}, ${v.d.name} ${v.m.pos.map(Math.floor).join(' ')}` })),
    ];
    if (!sellers.some(s => s.id === on.seller)) on.seller = sellers[0]?.id ?? null;
    const seller = UI.select(sellers, on.seller), sellText = () => (on.seller === 'new' ? 'Add villager' : 'Add trade');
    const sellButton = h('button', { type: 'button', className: 'primary', disabled: !sellers.length, onclick: () => sell() }, sellText());
    seller.onchange = () => { on.seller = seller.value; sellButton.textContent = sellText(); };
    const sell = () => {
      if (!filled()) return;
      const trade = K.trade(kit, on.price), change = (a, file, fn) => { const c = E.read(a.get(file)); const r = fn(c); a.set(file, E.write(c)); return r; };
      if (on.seller === 'new') return edit(`Added a villager that sells ${kit.name}`, a => {
        // The next kit goes to the same villager.
        on.seller = 'entities.dat|' + change(a, 'entities.dat', c => K.sellNew(c, trade, [L.SpawnX + .5, L.SpawnY, L.SpawnZ + .5]));
      });
      if (on.seller === 'all') return edit(`${villagers.length} villagers sell ${kit.name}`, a => new Set(villagers.map(v => v.d.file)).forEach(f => change(a, f, c => K.sell(c, trade))));
      const v = villagers.find(v => v.id === on.seller);
      edit(`${UI.plain(v.m.name) || 'The villager'} sells ${kit.name}`, a => change(a, v.d.file, c => K.sell(c, trade, v.at)));
    };
    const price = UI.itemTip(h('button', { type: 'button', className: 'vl-item', onclick: async () => {
      const r = await UI.itemDialog(on.price, 0);
      if (!r) return;
      if (r.remove) return UI.toast('A trade needs a price');
      on.price = r;
      UI.render();
    } }, UI.icon(on.price.id, on.price.damage, on.price), h('span', {}, h('small', {}, 'They pay'), `${on.price.count} × ${UI.plain(on.price.name || '') || UI.itemName(on.price.id, on.price.damage, on.price)}`)), () => on.price);

    return h('div', {},
      h('h1', {}, 'Loadouts'),
      h('div', { className: 'split' },
        h('div', {}, list, h('button', { type: 'button', onclick: add }, 'New kit')),
        h('div', { className: 'card lo' },
          UI.field('Name', name),
          UI.inventory(kit.items, (items, label) => keep({ items }, label), { slots: 27 }),
          !kit.ready || kit.changed ? h('div', { className: 'row' }, h('button', { type: 'button', className: 'danger', onclick: drop }, kit.ready ? 'Put back the ready kit' : 'Delete kit')) : null,
          h('h2', {}, 'Give to players'),
          h('div', { className: 'row' }, UI.field('Player', player), h('button', { type: 'button', className: 'primary', disabled: !files.length, onclick: give }, 'Give chest')),
          h('h2', {}, 'Sell from villagers'),
          h('div', { className: 'row' }, price, UI.field('Villager', seller), sellButton))));
  }
  const { players, loot, ...rest } = UI.pages;
  UI.pages = { players, loot, loadouts: ['Loadouts', page], ...rest };
})();
