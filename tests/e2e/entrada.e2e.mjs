import test from 'node:test';
import assert from 'node:assert/strict';
import {openApp, loadFixture, URL_SCRIPT} from './helpers.mjs';

const COORD = {sw7_sesion: JSON.stringify({codigo: "A1", nombre: "Lucas", rol: "coord"})};

async function entrar(page, cod = "31072002") {
  await page.waitForSelector("#codigo");
  await page.fill("#codigo", cod);
  await page.click("#entrar");
}

test("intro una vez por día", async () => {
  const {page, close} = await openApp();
  try {
    assert.ok(await page.isVisible("#intro"));
    await page.waitForSelector("#codigo");
    assert.equal(await page.isVisible("#intro"), false);
    await page.reload();
    await page.waitForSelector("#codigo");
    assert.equal(await page.locator("#intro").count(), 0);
  } finally { await close(); }
});

test("primer ingreso muestra tutorial y se puede saltar", async () => {
  const {page, close} = await openApp({fixtures: {login: loadFixture("login-coord"), sync: loadFixture("sync")}});
  try {
    await entrar(page);
    await page.waitForSelector(".tuto");
    assert.equal(await page.locator(".tuto .dots i").count(), 5);
    await page.click(".tuto >> text=Siguiente");
    assert.match(await page.textContent(".tuto h2"), /Elegí qué compró/);
    await page.click("text=Saltar");
    assert.equal(await page.locator(".tuto").count(), 0);
    assert.ok(await page.isVisible(".nav >> text=Vender"));
    assert.ok(await page.isVisible(".nav >> text=Salidas"));
    await page.reload();
    await page.waitForSelector(".nav button");
    assert.equal(await page.locator(".tuto").count(), 0);
  } finally { await close(); }
});

test("tutorial gerencia: 3 tarjetas y Empezar", async () => {
  const {page, close} = await openApp({fixtures: {login: loadFixture("login-gerencia")}});
  try {
    await entrar(page);
    await page.waitForSelector(".tuto");
    assert.equal(await page.locator(".tuto .dots i").count(), 3);
    await page.click(".tuto >> text=Siguiente"); await page.click(".tuto >> text=Siguiente");
    await page.click("text=Empezar");
    assert.equal(await page.locator(".tuto").count(), 0);
  } finally { await close(); }
});

test("sesión de v8.3 entra directo y sincroniza", async () => {
  const {page, calls, close} = await openApp({storage: COORD, fixtures: {sync: loadFixture("sync")}});
  try {
    await page.waitForSelector(".nav button");
    assert.equal(await page.locator("#codigo").count(), 0);
    await page.waitForFunction(() => localStorage.getItem("sw7_precios"));
    assert.ok(calls.some(c => c.accion === "sync" && c.codigo === "A1"));
    assert.ok(JSON.parse(await page.evaluate(() => localStorage.getItem("sw7_precios"))).length > 3);
  } finally { await close(); }
});

test("sync escribe cronograma y hoteles; sesión v8.3 ve el tutorial una vez", async () => {
  const {page, close} = await openApp({storage: COORD, tuto: true, fixtures: {sync: loadFixture("sync")}});
  try {
    await page.waitForSelector(".tuto");
    await page.keyboard.press("Escape");
    assert.equal(await page.locator(".tuto").count(), 0);
    await page.waitForFunction(() => localStorage.getItem("sw7_crof") && localStorage.getItem("sw7_hot"));
    const [cro, hot] = await page.evaluate(() => [JSON.parse(localStorage.getItem("sw7_crof")), JSON.parse(localStorage.getItem("sw7_hot"))]);
    assert.ok(cro.length > 0 && cro[0].a && hot.length > 0);
    assert.equal(await page.evaluate(() => localStorage.getItem("sw9_tuto_lucas")), "1");
  } finally { await close(); }
});

test("login y primer sync con la misma comisión: sin toast de comisión; Escape tras expulsión no marca tutorial", async () => {
  const lg = loadFixture("login-coord"); lg.com = {tipo: "tabla", valor: 0, tabla: {reglas: {"Interpraias": 5}, precios: {}}};
  const sy = loadFixture("sync"); sy.com = lg.com;
  let sync = sy;
  const {page, calls, close} = await openApp({fixtures: {login: lg, sync: () => sync}});
  try {
    await entrar(page);
    await page.waitForSelector(".tuto");
    await page.waitForFunction(() => localStorage.getItem("sw7_sesion"));
    await page.waitForTimeout(600);
    assert.ok(calls.some(c => c.accion === "sync"));
    assert.ok(!/comisi/i.test(await page.evaluate(() => (document.getElementById("ts") || {}).textContent || "")));
    sync = {ok: false, error: "codigo"};
    await page.evaluate(() => import("./js/app.js").then(m => m.state.queue.flush()));
    await page.evaluate(() => dispatchEvent(new Event("online")));
    await page.waitForSelector("#codigo");
    assert.equal(await page.locator(".tuto").count(), 0);
    await page.keyboard.press("Escape");
    assert.equal(await page.evaluate(() => localStorage.getItem("sw9_tuto_lucas")), null);
  } finally { await close(); }
});

test(".stagger: hijos con animation-delay creciente (60 ms)", async () => {
  const {page, close} = await openApp();
  try {
    await page.waitForSelector(".login.stagger");
    const d = await page.$$eval(".login.stagger>*", els => els.map(e => parseFloat(getComputedStyle(e).animationDelay)));
    assert.ok(d.length >= 4);
    for (let i = 1; i < d.length; i++) assert.ok(d[i] > d[i - 1], d.join());
    assert.ok(Math.abs(d[1] - d[0] - 0.06) < 0.005);
  } finally { await close(); }
});

test("sin animaciones: .stagger no anima con reducedMotion", async () => {
  const {page, close} = await openApp({reducedMotion: true});
  try {
    await page.waitForSelector(".login.stagger");
    assert.equal(await page.$eval(".login.stagger>*", e => getComputedStyle(e).animationName), "none");
  } finally { await close(); }
});

test("sesión guardada sin conexión arranca desde caché", async () => {
  const {page, close} = await openApp({storage: {...COORD, sw7_precios: "[]"}, offline: true});
  try {
    await page.waitForSelector(".nav button");
    assert.equal(await page.textContent("#quien"), "Lucas");
  } finally { await close(); }
});

test("código vencido, incorrecto y sin conexión", async () => {
  let r = {ok: false, error: "vencido"};
  const {page, context, close} = await openApp({fixtures: {login: () => r}});
  try {
    await entrar(page);
    await page.waitForSelector(".toast.on");
    assert.equal(await page.textContent("#ts"), "Ese código ya venció");
    r = {ok: false, error: "codigo"};
    await page.waitForTimeout(100);
    await page.click("#entrar");
    await page.waitForFunction(() => document.getElementById("ts").textContent === "Código incorrecto");
    await context.route(u => u.href.startsWith(URL_SCRIPT), route => route.abort());
    await page.click("#entrar");
    await page.waitForFunction(() => document.getElementById("ts").textContent === "Sin conexión: la primera vez necesitás internet para entrar");
    assert.equal(await page.evaluate(() => localStorage.getItem("sw7_sesion")), null);
  } finally { await close(); }
});

test("ⓘ del código explica el formato", async () => {
  const {page, close} = await openApp();
  try {
    await page.waitForSelector("#codigo");
    await page.click(".ii");
    assert.match(await page.textContent(".sheet"), /31072002/);
  } finally { await close(); }
});

test("tutorial: show(force) lo vuelve a abrir", async () => {
  const {page, close} = await openApp({storage: {...COORD, sw9_tuto_lucas: "1"}});
  try {
    await page.waitForSelector(".nav button");
    assert.equal(await page.locator(".tuto").count(), 0);
    const m = await page.evaluate(async () => { const t = await import("./js/ui/tutorial.js"); t.show({nombre: "Lucas", rol: "coord"}, {force: true}); return document.querySelectorAll(".tuto").length; });
    assert.equal(m, 1);
  } finally { await close(); }
});

const shotPath = n => process.env.SHOT + "/entrada-" + n;
test("capturas de login y tutorial (SHOT)", {skip: !process.env.SHOT}, async () => {
  const {page, close} = await openApp({viewport: {width: 360, height: 740}, fixtures: {login: loadFixture("login-coord"), sync: loadFixture("sync")}});
  try {
    await page.waitForSelector("#codigo"); await page.waitForTimeout(300);
    await page.screenshot({path: shotPath("login.png")});
    await entrar(page); await page.waitForSelector(".tuto"); await page.waitForTimeout(500);
    await page.screenshot({path: shotPath("tuto.png")});
  } finally { await close(); }
});

test("login: la nota vacía de #lnote no se ve fuera de modo prueba", async () => {
  const {page, close} = await openApp();
  try {
    await page.waitForSelector("#codigo");
    assert.equal(await page.isVisible("#lnote"), false);
  } finally { await close(); }
});

test("al entrar normaliza lo guardado como v8.3: comisión con mkCom y presentes de más de 10 días borrados", async () => {
  const d = n => { const x = new Date(); x.setDate(x.getDate() + n); return x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0") + "-" + String(x.getDate()).padStart(2, "0"); };
  // comisión por atractivo tal como la guardaba el login de v8.3 (claves sin normalizar)
  const com = {tipo: "tabla", valor: 0, tabla: {reglas: {"Cristo Luz": {a: {v: 10, t: "R$"}}}, precios: {"Cristo Luz": {a: 90, ni: 45, my: 45}}}};
  const venta = {id: "v1", ts: Date.now(), nombre: "Ana", hotel: "Sagres", hab: "1", tel: "", A: 2, N: 0, S: 0, items: [{n: "Cristo Luz", p: 180}], total: 180, metodo: "Pix", cobrado: false, pagado: 0, anulada: false, cicloId: null};
  const pres = {[d(-11) + "|mariscal|v0|Mariscal"]: 1, [d(-2) + "|mariscal|v1|Mariscal"]: 2};
  const {page, close} = await openApp({storage: {sw7_sesion: JSON.stringify({codigo: "A1", nombre: "Lucas", rol: "coord", com}),
    sw7_lucas_ventas: JSON.stringify([venta]), sw7_lucas_pres: JSON.stringify(pres)}, fixtures: {sync: {ok: true}}, reducedMotion: true});
  try {
    await page.waitForSelector(".nav button");
    const p = await page.evaluate(() => JSON.parse(localStorage.getItem("sw7_lucas_pres")));
    assert.deepEqual(Object.keys(p), [d(-2) + "|mariscal|v1|Mariscal"]);
    await page.click('[data-go="micontrol"]');
    await page.waitForSelector(".mc-sale");
    assert.match(await page.textContent(".mc-sale .mc-tot"), /Comisión por atractivo: R\$ 20/);
  } finally { await close(); }
});
