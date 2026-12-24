// The trades of a villager: one line for each, with the slots of the game's own trade window.
(() => {
  const PSE = globalThis.PSE, UI = PSE.ui, { h } = UI, E = PSE.entities, T = PSE.trades, S = UI.state;
  const { edit } = UI.kit2, { isVillager } = PSE.villagerkits;
  const jobs = () => [UI.t('villager.farmer'), UI.t('villager.librarian'), UI.t('villager.priest'), UI.t('villager.blacksmith'), UI.t('villager.butcher'), UI.t('villager.nitwit')].map((name, id) => ({ id, name }));
  // What a slot of the trade window holds, and what one item can be stacked to in the save.
  const PAY = 64, GET = 127;
  // What new trades ask for, and the button to go back to once the page is drawn again.
  let price = UI.plainItem({ id: 'minecraft:emerald', damage: 0 }), back = null;
  const nameOf = it => UI.plain(it.name || '') || UI.itemName(it.id, it.damage, it);
  // A slot, the name of what is in it and its amount. A press opens the item's own window, or the item picker when the slot is empty.
  // change: gets the new item, or null when it is taken out, which only the second price can be.
  function part(it, text, most, change, optional = false) {
    const open = async () => {
      UI.hideTip();
      const r = await UI.itemDialog(it, 0);
      if (!r) return;
      if (!r.remove) return change(r);
      if (optional) change(null); else UI.toast(UI.t('villager.a_trade_needs_this_item_remove'), 'bad');
    };
    const slot = h('button', { type: 'button', className: 'slot' + (it?.ench?.length ? ' ench' : ''), 'aria-label': `${text}: ${it ? nameOf(it) : UI.t('villager.nothing')}`, onclick: open },
      it ? UI.icon(it.id, it.damage, it) : h('span', { className: 'vt-plus', 'aria-hidden': 'true' }, '+'));
    if (!it) return h('div', { className: 'vt-part' }, slot);
    const count = h('input', { type: 'number', min: 1, max: most, step: 1, value: it.count, 'aria-label': UI.t('villager.amount_of', text) });
    count.onchange = () => setTimeout(() => change({ ...it, count: T.amount(count.value, most) }));
    return h('div', { className: 'vt-part' }, UI.itemTip(slot, () => it), h('div', { className: 'vt-what' }, h('span', { className: 'vt-name' }, nameOf(it)),
      h('div', { className: 'vt-set' }, count, optional ? h('button', { type: 'button', 'aria-label': UI.t('villager.take_out', nameOf(it)), onclick: () => change(null) }, '✕') : null)));
  }

  let draft = null;
  function editor(d, t) {
    const sig = [d.file, t.key, S.session.changes().length].join('|');
    if (draft?.sig !== sig) draft = { sig, ...structuredClone(t.villager) };
    const box = h('section', { className: 'card vl' }), list = draft.trades;
    const save = (label = UI.t('villager.saved', t.title)) => edit(label, a => {
      const c = E.read(a.get(d.file));
      E.setVillager(E.list(c)[t.index].ref, { profession: draft.profession, trades: structuredClone(draft.trades) });
      a.set(d.file, E.write(c));
    });
    const set = (trades, label) => { draft.trades = trades; save(label); };
    const job = UI.select(jobs(), draft.profession);
    job.onchange = () => { draft.profession = +job.value; setTimeout(save); };

    const row = (tr, i) => {
      const put = k => it => set(list.map((x, n) => (n === i ? { ...x, [k]: it } : x)));
      const act = (text, key, does, off = false, className = '') => h('button', { type: 'button', className, 'aria-label': UI.t(`villager.${key}_n`, i + 1), title: UI.t('villager.' + key), disabled: off, onclick: does, 'data-act': `${key}${i}` }, text);
      const move = to => () => { back = (to < i ? 'up' : 'down') + to; set(PSE.shapes.moved(list, i, to), UI.t('villager.moved_a_trade')); };
      return h('div', { className: 'vt-row', role: 'group', 'aria-label': UI.t('villager.trade', i + 1) },
        part(tr.buy, UI.t('villager.they_pay'), PAY, put('buy')), part(tr.buy2, UI.t('villager.and'), PAY, put('buy2'), true),
        h('span', { className: 'vt-arrow', 'aria-hidden': 'true' }, '→'), part(tr.sell, UI.t('villager.they_get'), GET, put('sell')),
        h('div', { className: 'vt-acts' }, act('▲', 'up', move(i - 1), i === 0), act('▼', 'down', move(i + 1), i === list.length - 1),
          act(UI.t('villager.copy'), 'copy', () => set(T.copy(list, i), UI.t('villager.copied_a_trade'))),
          act('✕', 'remove', () => set(list.filter((_, n) => n !== i), UI.t('villager.removed_a_trade')), false, 'danger')));
    };

    const add = async () => {
      const { picked, amount } = await UI.chooseItem(UI.t('villager.add_trades'), null, { many: { picks: [], most: 27 }, amount: 1 });
      if (!picked?.length) return;
      let items = picked.map(x => UI.plainItem(x, amount));
      if (items.length === 1 && UI.needsMore(items[0])) {
        const r = await UI.itemDialog(items[0], 0);
        if (!r || r.remove) return;
        items = [r];
      }
      set(T.add(list, items, price), items.length > 1 ? UI.tn('villager.added_trades', items.length) : UI.t('gui.added', nameOf(items[0])));
    };
    const all = async () => {
      const n = E.list(E.read(S.session.archive.get(d.file))).filter(m => isVillager(m.id)).length;
      if (!await UI.confirm(UI.tn('villager.give_to_all_n', n), UI.t('villager.every_villager_' + d.key), UI.t('villager.give_to_all'))) return;
      edit(UI.tn('villager.gave_trades', n), a => {
        const c = E.read(a.get(d.file));
        for (const m of E.list(c)) if (isVillager(m.id)) E.setVillager(m.ref, { profession: E.villager(m.ref).profession, trades: T.fresh(draft.trades) });
        a.set(d.file, E.write(c));
      });
    };

    const shops = T.shops(), names = Object.keys(shops);
    const pick = UI.select(names.map(n => ({ id: n, name: `${n} (${shops[n].length})` })));
    const addShop = () => set([...list, ...T.fresh(shops[pick.value])], UI.t('gui.added', pick.value));
    const dropShop = async () => {
      const n = pick.value;
      if (!await UI.confirm(UI.t('gui.delete', n), UI.t('villager.this_cannot_be_undone_villagers_that'), UI.t('villager.delete_shop'))) return;
      if (!T.drop(n)) return UI.toast(UI.t('gui.your_browser_would_not_save_it'), 'bad');
      UI.toast(UI.t('gui.deleted', n), 'ok'); UI.render();
    };
    const name = h('input', { placeholder: UI.t('villager.my_shop'), maxLength: 40 });
    const keep = async () => {
      const n = name.value.trim();
      if (!n) return UI.toast(UI.t('villager.give_the_shop_a_name_first'), 'bad');
      if (n in shops && !await UI.confirm(UI.t('villager.replace', n), UI.t('villager.a_shop_with_this_name_is'), UI.t('villager.replace_it'))) return;
      if (!T.keep(n, list)) return UI.toast(UI.t('gui.your_browser_would_not_save_it'), 'bad');
      UI.toast(UI.t('villager.saved', n), 'ok'); UI.render();
    };

    box.append(
      h('div', { className: 'row vt-top' }, h('h2', {}, UI.t('villager.trades_for', t.title)), UI.field(UI.t('villager.job'), job)),
      list.length ? h('div', { className: 'vt-head', 'aria-hidden': 'true' }, h('span', {}, UI.t('villager.they_pay')), h('span', {}, UI.t('villager.and')), h('span', {}), h('span', {}, UI.t('villager.they_get'))) : '',
      h('div', { className: 'vt' }, list.map(row)),
      h('div', { className: 'row' },
        h('button', { type: 'button', className: 'primary', onclick: add }, UI.t('villager.add_trades')),
        list.length ? h('button', { type: 'button', onclick: all }, UI.t('villager.give_these_trades_to_all_villagers')) : null,
        list.length ? h('button', { type: 'button', className: 'danger', onclick: () => set([], UI.t('villager.removed_every_trade')) }, UI.t('villager.remove_all')) : null),
      h('h2', {}, UI.t('villager.price_for_new_trades')),
      h('div', { className: 'row vt-price' }, part(price, UI.t('villager.price'), PAY, it => { price = it; UI.render(); }),
        list.length ? h('button', { type: 'button', onclick: () => set(T.price(list, price), UI.t('villager.set_one_price_for_every_trade')) }, UI.t('villager.use_for_all_trades')) : null),
      names.length || list.length ? h('h2', {}, UI.t('villager.saved_shops')) : '',
      names.length ? h('div', { className: 'row vt-shop' }, UI.field(UI.t('villager.shop'), pick), h('button', { type: 'button', onclick: addShop }, UI.t('villager.add_its_trades')), h('button', { type: 'button', className: 'danger', onclick: dropShop }, UI.t('villager.delete_shop'))) : '',
      list.length ? h('div', { className: 'row vt-shop' }, UI.field(UI.t('villager.save_these_trades_as'), name), h('button', { type: 'button', onclick: keep }, UI.t('villager.save_shop'))) : '');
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
