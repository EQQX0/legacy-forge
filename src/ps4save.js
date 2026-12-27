// A new PS4 save for a converted world, made from the parts of a real one that a world does not have:
// sce_sys (what the console knows a save by) and THUMB (what the game's load menu shows).
(() => {
  const PSE = (globalThis.PSE ||= {});
  const MB = 1048576, BLOCK = 32768, ROOM = 16, SPARE = 2, BATCH = 90;
  // The files of sce_sys the bot takes.
  const SYS = /(?:^|\/)sce_sys\/(param\.sfo|icon0\.png|keystone|sce_icon0png\d|sce_paramsfo\d)$/;

  // source: { files } of a decrypted save. Returns { title, name, halves: { 0: Map, 1: Map }, thumb }, or null when sce_sys is not in it.
  async function shell(source) {
    const halves = {}, S = PSE.sfo;
    let title = null, name = '', thumb = null;
    for (const f of source.files) {
      if (!/(^|\/)sce_sys\/param\.sfo$/.test(f.path)) continue;
      const root = f.path.slice(0, -'sce_sys/param.sfo'.length), sfo = await f.read(), n = /\.([01])$/.exec(S.get(sfo, 'SAVEDATA_DIRECTORY'))?.[1];
      if (!n) continue;
      const files = new Map();
      for (const g of source.files) { const m = g.path.startsWith(root) && SYS.exec(g.path); if (m) files.set(m[1], m[1] === 'param.sfo' ? sfo : await g.read()); }
      if (!files.has('keystone')) continue;
      halves[n] = files;
      if (n === '0') {
        title = S.get(sfo, 'TITLE_ID'); name = S.name(sfo);
        const t = source.files.find(g => g.path === root + 'THUMB' || g.path === root + 'files/THUMB');
        if (t) thumb = await t.read();
      }
    }
    return halves[0] && halves[1] ? { title, name, halves, thumb } : null;
  }

  const bytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  // The same, from nothing, for a game whose keystone is known.
  function blank(title) {
    const B = PSE.ps4blank, half = () => new Map([['param.sfo', PSE.sfo.blank(title)], ['icon0.png', bytes(B.icon)], ['keystone', bytes(B.keystone)]]);
    return { title, name: '', halves: { 0: half(), 1: half() }, thumb: picture() };
  }

  // The picture of a world that has none yet.
  const picture = () => PSE.thumb.fresh(bytes(PSE.ps4blank.thumb));
  const two = n => String(n).padStart(2, '0');
  // The game names a save by the moment it was made.
  const stamp = d => [d.getFullYear() % 100, d.getMonth() + 1, d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds()].map(two).join('');
  // How big a save has to be for its files, in the steps the game's own are made in.
  const room = files => Math.max(ROOM, Math.ceil((files.reduce((s, f) => s + Math.ceil(f.bytes.length / BLOCK) * BLOCK, 0) / MB + SPARE) / ROOM) * ROOM);
  // As much of the name as fits.
  function called(sfo, name, tail) {
    const text = [...(name.replace(/§./g, '').replace(/[\u0000-\u001f]/g, '').trim() || 'World')];
    while (new TextEncoder().encode(text.join('') + tail).length >= S().max(sfo, 'SUBTITLE')) text.pop();
    return text.join('').trim() + tail;
  }
  const S = () => PSE.sfo;

  // main, blocks: [{ name, bytes }] for each half. info: { name, seed, menu: { Difficulty, GameType, WorldSize } }.
  // Returns { id, saves: [{ name, mb }], files } with files ready to be zipped.
  function make(from, main, blocks, info, now = new Date()) {
    const id = `${from.title}-${stamp(now)}`, files = [], saves = [];
    const thumb = from.thumb && (PSE.thumb.write(from.thumb, info.menu, info.seed) || from.thumb);
    const parts = [[...main, ...(thumb ? [{ name: 'THUMB', bytes: thumb }] : [])], blocks];
    let batches = 1;
    for (const n of [0, 1]) {
      const name = `${id}.${n}`, mb = room(parts[n]), root = `${n + 1} - ${name}/`;
      saves.push({ name, mb });
      for (const [file, bytes] of from.halves[n]) {
        let b = bytes;
        if (file === 'param.sfo') {
          b = S().set(b, 'SUBTITLE', called(b, info.name, n ? ` - World Data ${n}` : ''));
          b = S().set(b, 'SAVEDATA_DIRECTORY', name);
          b = S().blocks(b, mb * MB / BLOCK);
        }
        files.push({ name: `${root}sce_sys/${file}`, bytes: b });
      }
      parts[n].forEach((f, i) => { const k = Math.floor(i / BATCH); if (n) batches = k + 1; files.push({ name: `${root}files${k ? ' ' + (k + 1) : ''}/${f.name}`, bytes: f.bytes }); });
    }
    files.unshift({ name: 'Steps.txt', bytes: new TextEncoder().encode(steps(saves, batches, blocks.length).join('\r\n')) });
    return { id, saves, files };
  }
  function steps(saves, batches, many) {
    const out = ['Put this world on your PS4', '', 'You need the HTOS bot: https://discord.com/invite/htos', ''];
    let i = 1;
    for (const [n, s] of saves.entries()) {
      out.push(`${i++}. Run /createsave with these options:`, `     savename: ${s.name}`, `     savesize_mb: ${s.mb}`, `     playstation_id: your PSN name`,
        `   When it asks for sce_sys files, send everything in "${n + 1} - ${s.name}\\sce_sys".`,
        n ? `   When it asks for the save's files, use Google Drive. There are ${many} of them and Discord takes 10 in one message.\r\n     a. Upload the "files" folder beside it to Google Drive.\r\n     b. Share that folder so anyone with the link can open it.\r\n     c. Send the bot the folder's link.`
          : `   When it asks for the save's files, send everything in the "files" folder beside it.`, '');
      if (n) for (let k = 2; k <= batches; k++) out.push(`${i++}. Run /encrypt with both options False and send it the save you just got. When it asks for files, send a Google Drive link to what is in "files ${k}". Use the save it gives back from here on.`, '');
    }
    out.push(`${i++}. Unzip what the bot gave you for both saves onto a USB stick (exFAT or FAT32), so they share one PS4 folder.`, '',
      `${i}. On the PS4: Settings > Application Saved Data Management > Saved Data on USB Storage Device > Copy to System Storage. Copy both.`, '');
    return PSE.lang ? out.map(PSE.lang.said) : out;
  }
  // The .1 half once more as a save with room for all its files, for when the one from the game is full. half: { name, title, sys } as the zip
  // said it, sfo: its param.sfo or nothing, files: every block file. Gives { name, mb, folders, files }, or null when too little is known to make one.
  function bigger(half, sfo, files, name) {
    if (!half) return null;
    const known = ['CUSA00265', 'CUSA00744'].includes(half.title), sys = new Map((half.sys || []).map(f => [f.name, f.bytes]));
    if (!sys.has('keystone')) { if (!known) return null; for (const [n, b] of blank(half.title).halves[1]) if (n !== 'param.sfo' && !sys.has(n)) sys.set(n, b); }
    // A file that came empty may have got blocks since. The world's own files come first in the list.
    files = [...new Map([...files].reverse().map(f => [f.name, f])).values()].reverse();
    const mb = room(files), root = `new .1 save/`, folders = [];
    let b = sfo || S().blank(half.title);
    if (!sfo) b = S().set(b, 'SUBTITLE', called(b, name || '', ' - World Data 1'));
    b = S().blocks(S().set(b, 'SAVEDATA_DIRECTORY', half.name), mb * MB / BLOCK);
    const out = [{ name: root + 'sce_sys/param.sfo', bytes: b }, ...[...sys].map(([n, bytes]) => ({ name: `${root}sce_sys/${n}`, bytes }))];
    files.forEach((f, i) => {
      const k = Math.floor(i / BATCH), folder = `files${k ? ' ' + (k + 1) : ''}`;
      if (!folders.includes(folder)) folders.push(folder);
      out.push({ name: `${root}${folder}/${f.name}`, bytes: f.bytes });
    });
    return { name: half.name, mb, folders, files: out };
  }
  PSE.ps4save = { stamp, picture, shell, blank, make, bigger };
})();
