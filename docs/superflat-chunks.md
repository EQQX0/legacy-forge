# Chunks for Superflat worlds

## In the website

The World page only shows the chunk picture. There is no "Generate All Chunks" button any more. Placing or moving a building onto land the save has no chunks for makes just the chunks it needs, in the same undo step. The Buildings map shows the whole world as dark ground, and a click there is allowed. Nothing is made outside `XZSize`, or when the ground is unknown.

## How it works

- **Ground.** `level.dat` keeps no layer settings (`generatorName` is `flat`, with no options), so the ground is learnt from the save. Overworld chunks that are byte-identical apart from position and timestamps (bytes 4 to 27) are grouped. The largest group in which every level is a single block, with no chests or signs, is copied. It needs at least 9 chunks and a tenth of the overworld, and no other kind of ground more than a quarter as common. Otherwise the site refuses.
- **Area.** A square `XZSize` chunks across (54, 64, 192 or 320) centred on chunk 0,0, or a smaller console size chosen on the page.
- **Order.** Chunk 0,0, then square rings outward.
- **Missing.** Not in the save, and its place in the region table is unused.
- **Files.** `GAMEDATA_0000XXZZ` holds chunks with `x >> 4 = XX`, `z >> 4 = ZZ`, at table slot `(x & 15) + (z & 15) * 32`. New files are made as needed.
- **Chunk.** A copy of the learnt chunk with its own x and z, and no time spent by players. Light, height map and biome come with it.
- **Green mark.** Kept while the work is open, also across a page refresh. A downloaded and reopened save shows these chunks as existing, because nothing extra is written into the save.

## Not supported

- Worlds that are not Superflat, or have no `XZSize`.
- Saves with too few untouched chunks to show the ground.
- The Nether and The End.
- Structures, decoration and mobs. New chunks are bare ground.

## PS4

Tested on a PS4 on 2026-12-20: generated chunks load, both in region files the save had and in new ones. The bot's `/encrypt` takes new `GAMEDATA_` files from a Google Drive folder link and refuses them as Discord attachments.

Not tested: a whole Large world (about 29 MB of block files).
