// Just enough to drive an installed Chrome from Node, with no packages: a static server, a throwaway profile and the DevTools protocol.
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http');
const { spawn, execFileSync } = require('child_process');
const root = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.ttf': 'font/ttf', '.png': 'image/png' };

// Serves the working tree, or a git ref of it. gone lists paths that answer 404.
function serve(ref, gone = []) {
  const server = http.createServer((req, res) => {
    let file = decodeURIComponent(new URL(req.url, 'http://x').pathname).slice(1) || 'index.html';
    try {
      if (gone.includes(file)) throw 0;
      const body = ref ? execFileSync('git', ['show', `${ref}:${file}`], { cwd: root, maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'ignore'] }) : fs.readFileSync(path.join(root, path.normalize('/' + file)));
      res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
      res.end(body);
    } catch { res.writeHead(404); res.end(); }
  });
  return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve({ url: `http://127.0.0.1:${server.address().port}/`, close: () => server.close() })));
}

const CHROME = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find(p => p && fs.existsSync(p));
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function launch() {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'lf-chrome-'));
  // Without a window, so that it never takes the focus or the mouse from whoever is at the computer. SHOW=1 opens one, on monitor 2.
  const hidden = process.env.SHOW !== '1';
  const proc = spawn(CHROME, [...(hidden ? ['--headless=new'] : []), ...(process.env.FLAGS || '').split(' ').filter(Boolean), `--user-data-dir=${profile}`, '--remote-debugging-port=0', '--no-first-run', '--no-default-browser-check', '--window-size=1400,1000', '--window-position=2600,209',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--disable-features=CalculateNativeWinOcclusion', 'about:blank'], { stdio: 'ignore' });
  const portFile = path.join(profile, 'DevToolsActivePort');
  for (let i = 0; i < 200 && !(fs.existsSync(portFile) && fs.readFileSync(portFile, 'utf8').includes('\n')); i++) await sleep(100);
  const [port, where] = fs.readFileSync(portFile, 'utf8').split('\n');
  const socket = new WebSocket(`ws://127.0.0.1:${port}${where}`);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  let ids = 0;
  const waiting = new Map(), listeners = [];
  socket.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (!m.id) return listeners.forEach(f => f(m));
    const w = waiting.get(m.id);
    waiting.delete(m.id);
    if (m.error) w.reject(new Error(w.method + ': ' + m.error.message)); else w.resolve(m.result);
  };
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => { const id = ++ids; waiting.set(id, { resolve, reject, method }); socket.send(JSON.stringify({ id, method, params, sessionId })); });

  // A new tab. inject runs before any of the page's scripts.
  async function open(url, inject) {
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const call = (method, params) => send(method, params, sessionId), errors = [], logs = [];
    listeners.push(m => {
      if (m.sessionId !== sessionId) return;
      if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
      if (m.method === 'Runtime.consoleAPICalled') logs.push(m.params.type + ': ' + m.params.args.map(a => a.value ?? a.description).join(' '));
    });
    await call('Page.enable'); await call('Runtime.enable'); await call('DOM.enable'); await call('Performance.enable');
    if (inject) await call('Page.addScriptToEvaluateOnNewDocument', { source: inject });
    if (process.env.SHOW === '1') await call('Page.bringToFront');
    await call('Page.navigate', { url });
    const run = async expression => {
      const r = await call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result.value;
    };
    const until = async (expression, ms = 120000) => {
      for (const end = Date.now() + ms; Date.now() < end; await sleep(100)) { try { const v = await run(expression); if (v) return v; } catch { /* the page is still loading */ } }
      throw new Error('gave up waiting for ' + expression);
    };
    // Puts a file into the first file input, as if it had been picked.
    const pick = async file => {
      // The page may redraw between the two calls, so ask again if it does.
      for (let i = 0; ; i++) {
        try {
          const { root: doc } = await call('DOM.getDocument'), { nodeId } = await call('DOM.querySelector', { nodeId: doc.nodeId, selector: 'input[type=file]' });
          return await call('DOM.setFileInputFiles', { nodeId, files: [path.resolve(file)] });
        } catch (e) { if (i > 20) throw e; await sleep(100); }
      }
    };
    return { call, run, until, pick, errors, logs, close: () => send('Target.closeTarget', { targetId }) };
  }
  async function close() {
    try { await send('Browser.close'); } catch { proc.kill(); }
    await sleep(500);
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch { /* Chrome may still hold a file */ }
  }
  return { open, send, close };
}
module.exports = { serve, launch, sleep };
