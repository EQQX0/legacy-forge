# PS4 Legacy save editor: design

## Intent
Edit a decrypted Minecraft PS4 Legacy Edition `GAMEDATA` in a local web page and download a new one to re-encrypt with an HTOS bot. For the owner of the "Eqq PVP" world, on their own PC.

## Scope (locked with the user)
- **Core:** inventory, armor, off hand, ender chests; teleport players; clear one/all players; modded items (any id, any enchant level, custom potions); colored names and lore; join loot for existing and new players; add/move/delete mobs; custom mobs (armor, health, size); villager trades; map pictures; EU/US switch; undo + before/after; auto backup.
- **Nice to have:** world settings; hearts and permanent effects.
- **Out:** blocks/map editing, saved kits, books and fireworks, search, PS3 conversion, auto decrypt/encrypt, public hosting, Arabic.

## Anti-goals
- Producing a file that changes anything the user did not edit. An untouched save must export with a byte-identical archive.
- Uploading the save anywhere.

## Approaches
1. **Static page, no build step, no dependencies (picked).** Double-click `index.html`. Classic scripts so `file://` works; `CompressionStream` does zlib.
2. Vite + React. Nicer components, but needs Node to run and a build to open.
3. Desktop app (Tauri/Electron). Could write to USB, but heavier and the user chose a website.

## Format facts (verified on the user's save)
- File: 4 zero bytes, u32 LE inflated size, zlib stream.
- Inflated: u32 LE index offset, u32 LE entry count, 4 version bytes, file bodies, then 144-byte entries (128-byte UTF-16LE name, u32 LE size, u32 LE offset, 8 more bytes).
- `level.dat`, `P_*.dat`/`N_*.dat` players, `data/map_N.dat`: big-endian NBT. Player files carry trailing bytes after the root tag; preserve them.
- `entities.dat`, `DIM1/entities.dat`, `DIM-1entities.dat`: u32 BE chunk count, then per chunk i32 x, i32 z, one NBT compound holding `Entities`.
- Maps: `data.colors` is 16384 bytes (128x128 palette indexes).

## Verified on a real PS4
Items in slot 0..n, enchant levels 1000/50, barrier, custom potion effects, permanent `ActiveEffects`, map title via param.sfo.

## Not yet verified on a PS4
Off hand (slot -106), armor slots written by us, mobs, villager offers, map colors, new-player join loot. The UI labels these "untested" and one combined test save checks them.

## Decisions left to the builder
- New-player join loot: a free-trade villager at world spawn. A game-rules (GRF) route is researched after v1; this save contains no GRF file to copy.
- EU/US: the page explains the bot's re-region command; `GAMEDATA` is unchanged.
