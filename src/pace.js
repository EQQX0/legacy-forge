// How far the 3D view shows the world and how often it draws, so that slower computers keep a steady picture. Nothing here draws.
(() => {
  const PSE = (globalThis.PSE ||= {});
  // The picture is always at most 1280 by 720 and 30 times a second, so it costs the same on every screen.
  const FPS = 30, WIDE = 1280, HIGH = 720;
  // The size to draw at for a view of w by h on the page. A smaller view is drawn at its own size.
  const size = (w, h) => { const k = Math.min(1, WIDE / w, HIGH / h); return [Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))]; };
  // The blocks Auto shows, farthest first.
  const STEPS = [1300, 1024, 768, 512, 384, 256, 192];
  // Whether to draw at this refresh of the screen. Frames are a whole number of refreshes apart, so movement stays even.
  const due = (now, last) => now - last >= 1000 / FPS * .85;
  // Watches the time between frames and moves along STEPS. It looks at the middle one of a batch, so a pause for loading does not count.
  function governor(step = 0) {
    const g = { step };
    let batch = [], good = 0, wait = 10, risen = false;
    g.frame = ms => {
      if (ms > 250) return false;
      batch.push(ms);
      if (batch.length < 30) return false;
      const mid = batch.sort((a, b) => a - b)[15];
      batch = [];
      if (mid > 1000 / FPS * 1.35) {
        // A step up that turned out too much is not tried again for longer and longer.
        if (risen) wait = Math.min(wait * 2, 320);
        risen = false; good = 0;
        if (g.step >= STEPS.length - 1) return false;
        g.step++;
        return true;
      }
      if (mid > 1000 / FPS * 1.15) { good = 0; return false; }
      if (++good < wait) return false;
      good = 0; risen = true;
      if (!g.step) return false;
      g.step--;
      return true;
    };
    return g;
  }
  // Where the fog starts and ends, in blocks from the eye, and how far chunks get detail. A short distance has a thin fog, so more of it is clear.
  // Zoomed out over the map the land stays in view: from up there it is the cheap overview.
  function fog(reach, dist, fly) {
    const clear = .6 - .4 * Math.max(0, Math.min(1, (reach - 256) / 1044)), far = fly ? reach : Math.max(reach, dist * 1.2);
    return { from: Math.round(dist + far * clear), to: dist + far, detail: dist + reach };
  }
  PSE.pace = { STEPS, FPS, size, due, governor, fog };
})();
