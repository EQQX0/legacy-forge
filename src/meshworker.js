// Builds chunks off the main thread. It is given copies of blocks and hands back vertex bytes; it never holds the world.
importScripts('biomes.js', 'mesh.js', 'lod.js', 'caves.js', '../data/blocktex.js', '../data/tileavg.js', '../ui/blocks.js', 'meshjobs.js');
onmessage = ({ data: job }) => {
  const from = performance.now();
  try {
    const { split, count, links } = PSE.meshJobs.run(job);
    postMessage({ id: job.id, split, count, links, ms: performance.now() - from }, split ? [split.bytes.buffer] : []);
  } catch (e) {
    postMessage({ id: job.id, error: String(e?.message || e) });
  }
};
// Says the scripts loaded, which tells a worker that cannot start from one that broke later.
postMessage({ ready: true });
