import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {openApp, URL_SCRIPT} from './helpers.mjs';

const FIX = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../fixtures');
const rd = n => JSON.parse(fs.readFileSync(path.join(FIX, n), 'utf8'));
const PANEL = rd('panel.json'), SEMANA = rd('semana.json'), GESTION = rd('gestion.json');
const GER = {sw7_sesion: JSON.stringify({codigo: "G1", nombre: "Bianca", rol: "gerencia", com: null, grupo: ""})};
const fixtures = () => ({panel: b => PANEL[b.grupo || "*"] || PANEL["*"], semana: SEMANA, gestion: GESTION});
const shot = (page, n) => process.env.SHOT ? page.screenshot({path: path.join(process.env.SHOT, n)}) : null;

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
    await shot(page, 't10-pc.png');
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
    assert.match(await gru.textContent(), /Oceanic Aquarium\s*3 pax/, "salió el lunes: ya no está en semana.lista pero sí en el cronograma completo");
    assert.match(await ind.textContent(), /ninguno/);
    const cam = page.locator('.gr-tk', {hasText: 'Camila Duarte'});
    assert.match(await cam.locator('.gr-tkb', {hasText: 'Individuales'}).textContent(), /Oceanic Aquarium\s*4/);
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
    await page.waitForSelector('.gs-chips .chip.on');
    assert.equal(await page.getAttribute('.gs-tab[data-tab="grupos"]', "aria-selected"), "true");
    assert.equal((await page.textContent('.gs-chips .chip.on')).trim(), "Mundo Andino");
    assert.match(await page.textContent(".gs-cro h3"), /Semana de Mundo Andino/);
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
    await shot(page, 't10-cel.png');
    await page.evaluate(() => scrollTo(0, 1100));
    await page.waitForTimeout(150);
    await shot(page, 't10-cel-2.png');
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
    await shot(page, 't10-hist.png');
  } finally { await close(); }
});

test("si falla gestion el cronograma sale de la lista de la semana", async () => {
  const fx = Object.assign(fixtures(), {gestion: {ok: false, error: "x"}});
  const {page, close} = await abrir({fixtures: fx});
  try {
    const lucas = page.locator('.gr-tk', {hasText: 'Lucas Ferreyra'});
    assert.match(await lucas.locator('.gr-tkb', {hasText: 'Grupales'}).textContent(), /Cristo Luz\s*12 pax/);
    assert.match(await lucas.locator('.gr-tkb', {hasText: 'Individuales'}).textContent(), /Oceanic Aquarium\s*3/);
  } finally { await close(); }
});

test("si falla el panel de un grupo, el resto se ve y esa fila dice sin datos", async () => {
  const fx = Object.assign(fixtures(), {panel: b => b.grupo === "Patagonia Tours" ? {ok: false, error: "x"} : (PANEL[b.grupo || "*"] || PANEL["*"])});
  const {page, close} = await abrir({fixtures: fx});
  try {
    assert.equal(await page.locator('.gr-g').count(), 3);
    assert.match(await page.locator('.gr-g', {hasText: 'Patagonia Tours'}).textContent(), /Sin datos/);
    assert.match(await page.locator('.gr-g', {hasText: 'Mundo Andino'}).textContent(), /R\$ 9\.960/);
  } finally { await close(); }
});

test("kpi de salidas en riesgo y resumen de WhatsApp plegable", async () => {
  const {page, close} = await abrir({viewport: {width: 1440, height: 900}});
  try {
    const rk = page.locator('.gr-rk');
    assert.match(await rk.textContent(), /1\s*Salidas en riesgo/);
    assert.equal(await rk.evaluate(e => e.classList.contains('warn')), true);
    const h0 = (await page.locator('#gr-pre').boundingBox()).height;
    await page.click('#gr-more');
    assert.ok((await page.locator('#gr-pre').boundingBox()).height > h0);
    assert.equal(await page.locator('#gr-more').getAttribute('aria-expanded'), 'true');
  } finally { await close(); }
});

test("en PC la navegación va en el encabezado y no tapa tarjetas", async () => {
  const {page, close} = await abrir({viewport: {width: 1440, height: 900}});
  try {
    const hd = await page.locator('header.top').boundingBox(), nv = await page.locator('.nav').boundingBox();
    assert.ok(nv.y >= hd.y - 1 && nv.y + nv.height <= hd.y + hd.height + 1, 'nav dentro del header');
    for (const t of await page.locator('.tile').all()) {
      const b = await t.boundingBox();
      assert.ok(b.y >= nv.y + nv.height - 1 || b.y + b.height <= nv.y, 'sin solape');
    }
    await page.evaluate(() => scrollTo(0, 99999));
    assert.ok((await page.locator('.nav').boundingBox()).y < 10);
  } finally { await close(); }
});

test("historial: qué vendió cada uno en el período (como renderPanel de v8.3)", async () => {
  const {page, close} = await abrir();
  try {
    await page.click('[data-go="historial"]');
    await page.waitForSelector('.gr-hist .gr-hk');
    await page.click('.gr-hist [data-pg="Mundo Andino"]');
    await page.waitForFunction(() => /Lucas Ferreyra/.test((document.querySelector(".gr-hist .gr-qv") || {}).textContent || ""));
    const t = await page.locator(".gr-hist .gr-qv").textContent();
    assert.match(t, /Excursiones 20\s*Mariscal ×14 · Bombinhas en barco ×6/);
    assert.match(t, /Tickets 15\s*Cristo Luz ×12 · Oceanic Aquarium ×3/);
    assert.match(await page.locator(".gr-hist").textContent(), /Cada pasajero en cada actividad cuenta 1/);
  } finally { await close(); }
});

test("historial: tickets del período con monto, por coordinador y por tipo (como la pestaña Tickets de v8.3)", async () => {
  const {page, close} = await abrir();
  try {
    await page.click('[data-go="historial"]');
    await page.waitForSelector('.gr-hist .gr-hk');
    await page.click('.gr-hist [data-pg="Mundo Andino"]');
    await page.waitForFunction(() => /Valentina Ríos/.test((document.querySelector(".gr-hist .gr-htk") || {}).textContent || ""));
    const tk = page.locator(".gr-hist .gr-htk");
    assert.match(await tk.locator("h2").textContent(), /^Tickets$/);
    const k = await tk.locator(".gr-htkk").textContent();
    assert.match(k, /27\s*Tickets vendidos/);
    assert.match(k, /R\$ 2\.404\s*Monto en tickets/);
    // por coordinador: de más a menos tickets, con lo que vendió y el monto
    const pc = await tk.locator(".gr-htc .gr-hb").allTextContents();
    assert.equal(pc.length, 2);
    assert.match(pc[0], /^Lucas Ferreyra\s*15 tickets\s*Cristo Luz ×12 · Oceanic Aquarium ×3 · R\$ 1\.379,70$/);
    assert.match(pc[1], /^Valentina Ríos\s*12 tickets\s*Cristo Luz ×10 · Rueda Gigante ×2 · R\$ 1\.024$/);
    // por tipo de ticket
    const pt = await tk.locator(".gr-htt .gr-hb").allTextContents();
    assert.equal(pt.length, 3);
    assert.match(pt[0], /^Cristo Luz\s*22 pax\s*R\$ 1\.980$/);
    assert.match(pt[1], /^Oceanic Aquarium\s*3 pax\s*R\$ 300$/);
    assert.match(pt[2], /^Rueda Gigante\s*2 pax\s*R\$ 124$/);
    assert.match(await tk.textContent(), /Cada pasajero en cada ticket cuenta 1/);
  } finally { await close(); }
});

test("historial: período sin tickets lo dice, y el coordinador sin tickets también", async () => {
  const sin = JSON.parse(JSON.stringify(PANEL["Mundo Andino"]));
  sin.tickets = []; sin.coord.forEach(c => { c.tkN = 0; c.tk = []; c.tkMonto = 0; });
  const conUno = JSON.parse(JSON.stringify(PANEL["Mundo Andino"]));
  conUno.coord[1].tkN = 0; conUno.coord[1].tk = []; conUno.coord[1].tkMonto = 0;
  let r = sin;
  const {page, close} = await abrir({fixtures: Object.assign(fixtures(), {panel: b => b.grupo === "Mundo Andino" ? r : (PANEL[b.grupo || "*"] || PANEL["*"])})});
  try {
    await page.click('[data-go="historial"]');
    await page.waitForSelector('.gr-hist .gr-hk');
    await page.click('.gr-hist [data-pg="Mundo Andino"]');
    await page.waitForFunction(() => /Sin tickets en este período/.test((document.querySelector(".gr-hist .gr-htk") || {}).textContent || ""));
    assert.match(await page.locator(".gr-hist .gr-htkk").textContent(), /0\s*Tickets vendidos[\s\S]*R\$ 0\s*Monto en tickets/);
    r = conUno;
    await page.click('.gr-hist [data-d="30"]');
    await page.waitForFunction(() => /Todavía no vendió tickets/.test((document.querySelector(".gr-hist .gr-htc") || {}).textContent || ""));
    const pc = await page.locator(".gr-hist .gr-htc .gr-hb").allTextContents();
    assert.match(pc[1], /^Valentina Ríos\s*0 tickets\s*Todavía no vendió tickets$/);
  } finally { await close(); }
});
