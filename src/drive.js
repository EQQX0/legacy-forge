// Puts the files of an export in the person's own Google Drive, in folders anyone with the link can open,
// so the bot can take them from a link. Nothing is sent anywhere until the person presses the button and signs in.
(() => {
  const PSE = (globalThis.PSE ||= {});
  const CLIENT = '883259520920-gvurd1nshdp240eh6nb0vjr80oo0p2gb.apps.googleusercontent.com';
  // The site may only touch files it made itself, never the rest of the Drive.
  const SCOPE = 'https://www.googleapis.com/auth/drive.file';
  const API = 'https://www.googleapis.com';
  const wait = ms => new Promise(done => setTimeout(done, ms));

  let loading = null;
  function library() {
    if (globalThis.google?.accounts?.oauth2) return Promise.resolve();
    return loading ||= new Promise((done, fail) => {
      const tag = document.createElement('script');
      tag.src = 'https://accounts.google.com/gsi/client';
      tag.onload = done;
      tag.onerror = () => { loading = null; fail(new Error('Google could not be reached. Check your connection and try again.')); };
      document.head.append(tag);
    });
  }
  // Asks Google for permission in its own window. Gives { token, until }: it lasts about an hour and is never stored.
  async function signIn() {
    await library();
    return new Promise((done, fail) => {
      const client = google.accounts.oauth2.initTokenClient({
        client_id: CLIENT,
        scope: SCOPE,
        callback: r => (r.access_token ? done({ token: r.access_token, until: Date.now() + ((+r.expires_in || 3600) - 60) * 1000 }) : fail(new Error(r.error_description || 'Google did not allow it.'))),
        error_callback: e => fail(new Error(e?.type === 'popup_closed' ? 'The Google window was closed before you allowed it.' : e?.type === 'popup_failed_to_open' ? 'Your browser blocked the Google window. Allow pop-ups for this site and try again.' : 'Google did not allow it.')),
      });
      client.requestAccessToken();
    });
  }

  // One request to Google. Tries again when Google is busy.
  async function call(token, url, init = {}, fetcher = fetch) {
    for (let n = 0; ; n++) {
      let r;
      try { r = await fetcher(url, { ...init, headers: { ...init.headers, Authorization: `Bearer ${token}` } }); }
      catch { if (n < 3) { await wait(400 * 2 ** n); continue; } throw new Error('The upload lost its connection.'); }
      if (r.ok) return r.status === 204 ? null : r.json();
      if ((r.status === 429 || r.status >= 500) && n < 3) { await wait(400 * 2 ** n); continue; }
      if (r.status === 401) throw new Error('The Google sign-in ran out. Press the button again.');
      let why = '';
      try { why = (await r.json()).error?.message || ''; } catch { /* no details */ }
      throw Object.assign(new Error(why || `Google answered ${r.status}.`), { status: r.status });
    }
  }
  const json = (body, method = 'POST') => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

  // Each group becomes one folder: { name, files: [{ name, bytes }] }. Gives [{ name, count, link, id, share }]; share is what makes it open to anyone.
  async function send(token, groups, progress = () => {}, fetcher = fetch) {
    const total = groups.reduce((t, g) => t + g.files.length, 0), links = [], made = [];
    let done = 0;
    progress(0, total);
    try { for (const g of groups) {
      const dir = await call(token, `${API}/drive/v3/files?fields=id`, json({ name: g.name, mimeType: 'application/vnd.google-apps.folder' }), fetcher);
      made.push(dir.id);
      const queue = [...g.files];
      // A few at a time: a Large world is hundreds of small files.
      await Promise.all(Array.from({ length: Math.min(4, queue.length) }, async () => {
        for (let f; (f = queue.shift());) {
          const edge = 'legacyforge' + Math.random().toString(36).slice(2);
          const body = new Blob([`--${edge}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n`, JSON.stringify({ name: f.name, parents: [dir.id] }), `\r\n--${edge}\r\nContent-Type: application/octet-stream\r\n\r\n`, f.bytes, `\r\n--${edge}--`]);
          await call(token, `${API}/upload/drive/v3/files?uploadType=multipart&fields=id`, { method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${edge}` }, body }, fetcher);
          progress(++done, total);
        }
      }));
      const share = await call(token, `${API}/drive/v3/files/${dir.id}/permissions`, json({ role: 'reader', type: 'anyone' }), fetcher);
      links.push({ name: g.name, count: g.files.length, link: `https://drive.google.com/drive/folders/${dir.id}?usp=sharing`, id: dir.id, share: share.id });
    } } catch (e) {
      // Half an upload is of no use to anyone.
      for (const id of made) await remove(token, { id }, fetcher).catch(() => {});
      throw e;
    }
    return links;
  }
  // Closes the link of a folder and puts the folder in the trash of the Drive, where Google keeps it for 30 days.
  // Gives false when this Google account has no such folder.
  async function remove(token, { id, share }, fetcher = fetch) {
    const there = async job => { try { await job; return true; } catch (e) { if (e.status === 404) return false; throw e; } };
    if (share) await there(call(token, `${API}/drive/v3/files/${id}/permissions/${share}`, { method: 'DELETE' }, fetcher));
    return there(call(token, `${API}/drive/v3/files/${id}?fields=id`, json({ trashed: true }, 'PATCH'), fetcher));
  }
  // The folders the site made that are still in someone's Drive, kept in this browser: { id, share, name, count, link, until }.
  // until is when they go, or null for never. The sign-in is not kept.
  function list(store) {
    const KEY = 'driveFolders', plain = s => typeof s === 'string' && /^[\w-]+$/.test(s);
    const all = () => {
      try {
        return JSON.parse(store.getItem(KEY) || '[]').filter(f => plain(f?.id)).map(f => ({ id: f.id, share: plain(f.share) ? f.share : null, name: String(f.name), count: +f.count || 0,
          link: `https://drive.google.com/drive/folders/${f.id}?usp=sharing`, until: Number.isFinite(f.until) ? f.until : null }));
      } catch { return []; }
    };
    const set = folders => { try { store.setItem(KEY, JSON.stringify(folders)); } catch { /* not kept */ } };
    return { KEY, all, add: more => set([...all(), ...more]), drop: id => set(all().filter(f => f.id !== id)), time: until => set(all().map(f => ({ ...f, until }))), due: now => all().filter(f => f.until != null && f.until <= now) };
  }
  const clock = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  PSE.drive = { signIn, send, remove, list, clock, CLIENT, SCOPE };
})();
