import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {computeBuild} from '../../scripts/sw-stamp.mjs';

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

test('BUILD de sw.js coincide con el contenido de nueva/', () => {
  const m = src.match(/const BUILD = "([0-9a-f]+)";/);
  assert.ok(m, 'no encuentro BUILD');
  assert.equal(m[1], computeBuild(), 'nueva/ cambió: corré node scripts/sw-stamp.mjs');
});

test('el precache revalida con el servidor (no-cache): 304 si no cambió, nunca bytes viejos', () => {
  assert.match(src, /new Request\(u, \{ cache: "no-cache" \}\)/);
  assert.doesNotMatch(src, /cache: "reload"/);
});
