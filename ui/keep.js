// Keeps the open save and the edits to it in this browser, so a refresh or a crash loses nothing.
(() => {
  const UI = globalThis.PSE.ui;
  function store(mode, run) {
    return new Promise((ok, no) => {
      const req = indexedDB.open('legacy-forge', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('keep');
      req.onerror = () => no(req.error);
      req.onsuccess = () => {
        const tx = req.result.transaction('keep', mode), out = run(tx.objectStore('keep'));
        tx.oncomplete = () => { req.result.close(); ok(out.result); };
        tx.onerror = tx.onabort = () => { req.result.close(); no(tx.error); };
      };
    });
  }
  UI.keep = {
    get: key => store('readonly', s => s.get(key)),
    set: (key, value) => store('readwrite', s => s.put(value, key)),
    clear: () => store('readwrite', s => s.clear()),
  };
})();
