# Bedrock and the other consoles in the converter

**Why:** Convert offers only PS4 and Java. Bedrock, PS3, Wii U and Switch were hidden until tried in the real games, and their code only ever read back what the site itself wrote.

**Goal:** Bedrock, PS3, Wii U, Switch and PS Vita, each as From and To, and worlds from before the Aquatic update as From. PS4 and Java stay on top.

**Not:** Xbox. Signing a save for a real PS3 (RPCS3 opens it as it is; a real one needs a separate tool).

## Approaches

1. **Repair the converter in `src/`** (picked). Every world already meets as PS4 chunks in `src/anyworld.js`, so a console only needs a right reader and writer.
2. Bring back the removed `convert/` page (`80974f7`). Console to console only, and a port of GPL code.
3. Run Chunker. A Java program, cannot run in the page.

LegacyEditor is GPL-3.0: only facts about the format come from it, no code.

## What a save is

| Console | Files | Order | Chunks |
|---|---|---|---|
| PS3 | folder `BLES01976--<time>`: `GAMEDATA`, `THUMB`, `METADATA`, `PARAM.SFO`, `ICON0.PNG` | big | 12, deflate without its 2 byte header |
| Wii U | `<time>` (zlib) and `<time>.ext` (name and picture) | big | 12 |
| Vita | folder: `GAMEDATA.bin` (runs of zeros packed), `THUMBDATA.bin` | little | 12 |
| Switch | `<time>.dat`, `<time>.ext`, `<time>.sub/GAMEDATA_xxxxxxxx` | little | 12, regions as on the PS4 |

- PS3, Wii U and Vita keep mobs and frames in the chunk; PS4 and Switch in `entities.dat` files. They hold 54 by 54 chunks.
- Chunks are run-length coded before they are packed.
- Versions 8 to 11 and NBT chunks (before Aquatic) are read, never written.
- Blocks newer than Aquatic get the nearest match and are listed as lost.

## Checks

A version is shown once an independent program agrees: Chunker for Bedrock, LegacyEditor's converter for the consoles, both ways. What was never tried on a real console is said so.
