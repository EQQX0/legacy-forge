// The trades of a villager as a list to change: every function gives a new list. And the shops people keep in their own browser.
(() => {
  const PSE = (globalThis.PSE ||= {});
  const KEY = 'legacy-forge-villager-loadouts';
  // Numbers of the save can be too big for JSON, so those are written as { $big }.
  const shops = () => { try { const v = JSON.parse(localStorage.getItem(KEY), (_, x) => (x && typeof x.$big === 'string' ? BigInt(x.$big) : x)); return v && typeof v === 'object' ? v : {}; } catch { return {}; } };
  const store = v => { try { localStorage.setItem(KEY, JSON.stringify(v, (_, x) => (typeof x === 'bigint' ? { $big: String(x) } : x))); return true; } catch { return false; } };
  // Copied trades are new recipes, so they must not carry another one's saved recipe.
  const fresh = trades => structuredClone(trades).map(({ raw, ...t }) => t);
  PSE.trades = {
    shops, fresh,
    keep: (name, trades) => store({ ...shops(), [name]: fresh(trades) }),
    drop(name) { const { [name]: gone, ...rest } = shops(); return store(rest); },
    // One trade for each item, all for the same price.
    add: (trades, items, price) => [...trades, ...items.map(sell => ({ buy: structuredClone(price), buy2: null, sell }))],
    copy: (trades, at) => [...trades.slice(0, at + 1), ...fresh([trades[at]]), ...trades.slice(at + 1)],
    price: (trades, price) => trades.map(t => ({ ...t, buy: structuredClone(price), buy2: null })),
    amount: (n, most) => Math.max(1, Math.min(most, Math.round(+n) || 1)),
  };
})();
