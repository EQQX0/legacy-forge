// The load menu of the game starts from the save's picture, not from level.dat. A world that is on Easy in level.dat still loads on Peaceful when the picture says so.
const { test } = require('node:test'), assert = require('node:assert');
require('../src/thumb.js');
const T = PSE.thumb;
// An empty PNG with the settings in it.
const png = values => T.write(T.fresh(Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130])), values);
test('the world starts on what the picture says, unless it was changed here', () => {
  const calm = png({ Difficulty: 0, GameType: 2 });
  assert.equal(T.starts(calm, { Difficulty: 1 }, 'Difficulty'), 0);
  assert.equal(T.starts(calm, { Difficulty: 1, LFDifficulty: 3 }, 'Difficulty'), 3);
  assert.equal(T.starts(calm, { GameType: 1 }, 'GameType'), 2);
});
test('without a picture level.dat counts', () => {
  assert.equal(T.starts(null, { Difficulty: 1 }, 'Difficulty'), 1);
  assert.equal(T.starts(new Uint8Array(20), { Difficulty: 0 }, 'Difficulty'), 0);
});
