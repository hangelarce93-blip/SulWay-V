import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const NUEVA = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../nueva');
function walk(d, base = '') {
  return fs.readdirSync(path.join(d, base), {withFileTypes: true}).flatMap(e =>
    e.isDirectory() ? walk(d, base + e.name + '/') : [base + e.name]);
}
const src = fs.readFileSync(path.join(NUEVA, 'sw.js'), 'utf8');

test('sw.js precachea exactamente todos los archivos de nueva/', () => {
  const m = src.match(/const PRECACHE = (\[[\s\S]*?\]);/);
  assert.ok(m, 'no encuentro PRECACHE');
  const list = JSON.parse(m[1]).filter(x => x !== './').sort();
  const files = walk(NUEVA).filter(f => f !== 'sw.js').sort();
  assert.deepEqual(list, files);
  assert.ok(JSON.parse(m[1]).includes('./'));
});

test('sw.js declara VERSION v9.0.0', () => {
  assert.match(src, /const VERSION = "v9\.0\.0"/);
});
