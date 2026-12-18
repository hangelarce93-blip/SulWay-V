// Actualización de la app instalada: un BUILD nuevo en sw.js instala la versión nueva, borra solo la caché vieja de
// SulWay y recarga la página una sola vez.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {URL_SCRIPT} from './helpers.mjs';
const require = createRequire(import.meta.url);
const {chromium} = require('playwright');
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const MIME = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json'};

/* servidor con sw.js cambiable (BUILD) y caché HTTP como GitHub Pages; app ya controlada por el SW, como en la segunda apertura */
async function montar() {
  let build2 = null;
  const server = http.createServer((req, res) => {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    let f = path.join(ROOT, p);
    if (!f.startsWith(ROOT)) { res.writeHead(403).end(); return; }
    if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
    if (!fs.existsSync(f)) { res.writeHead(404).end(); return; }
    let body = fs.readFileSync(f);
    if (build2 && p.endsWith('/sw.js')) body = Buffer.from(body.toString().replace(/const BUILD = "[0-9a-f]+";/, 'const BUILD = "' + build2 + '";'));
    res.writeHead(200, {'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'max-age=600'});
    res.end(body);
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const url = 'http://127.0.0.1:' + server.address().port + '/nueva/';
  const browser = await chromium.launch();
  const ctx = await browser.newContext({serviceWorkers: 'allow', reducedMotion: 'reduce'});
  await ctx.route(u => u.href.startsWith(URL_SCRIPT), r => r.fulfill({status: 200, contentType: 'application/json', headers: {'Access-Control-Allow-Origin': '*'}, body: '{"ok":true}'}));
  await ctx.addInitScript(() => { localStorage.setItem('sw7_sesion', JSON.stringify({codigo: 'A1', nombre: 'Lucas', rol: 'coord'})); localStorage.setItem('sw9_tuto_lucas', '1'); });
  const page = await ctx.newPage();
  const t = {page, navs: 0};
  page.on('framenavigated', f => { if (f === page.mainFrame()) t.navs++; });
  await page.goto(url);
  await page.waitForFunction(() => navigator.serviceWorker.controller, null, {timeout: 20000});
  await page.reload();
  await page.waitForSelector('nav');
  t.navs = 0;
  /* publica un BUILD nuevo y espera a que la versión nueva tome el control (su caché es la única de SulWay) */
  t.actualizar = async build => {
    build2 = build;
    await page.evaluate(() => navigator.serviceWorker.getRegistration().then(r => r.update()));
    await page.waitForFunction(b => caches.keys().then(k => { const s = k.filter(x => x.startsWith('sulway-')); return s.length === 1 && s[0].endsWith(b); }), build, {timeout: 20000, polling: 300});
  };
  t.close = async () => { await browser.close(); server.closeAllConnections?.(); server.close(); };
  return t;
}

test('actualización: BUILD nuevo -> caché vieja de SulWay borrada (las de otros sitios quedan) y una sola recarga', async () => {
  const t = await montar();
  try {
    const {page} = t;
    // otro sitio del mismo origen github.io guardó su propia caché
    await page.evaluate(() => caches.open('otro-sitio-v1').then(c => c.put('/otro/', new Response('hola'))));
    const k1 = await page.evaluate(() => caches.keys());
    assert.equal(k1.filter(k => k.startsWith('sulway-')).length, 1);
    await t.actualizar('feedbeef00');
    await page.waitForTimeout(2500);
    const k2 = await page.evaluate(() => caches.keys());
    assert.ok(k2.includes('otro-sitio-v1'), 'no borra cachés de otros sitios: ' + k2.join());
    assert.ok(!k2.includes(k1.find(k => k.startsWith('sulway-'))), 'borra la caché vieja de SulWay');
    assert.equal(t.navs, 1, 'recarga una sola vez');
  } finally { await t.close(); }
});
