const { test } = require('node:test');
const assert = require('node:assert');
try { require('../src/pixelart.js'); } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; }
const P = () => PSE.pixelart;
const near = (a, b) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < .01, `${a} vs ${b}`));
test('fit shows all of a wide picture inside the square, centred', () => {
  near(P().frame(400, 100, { fit: 'whole' }), [0, 48, 128, 32]);
});
test('fill covers the square and cuts off the sides', () => {
  near(P().frame(400, 100, { fit: 'fill' }), [-192, 0, 512, 128]);
});
test('zoom grows the picture around the middle', () => {
  near(P().frame(100, 100, { fit: 'whole', zoom: 2 }), [-64, -64, 256, 256]);
});
test('dragging moves the picture', () => {
  near(P().frame(100, 100, { fit: 'whole', dx: 10, dy: -5 }), [10, -5, 128, 128]);
});
const px = (...p) => Uint8ClampedArray.from(p.flat());
const red = [142, 33, 33, 255], black = [8, 10, 15, 255], white = [207, 213, 214, 255], none = [0, 0, 0, 0];
test('each pixel becomes the block closest to its colour', () => {
  const s = P().blocks(px(red, black, white), 3, 1, { standing: true });
  assert.deepEqual([...s.blocks], [251, 251, 251]);
  assert.deepEqual([...s.data], [14, 15, 0]);
});
test('a standing picture has its top row at the top', () => {
  const s = P().blocks(px(red, black), 1, 2, { standing: true });
  assert.deepEqual([s.w, s.h, s.l], [1, 2, 1]);
  assert.deepEqual([...s.data], [15, 14]);
});
test('a flat picture lies on the ground with its top row to the north', () => {
  const s = P().blocks(px(red, black), 1, 2, { standing: false });
  assert.deepEqual([s.w, s.h, s.l], [1, 1, 2]);
  assert.deepEqual([...s.data], [14, 15]);
});
test('see-through pixels place nothing', () => {
  const s = P().blocks(px(none, red), 2, 1, { standing: true });
  assert.deepEqual([...s.blocks], [0, 251]);
});
