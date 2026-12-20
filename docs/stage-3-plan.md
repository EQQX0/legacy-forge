# Stage 3 plan: chunk streaming, levels of detail and GPU memory

Branch `performance/stage-3-streaming`, cut from `performance/stage-2-workers` (987070b). Nothing here is pushed or deployed.

## What Stage 2 does today

The 3D view builds every chunk of the world and keeps all of it.

- `ui/world3d.js` makes one vertex array and one vertex buffer per chunk in `show()` and deletes them in `remove()`. Nothing leaves the card until the world closes or the view is replaced.
- `src/meshjobs.js` queues every chunk, nearest first, and the two workers build all of them. The queue never shrinks to what the camera needs.
- Built chunks also stay in `PSE.mesh` as CPU copies, capped at 400 MB, so the same bytes exist twice.
- Each canvas owns its own WebGL context, so two views hold two copies of the same chunk.
- `drawMeshes` skips parts outside the frustum, turned away or inside fog, but the data stays resident.
- Glass is sorted nearest first once, from the view's start position.
- No `webglcontextlost` handler exists. A lost context leaves a black canvas.
- Closing a world calls `UI.drop3d`, which deletes buffers, ends the views and forgets the cache. That path works and stays.

## Baseline, measured in Chrome (Stage 2, 987070b)

`bench/stage3.js` counts the vertex bytes the page uploads and deletes (exact, wrapped around `bufferData` and `deleteBuffer`). It also samples the GPU and renderer process memory from Windows. No browser exposes true VRAM, so the process figures are coarse and include the driver, textures and other tabs. The exact figure is the buffer bytes.

| World | Chunks built | Useful view | Everything loaded | Vertex bytes on card | GPU process | Renderer | JS heap peak |
|---|---|---|---|---|---|---|---|
| 64 chunks | 64 | 234 ms | 999 ms | 9.5 MB | 551 MB | 257 MB | 26 MB |
| 256 chunks | 256 | 470 ms | 1.2 s | 37.8 MB | 592 MB | 312 MB | 54 MB |
| 1,024 chunks | 1,024 | 642 ms | 2.0 s | 151 MB | 712 MB | 523 MB | 182 MB |
| 16,384 chunks | 16,384 | 4.1 s | 18.4 s | 2,413 MB | 2,888 MB | 1,671 MB | 993 MB |
| Your save | 12,829 | 3.4 s | 5.4 s | 54.5 MB | 749 MB | 719 MB | 256 MB |

Frame time in the small worlds is the 5.7 ms cadence of the display. On the 16,384-chunk world the view did not draw a single frame during the walk scenarios, so that run shows the failure Stage 3 has to fix: 2.4 GB of buffers and a renderer near 1.7 GB.

Your save holds 12,829 surface chunks, not 2,846. The 2,846 figure counted only chunks with blocks above sea level. Stage 2 builds all 12,829.

## Design

Every chunk sits at one of three levels.

| Level | Where | What | Built by |
|---|---|---|---|
| 0 | within 176 blocks of the camera | the full Stage 2 mesh: textures, shapes, shading, glass, signs | the existing two workers |
| 1 | 176 to 448 blocks | flat-coloured blocks joined into large faces, glass as translucent quads, small shapes skipped | the same workers (`src/lod.js`) |
| 2 | beyond 448 blocks | not a chunk mesh. One overview mesh per 8 by 8 chunk tile, the top of every column plus side walls where heights differ | main thread, in time slices |

Level 2 tiles stay resident for the whole world, so the full map is visible when zoomed out and nothing past the detail range ever disappears. They are drawn with a polygon offset so detail always wins where both exist.

Distances use the camera eye. A chunk drops one level only after it passes 1.3 times the boundary, so a camera standing on a boundary does not flip chunks back and forth.

### Scheduler

A scan runs when the camera moves 4 blocks or every 500 ms while work is queued. It lists what the camera wants, in this order:

1. level 0, inside the view, nearest first
2. level 1, inside the view
3. level 0, near but outside the view, so turning is smooth
4. level 1, outside the view
5. overview tiles, nearest first

The list replaces the queue each scan, capped at 160 jobs, so obsolete work drops out at once. A chunk has at most one job in flight. An answer for a chunk the camera has since left goes to the CPU cache and is not drawn. The revision check from Stage 2 still throws away answers about old blocks. The two-worker limit stays: the baseline never had more than four jobs in flight and the run is limited by upload and render work, not worker count.

### Replacing a level without popping

A better mesh is uploaded first and the old one is deleted in the same frame. Moving away does the reverse: the level 1 mesh arrives, then level 0 goes. A chunk that falls to level 2 loses its buffers only when the tile under it is resident.

### GPU memory

`PSE.stream.Ledger` records the byte size of every buffer by view and chunk. The budget is 160 MB for level 0 and 1 meshes across all views and 40 MB for overview tiles. Going over the budget releases the pieces with the highest rank first, down to 85 percent of the limit, so it does not trim on every upload. Rank is distance from the camera. A hidden view adds a large constant, so hidden views lose their buffers first. Each release calls `deleteBuffer` and `deleteVertexArray` and the ledger entry goes with it. Views cannot share buffers (separate contexts), so each view pays for its own residents.

The CPU mesh cache drops from 400 MB to 160 MB. A chunk evicted from the card re-uploads from that cache when it is in range again, or the workers rebuild it. The terrain data that editing and export use is never touched.

### Context loss

`webglcontextlost` is cancelled so the browser may restore. The residency object forgets every handle without deleting. On `webglcontextrestored` the program, atlas texture and sign texture are made again (the atlas pixels and the written signs are kept in memory) and the scheduler wants the visible chunks again, which come back from the cache.

### Editing

- An edited chunk that is resident is rebuilt at its resident levels and swapped when the answer lands. The old picture stays until then.
- An edited chunk that is not resident has nothing to refresh. Its next build reads the new blocks.
- Undo and redo take the same path, because both change the signature the view checks.
- Overview tiles compare chunk signatures and rebuild when any chunk in the tile changed.
- Dimension and world switches replace the view. The old view's buffers go through `drop()`, workers go through the pool as before.

## Files

- `src/stream.js` new: levels, plan, ledger, residency, overview tiles. Pure logic over a gl-like object, so Node tests drive it.
- `src/lod.js` new: level 1 block mesher and the overview ground mesher.
- `src/meshjobs.js`: `view()` builds what `want()` lists, per level, and keeps the Stage 2 invariants.
- `src/meshworker.js`: loads `lod.js`.
- `src/mesh.js`: exports the block mass table and face tables for `lod.js`.
- `ui/world3d.js`: streaming, budget, overview, context loss, `UI.stats3d()` for the benchmark.
- `bench/`: world generator writes multi-region worlds, `stage3.js` compares both stages, `table.js` prints a run.

## Tests

New Node tests with a fake `gl` cover: loading and unloading by distance, buffer deletion and ledger bytes, least-recently-wanted eviction under a small budget, distance priority, a camera that moves during streaming, level transitions without a gap, stale answers after an edit, undo during streaming, two views, close and reopen, and context loss and restore. All existing tests must still pass. Browser checks cover the overview, context loss through `WEBGL_lose_context`, and the numbers below.

## How the result is judged

Same worlds, same camera path, same machine, Stage 2 against Stage 3: time to a useful view, time to everything wanted, vertex bytes live and peak, GPU and renderer process memory, JS heap, frame median and 95th percentile, draw calls per frame, worker jobs and queue depth, transition time back to the spawn, camera responsiveness. The report states what the numbers cannot show: browsers expose no VRAM counter, so the card figure is the exact buffer bytes plus a coarse process figure.

## Known risks

- The flat level changes how blocks look from 176 to 448 blocks away. Screenshots next to Stage 2 will decide whether the boundary moves.
- Stage 3 is built on Stage 2, which sits on the old master. The newer view-only 3D page on `feature/3d-page` rewrote `ui/world3d.js`, so merging the two will conflict in that file.
