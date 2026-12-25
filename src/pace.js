// How far the 3D view shows the world and how often it draws, so that slower computers keep a steady picture. Nothing here draws.
(() => {
  const PSE = (globalThis.PSE ||= {});
  // From performance to epic. The picture is at most wide by high and fps times a second, so it costs the same on every screen. dots is how many
  // dots of the screen a point of the page may use. smooth is for the edges of blocks, and only counts for a view that is opened after. budget and overview are for src/stream.js. whole is the entire map in blocks, without fog.
  const FPS = 30, BALANCED = 2, QUALITY = [
    { id: 'performance', wide: 640, high: 360, fps: 30, smooth: false, dots: 1, budget: 64e6, overview: 40e6 },
    { id: 'fast', wide: 854, high: 480, fps: 30, smooth: false, dots: 1, budget: 96e6, overview: 40e6 },
    { id: 'balanced', wide: 1280, high: 720, fps: 30, smooth: true, dots: 1, budget: 128e6, overview: 40e6 },
    { id: 'high', wide: 1920, high: 1080, fps: 60, smooth: true, dots: 2, budget: 384e6, overview: 80e6 },
    { id: 'epic', wide: 2560, high: 1440, fps: 60, smooth: true, dots: 2, budget: 1536e6, overview: 160e6, whole: true },
  ];
  // The size to draw at for a view of w by h on the page. A smaller view is drawn at its own size. ratio is the dots of the screen in a point.
  const size = (w, h, q = QUALITY[BALANCED], ratio = 1) => { const k = Math.min(q.dots, Math.max(1, ratio), q.wide / w, q.high / h); return [Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))]; };
  // The blocks Auto shows, farthest first.
  const STEPS = [1300, 1024, 768, 512, 384, 256, 192];
  // Whether to draw at this refresh of the screen. Frames are a whole number of refreshes apart, so movement stays even.
  const due = (now, last, fps = FPS) => now - last >= 1000 / fps * .78;
  // It asks for 30 a second at every quality: on a screen that shows no more than that, 60 would never be reached.
  // Watches the time between frames and moves along STEPS. It looks at the middle one of a batch, so a pause for loading does not count.
  function governor(step = 0) {
    let batch = [], good = 0, wait = 10, risen = false, since = 0;
    // After a change of quality what was too much before says nothing any more.
    const g = { step, again() { batch = []; good = 0; wait = 10; risen = false; } };
    g.frame = ms => {
      if (ms > 2000) return false;
      batch.push(ms);
      if (batch.length < 30) return false;
      const mid = batch.sort((a, b) => a - b)[15];
      batch = []; since++;
      if (mid > 1000 / FPS * 1.35) {
        // A step up that turned out too much is not tried again for longer and longer.
        // One that held for a while was not too much: something else is slow now.
        if (risen) wait = since <= 10 ? Math.min(wait * 2, 320) : 10;
        risen = false; good = 0;
        if (g.step >= STEPS.length - 1) return false;
        // Far too slow goes down faster.
        g.step = Math.min(STEPS.length - 1, g.step + (mid > 1000 / FPS * 3 ? 2 : 1));
        return true;
      }
      if (mid > 1000 / FPS * 1.25) { good = 0; return false; }
      if (++good < wait) return false;
      good = 0;
      if (!g.step) return false;
      risen = true; since = 0;
      g.step--;
      return true;
    };
    return g;
  }
  // Where the fog starts and ends, in blocks from the eye, and how far chunks get detail. A short distance has a thin fog, so more of it is clear.
  // Zoomed out over the map the land stays in view: from up there it is the cheap overview.
  function fog(reach, dist, fly, whole = false) {
    const clear = whole ? .9 : .6 - .4 * Math.max(0, Math.min(1, (reach - 256) / 1044)), far = fly ? reach : Math.max(reach, dist * 1.2);
    return { from: Math.round(dist + far * clear), to: dist + far, detail: dist + reach };
  }
  PSE.pace = { STEPS, FPS, QUALITY, BALANCED, size, due, governor, fog };
})();
