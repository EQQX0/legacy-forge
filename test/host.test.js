const { test } = require('node:test');
const assert = require('node:assert');
for (const m of ['nbt', 'players']) require('../src/' + m + '.js');
const files = ['P_aa_1_iReachBeBo.dat', 'N_bb_2_a_ogm5.dat', 'P_cc_3_EQQX2.dat', 'N_cc_3_EQQX2.dat', 'N_dd_4_Zed.dat'];
test('with no host picked, the order stays as it was', () => {
  assert.deepEqual(PSE.players.hostFirst(files, null), files);
});
test('every file of the host comes first, and the others keep their order', () => {
  assert.deepEqual(PSE.players.hostFirst(files, 'EQQX2'), ['P_cc_3_EQQX2.dat', 'N_cc_3_EQQX2.dat', 'P_aa_1_iReachBeBo.dat', 'N_bb_2_a_ogm5.dat', 'N_dd_4_Zed.dat']);
});
test('a name with underscores is matched whole', () => {
  assert.equal(PSE.players.hostFirst(files, 'a_ogm5')[0], 'N_bb_2_a_ogm5.dat');
  assert.deepEqual(PSE.players.hostFirst(files, 'ogm5'), files);
});
const t0 = 63913260573089, week = 6e8;
test('the only player saved together with the world is the host', () => {
  assert.equal(PSE.players.guessHost([['level.dat', t0], ['P_cc_3_EQQX2.dat', t0 - 1900], ['N_cc_3_EQQX2.dat', t0 - week], ['P_aa_1_iReachBeBo.dat', t0 - 4 * week]]), 'EQQX2');
});
test('no guess when several joined players were saved with the world and no local one', () => {
  assert.equal(PSE.players.guessHost([['level.dat', t0], ['N_cc_3_EQQX2.dat', t0 - 1900], ['N_bb_2_a_ogm5.dat', t0 - 2500]]), null);
});
test('when nobody was saved with the world, the last one who hosted it is the host', () => {
  assert.equal(PSE.players.guessHost([['level.dat', t0], ['P_aa_1_iReachBeBo.dat', t0 - 4 * week], ['P_cc_3_EQQX2.dat', t0 - week]]), 'EQQX2');
  assert.equal(PSE.players.guessHost([['level.dat', t0], ['N_cc_3_EQQX2.dat', t0 - week]]), null);
  assert.equal(PSE.players.guessHost([['P_cc_3_EQQX2.dat', t0]]), null);
});
test('when the host has two files, the one saved last comes first', () => {
  const time = f => (f === 'N_cc_3_EQQX2.dat' ? 100 : 900);
  assert.deepEqual(PSE.players.hostFirst(['N_cc_3_EQQX2.dat', 'N_dd_4_Zed.dat', 'P_cc_3_EQQX2.dat'], 'EQQX2', time), ['P_cc_3_EQQX2.dat', 'N_cc_3_EQQX2.dat', 'N_dd_4_Zed.dat']);
});
test('latest keeps the file saved last for each name, in list order, and sets the others aside', () => {
  const at = { 'P_aa_1_Bo.dat': 5, 'N_bb_2_Zed.dat': 7, 'N_cc_3_Bo.dat': 9, 'P_dd_4_Bo.dat': 2 };
  assert.deepEqual([...PSE.players.latest(Object.keys(at), f => at[f])], ['N_bb_2_Zed.dat', 'N_cc_3_Bo.dat']);
});
test('names that only look alike are different players', () => {
  assert.equal(PSE.players.latest(['N_a_1_TRZ_hazim.dat', 'N_a_2_TRZ_hazim-.dat'], () => 1).size, 2);
});

// P_ files belong to the console that saves the world, N_ files to people who joined it.
const guess = at => PSE.players.guessHost([['level.dat', 1000000], ...Object.entries(at)]);
test('the host is still found when other players are in the world at save time', () => {
  assert.equal(guess({ 'N_bb_2_Zed.dat': 999000, 'P_aa_1_Eq.dat': 999500, 'N_cc_3_Bo.dat': 998000 }), 'Eq');
});
test('of two local players saved together, the last one written is the host', () => {
  assert.equal(guess({ 'P_aa_1_Eq.dat': 999500, 'P_aa_2_Bo.dat': 999400 }), 'Eq');
});
test('a host file from an earlier session does not count', () => {
  assert.equal(guess({ 'P_aa_1_Old.dat': 1000, 'N_bb_2_Zed.dat': 999000 }), 'Zed');
});

test('the older copies are every file but the newest of each name', () => {
  const at = { 'P_aa_1_Bo.dat': 5, 'N_bb_2_Zed.dat': 7, 'N_cc_3_Bo.dat': 9, 'P_dd_4_Bo.dat': 2 };
  assert.deepEqual(PSE.players.older(Object.keys(at), f => at[f]), ['P_aa_1_Bo.dat', 'P_dd_4_Bo.dat']);
});
