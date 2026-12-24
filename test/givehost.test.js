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
