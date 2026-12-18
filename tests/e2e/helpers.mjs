import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
const require = createRequire(import.meta.url);
const {chromium} = require('playwright');

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const FIX = path.join(ROOT, 'tests/fixtures');
const MIME = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.png': 'image/png', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json'};

// URL del Apps Script: el valor de URL_SCRIPT en el index.html raíz (v8.3)
export const URL_SCRIPT = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').match(/var URL_SCRIPT="([^"]+)"/)[1];

export function startServer() {
  const server = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    let f = path.join(ROOT, p);
    if (!f.startsWith(ROOT)) { res.writeHead(403).end(); return; }
    if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
    if (!fs.existsSync(f)) { res.writeHead(404).end('not found'); return; }
    res.writeHead(200, {'Content-Type': MIME[path.extname(f)] || 'application/octet-stream'});
    fs.createReadStream(f).pipe(res);
  });
  return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve({
    url: 'http://127.0.0.1:' + server.address().port,
    close: () => new Promise(r => { server.closeAllConnections?.(); server.close(r); })
  })));
}

function iso(d) {
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
// Fecha local de hoy + n días, en ISO (YYYY-MM-DD)
export function isoOffset(n) { const d = new Date(); d.setDate(d.getDate() + n); return iso(d); }

// Resuelve "+N"/"-N" en campos llamados `f` (recursivo)
export function resolveDates(v) {
  if (Array.isArray(v)) return v.map(resolveDates);
  if (v && typeof v === 'object') {
    const o = {};
    for (const k of Object.keys(v)) o[k] = (k === 'f' && typeof v[k] === 'string' && /^[+-]\d+$/.test(v[k])) ? isoOffset(parseInt(v[k], 10)) : resolveDates(v[k]);
    return o;
  }
  return v;
}

export function loadFixture(name) {
  return resolveDates(JSON.parse(fs.readFileSync(path.join(FIX, name + '.json'), 'utf8')));
}

// opts: {sw, netFail, fixtures:{accion: obj|fn(body)}, viewport, storage, offline, reducedMotion, path}
export async function openApp(opts = {}) {
  const server = await startServer();
  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: opts.viewport || {width: 390, height: 844},
    reducedMotion: opts.reducedMotion ? 'reduce' : 'no-preference',
    deviceScaleFactor: opts.deviceScaleFactor || 1,
    // El service worker queda bloqueado salvo que el test pida opts.sw (así el caché no interfiere con los demás)
    serviceWorkers: opts.sw ? 'allow' : 'block'
  });
  const calls = [];
  const fixtures = opts.fixtures || {};
  await context.route(u => u.href.startsWith(URL_SCRIPT), async route => {
    const req = route.request();
    let body = {};
    try { body = JSON.parse(req.postData() || '{}'); } catch (e) { /* cuerpo inválido */ }
    calls.push(body);
    if (opts.netFail) { await route.abort('failed'); return; }
    const fx = fixtures[body.accion];
    let out = {ok: false, error: 'x'};
    if (fx !== undefined) out = typeof fx === 'function' ? await fx(body) : fx;
    await route.fulfill({status: 200, contentType: 'application/json', headers: {'Access-Control-Allow-Origin': '*'}, body: JSON.stringify(resolveDates(out))});
  });
  // Sin opts.tuto, una sesión precargada llega con el tutorial ya visto (no tapa la pantalla).
  const storage = Object.assign({}, opts.storage);
  try {
    const ses = storage.sw7_sesion && JSON.parse(storage.sw7_sesion);
    if (ses && ses.nombre && !opts.tuto) {
      const slug = String(ses.nombre).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '_');
      if (!('sw9_tuto_' + slug in storage)) storage['sw9_tuto_' + slug] = '1';
    }
  } catch (e) { /* storage no JSON */ }
  if (opts.storage) {
    await context.addInitScript(entries => {
      for (const k of Object.keys(entries)) localStorage.setItem(k, entries[k]);
    }, storage);
  }
  const page = await context.newPage();
  await page.goto(server.url + (opts.path || '/nueva/'));
  if (opts.offline) await context.setOffline(true);
  const close = async () => { await browser.close(); await server.close(); };
  return {page, browser, context, calls, close};
}
