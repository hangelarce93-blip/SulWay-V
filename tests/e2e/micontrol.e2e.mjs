import test from 'node:test';
import assert from 'node:assert/strict';
import {openApp} from './helpers.mjs';

const COORD = {sw7_sesion: JSON.stringify({codigo: "A1", nombre: "Lucas", rol: "coord", com: {tipo: "pct", valor: 10}})};
const K = "sw7_lucas_";
const vta = (id, nombre, extra = {}) => Object.assign({
  id, ts: Date.now(), nombre, hotel: "Ilha da Madeira", hab: "304", tel: "554799980338", A: 2, N: 0, S: 0, total: 200, cobrado: false, pagado: 50, metodo: "Pix", anulada: false, cicloId: null,
  items: [{n: "Mariscal", p: 200}]}, extra);

async function abrir({ventas, ciclos, q, fixtures = {}, viewport, storage = {}, dsf, netFail} = {}) {
  const st = Object.assign({[K + "ventas"]: JSON.stringify(ventas || [vta("v1", "María Pérez")])}, COORD, storage);
  if (ciclos) st[K + "ciclos"] = JSON.stringify(ciclos);
  if (q) st[K + "q"] = JSON.stringify(q);
  const app = await openApp({storage: st, viewport, reducedMotion: true, deviceScaleFactor: dsf, netFail,
    fixtures: Object.assign({sync: {ok: true}, guardar: {ok: true}, ciclo: {ok: true}}, fixtures)});
  await app.page.waitForSelector('[data-go="micontrol"]');
  await app.page.click('[data-go="micontrol"]');
  await app.page.waitForSelector(".mc-page");
  return app;
}
const until = async (f, ms = 4000) => { const t = Date.now(); while (!f()) { if (Date.now() - t > ms) throw new Error('timeout'); await new Promise(r => setTimeout(r, 25)); } };
/* la cola terminó el envío en curso (si no, flush() devuelve ese mismo envío y no intenta de nuevo) */
const quieta = page => page.waitForFunction(() => import("./js/app.js").then(m => !m.state.queue.enviando()));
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
    await until(() => calls.some(x => x.accion === "ciclo") && calls.some(x => x.accion === "guardar"));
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

test("error del servidor: punto rojo con el motivo; a la 3.ª falla queda en Mi control con Reintentar y la cola sigue", async () => {
  const v1 = vta("v1", "María Pérez"), v2 = vta("v2", "Juan Gómez");
  let roto = true;
  const {page, calls, close} = await abrir({ventas: [v1, v2], q: [{tipo: "venta", id: "v1", codigo: "A1", venta: v1}, {tipo: "venta", id: "v2", codigo: "A1", venta: v2}],
    fixtures: {guardar: b => roto && b.venta.id === "v1" ? {ok: false, error: "Exception: TypeError"} : {ok: true}}});
  try {
    const intentos = () => calls.filter(c => c.accion === "guardar" && c.venta.id === "v1").length;
    await until(() => intentos() === 1);
    await page.waitForFunction(() => document.getElementById("dt").textContent === "2 por subir · error del servidor");
    assert.equal(await page.getAttribute("#dot", "class"), "dot err");
    assert.ok(!/No se pudo subir/.test(await page.textContent("#mc-q")), "todavía no está marcada");
    for (const n of [2, 3]) { await quieta(page); await page.evaluate(() => dispatchEvent(new Event("online"))); await until(() => intentos() === n); }
    await page.waitForFunction(() => /No se pudo subir: María Pérez\s*error del servidor/.test(document.querySelector("#mc-q").textContent));
    await until(() => calls.some(c => c.accion === "guardar" && c.venta.id === "v2"));
    await page.waitForFunction(() => document.getElementById("dt").textContent === "1 sin subir · revisá");
    const q = await page.evaluate(k => JSON.parse(localStorage.getItem(k)), K + "q");
    assert.deepEqual(q.map(x => [x.id, x.err]), [["v1", "servidor"]], "nunca se descarta");
    await quieta(page);
    await page.evaluate(() => dispatchEvent(new Event("online")));
    await page.waitForTimeout(300);
    assert.equal(intentos(), 3, "marcada: no se manda sola");
    roto = false;
    await page.click("[data-retry]");
    await page.waitForFunction(k => JSON.parse(localStorage.getItem(k)).length === 0, K + "q");
    await page.waitForFunction(() => document.getElementById("dt").textContent === "Guardado en la nube");
  } finally { await close(); }
});

test("sin red con señal (fetch falla): punto rojo 'sin internet' y nunca se marca", async () => {
  const v1 = vta("v1", "María Pérez");
  const {page, calls, close} = await abrir({ventas: [v1], q: [{tipo: "venta", id: "v1", codigo: "A1", venta: v1}], netFail: true});
  try {
    await page.waitForFunction(() => document.getElementById("dt").textContent === "1 por subir · sin internet");
    assert.equal(await page.getAttribute("#dot", "class"), "dot err");
    for (let i = 0; i < 4; i++) { const n = calls.length; await page.evaluate(() => dispatchEvent(new Event("online"))); await until(() => calls.length > n); }
    await page.waitForTimeout(200);
    assert.ok(!/No se pudo subir/.test(await page.textContent("#mc-q")));
    const q = await page.evaluate(k => JSON.parse(localStorage.getItem(k)), K + "q");
    assert.equal(q.length, 1); assert.equal("err" in q[0], false);
  } finally { await close(); }
});

test("Salir con solo ventas que no se pudieron subir: pide confirmar, sale y la cola queda en el celular", async () => {
  const v = vta("v1", "María Pérez");
  const {page, close} = await abrir({ventas: [v], q: [{tipo: "venta", id: "v1", codigo: "A1", venta: v, err: "datos", errTs: 1}], fixtures: {guardar: {ok: false, error: "datos"}}});
  try {
    await page.waitForFunction(() => /No se pudo subir: María Pérez/.test(document.body.textContent));
    await page.click("#mc-salir");
    await page.waitForSelector(".sheet");
    assert.match(await page.textContent(".sheet"), /Hay 1 venta que no se pudo subir\. Queda guardada en este celular y se sube cuando vuelvas a entrar/);
    await page.click(".sheet [data-x]");
    assert.ok(await page.isVisible(".mc-page"), "Volver no sale");
    assert.notEqual(await page.evaluate(() => localStorage.getItem("sw7_sesion")), null);
    await page.click("#mc-salir");
    // la prueba vuelve a cargar la sesión en cada recarga: lo guardado se mira justo al salir de la página
    await page.evaluate(k => addEventListener("pagehide", () => sessionStorage.setItem("alSalir", JSON.stringify({
      ses: localStorage.getItem("sw7_sesion"), q: JSON.parse(localStorage.getItem(k + "q")), v: JSON.parse(localStorage.getItem(k + "ventas"))}))), K);
    await Promise.all([page.waitForEvent("framenavigated"), page.click(".sheet [data-ok]")]);
    await page.waitForSelector("nav");
    const st = await page.evaluate(() => JSON.parse(sessionStorage.getItem("alSalir")));
    assert.equal(st.ses, "null", "salir borra la sesión");
    assert.deepEqual(st.q.map(x => x.id), ["v1"]);
    assert.deepEqual(st.v.map(x => x.id), ["v1"]);
  } finally { await close(); }
});

test("Salir con cambios pendientes de subir sigue bloqueado, con el motivo correcto", async () => {
  const v = vta("v1", "María Pérez");
  const sinRed = await abrir({ventas: [v], q: [{tipo: "venta", id: "v1", codigo: "A1", venta: v}], netFail: true});
  try {
    const {page} = sinRed;
    await page.waitForFunction(() => /sin internet/.test(document.getElementById("dt").textContent));
    await page.click("#mc-salir");
    await page.waitForFunction(() => /Hay 1 cambio sin subir\. Esperá a tener internet para salir/.test(document.getElementById("ts").textContent));
    assert.equal(await page.locator(".sheet").count(), 0);
    assert.ok(await page.isVisible(".mc-page"));
  } finally { await sinRed.close(); }
  const conRed = await abrir({ventas: [v], q: [{tipo: "venta", id: "v1", codigo: "A1", venta: v}], fixtures: {guardar: {ok: false, error: "boom"}}});
  try {
    const {page} = conRed;
    await page.waitForFunction(() => /error del servidor/.test(document.getElementById("dt").textContent));
    await page.click("#mc-salir");
    await page.waitForFunction(() => /Todavía hay 1 cambio por subir\. Esperá un momento y probá de nuevo/.test(document.getElementById("ts").textContent));
    assert.ok(await page.isVisible(".mc-page"));
    assert.notEqual(await page.evaluate(() => localStorage.getItem("sw7_sesion")), null);
  } finally { await conRed.close(); }
});

test("si el código vence con una hoja abierta, la hoja se cierra con la expulsión", async () => {
  let sync = {ok: true};
  const {page, close} = await abrir({fixtures: {sync: () => sync}});
  try {
    await page.click("[data-c]");
    await page.waitForSelector(".sov");
    sync = {ok: false, error: "vencido"};
    await page.evaluate(() => dispatchEvent(new Event("online")));
    await page.waitForSelector("#codigo");
    assert.equal(await page.locator(".sov").count(), 0);
    assert.match(await page.textContent("#ts"), /venció/);
  } finally { await close(); }
});

test("rechazo por autorización: el código se borra de la cola y Reintentar lo vuelve a pedir antes de mandar", async () => {
  const v = vta("v1", "María Pérez", {editada: true, autorizo: "Bianca"});
  const {page, calls, close} = await abrir({ventas: [v], q: [{tipo: "venta", id: "v1", codigo: "A1", venta: v, auth: {codigo: "31072002", motivo: "Corrige el hotel"}}],
    fixtures: {guardar: b => b.auth && b.auth.codigo === "12345" ? {ok: true} : {ok: false, error: "autorizacion"}, autorizar: b => b.auth.codigo === "12345" ? {ok: true, nombre: "Carlos"} : {ok: false}}});
  try {
    const guardar = () => calls.filter(c => c.accion === "guardar");
    await page.waitForFunction(() => /No se pudo subir: María Pérez\s*falta la autorización/.test(document.querySelector("#mc-q").textContent));
    const q = await page.evaluate(k => JSON.parse(localStorage.getItem(k)), K + "q");
    assert.equal(q[0].err, "autorizacion");
    assert.equal("auth" in q[0], false, "el código de gerencia no queda guardado");
    assert.equal(guardar().length, 1);
    await page.click("[data-retry]");
    await page.waitForSelector(".sheet #acod");
    await page.click(".sheet [data-x]");
    await page.waitForTimeout(300);
    assert.equal(guardar().length, 1, "sin autorizar no se manda");
    assert.match(await page.textContent("#mc-q"), /No se pudo subir: María Pérez/);
    await page.click("[data-retry]");
    await page.fill("#acod", "12345");
    await page.fill("#amot", "Lo vio Carlos");
    await page.click("#ovy");
    await page.waitForFunction(k => JSON.parse(localStorage.getItem(k)).length === 0, K + "q");
    assert.deepEqual(guardar().map(c => c.auth), [{codigo: "31072002", motivo: "Corrige el hotel"}, {codigo: "12345", motivo: "Lo vio Carlos"}]);
    assert.ok(!/No se pudo subir/.test(await page.textContent("#mc-q")));
  } finally { await close(); }
});

test("tocar el estado del encabezado ('N sin subir · revisá') abre Mi control", async () => {
  const v = vta("v1", "María Pérez");
  const {page, close} = await abrir({ventas: [v], q: [{tipo: "venta", id: "v1", codigo: "A1", venta: v, err: "datos", errTs: 1}], fixtures: {guardar: {ok: false, error: "datos"}}});
  try {
    await page.click('nav [data-go="venta"]');
    await page.waitForSelector("#vd-nombre");
    const estado = page.getByRole("button", {name: "1 sin subir · revisá. Abrir Mi control"});
    assert.equal(await estado.count(), 1);
    await estado.click();
    await page.waitForSelector(".mc-page");
    assert.match(await page.textContent("#mc-q"), /No se pudo subir: María Pérez/);
  } finally { await close(); }
});

test("cancelar exige motivo", async () => {
  const {page, calls, close} = await abrir();
  try {
    await page.click("[data-c]");
    await page.click(".sheet [data-ok]");
    assert.equal(calls.filter(c => c.accion === "guardar").length, 0);
    assert.ok(await page.isVisible(".sheet"));
    await page.fill("#mc-mot", "ab");
    await page.click(".sheet [data-ok]");
    assert.equal(calls.filter(c => c.accion === "guardar").length, 0);
    await page.fill("#mc-mot", "Se arrepintió");
    await page.click(".sheet [data-ok]");
    await page.waitForFunction(() => /Anulada/.test(document.body.textContent));
    await until(() => calls.some(c => c.accion === "guardar"));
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
    await until(() => calls.filter(c => c.accion === "guardar").length >= 3);
    const g = calls.filter(c => c.accion === "guardar").pop();
    assert.equal(g.venta.tel, "554799980338");
    assert.equal(g.venta.comp, true);
    assert.equal(g.venta.cobrado, true);
    assert.match(await kpi(page, "Pendientes"), /R\$ 0$/);
    assert.match(await page.locator(".mc-k").filter({hasText: "Pendientes"}).locator(".mc-ks").textContent(), /^Nada sin cobrar$/);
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

test("reactivar manda la autorización", async () => {
  const {page, calls, close} = await abrir({ventas: [vta("v1", "María Pérez", {anulada: true, motivo: "x"})], fixtures: {autorizar: {ok: true, nombre: "Bianca"}}});
  try {
    await page.click("[data-r]");
    await page.fill("#acod", "1234");
    await page.fill("#amot", "Fue un error");
    await page.click("#ovy");
    await until(() => calls.some(c => c.accion === "guardar"));
    const g = calls.find(c => c.accion === "guardar");
    assert.equal(g.venta.anulada, false);
    assert.deepEqual(g.auth, {codigo: "1234", motivo: "Fue un error"});
  } finally { await close(); }
});

test("pago parcial desde el cuadro de pago", async () => {
  const {page, calls, close} = await abrir({ventas: [vta("v1", "María Pérez", {cobrado: true, pagado: 200})]});
  try {
    await page.click("[data-p]");
    await page.click('.sheet [data-p="par"]');
    await page.fill("#mc-opm", "260");
    await page.click(".sheet [data-ok]");
    assert.ok(await page.isVisible(".sheet"), "260 no es menos que el total");
    await page.fill("#mc-opm", "60");
    await page.click(".sheet [data-ok]");
    await until(() => calls.some(c => c.accion === "guardar"));
    const g = calls.find(c => c.accion === "guardar");
    assert.equal(g.venta.pagado, 60);
    assert.equal(g.venta.cobrado, false);
    assert.match(await kpi(page, "Pendientes"), /R\$ 140/);
    assert.equal(await page.locator(".mc-k").filter({hasText: "Pendientes"}).locator(".mc-ks").textContent(), "1 venta sin cobrar");
  } finally { await close(); }
});

test("las ventas anuladas también quedan en el ciclo cerrado", async () => {
  const {page, calls, close} = await abrir({ventas: [vta("v1", "María Pérez"), vta("v2", "Ana Díaz", {anulada: true, motivo: "no vino"})]});
  try {
    await page.click("#mc-cerrar");
    await page.click(".sheet [data-ok]");
    await until(() => calls.filter(c => c.accion === "guardar").length === 2 && calls.some(c => c.accion === "ciclo"));
    const id = calls.find(c => c.accion === "ciclo").ciclo.id;
    assert.ok(calls.filter(c => c.accion === "guardar").every(c => c.venta.cicloId === id));
    assert.equal(calls.find(c => c.accion === "ciclo").ciclo.n, 1);
  } finally { await close(); }
});

test("subir la cola no mueve la lista", async () => {
  const L = Array.from({length: 14}, (_, i) => vta("v" + (i + 1), "Pasajero " + (i + 1)));
  let abre; const puerta = new Promise(r => { abre = r; });
  const {page, close} = await abrir({ventas: L, q: [{tipo: "venta", id: "v1", codigo: "A1", venta: L[0]}], fixtures: {guardar: async () => { await puerta; return {ok: true}; }}});
  try {
    await page.waitForSelector(".mc-note");
    await page.evaluate(() => scrollTo(0, 700));
    const topDe = () => page.evaluate(() => { const c = [...document.querySelectorAll(".mc-sale")].find(e => e.getBoundingClientRect().bottom > 120); return c.dataset.id + "|" + Math.round(c.getBoundingClientRect().top); });
    const y0 = await topDe();
    assert.ok(await page.evaluate(() => scrollY) > 300);
    abre();
    await page.waitForFunction(() => !document.querySelector(".mc-note"));
    const y1 = await topDe(), [i0, t0] = y0.split("|"), [i1, t1] = y1.split("|");
    assert.equal(i1, i0); assert.ok(Math.abs(t1 - t0) <= 2, "la tarjeta no se movió: " + y0 + " " + y1);
  } finally { await close(); }
});

test("números grandes no desbordan los cuadros a 360 px", async () => {
  const {page, close} = await abrir({ventas: [vta("v1", "María Pérez", {total: 123456.78, pagado: 123456.78, cobrado: true})], viewport: {width: 360, height: 740}});
  try {
    assert.match(await kpi(page, "Vendido (1)"), /R\$ 123\.456,78/);
    const r = await page.evaluate(() => [...document.querySelectorAll(".mc-k b")].map(b => [b.scrollWidth, b.clientWidth, b.parentElement.clientWidth]));
    assert.equal(r.length, 4);
    r.forEach(([sw, cw]) => assert.ok(sw <= cw, "valor desbordado: " + sw + " > " + cw));
  } finally { await close(); }
});
