# Loadouts page

**Why:** the PvP kits should be easy to change and hand out, not only picked inside one villager's trade editor.

**What it does**
- A "Loadouts" tab after "Spawn loot". The kits are on the left: Arabic UHC, Classic PvP, Gapple, Build UHC, Pot PvP, and any the user makes.
- A kit has a name and up to 27 slots. A changed ready kit can be put back; an own kit can be deleted, after a question.
- Each kit is in the "Other" tab of the item picker, as a full chest, so it can go anywhere an item can: an inventory, a trade, a generator.
- The Loadouts page first had its own parts for giving and selling. They were taken out in favor of the picker.
- New players cannot start with a kit: the game's rules file does not keep what is in a chest, so the app leaves it out and says so.

**Not included:** putting the items straight into the inventory, and sharing kits between browsers.

**Approaches**
- A page for editing, and the item picker for handing out (picked): kits work everywhere items do.
- One page for editing, giving and selling: built first, then dropped.

**How**
- `src/villagerkits.js` keeps the kits: ready ones in code, changes and own kits in the browser's storage. It also makes the chest and the trade.
- `ui/loadouts.js` is the page. The villager trade editor lists the same kits, with the changes made here.
- Kit changes save as they are made and are not part of the save's undo. Putting a kit in the save is.
