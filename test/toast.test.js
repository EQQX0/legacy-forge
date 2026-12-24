// Which messages the page says as done, and which as gone wrong.
const { test } = require('node:test');
const assert = require('node:assert');
const { readFileSync, readdirSync } = require('node:fs');
const dir = __dirname + '/../ui/';
const calls = readdirSync(dir).filter(f => f.endsWith('.js')).flatMap(f => readFileSync(dir + f, 'utf8').split('\n').map((line, i) => ({ at: `${f}:${i + 1}`, line })));
test('every error that is caught is said as an error', () => {
  const plain = calls.filter(({ line }) => /toast\((e|x)\.message( \|\| '[^']*')?\)/.test(line));
  assert.deepEqual(plain.map(c => c.at), []);
});
test('every message says what kind it is', () => {
  const plain = calls.filter(({ line, at }) => /UI\.toast\((?!msg)/.test(line) && !/'(ok|bad|info)'\)/.test(line));
  assert.deepEqual(plain.map(c => c.at + ' ' + c.line.trim().slice(0, 90)), []);
});
