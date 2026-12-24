// The trades of a villager: one line for each, with the slots of the game's own trade window.
(() => {
  const PSE = globalThis.PSE, UI = PSE.ui, { h } = UI, E = PSE.entities, T = PSE.trades, S = UI.state;
  const { edit } = UI.kit2, { isVillager } = PSE.villagerkits;
  const jobs = ['Farmer', 'Librarian', 'Priest', 'Blacksmith', 'Butcher', 'Nitwit'].map((name, id) => ({ id, name }));
  // What a slot of the trade window holds, and what one item can be stacked to in the save.
  const PAY = 64, GET = 127;
  // What new trades ask for, and the button to go back to once the page is drawn again.
  let price = UI.plainItem({ id: 'minecraft:emerald', damage: 0 }), back = null;
  const nameOf = it => UI.plain(it.name || '') || UI.itemName(it.id, it.damage, it);
  // Another item in the place of this one. It keeps the amount, and what means nothing by itself is filled in first.
  const choose = async (label, now) => {
    const { picked } = await UI.chooseItem(label, now);
    if (!picked) return null;
    const made = UI.plainItem(picked, now?.count || 1);
    if (!UI.needsMore(made)) return made;
    const r = await UI.itemDialog(made, 0);
    return r && !r.remove ? r : null;
  };
  // A slot, the name of what is in it, its amount and the way to its enchantments, name and contents.
  // change: gets the new item, or null when it is taken out, which only the second price can be.
  function part(it, text, most, change, optional = false) {
    const slot = h('button', { type: 'button', className: 'slot' + (it?.ench?.length ? ' ench' : ''), 'aria-label': `${text}: ${it ? nameOf(it) : 'nothing'}`, onclick: async () => { UI.hideTip(); const r = await choose(text, it); if (r) change(r); } },
      it ? UI.icon(it.id, it.damage, it) : h('span', { className: 'vt-plus', 'aria-hidden': 'true' }, '+'));
    if (!it) return h('div', { className: 'vt-part' }, slot);
    const count = h('input', { type: 'number', min: 1, max: most, step: 1, value: it.count, 'aria-label': `${text}: amount` });
    count.onchange = () => setTimeout(() => change({ ...it, count: T.amount(count.value, most) }));
    const more = async () => {
      const r = await UI.itemDialog(it, 0);
      if (!r) return;
      if (!r.remove) return change(r);
      if (optional) change(null); else UI.toast('A trade needs this item. Remove the whole trade instead.');
    };
    return h('div', { className: 'vt-part' }, UI.itemTip(slot, () => it), h('div', { className: 'vt-what' }, h('span', { className: 'vt-name' }, nameOf(it)),
      h('div', { className: 'vt-set' }, count, h('button', { type: 'button', 'aria-label': `Edit ${nameOf(it)}`, onclick: more }, 'Edit'),
        optional ? h('button', { type: 'button', 'aria-label': `Take out ${nameOf(it)}`, onclick: () => change(null) }, '✕') : null)));
  }

  let draft = null;
  function editor(d, t) {
    const sig = [d.file, t.key, S.session.changes().length].join('|');
    if (draft?.sig !== sig) draft = { sig, ...structuredClone(t.villager) };
    const box = h('section', { className: 'card vl' }), list = draft.trades;
    const save = (label = `Saved ${t.title}`) => edit(label, a => {
      const c = E.read(a.get(d.file));
      E.setVillager(E.list(c)[t.index].ref, { profession: draft.profession, trades: structuredClone(draft.trades) });
      a.set(d.file, E.write(c));
    });
    const set = (trades, label) => { draft.trades = trades; save(label); };
    const job = UI.select(jobs, draft.profession);
    job.onchange = () => { draft.profession = +job.value; setTimeout(save); };

    const row = (tr, i) => {
      const put = k => it => set(list.map((x, n) => (n === i ? { ...x, [k]: it } : x)));
      const act = (text, name, does, off = false, className = '') => h('button', { type: 'button', className, 'aria-label': `${name} trade ${i + 1}`, title: name, disabled: off, onclick: does, 'data-act': `${name}${i}` }, text);
      const move = to => () => { back = (to < i ? 'Move up' : 'Move down') + to; set(PSE.shapes.moved(list, i, to), 'Moved a trade'); };
      return h('div', { className: 'vt-row', role: 'group', 'aria-label': `Trade ${i + 1}` },
        part(tr.buy, 'They pay', PAY, put('buy')), part(tr.buy2, 'And', PAY, put('buy2'), true),
        h('span', { className: 'vt-arrow', 'aria-hidden': 'true' }, '→'), part(tr.sell, 'They get', GET, put('sell')),
        h('div', { className: 'vt-acts' }, act('▲', 'Move up', move(i - 1), i === 0), act('▼', 'Move down', move(i + 1), i === list.length - 1),
          act('Copy', 'Copy', () => set(T.copy(list, i), 'Copied a trade')),
          act('✕', 'Remove', () => set(list.filter((_, n) => n !== i), 'Removed a trade'), false, 'danger')));
    };

    const add = async () => {
      const { picked, amount } = await UI.chooseItem('Add trades', null, { many: { picks: [], most: 27 }, amount: 1 });
      if (!picked?.length) return;
      let items = picked.map(x => UI.plainItem(x, amount));
      if (items.length === 1 && UI.needsMore(items[0])) {
        const r = await UI.itemDialog(items[0], 0);
        if (!r || r.remove) return;
        items = [r];
      }
      set(T.add(list, items, price), items.length > 1 ? `Added ${items.length} trades` : `Added ${nameOf(items[0])}`);
    };
    const all = async () => {
      const n = E.list(E.read(S.session.archive.get(d.file))).filter(m => isVillager(m.id)).length;
      if (!await UI.confirm(`Give these trades to all ${n}?`, `Every villager in the ${d.name} will sell exactly this. You can undo it.`, 'Give to all')) return;
      edit(`Gave these trades to ${n} villagers`, a => {
        const c = E.read(a.get(d.file));
        for (const m of E.list(c)) if (isVillager(m.id)) E.setVillager(m.ref, { profession: E.villager(m.ref).profession, trades: T.fresh(draft.trades) });
        a.set(d.file, E.write(c));
      });
    };

    const shops = T.shops(), names = Object.keys(shops);
    const pick = UI.select(names.map(n => ({ id: n, name: `${n} (${shops[n].length})` })));
    const addShop = () => set([...list, ...T.fresh(shops[pick.value])], `Added ${pick.value}`);
    const dropShop = async () => {
      const n = pick.value;
      if (!await UI.confirm(`Delete ${n}?`, 'This cannot be undone. Villagers that already have these trades keep them.', 'Delete shop')) return;
      if (!T.drop(n)) return UI.toast('Your browser would not save it');
      UI.toast(`Deleted ${n}`); UI.render();
    };
    const name = h('input', { placeholder: 'My shop', maxLength: 40 });
    const keep = async () => {
      const n = name.value.trim();
      if (!n) return UI.toast('Give the shop a name first');
      if (n in shops && !await UI.confirm(`Replace ${n}?`, 'A shop with this name is already saved.', 'Replace it')) return;
      if (!T.keep(n, list)) return UI.toast('Your browser would not save it');
      UI.toast(`Saved ${n}`); UI.render();
    };

    box.append(
      h('div', { className: 'row vt-top' }, h('h2', {}, `Trades for ${t.title}`), UI.field('Job', job)),
      list.length ? h('div', { className: 'vt-head', 'aria-hidden': 'true' }, h('span', {}, 'They pay'), h('span', {}, 'And'), h('span', {}), h('span', {}, 'They get')) : '',
      h('div', { className: 'vt' }, list.map(row)),
      h('div', { className: 'row' },
        h('button', { type: 'button', className: 'primary', onclick: add }, 'Add trades'),
        list.length ? h('button', { type: 'button', onclick: all }, 'Give these trades to all villagers') : null,
        list.length ? h('button', { type: 'button', className: 'danger', onclick: () => set([], 'Removed every trade') }, 'Remove all') : null),
      h('h2', {}, 'Price for new trades'),
      h('div', { className: 'row vt-price' }, part(price, 'Price', PAY, it => { price = it; UI.render(); }),
        list.length ? h('button', { type: 'button', onclick: () => set(T.price(list, price), 'Set one price for every trade') }, 'Use for all trades') : null),
      names.length || list.length ? h('h2', {}, 'Saved shops') : '',
      names.length ? h('div', { className: 'row vt-shop' }, UI.field('Shop', pick), h('button', { type: 'button', onclick: addShop }, 'Add its trades'), h('button', { type: 'button', className: 'danger', onclick: dropShop }, 'Delete shop')) : '',
      list.length ? h('div', { className: 'row vt-shop' }, UI.field('Save these trades as', name), h('button', { type: 'button', onclick: keep }, 'Save shop')) : '');
    // Whoever moves a trade with its button can press it again: the button goes along with the trade.
    if (back) {
      const to = back; back = null;
      requestAnimationFrame(() => {
        const b = box.querySelector(`[data-act="${to}"]`);
        (b?.disabled ? b.parentElement.querySelector('button:not(:disabled)') : b)?.focus({ preventScroll: true });
      });
    }
    return box;
  }
  UI.villagers = { editor, isVillager };
})();
