# PS4 Save Editor Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A double-click web page that edits a decrypted PS4 Legacy `GAMEDATA`.

**Architecture:** Three pure layers (NBT codec, archive codec, edit operations) with node tests, and a UI that only calls the operations. Undo is a stack of per-file byte snapshots.

**Tech Stack:** HTML, CSS, vanilla JS classic scripts, `CompressionStream`; `node:test` for tests. No dependencies.

**Spec:** `docs/superpowers/specs/2026-12-16-ps4-save-editor-design.md`

## Global Constraints
- Opens from `file://` with no server and no network requests.
- Each `src/*.js` attaches to `globalThis.PSE` and is loadable with `require()` in tests.
- Untouched export: inflated archive byte-identical to the input's.
- Files not edited stay byte-identical; trailing bytes after a player's NBT root are preserved.
- Real-save fixture `test/fixtures/GAMEDATA` is git-ignored (it contains other players' names).

## Review Focus
1. Wrong file dropped (still-encrypted `.0`, a zip, a PNG): a plain message saying what to drop instead. Test in Task 2.
2. Player with no `Inventory`/`EnderItems` key: the list is created. Test in Task 3.
3. Non-ASCII and `§` color codes in names: round-trip exactly. Test in Task 1.
4. Numbers out of tag range (enchant 99999, count 500): clamped to short/byte range. Test in Task 3.
5. Moving a mob across a chunk border: it lands in the right chunk record, creating one if needed. Test in Task 4.

## Files
- `src/nbt.js` typed, lossless NBT read/write
- `src/archive.js` GAMEDATA container + entry table
- `src/players.js` player list, items, effects, position, clear
- `src/entities.js` mob and villager operations
- `src/world.js` level.dat settings, map pictures
- `src/save.js` session: open, edit, undo, diff, export
- `data/catalog.js` items, enchants, effects, mobs
- `index.html`, `ui/*.js`, `ui/app.css`
- `test/*.test.js`

### Task 1: NBT codec
**Produces:** `PSE.nbt.read(bytes) -> {name, tag, end}`, `PSE.nbt.write(name, tag) -> Uint8Array`; tag = `{t:number, v, it?:number}`; helpers `PSE.nbt.B/S/I/L/F/D/Str/C/List`.
- [ ] Failing tests: `write(read(b)) == b` for every player file, `level.dat` and `map_0.dat` in the fixture; round-trip of `Str('§4tysm ☺')`
- [ ] Run `node --test`, see fail; implement; see pass; commit

### Task 2: Archive codec
**Produces:** `PSE.archive.open(bytes) -> Promise<{names(), get(name), set(name,bytes), pack() -> Promise<Uint8Array>, inflated() -> Uint8Array}>`
- [ ] Failing tests: fixture has 98 entries; unmodified `inflated()` equals input inflated bytes; `set` of a longer file then `pack`/`open` returns it and leaves 97 others equal; 16 random bytes reject with `/decrypted GAMEDATA/`
- [ ] Red, implement, green, commit

### Task 3: Player operations
**Consumes:** nbt, archive. **Produces** (`bytes -> bytes`, pure): `PSE.players.read(bytes) -> {items, ender, pos, health, maxHealth, effects, xp}`, `.setItems(bytes, "Inventory"|"EnderItems", items)`, `.setPos(bytes,[x,y,z])`, `.setEffects(bytes, effects)`, `.setStats(bytes,{health,maxHealth,xp})`, `.clear(bytes,{ender:boolean})`. Item = `{slot,id,count,damage,name,lore:string[],ench:[{id,lvl}],unbreakable,potion:[{id,amp,ticks}],raw}`; `raw` keeps unknown tags. Slots: 0-35, armor 100-103, off hand -106.
- [ ] Failing tests: read/set identity on every fixture player; missing `Inventory` is created; `lvl:99999` stores 32767 and `count:500` stores 127; unknown tags on a shulker box survive a rename; trailing bytes preserved
- [ ] Red, implement, green, commit

### Task 4: Entities and villagers
**Produces:** `PSE.entities.read(bytes) -> chunks`, `.write(chunks)`, `.list(chunks) -> [{ref,id,name,pos,health}]`, `.remove(chunks,ref)`, `.move(chunks,ref,pos)`, `.add(chunks,spec)`; spec = `{id,pos,name,health,size,gear:{head,chest,legs,feet,hand},trades:[{buy,buy2,sell}]}`
- [ ] Failing tests: write(read) identity for overworld and End; add then list finds it; remove drops count by 1; move from x=8 to x=40 lands in chunk x=2; villager spec yields `Offers.Recipes` with `maxUses` 2147483647
- [ ] Red, implement, green, commit

### Task 5: World, maps, session
**Produces:** `PSE.world.readLevel/setLevel(bytes, patch)`, `PSE.world.setMapPixels(bytes, rgba128) `, `PSE.world.mapToRgba(bytes)`; `PSE.save.open(bytes) -> session` with `edit(label, fn)`, `undo()`, `changes()`, `export()`.
- [ ] Failing tests: `setLevel` changes only `GameType`; pure red RGBA maps to one palette index everywhere; edit+undo gives byte-identical `inflated()`; `changes()` lists label and touched files
- [ ] Red, implement, green, commit

### Task 6: UI
- [ ] Load `design-taste-frontend` and `ui-ux-pro-max`; pick one direction
- [ ] Pages: Open, Players (inventory grid + item editor), Join loot, Mobs, Villagers, Maps, World, Export (change list, before/after, undo, download new + original backup, bot steps incl. EU/US)
- [ ] Verify in a real browser against the fixture: give item, export, re-open export, item present; no console errors; keyboard reachable; 390px wide usable
- [ ] Commit

### Task 7: PS4 test save
- [ ] Using the app's own modules, build one `GAMEDATA` with: off-hand sword, Prot 100 glass-helmet armor set, a giant slime and a villager with a 1-dirt trade next to the host's position, a picture on `map_0`
- [ ] Re-open it with `PSE.archive.open` and assert each edit; hand the user the file and a 6-line checklist
