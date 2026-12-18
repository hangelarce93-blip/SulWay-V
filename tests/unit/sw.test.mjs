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

test('activate borra solo las cachés viejas de SulWay: el origen github.io lo comparten otros sitios del dueño', async () => {
  const vm = await import('node:vm');
  const CACHE = 'sulway-' + src.match(/const VERSION = "([^"]+)"/)[1] + '-' + src.match(/const BUILD = "([0-9a-f]+)"/)[1];
  const on = {}, borradas = [];
  const keys = ['sulway-v9.0.0-0123456789', 'otro-sitio-v1', 'workbox-precache-v2-https://x/', CACHE, 'sulway-v8-x', 'SulWay-mayúscula'];
  vm.runInNewContext(src, {
    self: {addEventListener: (t, f) => { on[t] = f; }, skipWaiting: async () => {}, clients: {claim: async () => {}}, location: {origin: 'https://x'}},
    caches: {keys: async () => keys, delete: async k => { borradas.push(k); return true; }},
    URL, Request: class {}, fetch: () => {},
  });
  let p;
  on.activate({waitUntil: x => { p = x; }});
  await p;
  assert.deepEqual(borradas.sort(), ['sulway-v8-x', 'sulway-v9.0.0-0123456789']);
});
