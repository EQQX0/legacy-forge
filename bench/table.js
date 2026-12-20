// Prints a run of bench/stage3.js as a table: node bench/table.js out/stage3.json
const d = JSON.parse(require('fs').readFileSync(process.argv[2], 'utf8'));
const med = (list, f) => { const v = list.filter(o => !o.failed).map(f).sort((a, b) => a - b); return v.length ? v[Math.floor(v.length / 2)] : NaN; };
const r = (n, k = 0) => (Number.isFinite(n) ? n.toFixed(k) : '-');
for (const [w, t] of Object.entries(d)) {
  console.log(`\n${w}`);
  for (const [k, l] of Object.entries(t)) {
    const g = f => med(l, f);
    console.log(`  ${k.padEnd(7)} useful ${r(g(o => o.useful))} ms | full ${r(g(o => o.full))} ms | chunks uploaded ${r(g(o => o.uploads))} | GPU buffers loaded ${r(g(o => o.loaded.gpuLive / 1e6), 1)} MB peak ${r(g(o => o.loaded.gpuPeak / 1e6), 1)} MB, overview ${r(g(o => o.overview.gpuLive / 1e6), 1)} MB, back ${r(g(o => o.backNear.gpuLive / 1e6), 1)} MB`);
    console.log(`          GPU process ${r(g(o => o.loaded.gpuProc / 1e6))} MB (peak ${r(g(o => o.processMB.gpuPeak))}) | renderer ${r(g(o => o.loaded.renderer / 1e6))} MB (peak ${r(g(o => o.processMB.rendererPeak))}) | JS heap peak ${r(g(o => o.heapPeakMB))} MB`);
    console.log(`          frames in: median ${r(g(o => o.zoomedIn.median), 1)} p95 ${r(g(o => o.zoomedIn.p95), 1)} max ${r(g(o => o.zoomedIn.max), 1)} ms, ${r(g(o => o.zoomedIn.draws))} draws | rapid p95 ${r(g(o => o.rapid.p95), 1)} max ${r(g(o => o.rapid.max), 1)} | out: p95 ${r(g(o => o.zoomedOut.p95), 1)} max ${r(g(o => o.zoomedOut.max), 1)}, ${r(g(o => o.zoomedOut.draws))} draws`);
    console.log(`          overview settle ${r(g(o => o.overviewSettle))} ms | back near: first ${r(g(o => o.transitionFirst))} ms, all ${r(g(o => o.transition))} ms | workers: ${r(g(o => o.workers.made))}, jobs ${r(g(o => o.workers.jobs))}, in flight max ${r(g(o => o.workers.inFlightMax))}`);
  }
}
