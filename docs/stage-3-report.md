# Stage 3 report: chunk streaming, levels of detail and GPU memory

Branch `performance/stage-3-streaming` (local, not pushed, not deployed). Plan: [stage-3-plan.md](stage-3-plan.md).

## What changed

| File | Change |
|---|---|
| `src/stream.js` (new) | Level rules, the scheduler's `plan()`, `Ledger` (byte accounting and eviction), `residency()` (GPU buffers per view), `overview()` (tiles of the whole map) |
| `src/lod.js` (new) | Level 1 flat block mesher and the overview ground mesher, both in the 16-byte vertex format |
| `src/meshjobs.js` | `view()` builds what `want()` lists, per level; `keep()` drops answers for chunks the camera left; `evicted()` and `lostScreen()` keep it in step with the card |
| `src/meshworker.js` | Loads `lod.js`; level 1 jobs run in the same two workers |
| `src/mesh.js` | Exports the block mass table and face tables |
| `ui/world3d.js` | Streaming scans, three levels, GPU budget, overview tiles, hidden-view trimming, context loss and restore, `UI.stats3d()` |
| `bench/` | `stage3.js` (Stage 2 vs Stage 3 in Chrome), `table.js`, `debug3.js`, multi-region worlds in `gen.js` |
| `test/stream.test.js`, `test/streamview.test.js` | 23 new tests |

Raw WebGL2, the worker pool size, the 16-byte vertex, terrain editing, undo, export and the save format are unchanged.

## Streaming and levels of detail

- Level 0, within 176 blocks of the eye: the Stage 2 mesh, untouched.
- Level 1, 176 to 448 blocks: flat-coloured blocks merged into large faces, glass as translucent quads. Built by the same workers. Plants, fences and signs are left out.
- Level 2, beyond 448 blocks: overview tiles of 8 by 8 chunks, built on the main thread in small slices, nearest first. They stay resident, so the whole map is visible when zoomed out. When zoomed out the fog distance grows so the far side is not hidden.
- A chunk changes level only after passing 1.3 times the boundary, so there is no flicker at a boundary.
- Scheduler order: near and in view, medium and in view, near outside the view, medium outside the view. Each scan replaces the queue, capped at 160 jobs. A chunk has at most one job out. Answers about old blocks (revision check) or for chunks the camera left are not drawn; the latter stay in the CPU cache.
- Replacing a level uploads the new mesh first and deletes the old one in the same frame, so no gap shows.

## GPU resource lifecycle and budget

- One vertex array and one buffer per mesh, created in `residency.put()`, deleted in `drop()`, `release()` or `dispose()`. Every path goes through `deleteBuffer` and `deleteVertexArray`.
- The ledger records bytes per mesh across all views. The budget is 160 MB for chunk meshes; going over releases the farthest first (hidden views first) down to 85 percent. The overview has 40 MB; it coarsens its cell size (step 1, 2, 4, 8, 16) until it fits, judging from the first tiles so a huge world does not build a fine overview first.
- Views have separate WebGL contexts, so two views hold two copies of a chunk. A hidden view releases its chunk meshes after 2 s and keeps its overview.
- The CPU mesh cache dropped from 400 MB to 160 MB. A released chunk re-uploads from it when wanted again.
- Context loss: `webglcontextlost` is cancelled, handles are forgotten without deleting, and `webglcontextrestored` recreates the programs, the atlas and sign textures, then the scheduler and overview refill the view. Checked in Chrome through `WEBGL_lose_context` (see below).
- Closing a world still goes through `UI.drop3d`, which now also disposes both residencies and the timers.

## Editing

Edited chunks on the card are rebuilt at their levels and swapped when the answer lands. Chunks that are not on the card cost nothing until the camera wants them, and then build from the new blocks. Undo takes the same path as an edit. Overview tiles compare chunk signatures. Tests cover edits while streaming, edits to unloaded chunks, undo with a rebuild still out, dropping a view with jobs out, and two views of one world.

## Results

Chrome, Windows, same machine, 2 runs each, medians. Stage 2 is 987070b. "Vertex bytes" is exact: every `bufferData` and `deleteBuffer` the page makes is counted. "Useful" means a quarter of a sample grid is drawn and not sky. The numbers for the 16,384-chunk world and your save are from a second run after tuning the overview's share of the main thread.

| World | | Useful view | Everything loaded | Vertex bytes after load | Peak | After "See the whole map" | GPU process | Renderer | JS heap peak |
|---|---|---|---|---|---|---|---|---|---|
| 64 chunks | Stage 2 | 839 ms | 887 ms | 9.5 MB | 9.5 MB | 9.5 MB | 578 MB | 268 MB | 26 MB |
| | Stage 3 | 475 ms | 565 ms | 9.7 MB | 9.7 MB | 2.9 MB | 557 MB | 252 MB | 31 MB |
| 256 chunks | Stage 2 | 847 ms | 1,149 ms | 37.8 MB | 37.8 MB | 37.8 MB | 582 MB | 317 MB | 54 MB |
| | Stage 3 | 514 ms | 861 ms | 30.5 MB | 30.5 MB | 11.4 MB | 577 MB | 317 MB | 78 MB |
| 1,024 chunks | Stage 2 | 1,065 ms | 1,930 ms | 151 MB | 151 MB | 151 MB | 728 MB | 524 MB | 186 MB |
| | Stage 3 | 754 ms | 1,363 ms | 51.8 MB | 71.3 MB | 14.1 MB | 606 MB | 428 MB | 145 MB |
| 16,384 chunks | Stage 2 | 4,517 ms | 16,009 ms | 2,413 MB | 2,413 MB | 2,413 MB | 2,894 MB | 1,539 MB | 1,082 MB |
| | Stage 3 | 4,523 ms | 5,679 ms | 51.6 MB | 51.6 MB | 13.8 MB | 619 MB | 880 MB | 444 MB |
| Your save (12,829 chunks) | Stage 2 | 3,182 ms | 5,231 ms | 54.5 MB | 54.5 MB | 54.5 MB | 806 MB | 752 MB | 251 MB |
| | Stage 3 | 3,177 ms | 4,893 ms | 32.5 MB | 32.5 MB | 0.7 MB | 669 MB | 769 MB | 238 MB |

Frames and draw calls (walking at spawn, zoomed in; then zoomed out on the whole map):

| World | | Draw calls per frame, in | Draw calls per frame, whole map | Frame 95th percentile, whole map |
|---|---|---|---|---|
| 1,024 chunks | Stage 2 | 1,347 | 8,728 | 11.1 ms (max 38.8) |
| | Stage 3 | 1,192 | 88 | 5.7 ms |
| 16,384 chunks | Stage 2 | 1,347 | 34,248 | 105.5 ms (max 138.8) |
| | Stage 3 | 1,183 | 283 | 5.6 ms |
| Your save | Stage 2 | 1,707 | 7,485 | 5.7 ms (max 11.1) |
| | Stage 3 | 1,152 | 308 | 5.7 ms |

LOD transition: after "Back to spawn" from the whole map, the first detailed chunk is on screen after 34 to 53 ms on the large worlds and everything wanted after 0.4 s (16,384 chunks) to 1.6 s (your save, which has far more chunks to bring back). Stage 2 shows 0 because it never lets go of anything.

Worker use is unchanged: 2 workers, never more than 4 jobs out.

## What the numbers do not show

- No browser exposes VRAM. "Vertex bytes" is exact for buffers. Textures, the framebuffer and driver overhead are not in it. "GPU process" is the Windows private memory of Chrome's GPU process, which includes the driver and every other tab, so read it as a trend, not a total. The GPU-process peak for Stage 2 on 16,384 chunks reached about 5 GB; Stage 3's stayed near 640 MB.
- Frame times at spawn are the 5.6 ms display cadence in both stages, because the page only renders on change. They cannot show an improvement there. The whole-map rows are where frame time differs.
- Stage 3 holds more than Stage 2 in a few places: on small worlds the overview adds 3 to 11 MB under the detail, and the JS heap peak is higher on 64 and 256 chunks (31 and 78 MB against 26 and 54 MB) from level 1 meshes and tile building.
- Two runs per case. The first 16,384-chunk run before the tuning measured 5.1 s to a useful view and 10 to 18 s to everything loaded because tile building competed with chunk uploads on the main thread; the numbers above are after the fix.
- Browser checks (whole-map overview, context loss and restore, back to spawn) were run with `bench/debug3.js` and screenshots, not as automated tests. The 23 new tests use a fake graphics context and the real meshing code. All 467 tests pass.

## Limits and remaining bottlenecks

- Level 1 looks different from level 0: flat colour, no textures, no plants or fences, glass as a tint. It starts 176 blocks from the eye. Compare screenshots before shipping, and move the boundary if it looks wrong in your saves.
- The overview is built on the main thread. On the biggest world it takes about 1 s of slices after the detail loads.
- The overview keeps its own copy of land the detail also covers. A tile fully under detail could be freed.
- Distances use the camera eye, so zooming out far with a steep angle puts the whole map on level 2, by design.
- Glass sorting is by chunk, nearest the view start, as in Stage 2.
- The overview is a heightmap: overhangs and caves do not appear in it.
- Merging: this branch sits on Stage 2, which sits on the old master. The 3D page on `feature/3d-page` rewrote `ui/world3d.js`, so merging both will conflict in that file.

## Final visual review (integration)

A camera tour of a real 12,829-chunk save (12 shots: spawn, close, horizon, zoomed out, 300 and 600 blocks away, whole map, three pans) showed
three problems with the first Stage 3 level rules, all from giving up detail by distance alone:

- Statues and other thin builds near spawn turned into blobs once they sat past 176 blocks (flat level fills slabs and stairs to full cubes).
- Flat and overview grass, sand and terracotta used map colours, brighter than the textured blocks.
- The overview, a heightmap, showed through gaps in detailed chunks as solid columns.

Fixes: a chunk gets the full mesh whenever the budget has room (nearest first, up to 75% of `budget`, 128 MB); flat meshes and the overview take
over only for what does not fit, or lies beyond the fog. Drawn detail ranks slightly nearer than it is, so chunks on the line do not trade places.
Flat and overview colours are the average of each block texture (`data/tileavg.js`, made by `bench/tileavg.py`). The overview skips every chunk that
has a mesh of its own (a one-byte-per-chunk mask texture tested per fragment).

Result on that save: all 12 shots are pixel-identical to Stage 2 (0.00% of pixels differ by more than 24/255), 52 MB of vertex buffers, no console errors.
With a 6 MB budget forced, the flat and overview levels show matching colours and no sky patches; far statues look blocky, as intended at that budget.

Benchmarks after the fix (median of 2, Stage 2 figures in brackets): 1,024 chunks 131 MB (151), full load 1.7 s (1.9); 16,384 chunks 142 MB (2,413),
full load 5.7 s (16.3), first useful view 4.3 s (4.4 to 4.8), whole-map 6,922 draws (34,248); your save 52 MB (54.5), 5.6 ms median frames.
The first Stage 3 rules reached 52 MB on the 1,024 world, but only by showing detail worse than Stage 2; this build keeps Stage 2's picture.
