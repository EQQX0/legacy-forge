(() => {
  const PSE = globalThis.PSE, UI = PSE.ui, { h } = UI, S = UI.state;
  const view = document.getElementById('view'), nav = document.getElementById('nav');
  const actions = document.getElementById('actions'), undo = document.getElementById('undo'), redo = document.getElementById('redo'), exp = document.getElementById('exportLink');
  const remember = {
    get() { try { return localStorage.getItem('backupOnOpen') === '1'; } catch { return false; } },
    set(on) { try { localStorage.setItem('backupOnOpen', on ? '1' : '0'); } catch {} },
  };
  let backupOnOpen = remember.get();
  // Another world in the place of the one on the map.
  UI.showBlocks = top => {
    if (top === S.blocks) return;
    UI.drop3d();
    S.blocks = top; together();
    Object.assign(S.map, { dim: 0, sel: null, view: null, box: null });
  };
  // Blocks and the rest of the save each have their own redo. After a new edit of either there is nothing left to redo.
  const together = () => { S.session?.onEdit(() => S.blocks?.world.noRedo()); S.blocks?.world.onEdit(() => S.session?.noRedo()); };
  async function openZip(zip, saved, bases) {
    const found = await PSE.zip.openSave(zip, { trusted: !!saved });
    const session = saved ? await PSE.save.resume(found.main.bytes, saved.session) : await PSE.save.open(found.main.bytes);
    const top = await PSE.layers.open(found.blocks, saved?.blocks, bases, !!saved);
    UI.drop3d();
    if (S.practice) fresh();
    S.practice = false;
    S.session = session; S.blocks = top; together();
    S.sfo = found.sfo; S.half = found.half; S.thumb = found.thumb; S.worldName = saved?.worldName ?? null; S.picture = saved?.picture ?? null;
    if (saved?.loot?.length) UI.loot().put(saved.loot);
    S.file = null; Object.assign(S.map, { dim: 0, sel: null, view: null, box: null });
    UI.render();
    return top;
  }
  const leave = () => UI.confirm(UI.t('app.open_another_world'), lost ? UI.t('app.your_changes_to_this_one_could') : UI.t('app.the_world_that_is_open_now'), UI.t('app.open_it'));
  async function load(list) {
    const files = [...list];
    if (!files.length) return;
    const failed = text => UI.screen('error', UI.t('app.could_not_open_that_file'), { text, actions: [[UI.t('gui.ok')]] });
    if (files.length > 1 || !/\.zip$/i.test(files[0].name)) return failed(UI.t('app.this_site_opens_one_zip_the'));
    // The world this tab had can still be on its way back, and it may have come back while the file was being picked.
    await back;
    if (S.session && !S.practice && !await leave()) return;
    try {
      UI.screen('loading', UI.t('app.loading_world'));
      await UI.screen.painted();
      const zip = new Uint8Array(await files[0].arrayBuffer());
      await keepNow();
      const world = await openZip(zip);
      kept = null; lost = false;
      UI.keep.open(zip, title() ?? files[0].name.replace(/\.zip$/i, '')).catch(noKeep);
      owner = { session: S.session, id: UI.keep.id() };
      if (backupOnOpen) UI.download(zip, files[0].name);
      UI.screen.close('loading');
      UI.toast((world ? UI.t('app.save_opened_with_your_real_map') : UI.t('app.save_opened_no_map_that_zip')) + (backupOnOpen ? ' ' + UI.t('app.backup_downloaded') : ''), 'ok');
    } catch (e) { failed(UI.said(e)); }
  }
  // The name the world has on the PS4, when the save says it.
  const title = () => { try { return S.worldName ?? PSE.sfo.name(S.sfo.find(f => f.slot === '0').bytes); } catch { return undefined; } };
  let kept = null, lost = false, keeping = null, session = null, stamp = 0, back = null, tried = 0;
  // The number the open session is kept under. While one world makes way for another the two do not belong together, and nothing is written.
  let owner = null;
  function noKeep() {
    if (!lost) UI.toast(UI.t('app.your_browser_will_not_keep_your'), 'bad');
    lost = true; tried = performance.now();
  }
  // A number for each picture that was chosen for the save.
  const pictures = new WeakMap();
  let drawn = 0;
  const pictureNo = () => (S.picture ? pictures.get(S.picture) || (pictures.set(S.picture, ++drawn), drawn) : 0);
  // Tells one state of the work from another.
  function state() {
    if (S.session !== session) { session = S.session; stamp++; }
    const c = S.session.changes();
    return [stamp, c.length, c.at(-1)?.label, S.session.edits(), S.blocks?.world.stamp(), S.worldName, pictureNo(), JSON.stringify(UI.loot().get(), (k, v) => typeof v === 'bigint' ? String(v) : v)].join('|');
  }
  async function write() {
    if (owner?.session !== S.session) return;
    const now = state();
    if (now === kept) return;
    try {
      // All of it is taken at once: another world may be opened while the save is being packed.
      const { id } = owner, bases = PSE.layers.bases(S.blocks), rest = { blocks: PSE.layers.dump(S.blocks), worldName: S.worldName, picture: S.picture, loot: UI.loot().get() };
      await UI.keep.work(id, { session: await S.session.dump(), ...rest }, bases, title());
      if (id !== owner?.id) return;
      kept = now;
      if (lost) { lost = false; UI.toast(UI.t('app.your_work_is_kept_again'), 'ok'); }
    } catch { noKeep(); }
  }
  // After it went wrong it is tried again now and then: there may be room by then.
  const keepWork = (now = false) => (!S.session || lost && now !== true && performance.now() - tried < 15000 ? null : (keeping ||= write().finally(() => { keeping = null; })));
  // Done once everything up to now is on disk. False when this browser will not keep it, which was said then.
  async function keepNow() { await keeping; await keepWork(true); return !lost; }
  UI.keepNow = keepNow;
  setInterval(keepWork, 700);
  // A tab of an older version clears all kept worlds when it opens a zip. This one is then written again.
  setInterval(async () => { const at = owner; if (S.session && kept && !lost && !await UI.keep.there(at.id).catch(() => true) && at === owner) kept = null; }, 3000);
  addEventListener('pagehide', keepWork);
  document.addEventListener('visibilitychange', () => { if (document.hidden) keepWork(); });
  // Whether what an older version kept is all there and of this world.
  const fits = async (zip, work) => !PSE.layers.half(work) && await PSE.save.belongs((await PSE.zip.openSave(zip, { trusted: true })).main.bytes, work.session);
  // Opens what find() brings out of the browser's storage.
  async function bring(find) {
    let found;
    // Nothing is thrown away when this fails: too little memory just now, say, is no reason to lose the work.
    const failed = again => {
      UI.render();
      UI.screen('error', UI.t('app.your_world_could_not_be_opened'), {
        text: UI.t('app.it_is_still_kept_in_this'),
        actions: [[UI.t('app.try_again'), () => { back = bring(again); }], [UI.t('app.not_now')]],
      });
    };
    // The storage itself failing, with no world known here, is only a browser that keeps nothing.
    try { found = await find(); } catch (e) { if (UI.keep.id() || !(e instanceof DOMException)) failed(find); return; }
    if (!found) return;
    let { id, zip, work, bases, left } = found;
    if (zip) try {
      UI.screen('loading', UI.t('app.loading_world'));
      await UI.screen.painted();
      // An earlier version could still put work under another world's number.
      if (work && !await fits(zip, work)) { work = undefined; left = true; }
      await openZip(zip, work, bases);
      if (id !== UI.keep.id()) UI.keep.use(found).catch(() => {});
      owner = { session: S.session, id };
      // All of it is on disk already, unless some was left out.
      kept = work ? state() : null; lost = false;
      UI.screen.close('loading');
    } catch { UI.screen.close('loading'); return failed(async () => found); }
    if (left) UI.screen('error', zip ? UI.t('app.your_world_is_back_without_your') : UI.t('app.some_changes_are_gone'), { text: UI.t('app.an_older_version_of_this_site'), actions: [[UI.t('gui.ok')]] });
    else UI.toast(UI.t('app.your_world_is_back_where_you'), 'ok');
  }
  // The other worlds this browser still has, on the Start page.
  function keptWorlds() {
    const box = h('section', { className: 'kept', hidden: true, 'aria-label': UI.t('app.kept_worlds') });
    const fill = async () => {
      await back;
      const list = await UI.keep.list(S.session ? UI.keep.id() : null).catch(() => []);
      box.hidden = !list.length;
      box.replaceChildren(h('h2', {}, UI.t('app.kept_worlds')), h('ul', {}, list.map(({ id, name = UI.t('nav.world'), at }) => {
        const when = new Date(at).toLocaleString(PSE.lang.now.code === 'en_us' ? [] : PSE.lang.locale, { dateStyle: 'medium', timeStyle: 'short' });
        return h('li', {}, h('b', {}, name), h('time', { dateTime: new Date(at).toISOString() }, when),
          h('button', { type: 'button', 'aria-label': UI.t('app.open', name, when), onclick: async () => {
            await keepNow();
            if (S.session && lost && !await leave()) return;
            back = bring(async () => { const w = await UI.keep.take(id); if (!w) { UI.toast(UI.t('app.that_world_is_open_in_another'), 'bad'); fill(); } return w; });
          } }, UI.t('app.open_2')),
          h('button', { type: 'button', className: 'danger', 'aria-label': UI.t('app.delete', name, when), onclick: async () => {
            if (!await UI.confirm(UI.t('gui.delete', name), UI.t('app.its_changes_are_deleted_from_this'), UI.t('gui.delete_2'))) return;
            if (await UI.keep.remove(id).catch(() => false)) UI.toast(UI.t('gui.deleted', name), 'ok'); else UI.toast(UI.t('app.that_world_is_open_in_another'), 'bad');
            fill();
          } }, UI.t('gui.delete_2')));
      })));
    };
    fill();
    return box;
  }
  // The tour has a world of its own. It is never kept, and nothing in it is worth a question.
  // What the tour left open on the map is not how a real world starts.
  function fresh() { Object.assign(S.map, { tool: undefined, see3d: false, look3: null }); }
  UI.practice = {
    async open() {
      await back;
      if (S.session) return;
      try {
        UI.screen('loading', UI.t('app.making_a_practice_world'));
        await UI.screen.painted();
        await openZip(await PSE.practice.zip());
        S.practice = true; kept = owner = null; lost = false;
        UI.screen.close('loading');
        UI.tour.start();
      } catch (e) { UI.screen('error', UI.t('app.the_tutorial_could_not_start'), { text: UI.said(e), actions: [[UI.t('gui.ok')]] }); }
    },
    close(done) {
      UI.tour.stop();
      if (!S.practice) return;
      S.practice = false;
      UI.drop3d();
      S.session = null; S.blocks = null; S.sfo = []; S.half = S.thumb = null; S.worldName = S.picture = null; kept = owner = null;
      fresh();
      history.replaceState(null, '', location.pathname);
      UI.render(); window.scrollTo(0, 0);
      if (done) view.querySelector('.go .primary')?.focus();
    },
  };
  document.getElementById('close').onclick = async () => {
    if (S.practice) return UI.practice.close();
    const unsaved = S.session.changes().length || S.blocks?.world.edits() || S.worldName != null || S.picture;
    if (unsaved && !await UI.confirm(UI.t('app.close_this_world'), UI.t('app.your_changes_are_deleted_from_this'), UI.t('app.close_it'))) return;
    lost = true;
    UI.drop3d();
    S.session = null; S.blocks = null; S.sfo = []; S.half = S.thumb = null; S.worldName = S.picture = null; kept = owner = null;
    await UI.keep.close().catch(() => {});
    lost = false;
    history.replaceState(null, '', location.pathname);
    UI.render();
    UI.toast(UI.t('app.world_closed'), 'ok');
  };
  function getFileGuide() {
    const code = t => h('code', {}, t);
    const part = (title, start, steps) => [h('h3', {}, title), h('ol', { start }, steps.map(s => h('li', {}, s)))];
    return h('details', { className: 'guide getfile' },
      h('summary', {}, UI.t('app.how_to_get_your_world_file')),
      h('p', {}, UI.t('app.you_need_your_ps4_a_usb')),
      part(UI.t('app.1_get_the_encrypted_file_off'), 1, [
        UI.t('app.plug_the_usb_stick_into_the'),
        UI.t('app.open_settings_application_saved_data_management'),
        UI.t('app.choose_copy_to_usb_storage_device'),
        UI.t('app.tick_your_world_and_press_copy'),
      ]),
      part(UI.t('app.2_find_it_on_your_pc'), 5, [
        UI.t('app.plug_the_usb_stick_into_your'),
        UI.parts('app.guide_open_folders', code('PS4'), code('SAVEDATA'), code('CUSA')),
        UI.parts('app.guide_world_files', code('.0'), code('.0.bin'), code('.1'), code('.1.bin')),
        UI.t('app.copy_them_to_a_folder_called'),
      ]),
      part(UI.t('app.3_decrypt_it'), 9, [
        UI.parts('gui.guide_start_thread', h('a', { href: 'https://discord.com/invite/htos', target: '_blank', rel: 'noopener noreferrer' }, 'HTOS Discord')),
        UI.parts('app.guide_run_decrypt', code('/decrypt'), code('.0'), code('.0.bin')),
        UI.parts('app.guide_send_blocks', code('.1'), code('.1.bin')),
        UI.parts('app.guide_download_zip', code('Decrypted-Saves')),
        UI.t('app.press_open_my_save_above_and'),
      ]));
  }
  // What the site can do, one block per page with a picture of it, shown as the reader scrolls down.
  const INSIDE = () => [
    ['players', UI.t('nav.players'), 'mob/player', [UI.t('app.fill_inventories_and_ender_chests'), UI.t('app.enchant_rename_and_boost_items'), UI.t('app.set_hearts_xp_and_effects'), UI.t('app.turn_on_fly_creative_and_more'), UI.t('app.teleport_anyone')]],
    ['map', UI.t('nav.map'), 'compass', [UI.t('app.move_players_and_mobs'), UI.t('app.add_mobs_and_set_villager_trades'), UI.t('app.edit_and_fill_blocks'), UI.t('app.place_teleport_blocks_and_holograms'), UI.t('app.import_and_export_builds'), UI.t('app.turn_an_image_into_pixel_art'), UI.t('app.look_around_in_3d')]],
    ['generators', UI.t('app.item_generators'), 'diamond', [UI.t('app.pick_what_drops'), UI.t('app.set_how_often_and_how_close'), UI.t('app.give_it_to_a_player_as')]],
    ['loot', UI.t('nav.loot'), 'golden_apple', [UI.t('app.items_for_players_when_they_first'), UI.t('app.items_for_players_who_already_joined')]],
    ['maps', UI.t('nav.maps'), 'filled_map', [UI.t('app.put_your_picture_on_a_map'), UI.t('app.hand_it_to_players')]],
    ['world', UI.t('app.world_settings'), 'clock', [UI.t('app.make_the_map_bigger'), UI.t('app.game_mode_and_difficulty'), UI.t('gui.weather_and_time'), UI.t('gui.spawn_point')]],
    ['convert', UI.t('app.world_converter'), 'ender_pearl', [UI.t('app.worlds_of_every_version'), UI.t('app.works_without_a_ps4_save')]],
  ];
  const SIZES = { players: [640, 500], map: [640, 456], generators: [575, 575], loot: [640, 510], maps: [640, 338], world: [624, 322], convert: [640, 196] };
  let watchers = [];
  function inside(open) {
    watchers.forEach(w => w.disconnect()); watchers = [];
    const still = matchMedia('(prefers-reduced-motion:reduce)').matches, seeing = 'IntersectionObserver' in window;
    const two = n => String(n).padStart(2, '0');
    const blocks = INSIDE().map(([shot, title, icon, can], i) => h('article', { className: 'feature', id: 'inside-' + shot },
      h('span', { className: 'num', 'aria-hidden': 'true' }, `${two(i + 1)} / ${two(INSIDE().length)}`),
      h('h3', {}, tabIcon(icon), title),
      h('ul', {}, can.map(t => h('li', {}, t))),
      h('img', { src: `ui/shots/${shot}.webp`, alt: UI.t('app.the_page', title), loading: 'lazy', width: SIZES[shot][0], height: SIZES[shot][1] }),
      shot === 'convert' ? h('a', { className: 'btn', href: '#convert' }, UI.t('gui.convert_a_world')) : null));
    // A bar that stays under the header and jumps to a block. The links are buttons: the address holds the page.
    const jumps = INSIDE().map(([shot, title], i) => h('button', { type: 'button', onclick: () => {
      blocks[i].classList.remove('wait');
      blocks[i].scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'start' });
    } }, title));
    const bar = h('nav', { className: 'jump', 'aria-label': UI.t('app.whats_inside') }, jumps);
    // Without the observer every block is simply there, and with motion turned off none of them slides in.
    if (seeing && !still) {
      const reveal = new IntersectionObserver(seen => seen.forEach(e => { if (e.isIntersecting) { e.target.classList.remove('wait'); reveal.unobserve(e.target); } }), { rootMargin: '0px 0px -12% 0px' });
      blocks.forEach(b => { b.classList.add('wait'); reveal.observe(b); });
      watchers.push(reveal);
    }
    if (seeing) {
      // The block crossing the middle of the window is the one the bar marks.
      const where = new IntersectionObserver(seen => seen.forEach(e => {
        const i = blocks.indexOf(e.target);
        if (e.isIntersecting) jumps.forEach((b, n) => b.toggleAttribute('aria-current', n === i));
      }), { rootMargin: '-45% 0px -54% 0px' });
      blocks.forEach(b => where.observe(b));
      watchers.push(where);
    }
    requestAnimationFrame(() => {
      const top = document.querySelector('.top')?.offsetHeight || 0;
      bar.style.top = top + 'px';
      blocks.forEach(b => { b.style.scrollMarginTop = top + bar.offsetHeight + 20 + 'px'; });
    });
    return h('section', { className: 'inside-site', 'aria-label': UI.t('gui.what_is_inside') }, h('h2', {}, UI.t('app.whats_inside')), bar, blocks,
      h('button', { type: 'button', className: 'primary', onclick: open }, UI.t('app.open_my_save')));
  }
  function openPage() {
    const input = h('input', { type: 'file', accept: '.zip,application/zip', hidden: true, onchange: () => { load(input.files); } });
    const title = h('span', {}, 'Legacy Forge');
    UI.pixel(title, matchMedia('(max-width:600px)').matches ? 5 : 10, '#ffffff');
    const shown = 'diamond_sword diamond_pickaxe golden_apple diamond_helmet bow filled_map chest tnt emerald'.split(' ');
    const box = h('div', { className: 'hero' },
      h('h1', {}, title),
      h('p', {}, UI.t('app.edit_your_ps4_minecraft_world_items')),
      h('div', { className: 'hotbar', 'aria-hidden': 'true' }, shown.map(id => h('span', {}, UI.icon(id)))),
      h('div', { className: 'go' },
        h('button', { type: 'button', className: 'primary', onclick: () => input.click() }, UI.t('app.open_my_save')),
        h('button', { type: 'button', onclick: () => UI.practice.open() }, UI.t('gui.tutorial')),
        h('a', { className: 'btn', href: '#convert' }, UI.t('gui.convert_a_world')),
        h('a', { className: 'btn', href: '#java' }, UI.t('gui.export_from_java'))),
      h('label', { className: 'check' },
        h('input', { type: 'checkbox', role: 'switch', checked: backupOnOpen, onchange: e => remember.set(backupOnOpen = e.target.checked) }),
        UI.t('app.download_a_backup_when_i_open')),
      h('p', {}, UI.t('app.or_drop_your_decrypted_saves_zip')),
      h('ol', { className: 'how' }, [UI.t('app.decrypt_with_the_htos_bot'), UI.t('app.edit_it_here'), UI.t('app.export_to_your_ps4')].map(t => h('li', {}, t))),
      keptWorlds(),
      UI.drive.box(),
      getFileGuide(),
      input);
    // Google asks for these two pages wherever a site signs in to Drive.
    const legal = h('div', { className: 'row legal' }, [['privacy.html', UI.t('app.privacy_policy')], ['terms.html', UI.t('app.terms_of_use')]].map(([href, text]) => h('a', { className: 'btn', href, target: '_blank', rel: 'noopener' }, text)));
    box.ondragover = e => { e.preventDefault(); box.classList.add('over'); };
    box.ondragleave = () => box.classList.remove('over');
    box.ondrop = e => { e.preventDefault(); box.classList.remove('over'); load(e.dataTransfer.files); };
    // The pictures sit beside the drop area, so dragging a file outlines the top of the page and not all of it.
    return h('div', { className: 'start-page' }, box, inside(() => input.click()), legal);
  }
  const tabs = { start: 'grass', players: 'mob/player', map: 'compass', generators: 'diamond', loot: 'golden_apple', loadouts: 'chest', maps: 'filled_map', world: 'clock', convert: 'ender_pearl' };
  // Game textures have different amounts of empty space around the art, so crop to the art and scale it to one size.
  const fitted = {};
  function tabIcon(id) {
    const img = UI.icon(id);
    if (fitted[id]) { img.src = fitted[id]; return img; }
    img.addEventListener('load', () => {
      const w = img.naturalWidth, t = document.createElement('canvas');
      t.width = w; t.height = img.naturalHeight;
      const g = t.getContext('2d', { willReadFrequently: true });
      g.drawImage(img, 0, 0);
      const p = g.getImageData(0, 0, t.width, t.height).data;
      let x0 = w, y0 = t.height, x1 = 0, y1 = 0, solid = 0;
      for (let y = 0; y < t.height; y++) for (let x = 0; x < w; x++) if (p[(y * w + x) * 4 + 3] > 8) {
        x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); solid++;
      }
      const aw = x1 - x0 + 1, ah = y1 - y0 + 1;
      if (aw < 1 || ah < 1) return;
      // A full square looks bigger than a shaped icon of the same width, so heads get a little less.
      const k = (solid > aw * ah * .95 ? 82 : 96) / Math.max(aw, ah);
      const out = document.createElement('canvas'); out.width = out.height = 96;
      const o = out.getContext('2d'); o.imageSmoothingEnabled = false;
      o.drawImage(t, x0, y0, aw, ah, Math.round((96 - aw * k) / 2), Math.round((96 - ah * k) / 2), Math.round(aw * k), Math.round(ah * k));
      img.src = fitted[id] = out.toDataURL();
    }, { once: true });
    return img;
  }
  document.documentElement.style.setProperty('--dirt', `url(data:image/png;base64,${PSE.textures.ui.dirt})`);
  const brand = document.querySelector('.brand'), brandText = h('span', {}, 'Legacy Forge');
  brand.append(UI.icon('grass'), brandText);
  UI.pixel(brandText, 2, '#ffffff');
  const ALONE = new Set(['convert', 'java']);
  // The button that was used last. When the page is made again it is another one, which gets the keyboard back, also once the window it opened is closed.
  let used = null;
  view.addEventListener('focusin', e => { used = e.target; });
  const place = () => {
    if (!used?.isConnected || !used.matches('button,a')) return null;
    const all = () => [...view.querySelectorAll('button,a')], name = b => b.getAttribute('aria-label') || b.textContent, was = all(), i = was.indexOf(used), text = name(used), same = was.filter(b => name(b) === text).indexOf(used);
    return () => {
      const now = all(), b = now.filter(x => name(x) === text)[same] || (now.length === was.length ? now[i] : null), d = document.querySelector('dialog[open]');
      if (!b) return;
      const go = () => { if (b.isConnected && (!document.activeElement || document.activeElement === document.body)) b.focus({ preventScroll: true }); };
      used = b;
      if (d) d.addEventListener('close', () => setTimeout(go), { once: true }); else go();
    };
  };
  UI.render = () => {
    const open = !!S.session, key = Object.hasOwn(UI.pages, location.hash.slice(1)) ? location.hash.slice(1) : 'start';
    // While the 3D view fills the screen it stays, and only takes over what the new page would show in it. The page itself follows once it is left.
    if ((key === 'java' || (open && key === 'map')) && UI.full3d()) { UI.late = true; UI.pages[key][1](); UI.wake3d(); return; }
    // These two work without a save: a Java world needs no PS4 file.
    const alone = !open && ALONE.has(key);
    nav.hidden = actions.hidden = !open;
    document.body.classList.toggle('home', !open && !alone);
    document.body.classList.toggle('alone', alone);
    document.body.classList.toggle('wide', alone && key === 'java');
    if (alone) {
      view.replaceChildren(UI.pages[key][1]());
      const title = view.querySelector('h1');
      if (title) UI.pixel(title, 3, '#3f3f3f');
      view.dataset.page = location.hash;
      return;
    }
    if (!open) return view.replaceChildren(openPage());
    nav.replaceChildren(...Object.entries(UI.pages).filter(([, p]) => p[0]).map(([k, p]) =>
      h('a', { href: '#' + k, ...(k === key ? { 'aria-current': 'page' } : {}) }, tabIcon(tabs[k]), UI.t(p[0]))));
    const n = S.session.changes().length + (S.blocks?.world.edits() || 0);
    undo.disabled = !n; redo.disabled = !(S.session.redos() + (S.blocks?.world.redos() || 0)); exp.textContent = n ? UI.t('app.export_n', n) : UI.t('gui.export');
    const y = window.scrollY, listY = view.querySelector('.list')?.scrollTop || 0;
    // Edits save as you go, which redraws the page: whoever was tabbing through the fields stays where they were.
    const fields = () => [...view.querySelectorAll('input,select,textarea')], at = fields().indexOf(document.activeElement), from = view.dataset.page, back = key === 'map' ? null : place();
    view.replaceChildren(UI.pages[key][1](), ...(key === 'start' ? [keptWorlds(), UI.drive.box()] : []));
    const list = view.querySelector('.list');
    if (list) list.scrollTop = listY;
    const title = view.querySelector('h1');
    if (title) UI.pixel(title, 3, '#3f3f3f');
    view.dataset.page = location.hash;
    if (at >= 0 && from === location.hash) fields()[at]?.focus({ preventScroll: true });
    else if (back && from === location.hash) back();
    window.scrollTo(0, y);
  };
  // A file dropped on a page goes to that page's own file button, as if it had been picked there.
  // The same file can be picked twice: after a mistake in it was put right, for example.
  addEventListener('click', e => { if (e.target.matches?.('input[type=file]')) e.target.value = ''; }, true);
  const hasFiles = e => [...(e.dataTransfer?.types || [])].includes('Files');
  const dropping = on => view.classList.toggle('dropping', on);
  addEventListener('dragover', e => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    if (S.session) dropping(true);
  });
  addEventListener('dragleave', e => { if (!e.relatedTarget) dropping(false); });
  addEventListener('drop', e => {
    if (!hasFiles(e)) return;
    dropping(false);
    if (e.defaultPrevented) return;
    // Without this the browser opens the file and leaves the site, losing unsaved edits.
    e.preventDefault();
    const files = e.dataTransfer.files;
    // On the converter a world is not a save to open: it belongs on the converter itself.
    if ((!S.session || S.practice) && location.hash === '#convert') return UI.toast(UI.t('app.drop_the_world_on_the_converter'), 'bad');
    if (location.hash === '#java') return UI.toast(UI.t('app.drop_the_world_on_the_export'), 'bad');
    if (!S.session || S.practice && /\.zip$/i.test(files[0]?.name || '') && !document.querySelector('dialog[open]')) return load(files);
    if (document.querySelector('dialog[open]') || !files.length) return;
    const f = files[0], ok = [...view.querySelectorAll('input[type=file]')].filter(i => PSE.drop.fits(i.accept, f.name, f.type));
    const card = e.target.closest?.('.card'), input = ok.find(i => card?.contains(i)) || (ok.length === 1 ? ok[0] : null);
    // A save dropped where no page takes it is another world to open.
    if (!ok.length && files.length === 1 && /\.zip$/i.test(f.name)) return load(files);
    if (files.length > 1 && !input?.multiple) return UI.toast(UI.t('app.drop_one_file_at_a_time'), 'bad');
    if (!input) return UI.toast(ok.length ? UI.t('app.drop_the_picture_right_on_the') : UI.t('app.this_page_does_not_take_that'), 'bad');
    const box = new DataTransfer();
    for (const x of files) box.items.add(x);
    input.files = box.files;
    input.dispatchEvent(new Event('change'));
  });
  undo.onclick = () => {
    const w = S.blocks?.world;
    // Blocks and the comments of their teleports go in one step. Otherwise whichever was changed last, the blocks or the rest of the save.
    if (UI.pairs.undo(w, S.session)) { S.blocks.pictures = {}; UI.toast(UI.t('gui.undid_the_last_block_change'), 'ok'); }
    else if (w?.lastEdit() && w.lastEdit() >= S.session.lastEdit()) { w.undo(); S.blocks.pictures = {}; UI.toast(UI.t('gui.undid_the_last_block_change'), 'ok'); }
    else { const l = S.session.undo(); UI.showBlocks(PSE.layers.undone(S.blocks, l)); if (l) UI.toast(UI.t('gui.undid', UI.step(l)), 'ok'); }
    UI.render();
  };
  redo.onclick = () => {
    const w = S.blocks?.world;
    // Whichever was undone last comes back first.
    if (UI.pairs.redo(w, S.session)) { S.blocks.pictures = {}; UI.toast(UI.t('gui.redid_the_last_block_change'), 'ok'); }
    else if (w?.redos() && w.lastUndo() >= S.session.lastUndo()) { w.redo(); S.blocks.pictures = {}; UI.toast(UI.t('gui.redid_the_last_block_change'), 'ok'); }
    else { const l = S.session.redo(); UI.showBlocks(PSE.layers.redone(S.blocks, l)); if (l) UI.toast(UI.t('gui.redid', UI.step(l)), 'ok'); }
    UI.render();
  };
  addEventListener('hashchange', () => { UI.render(); window.scrollTo(0, 0); });
  // Asks only while there are changes that are not on disk yet, and goes on writing them meanwhile.
  addEventListener('beforeunload', e => {
    if (S.practice) return;
    if (!S.session?.changes().length && !S.blocks?.world.edits() && S.worldName == null && !S.picture) return;
    keepWork();
    if (lost || state() !== kept) e.preventDefault();
  });
  back = bring(() => UI.keep.start(fits));
  UI.render();
})();
