const { test } = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const text = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
test('folders that are not the site stay out of an upload of it', () => {
  const out = text('.vercelignore').split(/\r?\n/);
  for (const f of ['/CLAUDE.md', '/legacyeditor-dl', '/preview', '/ps4-save-editor', '/.playwright-mcp', '/test', '/out']) assert.ok(out.includes(f), f);
});
test('the site may not be framed, and files are only used as what they say they are', () => {
  const all = JSON.parse(text('vercel.json')).headers.find(h => h.source === '/(.*)').headers, get = k => all.find(h => h.key === k)?.value;
  assert.deepEqual([get('X-Content-Type-Options'), get('X-Frame-Options'), get('Content-Security-Policy')], ['nosniff', 'DENY', "frame-ancestors 'none'"]);
});
test('every script of the page can be read', () => {
  const vm = require('vm');
  for (const [, f] of text('index.html').matchAll(/<script src="([^"]+)"/g)) new vm.Script(text(f), { filename: f });
});
