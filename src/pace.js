// How far the 3D view shows the world and how often it draws, so that slower computers keep a steady picture. Nothing here draws.
(() => {
  const PSE = (globalThis.PSE ||= {});
  // From performance to epic. The picture is wide by high at most, as far as size() lets it be that small, and fps times a second. dots is how many
  // dots of the screen a point of the page may use. steady is the rate for a computer that cannot hold fps. budget and overview are for src/stream.js. whole is the entire map in blocks.
  const FPS = 30, BALANCED = 2, QUALITY = [
    { id: 'performance', wide: 640, high: 360, fps: 30, dots: 1, budget: 64e6, overview: 40e6 },
    { id: 'fast', wide: 854, high: 480, fps: 30, dots: 1, budget: 96e6, overview: 40e6 },
    { id: 'balanced', wide: 1280, high: 720, fps: 60, steady: 30, dots: 1, budget: 128e6, overview: 40e6 },
    { id: 'high', wide: 1920, high: 1080, fps: 60, dots: 2, budget: 384e6, overview: 80e6 },
    { id: 'epic', wide: 2560, high: 1440, fps: 60, dots: 2, budget: 1536e6, overview: 160e6, whole: true },
  ];
  // The size to draw at for a view of w by h on the page. A smaller view is drawn at its own size, and none at less than LEAST of the dots the
  // screen has for it, each way. ratio is the dots of the screen in a point.
  const LEAST = .75;
  const size = (w, h, q = QUALITY[BALANCED], ratio = 1) => { const own = Math.max(1, ratio), k = Math.max(own * LEAST, Math.min(q.dots, own, q.wide / w, q.high / h)); return [Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))]; };
  // The blocks Auto shows, farthest first.
  const STEPS = [1300, 1024, 768, 512, 384, 256, 192];
  // Whether to draw at this refresh of the screen. Frames are a whole number of refreshes apart, so movement stays even.
  const due = (now, last, fps = FPS) => now - last >= 1000 / fps * .78;
  // The time a frame took, from the time between it and the one before. On some screens (40, 45 or 50 Hz) the refresh to draw at comes later than
  // a 30th of a second, and that wait says nothing about the computer. first is how long after the last frame a refresh was let go by, or 0.
  const spent = (between, first, fps = FPS) => (between && first ? between - Math.max(0, first * Math.ceil(1000 / fps * .78 / first - 1e-6) - 1000 / FPS) : between);
  // What a quality may keep on the card. spare goes down when the browser lost the card: the high ones then do with less, but not less than balanced.
  function room(q, spare = 1) {
    const least = QUALITY[BALANCED], of = k => (q[k] <= least[k] ? q[k] : Math.max(least[k], q[k] * spare));
    return { budget: of('budget'), overview: of('overview') };
  }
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
        // One that held for long was not too much: something else is slow now. The land it added can take a while to load and only then be too much.
        if (risen) wait = since <= 60 ? Math.min(wait * 2, 320) : 10;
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
  // Watches whether fps is held, for a quality that has a steady rate. Frames that come late now and then look worse than an even 30, so when a third
  // of them is late, twice in a row, it goes down to that, and tries again later. LATE is over what screens of 40 Hz and up need for one refresh.
  const LATE = 26;
  function beat() {
    let batch = [], bad = 0, good = 0, wait = 20, low = false, tried = false;
    const b = {
      fps: q => (low && q.steady ? q.steady : q.fps),
      again() { batch = []; bad = good = 0; wait = 20; low = tried = false; },
    };
    // ms is what spent() says; 0 says nothing.
    b.frame = (ms, q) => {
      if (!ms || ms > 2000 || !q.steady) return;
      batch.push(ms);
      if (batch.length < 30) return;
      const most = batch.sort((x, y) => x - y)[20];
      batch = [];
      if (low) {
        good = most <= 1000 / q.steady * 1.35 ? good + 1 : 0;
        if (good >= wait) { low = false; tried = true; good = bad = 0; }
        return;
      }
      if (most <= LATE) {
        bad = 0;
        // Held for a while: what was too much before is over.
        if (++good >= 60) { tried = false; wait = 20; }
        return;
      }
      good = 0;
      if (++bad < 2) return;
      if (tried) wait = Math.min(wait * 2, 640);
      low = true; bad = 0;
    };
    return b;
  }
  // Where the fog starts and ends, in blocks from the eye, and how far chunks get detail. A short distance has a thin fog, so more of it is clear.
  // Zoomed out over the map the land stays in view: from up there it is the cheap overview.
  function fog(reach, dist, whole = false) {
    const clear = whole ? .9 : .6 - .4 * Math.max(0, Math.min(1, (reach - 256) / 1044)), far = Math.max(reach, dist * 1.2);
    return { from: Math.round(dist + far * clear), to: dist + far, detail: dist + reach };
  }
  // The dist for fog(). A flying camera has none of its own, so the fog would jump when full screen opens or closes. It keeps what it had at the
  // turn, less what it has moved since, and never less than its height over the sea.
  const GROUND = 64, behind = (cam, eye) => Math.max(cam.dist, eye[1] - GROUND, cam.turned ? cam.turned.dist - Math.hypot(...eye.map((n, i) => n - cam.turned.eye[i])) : 0, 0);
  // Call it right before the camera changes from one kind to the other.
  const turned = (cam, eye) => { cam.turned = { dist: behind(cam, eye), eye: [...eye] }; };
  PSE.pace = { STEPS, FPS, QUALITY, BALANCED, size, due, spent, room, governor, beat, fog, behind, turned };
})();
