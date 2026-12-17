import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {openApp, URL_SCRIPT} from './helpers.mjs';

const FIX = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../fixtures');
const rd = n => JSON.parse(fs.readFileSync(path.join(FIX, n), 'utf8'));
const PANEL = rd('panel.json'), SEMANA = rd('semana.json');
const GER = {sw7_sesion: JSON.stringify({codigo: "G1", nombre: "Bianca", rol: "gerencia", com: null, grupo: ""})};
const fixtures = () => ({panel: b => PANEL[b.grupo || "*"] || PANEL["*"], semana: SEMANA});
const SHOTS = '/tmp/claude-0/s/310590393847/scratchpad/';

async function abrir(opts = {}) {
  const app = await openApp(Object.assign({storage: GER, reducedMotion: true, fixtures: fixtures()}, opts));
  await app.page.waitForSelector('.gr-bento .tile .gr-g, .gr-bento .tile .gr-empty');
  await app.page.waitForSelector('.gr-s');
  return app;
}

test("tablero bento en PC sin pagos pendientes", async () => {
  const {page, close} = await abrir({viewport: {width: 1440, height: 900}});
  try {
    assert.equal(await page.locator(".bento .tile").count(), 4);
    assert.equal(await page.getByText("Sin cobrar").count(), 0);
    assert.equal(await page.getByText(/semana (pasada|anterior)/i).count(), 0);
    assert.equal(await page.locator(".gr-g").count(), 3);
    const [t1, t2, t3, t4] = await page.locator(".bento .tile").evaluateAll(l => l.map(e => { const r = e.getBoundingClientRect(); return {x: r.x, y: r.y, w: r.width, h: r.height}; }));
    assert.ok(t2.x > t1.x + t1.w - 2 && Math.abs(t2.y - t1.y) < 2, "salidas a la derecha de grupos");
    assert.ok(t1.w / t2.w > 1.7 && t1.w / t2.w < 2.3, "8 / 4 columnas");
    assert.ok(t3.y >= t1.y + t1.h - 2 && t4.x > t3.x && Math.abs(t3.y - t4.y) < 2, "tickets y WhatsApp bajo grupos");
    assert.ok(t2.h > t3.h, "salidas ocupa dos filas");
    await page.screenshot({path: SHOTS + 't10-pc.png'});
  } finally { await close(); }
});

test("grupos: tocar una fila muestra qué vendió cada uno", async () => {
  const {page, close} = await abrir();
  try {
    const g = page.locator('.gr-g').first();
    assert.equal(await g.locator('.gr-gd').isHidden(), true);
    await g.locator('.gr-gb').click();
    assert.equal(await g.locator('.gr-gd').isVisible(), true);
    assert.match(await g.locator('.gr-gd').textContent(), /Lucas Ferreyra[\s\S]*Excursiones 20[\s\S]*Mariscal ×14/);
    assert.equal(await g.locator('.gr-gb').getAttribute('aria-expanded'), 'true');
  } finally { await close(); }
});

test("tickets separan grupales de individuales según el cronograma del grupo", async () => {
  const {page, close} = await abrir();
  try {
    const lucas = page.locator('.gr-tk', {hasText: 'Lucas Ferreyra'});
    const gru = lucas.locator('.gr-tkb', {hasText: 'Grupales'}), ind = lucas.locator('.gr-tkb', {hasText: 'Individuales'});
    assert.match(await gru.textContent(), /Cristo Luz\s*12 pax/);
    assert.match(await gru.textContent(), /sale todo el grupo/);
    assert.match(await ind.textContent(), /Oceanic Aquarium\s*3/);
    assert.doesNotMatch(await ind.textContent(), /Cristo Luz/);
    const camila = page.locator('.gr-tk', {hasText: 'Camila Duarte'});
    assert.match(await camila.locator('.gr-tkb', {hasText: 'Grupales'}).textContent(), /Teleférico Unipraias\s*9 pax/);
  } finally { await close(); }
});

test("salida en riesgo lleva al cronograma del grupo", async () => {
  const {page, close} = await abrir();
  try {
    const s = page.locator('.gr-s.bajo');
    assert.equal(await s.count(), 1);
    assert.match(await s.textContent(), /Bombinhas en barco/);
    assert.match(await s.textContent(), /Faltan 9 para el mínimo/);
    await s.locator('.gr-mv').click();
    await page.waitForFunction(() => document.getElementById('view').dataset.view === 'gestion');
    const p = await page.evaluate(() => JSON.parse(document.getElementById('view').dataset.params));
    assert.deepEqual(p, {tab: "grupos", grupo: "Mundo Andino"});
  } finally { await close(); }
});

test("resumen por WhatsApp arma el enlace con el texto de la semana", async () => {
  const {page, close} = await abrir();
  try {
    const href = await page.locator('#gr-wa').getAttribute('href');
    assert.ok(href.startsWith('https://wa.me/?text='));
    assert.equal(decodeURIComponent(href.slice('https://wa.me/?text='.length)), SEMANA.texto);
  } finally { await close(); }
});

test("en celular se apilan en el mismo orden", async () => {
  const {page, close} = await abrir({viewport: {width: 390, height: 844}, deviceScaleFactor: 2});
  try {
    const bs = await page.locator('.bento .tile').evaluateAll(l => l.map(e => { const r = e.getBoundingClientRect(); return {x: Math.round(r.x), y: r.y, w: r.width}; }));
    assert.equal(bs.length, 4);
    assert.ok(bs.every(b => b.x === bs[0].x && Math.abs(b.w - bs[0].w) < 1));
    for (let i = 1; i < 4; i++) assert.ok(bs[i].y > bs[i - 1].y, 'orden ' + i);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'sin scroll horizontal');
    await page.screenshot({path: SHOTS + 't10-cel.png'});
    await page.evaluate(() => scrollTo(0, 1100));
    await page.waitForTimeout(150);
    await page.screenshot({path: SHOTS + 't10-cel-2.png'});
  } finally { await close(); }
});

test("sin conexión muestra los últimos datos guardados", async () => {
  const {page, context, close} = await abrir();
  try {
    await context.route(u => u.href.startsWith(URL_SCRIPT), r => r.abort('internetdisconnected'));
    await page.click('#gr-ref');
    await page.waitForSelector('.gr-off');
    assert.match(await page.locator('.gr-off').textContent(), /Sin conexión · datos de \d\d:\d\d/);
    assert.equal(await page.locator('.gr-g').count(), 3);
  } finally { await close(); }
});

test("historial 30 días pide panel con dias 30", async () => {
  const {page, calls, close} = await abrir();
  try {
    await page.click('[data-go="historial"]');
    await page.waitForSelector('.gr-hist .gr-hk');
    await page.click('.gr-hist [data-d="30"]');
    await page.waitForFunction(() => document.querySelector('.gr-hist [data-d="30"].on'));
    await page.waitForSelector('.gr-hist .gr-hk');
    await page.waitForTimeout(100);
    assert.ok(calls.some(c => c.accion === 'panel' && c.dias === 30));
    assert.ok(calls.some(c => c.accion === 'panel' && c.dias === 7));
    await page.click('.gr-hist [data-pg="Patagonia Tours"]');
    await page.waitForTimeout(150);
    assert.ok(calls.some(c => c.accion === 'panel' && c.dias === 30 && c.grupo === 'Patagonia Tours'));
    assert.equal(await page.getByText("Sin cobrar").count(), 0);
    assert.match(await page.locator('.gr-hist').textContent(), /Cierres de ciclo recientes/);
  } finally { await close(); }
});

test("historial en celular", async () => {
  const {page, close} = await abrir({viewport: {width: 390, height: 844}, deviceScaleFactor: 2});
  try {
    await page.click('[data-go="historial"]');
    await page.waitForSelector('.gr-hist .gr-hk');
    await page.waitForTimeout(500);
    await page.screenshot({path: SHOTS + 't10-hist.png'});
  } finally { await close(); }
});
