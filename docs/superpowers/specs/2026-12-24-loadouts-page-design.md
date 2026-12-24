# Loadouts page

**Why:** the PvP kits should be easy to change and hand out, not only picked inside one villager's trade editor.

**What it does**
- A "Loadouts" tab after "Spawn loot". The kits are on the left: Arabic UHC, Classic PvP, Gapple, Build UHC, Pot PvP, and any the user makes.
- A kit has a name and up to 27 slots. A changed ready kit can be put back; an own kit can be deleted, after a question.
- Give to players: everyone, or one player. They get a chest named after the kit, with the kit inside, in a free inventory slot. A full inventory is skipped and reported.
- Sell from villagers: one villager, all of them, or a new one at the world spawn. The trade is added after the ones they have. The price is any item.

**Not included:** putting the items straight into the inventory, and sharing kits between browsers.

**Approaches**
- One page for editing, giving and selling (picked): everything about a kit is in one place.
- A page that only gives and sells: simpler, but every kit change would need a code change.

**How**
- `src/villagerkits.js` keeps the kits: ready ones in code, changes and own kits in the browser's storage. It also makes the chest and the trade.
- `ui/loadouts.js` is the page. The villager trade editor lists the same kits, with the changes made here.
- Kit changes save as they are made and are not part of the save's undo. Giving and selling are.
