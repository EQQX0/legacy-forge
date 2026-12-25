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
  const near = P.fog(256, 0, true); assert.equal(near.to, 256); assert.ok(near.from > 128 && near.from < 200);
  assert.deepEqual(P.fog(1300, 150, false), { from: 410, to: 1450, detail: 1450 });
  const out = P.fog(256, 900, false); assert.ok(out.to > 1900); assert.equal(out.detail, 1156);
});
test('five qualities, from performance to epic, with balanced as it always was', () => {
  assert.deepEqual(P.QUALITY.map(q => q.id), ['performance', 'fast', 'balanced', 'high', 'epic']);
  assert.equal(P.QUALITY[P.BALANCED].id, 'balanced'); assert.equal(P.QUALITY[2].budget, 128e6);
  for (let i = 1; i < 5; i++) for (const k of ['wide', 'high', 'fps', 'dots', 'budget', 'overview']) assert.ok(P.QUALITY[i][k] >= P.QUALITY[i - 1][k], i + ' ' + k);
  const [low, , mid, , epic] = P.QUALITY;
  assert.deepEqual(P.size(1920, 1080, low), [640, 360]); assert.deepEqual(P.size(1920, 1080, mid, 2), [1280, 720]);
  assert.deepEqual(P.size(1920, 1080, epic), [1920, 1080]); assert.deepEqual(P.size(1920, 1080, epic, 2), [2560, 1440]);
  assert.deepEqual(P.size(900, 600, epic, 1.5), [1350, 900]);
});
test('at 60 a second a 60 Hz screen shows every frame and a 120 Hz one every second frame', () => {
  for (const hz of [60, 120]) { let last = -1e9, n = 0; for (let i = 0; i < hz; i++) { const t = i * 1000 / hz; if (P.due(t, last, 60)) { n++; last = t; } } assert.equal(n, 60, hz + ' Hz'); }
});
test('the whole map has no fog before its far end', () => {
  const f = P.fog(8000, 0, true, true); assert.equal(f.detail, 8000); assert.ok(f.from >= 7200);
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
