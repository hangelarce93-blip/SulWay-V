import test from 'node:test';
import assert from 'node:assert/strict';
import {openApp} from './helpers.mjs';

const COORD = {sw7_sesion: JSON.stringify({codigo: "A1", nombre: "Lucas", rol: "coord", com: {tipo: "pct", valor: 10}})};
const K = "sw7_lucas_";
const vta = (id, nombre, extra = {}) => Object.assign({
  id, ts: Date.now(), nombre, hotel: "Ilha da Madeira", hab: "304", tel: "554799980338", A: 2, N: 0, S: 0, total: 200, cobrado: false, pagado: 50, metodo: "Pix", anulada: false, cicloId: null,
  items: [{n: "Mariscal", p: 200}]}, extra);

async function abrir({ventas, ciclos, q, fixtures = {}, viewport, storage = {}, dsf} = {}) {
  const st = Object.assign({[K + "ventas"]: JSON.stringify(ventas || [vta("v1", "María Pérez")])}, COORD, storage);
  if (ciclos) st[K + "ciclos"] = JSON.stringify(ciclos);
  if (q) st[K + "q"] = JSON.stringify(q);
  const app = await openApp({storage: st, viewport, reducedMotion: true, deviceScaleFactor: dsf,
    fixtures: Object.assign({sync: {ok: true}, guardar: {ok: true}, ciclo: {ok: true}}, fixtures)});
  await app.page.waitForSelector('[data-go="micontrol"]');
  await app.page.click('[data-go="micontrol"]');
  await app.page.waitForSelector(".mc-page");
  return app;
}
const kpi = (page, t) => page.locator('.mc-k:has(small:text-is("' + t + '")) b, .mc-k:has-text("' + t + '") b').first().textContent();

test("cerrar ciclo manda el ciclo y deja el saldo en cero", async () => {
  const {page, calls, close} = await abrir();
  try {
    assert.match(await kpi(page, "Vendido (1)"), /R\$ 200/);
    await page.click("#mc-cerrar");
    const sh = await page.locator(".sheet").textContent();
    assert.match(sh, /Queda debiendo\s*R\$ 130/);
    await page.click(".sheet [data-ok]");
    await page.waitForFunction(() => !document.querySelector(".sheet"));
    await page.waitForTimeout(200);
    const c = calls.filter(x => x.accion === "ciclo");
    assert.equal(c.length, 1);
    assert.equal(c[0].ciclo.vendido, 200);
    assert.equal(c[0].ciclo.neta, -130);
    assert.equal(c[0].ciclo.tipo, "pct");
    assert.ok(calls.some(x => x.accion === "guardar" && x.venta.cicloId === c[0].ciclo.id), "la venta se re-sube con cicloId");
    assert.match(await kpi(page, "Vendido (0)"), /R\$ 0$/);
    assert.match(await page.locator("#mc-ciclos").textContent(), /Debía R\$ 130/);
    const st = await page.evaluate(k => JSON.parse(localStorage.getItem(k)), K + "ciclos");
    assert.equal(st.length, 1);
  } finally { await close(); }
});

test("venta rechazada se ve y se reintenta", async () => {
  const v = vta("v1", "María Pérez");
  let resp = {ok: false, error: "datos"};
  const {page, close} = await abrir({ventas: [v], q: [{tipo: "venta", id: "v1", codigo: "A1", venta: v}], fixtures: {guardar: () => resp}});
  try {
    await page.waitForFunction(() => /No se pudo subir: María Pérez/.test(document.body.textContent));
    const q = await page.evaluate(k => JSON.parse(localStorage.getItem(k)), K + "q");
    assert.equal(q.length, 1, "la venta sigue en la cola");
    resp = {ok: true};
    await page.click("[data-retry]");
    await page.waitForFunction(() => !/No se pudo subir/.test(document.body.textContent));
    await page.waitForFunction(k => JSON.parse(localStorage.getItem(k)).length === 0, K + "q");
  } finally { await close(); }
});

test("cancelar exige motivo", async () => {
  const {page, calls, close} = await abrir();
  try {
    await page.click("[data-c]");
    await page.click(".sheet [data-ok]");
    await page.waitForTimeout(200);
    assert.equal(calls.filter(c => c.accion === "guardar").length, 0);
    assert.ok(await page.isVisible(".sheet"));
    await page.fill("#mc-mot", "ab");
    await page.click(".sheet [data-ok]");
    assert.equal(calls.filter(c => c.accion === "guardar").length, 0);
    await page.fill("#mc-mot", "Se arrepintió");
    await page.click(".sheet [data-ok]");
    await page.waitForFunction(() => /Anulada/.test(document.body.textContent));
    await page.waitForTimeout(200);
    const g = calls.filter(c => c.accion === "guardar");
    assert.equal(g.length, 1);
    assert.equal(g[0].venta.anulada, true);
    assert.equal(g[0].venta.motivo, "Se arrepintió");
  } finally { await close(); }
});

test("pagó el restante, comprobante y faltan datos", async () => {
  const {page, calls, close} = await abrir({ventas: [vta("v1", "María Pérez", {tel: ""})]});
  try {
    assert.match(await page.locator(".mc-miss").textContent(), /Faltan datos/);
    await page.click(".mc-miss");
    await page.fill('.sheet [data-f="tel"]', "47 99980338");
    await page.click(".sheet [data-ok]");
    await page.waitForFunction(() => !document.querySelector(".mc-miss"));
    await page.click("[data-comp]");
    await page.click("[data-rest]");
    await page.waitForFunction(() => /Pagó todo/.test(document.querySelector(".mc-sale").textContent));
    await page.waitForTimeout(200);
    const g = calls.filter(c => c.accion === "guardar").pop();
    assert.equal(g.venta.tel, "554799980338");
    assert.equal(g.venta.comp, true);
    assert.equal(g.venta.cobrado, true);
    assert.match(await kpi(page, "Sin cobrar"), /R\$ 0$/);
  } finally { await close(); }
});

test("filtros, pie y 360 px sin scroll horizontal", async () => {
  const hoy = vta("v1", "María Pérez"), viejo = vta("v2", "Ana Díaz", {ts: Date.now() - 3 * 864e5});
  const cer = vta("v3", "Beto Cerrado", {cicloId: "c1"});
  const {page, close} = await abrir({ventas: [hoy, viejo, cer], viewport: {width: 360, height: 740}});
  try {
    assert.equal(await page.locator(".mc-sale").count(), 2);
    await page.click('[data-v="hoy"]');
    assert.equal(await page.locator(".mc-sale").count(), 2);
    await page.click('[data-v="todas"]');
    assert.equal(await page.locator(".mc-sale").count(), 3);
    assert.ok(await page.locator(".mc-sale:has-text('Cerrada') [data-rest]").isDisabled());
    assert.equal(await page.getAttribute('a[href^="https://wa.me/554799980338"]', "target"), "_blank");
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.click("#mc-tuto");
    assert.ok(await page.isVisible(".tuto"));
  } finally { await close(); }
});
