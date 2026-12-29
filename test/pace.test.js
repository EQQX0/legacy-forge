const { test } = require('node:test');
const assert = require('node:assert');
require('../src/pace.js');
const P = PSE.pace;
// Frames as a screen of hz shows them, and how many of them are drawn a second.
const rate = hz => { let last = -1e9, n = 0; for (let i = 0; i < hz * 4; i++) { const t = i * 1000 / hz; if (P.due(t, last)) { n++; last = t; } } return n / 4; };
test('30 frames a second on every screen, with even steps', () => {
  for (const hz of [30, 60, 90, 120]) assert.ok(Math.abs(rate(hz) - 30) <= .5, hz + ' Hz gives ' + rate(hz));
  for (const hz of [50, 75, 100, 144, 165, 180, 240]) assert.ok(rate(hz) >= 25 && rate(hz) <= 38, hz + ' Hz gives ' + rate(hz));
});
test('the picture is 720p, but never less than three quarters of the screen, and keeps its shape', () => {
  assert.deepEqual(P.size(1600, 900), [1280, 720]); assert.deepEqual(P.size(1920, 1080), [1440, 810]); assert.deepEqual(P.size(3840, 2160), [2880, 1620]);
  assert.deepEqual(P.size(950, 634), [950, 634]); assert.deepEqual(P.size(3440, 1440), [2580, 1080]);
  for (const q of P.QUALITY) for (const [w, h, r] of [[600, 400, 1], [1280, 720, 1.25], [1920, 1080, 1], [2560, 1440, 1.5], [3840, 2160, 2]]) { const [pw, ph] = P.size(w, h, q, r); assert.ok(pw >= w * r * .75 - 1 && ph >= h * r * .75 - 1 && pw <= w * r, `${q.id} ${w} at ${r}: ${pw}`); }
});
const feed = (g, ms, n) => { let changed = 0; for (let i = 0; i < n; i++) if (g.frame(ms)) changed++; return changed; };
test('a slow computer gets a shorter distance, one step at a time, until it keeps up', () => {
  const g = P.governor();
  assert.equal(feed(g, 33.4, 210), 0); assert.equal(g.step, 0);
  assert.equal(feed(g, 70, 30), 1); assert.equal(g.step, 1);
  feed(g, 70, 2000); assert.equal(g.step, P.STEPS.length - 1);
});
test('a few slow frames while chunks load change nothing, and neither does a pause', () => {
  const g = P.governor();
  for (let i = 0; i < 400; i++) g.frame(i % 6 === 0 ? 90 : 33.4);
  for (let i = 0; i < 400; i++) g.frame(i % 6 === 0 ? 900 : 33.4);
  feed(g, 5000, 100); assert.equal(g.step, 0);
});
test('the distance comes back when there is room, and a step that failed is tried less and less', () => {
  const g = P.governor(3);
  feed(g, 16.7, 1200); assert.ok(g.step < 3);
  const h = P.governor(3); let tries = 0;
  // Step 2 is always too much for this one.
  for (let i = 0; i < 20000; i++) { const was = h.step; h.frame(h.step < 3 ? 70 : 16.7); if (h.step < was) tries++; }
  assert.ok(tries >= 1 && tries <= 7, tries + ' tries');
});
test('fog hides the edge of the distance, and zooming out still shows the map', () => {
  const near = P.fog(256, 0); assert.equal(near.to, 256); assert.ok(near.from > 128 && near.from < 200);
  assert.deepEqual(P.fog(1300, 150), { from: 410, to: 1450, detail: 1450 });
  const out = P.fog(256, 900); assert.ok(out.to > 1900); assert.equal(out.detail, 1156);
});
test('five qualities, from performance to epic, with balanced as it always was', () => {
  assert.deepEqual(P.QUALITY.map(q => q.id), ['performance', 'fast', 'balanced', 'high', 'epic']);
  assert.equal(P.QUALITY[P.BALANCED].id, 'balanced'); assert.equal(P.QUALITY[2].budget, 128e6);
  for (let i = 1; i < 5; i++) for (const k of ['wide', 'high', 'fps', 'dots', 'budget', 'overview']) assert.ok(P.QUALITY[i][k] >= P.QUALITY[i - 1][k], i + ' ' + k);
  const [low, , mid, , epic] = P.QUALITY;
  assert.deepEqual(P.size(1920, 1080, low), [1440, 810]); assert.deepEqual(P.size(1000, 600, low), [750, 450]); assert.deepEqual(P.size(1600, 900, mid), [1280, 720]);
  assert.deepEqual(P.size(1920, 1080, epic), [1920, 1080]); assert.deepEqual(P.size(1920, 1080, epic, 2), [2880, 1620]);
  assert.deepEqual(P.size(900, 600, epic, 1.5), [1350, 900]);
});
test('at 60 a second a 60 Hz screen shows every frame and a 120 Hz one every second frame', () => {
  for (const hz of [60, 120]) { let last = -1e9, n = 0; for (let i = 0; i < hz; i++) { const t = i * 1000 / hz; if (P.due(t, last, 60)) { n++; last = t; } } assert.equal(n, 60, hz + ' Hz'); }
});
test('the whole map has no fog before its far end', () => {
  const f = P.fog(8000, 0, true); assert.equal(f.detail, 8000); assert.ok(f.from >= 7200);
});
test('after a change of quality a longer distance is tried soon again', () => {
  const g = P.governor(3);
  for (let i = 0; i < 20000; i++) g.frame(g.step < 3 ? 70 : 16.7);
  g.again(); const was = g.step; feed(g, 16.7, 300); assert.equal(g.step, was - 1);
});
test('a very slow computer goes down too, and faster', () => {
  const g = P.governor(); feed(g, 600, 30); assert.equal(g.step, 2); feed(g, 600, 200); assert.equal(g.step, P.STEPS.length - 1);
});
test('a slowdown long after a step up does not make the way back longer', () => {
  const g = P.governor(1); feed(g, 16.7, 300); assert.equal(g.step, 0);
  for (let i = 0; i < 6; i++) { feed(g, 16.7, 3000); feed(g, 70, 30); assert.equal(g.step, 1); feed(g, 16.7, 300); assert.equal(g.step, 0); }
});
test('an even 40 ms, as 50 Hz screens show, still lets the distance come back', () => {
  const g = P.governor(2); feed(g, 40, 300); assert.equal(g.step, 1);
});
test('a slowdown that shows late, once the longer distance has loaded, is still tried less and less', () => {
  const g = P.governor(3); let tries = 0, since = 0;
  for (let i = 0; i < 54000; i++) { const was = g.step; since++; g.frame(g.step < 3 && since > 330 ? 70 : 16.7); if (g.step !== was) { if (g.step < was) tries++; since = 0; } }
  assert.ok(tries >= 1 && tries <= 20, tries + ' tries');
});
// What draw() measures on a screen of hz where a frame keeps the card busy for busy milliseconds.
const spent = (hz, fps, busy = 0) => {
  const r = 1000 / hz; let last = 0, first = 0, t = 0;
  for (;;) { t += t ? r : Math.max(r, 0); if (t > r && t < busy) continue; if (P.due(t, last, fps)) return P.spent(t - last, first, fps); first ||= t - last; }
};
test('waiting for the right refresh of the screen does not count as slow, and real slowness still does', () => {
  for (const hz of [30, 40, 45, 48, 50, 59.94, 60, 75, 90, 100, 120, 144, 165, 240]) for (const fps of [30, 60]) {
    const g = P.governor(2); feed(g, spent(hz, fps), 300); assert.equal(g.step, 1, `${hz} Hz at ${fps}: ${spent(hz, fps)} ms`);
  }
  for (const hz of [40, 48, 50, 60, 120]) { const g = P.governor(0); feed(g, spent(hz, 30, 75), 30); assert.ok(g.step > 0, hz + ' Hz'); }
});
test('after losing the graphics card only the high qualities do with less, and never with less than balanced', () => {
  const [performance, , balanced, high, epic] = P.QUALITY;
  for (const spare of [1, .5, .125]) for (const q of [performance, balanced]) assert.deepEqual(P.room(q, spare), { budget: q.budget, overview: q.overview });
  assert.deepEqual(P.room(epic, .5), { budget: 768e6, overview: 80e6 });
  assert.deepEqual(P.room(high, .125), { budget: balanced.budget, overview: balanced.overview });
});
test('going into full screen and out of it leaves the fog where it was', () => {
  const eye = [0, 200, 0], cam = { dist: 300 }, before = P.fog(512, P.behind(cam, eye));
  P.turned(cam, eye); cam.dist = 0; cam.fly = true;
  assert.deepEqual(P.fog(512, P.behind(cam, eye)), before);
  // Flying on does not bring the fog nearer to the land ahead than it was.
  assert.equal(P.behind(cam, [100, 200, 0]), 200);
  assert.equal(P.behind(cam, [5000, 70, 0]), 6, 'far away only the height counts');
  const there = [100, 200, 0], flown = P.behind(cam, there); P.turned(cam, there); cam.dist = 40; cam.fly = false;
  assert.equal(P.behind(cam, there), flown);
  cam.dist = 700; assert.equal(P.behind(cam, there), 700);
});
// A computer that needs busy ms for each frame, on a screen of hz: the frames it shows in some seconds, at the rate the beat says.
const show = (beat, q, hz, busy, seconds) => {
  const r = 1000 / hz, steps = []; let last = 0, ready = 0, first = 0, t = 0;
  for (let i = 1; i < seconds * hz; i++) {
    t = i * r;
    if (t < ready - 1e-6) continue;
    const fps = beat.fps(q);
    if (!P.due(t, last, fps)) { first ||= t - last; continue; }
    beat.frame(P.spent(t - last, first, fps), q); steps.push(t - last); last = t; first = 0; ready = t + busy;
  }
  return steps;
};
test('balanced draws 60 a second, and the lower ones 30', () => {
  assert.deepEqual(P.QUALITY.map(q => q.fps), [30, 30, 60, 60, 60]);
  const b = P.beat(), q = P.QUALITY[P.BALANCED];
  assert.equal(b.fps(q), 60);
  for (const s of show(b, q, 60, 10, 30)) assert.ok(s < 17);
});
test('a computer that cannot hold 60 gets an even 30', () => {
  const b = P.beat(), q = P.QUALITY[P.BALANCED], steps = show(b, q, 60, 20, 12).slice(150);
  assert.equal(b.fps(q), 30); assert.ok(steps.every(s => Math.abs(s - 33.3) < 1));
  // Now and then too late looks worse than always as late.
  const mixed = P.beat(); for (let i = 0; i < 90; i++) mixed.frame(i % 2 ? 16.7 : 33.4, q);
  assert.equal(mixed.fps(q), 30);
});
test('a screen that is slow itself is not taken for a slow computer', () => {
  for (const hz of [40, 45, 48, 50, 60, 75, 90, 100, 120, 144, 165, 180, 240]) {
    const b = P.beat(), q = P.QUALITY[P.BALANCED]; show(b, q, hz, 5, 20); assert.equal(b.fps(q), 60, hz + ' Hz');
  }
});
test('some late frames while land loads change nothing', () => {
  const b = P.beat(), q = P.QUALITY[P.BALANCED];
  for (let i = 0; i < 900; i++) b.frame(i % 6 ? 16.7 : 50, q);
  // Not even half a second of nothing but late ones, or a pause.
  for (let i = 0; i < 20; i++) b.frame(50, q);
  b.frame(5000, q); for (let i = 0; i < 100; i++) b.frame(16.7, q);
  assert.equal(b.fps(q), 60);
});
test('60 is tried again, less and less often when it fails, and soon after a change of quality', () => {
  const b = P.beat(), q = P.QUALITY[P.BALANCED]; let tries = 0, was = 60;
  for (let i = 0; i < 60000; i++) { b.frame(33.4, q); const now = b.fps(q); if (now > was) tries++; was = now; }
  assert.ok(tries >= 2 && tries <= 8, tries + ' tries');
  b.again(); assert.equal(b.fps(q), 60);
  // Once it fits it stays.
  for (let i = 0; i < 90; i++) b.frame(33.4, q);
  assert.equal(b.fps(q), 30);
  for (let i = 0; i < 1500; i++) b.frame(b.fps(q) === 60 ? 16.7 : 33.4, q);
  assert.equal(b.fps(q), 60);
});
test('high and epic are left as they were', () => {
  for (const q of P.QUALITY.slice(3)) { const b = P.beat(); for (let i = 0; i < 300; i++) b.frame(33.4, q); assert.equal(b.fps(q), 60); }
});
