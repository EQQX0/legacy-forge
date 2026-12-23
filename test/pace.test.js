const { test } = require('node:test');
const assert = require('node:assert');
require('../src/pace.js');
const P = PSE.pace;
// Frames as a screen of hz shows them, and how many of them are drawn a second.
const rate = hz => { let last = -1e9, n = 0; for (let i = 0; i < hz * 4; i++) { const t = i * 1000 / hz; if (P.due(t, last)) { n++; last = t; } } return n / 4; };
test('30 frames a second on every screen, with even steps', () => {
  for (const hz of [30, 60, 90, 120, 180]) assert.ok(Math.abs(rate(hz) - 30) <= .5, hz + ' Hz gives ' + rate(hz));
  for (const hz of [50, 75, 100, 144, 165, 240]) assert.ok(rate(hz) >= 25 && rate(hz) <= 35, hz + ' Hz gives ' + rate(hz));
});
test('the picture is 720p at most and keeps its shape', () => {
  assert.deepEqual(P.size(2560, 1440), [1280, 720]); assert.deepEqual(P.size(3840, 2160), [1280, 720]);
  assert.deepEqual(P.size(950, 634), [950, 634]); assert.deepEqual(P.size(3440, 1440), [1280, 536]); assert.deepEqual(P.size(1080, 1920), [405, 720]);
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
  feed(g, 900, 500); assert.equal(g.step, 0);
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
  const near = P.fog(256, 0, true); assert.equal(near.to, 256); assert.ok(near.from > 128 && near.from < 200);
  assert.deepEqual(P.fog(1300, 150, false), { from: 410, to: 1450, detail: 1450 });
  const out = P.fog(256, 900, false); assert.ok(out.to > 1900); assert.equal(out.detail, 1156);
});
