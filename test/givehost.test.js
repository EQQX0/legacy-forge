// A map that went to another PS4 account: the game gives the new host the old host's file, with the old name still in it.
// Two players with one name freeze the game, so an export puts the new host's own name in.
const test = require('node:test'), assert = require('node:assert');
const h = require('./helpers');
const P = PSE.players, N = PSE.nbt, OLD = 'P_f46412fa5639_398135474_EQQX2.dat', NEW = 'P_00d9d1d92cc5_510805999_Friend.dat';
const uuid = b => N.read(b).tag.v.UUID.v;
const save = async (name, file = NEW) => {
  const S = await PSE.save.open(h.raw), a = S.archive;
  // The friend hosted once: their file is new and holds what the old host had, name and all.
  a.add(file, P.patch(a.get(OLD), v => { v.UUID = N.Str(name); }), 'level.dat');
  return { S, a, out: await PSE.archive.open(await S.export()) };
};
test('the new host gets their own name, keeps all else, and no other file changes', async () => {
  const { a, out } = await save('EQQX2');
  assert.equal(uuid(out.get(NEW)), 'Friend');
  assert.ok(h.same(P.patch(out.get(NEW), v => { v.UUID = N.Str('EQQX2'); }), a.get(NEW)), 'only the name');
  for (const n of a.names()) if (n !== NEW) assert.ok(h.same(out.get(n), a.get(n)), n);
  assert.equal(uuid(a.get(NEW)), 'EQQX2', 'the open save itself is not changed, so undo still fits');
});
test('a host who only changed their PSN name is left alone, and so is one with their own name', async () => {
  const same = 'P_f46412fa5639_398135474_NewName.dat';
  assert.equal(uuid((await save('EQQX2', same)).out.get(same)), 'EQQX2');
  const { a, out } = await save('Friend');
  assert.ok(h.same(out.get(NEW), a.get(NEW)));
});
test('a renamed host is left alone, also when their old name was used on a second console', async () => {
  // iReachBeBo has two files in this save: 709e2987b3a4_414582796 and f46412fa5639_398135473.
  const S = await PSE.save.open(h.raw), a = S.archive, file = 'P_f46412fa5639_398135473_NewName.dat';
  a.add(file, P.patch(a.get(OLD), v => { v.UUID = N.Str('iReachBeBo'); }), 'level.dat');
  assert.deepEqual(P.handed(a), []);
});
test('the new host also gets their name when the old host was cleared first', async () => {
  const S = await PSE.save.open(h.raw), a = S.archive;
  a.add(NEW, P.patch(a.get(OLD), v => { v.UUID = N.Str('EQQX2'); }), 'level.dat');
  S.edit('Cleared a player', x => { for (const n of a.names().filter(n => n.endsWith('_EQQX2.dat'))) x.remove(n); });
  assert.deepEqual(S.repairs(), [[NEW, 'Friend']]);
  assert.equal(uuid((await PSE.archive.open(await S.export())).get(NEW)), 'Friend');
});
test('the new host also gets their name when the old host holds the same old name inside', async () => {
  const S = await PSE.save.open(h.raw), a = S.archive;
  const was = P.patch(a.get(OLD), v => { v.UUID = N.Str('Before'); }), world = a.time('level.dat');
  a.remove(OLD); a.add(OLD, was, a.names().find(n => /^N_/.test(n) && a.time(n) < world - 1e6));
  a.add(NEW, a.get(OLD), 'level.dat');
  assert.deepEqual(P.handed(a).filter(([f]) => f === NEW), [[NEW, 'Friend']]);
  assert.equal(P.handed(a).length, 1, 'the old host keeps theirs');
});
