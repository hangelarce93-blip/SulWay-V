import test from 'node:test';
import assert from 'node:assert/strict';
import {openApp} from './helpers.mjs';

test("shell móvil y escritorio sin scroll horizontal, fuentes cargadas", async () => {
  for (const vp of [{width:360,height:740},{width:1440,height:900}]) {
    const {page, close} = await openApp({viewport: vp});
    try {
      await page.waitForSelector(".glass");
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      assert.equal(await page.evaluate(() => document.fonts.check("16px Inter")), true);
    } finally { await close(); }
  }
});
test("reducir animaciones quita el blur", async () => {
  const {page, close} = await openApp({reducedMotion: true});
  try {
    await page.waitForSelector(".glass");
    const bf = await page.$eval(".glass", e => getComputedStyle(e).backdropFilter);
    assert.ok(!bf || bf === "none");
  } finally { await close(); }
});
test("sesión coord: nav, estado de conexión y vista vacía sin errores", async () => {
  const errs = [];
  const {page, close} = await openApp({storage: {sw7_sesion: JSON.stringify({codigo: "A1", nombre: "Lucas", rol: "coord"})}});
  page.on("pageerror", e => errs.push(e.message));
  try {
    await page.waitForSelector(".nav button");
    assert.equal(await page.locator(".nav button").count(), 2);
    assert.equal(await page.textContent("#dt"), "Guardado en la nube");
    assert.equal(await page.textContent("#quien"), "Lucas");
    await page.click("[data-go=salidas]");
    await page.waitForSelector("#view .empty");
    assert.equal(await page.locator("#view .empty").count(), 1);
    assert.deepEqual(errs, []);
  } finally { await close(); }
});
test("sesión gerencia: tres pestañas y Salir", async () => {
  const {page, close} = await openApp({storage: {sw7_sesion: JSON.stringify({codigo: "G", nombre: "Bianca", rol: "gerencia"})}});
  try {
    await page.waitForSelector(".nav button");
    assert.equal(await page.locator(".nav button").count(), 3);
    assert.equal(await page.textContent("#salir"), "Salir");
  } finally { await close(); }
});
test("gerencia no guarda nada en el celular: la barra dice Conectado o Sin internet (como v8.3)", async () => {
  const {page, context, close} = await openApp({storage: {sw7_sesion: JSON.stringify({codigo: "G", nombre: "Bianca", rol: "gerencia"})}});
  try {
    await page.waitForSelector(".nav button");
    assert.equal(await page.textContent("#dt"), "Conectado");
    assert.equal(await page.locator("button.conn").count(), 0, "gerencia no tiene Mi control: el estado no es un botón");
    await context.setOffline(true);
    await page.waitForFunction(() => document.getElementById("dt").textContent === "Sin internet");
    assert.match(await page.getAttribute("#dot", "class"), /err/);
    await context.setOffline(false);
    await page.waitForFunction(() => document.getElementById("dt").textContent === "Conectado");
  } finally { await close(); }
});
test("el fondo con malla se ve (esquina superior izquierda distinta de la base)", async () => {
  const {page, close} = await openApp({viewport: {width: 360, height: 740}, storage: {sw7_sesion: JSON.stringify({codigo: "A1", nombre: "Lucas Fernández de la Vega Larga", rol: "coord"})}});
  try {
    await page.waitForSelector(".nav button");
    await page.waitForTimeout(300);
    const png = await page.screenshot({clip: {x: 40, y: 120, width: 1, height: 1}});
    // el píxel debe diferir de la base #070d0a: tomamos el color vía canvas
    const px = await page.evaluate(async b64 => {
      const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
      const c = document.createElement('canvas'); c.width = c.height = 1; const x = c.getContext('2d'); x.drawImage(img, 0, 0);
      return Array.from(x.getImageData(0, 0, 1, 1).data);
    }, png.toString('base64'));
    assert.ok(Math.abs(px[1] - 0x0d) > 6 || Math.abs(px[0] - 0x07) > 6, 'píxel igual a la base: ' + px);
    if (process.env.SHOT) await page.screenshot({path: process.env.SHOT + "/shell-fondo.png"});
  } finally { await close(); }
});

test("el logo conserva su proporción (cabecera y login)", async () => {
  const check = async (page, sel) => {
    await page.waitForSelector(sel);
    await page.waitForFunction(s => document.querySelector(s).complete && document.querySelector(s).naturalWidth > 0, sel);
    const r = await page.$eval(sel, e => ({n: e.naturalWidth / e.naturalHeight, c: e.clientWidth / e.clientHeight}));
    assert.ok(Math.abs(r.n - r.c) < 0.05, sel + ' deformado: ' + JSON.stringify(r));
  };
  let app = await openApp({viewport: {width: 360, height: 740}, storage: {sw7_sesion: JSON.stringify({codigo: "A1", nombre: "Lucas", rol: "coord"})}});
  try { await check(app.page, '.top .lgo'); } finally { await app.close(); }
  app = await openApp({viewport: {width: 360, height: 740}});
  try { await check(app.page, '.lgx'); } finally { await app.close(); }
});

const SES = {coord: {codigo: "A1", nombre: "Lucas Fernández de la Vega Larga", rol: "coord"}, gerencia: {codigo: "G1", nombre: "Bianca Rodrigues de Albuquerque", rol: "gerencia"}};
const inter = (a, b) => !(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y);
for (const rol of ["coord", "gerencia"]) for (const [w, h] of [[900, 800], [1024, 768], [1280, 800]]) {
  test("pestañas arriba sin solapar " + rol + " " + w, async () => {
    const {page, close} = await openApp({viewport: {width: w, height: h}, reducedMotion: true, storage: {sw7_sesion: JSON.stringify(SES[rol])}, fixtures: {sync: {ok: true}, panel: {ok: false}, semana: {ok: false}, gestion: {ok: false}}});
    try {
      await page.waitForSelector(".nav button");
      const nv = await page.locator(".nav").boundingBox(), hd = await page.locator("header.top").boundingBox();
      assert.ok(nv.y >= hd.y - 1 && nv.y + nv.height <= hd.y + hd.height + 1, "nav dentro del encabezado");
      for (const sel of [".who", ".top .btn", ".top .lgo"]) assert.equal(inter(nv, await page.locator(sel).boundingBox()), false, "solapa " + sel);
      if (process.env.SHOT) await page.screenshot({path: process.env.SHOT + "/hdr-" + w + "-" + rol + ".png", clip: {x: 0, y: 0, width: w, height: 120}});
    } finally { await close(); }
  });
}
test("en celular la navegación sigue abajo", async () => {
  const {page, close} = await openApp({viewport: {width: 390, height: 844}, reducedMotion: true, storage: {sw7_sesion: JSON.stringify(SES.coord)}, fixtures: {sync: {ok: true}}});
  try {
    await page.waitForSelector(".nav button");
    const nv = await page.locator(".nav").boundingBox();
    assert.ok(nv.y + nv.height >= 844 - 1 && nv.y > 700);
  } finally { await close(); }
});
test("si la app no arranca, muestra la barra de error para mandarle a Ángel (como v8.3)", async () => {
  const {page, context, close} = await openApp();
  try {
    await page.waitForSelector("#codigo");
    assert.equal(await page.locator("#errbar").count(), 0);
    const login = u => u.pathname.endsWith("/js/ui/login.js");
    // un archivo con un error de sintaxis
    await context.route(login, r => r.fulfill({contentType: "text/javascript", body: "export function render( {"}));
    await page.reload();
    await page.waitForSelector("#errbar");
    assert.match(await page.textContent("#errbar"), /^Error al abrir la app: .+\. Mandale una captura de esto a Ángel\. Mozilla/);
    // un archivo que no llega
    await context.unroute(login);
    await context.route(login, r => r.fulfill({status: 404, body: "no"}));
    await page.reload();
    await page.waitForSelector("#errbar");
    assert.match(await page.textContent("#errbar"), /^Error al abrir la app: no se pudo cargar js\/app\.js\. Mandale una captura/);
  } finally { await close(); }
});
test("el coordinador nunca baja Tablero, Historial ni Gestión (ni su CSS)", async () => {
  const {page, close} = await openApp({fixtures: {login: {ok: true, nombre: "Lucas", rol: "coord", com: {tipo: "pct", valor: 10}}, sync: {ok: true}}});
  const pedidos = [];
  page.on("request", r => pedidos.push(new URL(r.url()).pathname));
  try {
    await page.waitForSelector("#codigo");
    await page.fill("#codigo", "31072002");
    await page.click("#entrar");
    await page.waitForSelector(".nav button");
    await page.evaluate(() => document.querySelectorAll(".tuto").forEach(t => t.remove()));
    await page.click("[data-go=salidas]");
    await page.click("[data-go=micontrol]");
    await page.click("[data-go=venta]");
    await page.reload();
    await page.waitForSelector(".nav button");
    await page.waitForTimeout(500);
    const ger = /\/(tablero|historial|gerencia)\.(js|css)$|\/gestion(\/|\.css$)/;
    assert.ok(pedidos.some(p => /\/vender\.js$/.test(p)), "no se registraron pedidos");
    assert.deepEqual(pedidos.filter(p => ger.test(p)), []);
  } finally { await close(); }
});
test("la gerencia baja sus pantallas y su CSS al entrar", async () => {
  const {page, close} = await openApp({storage: {sw7_sesion: JSON.stringify({codigo: "G", nombre: "Bianca", rol: "gerencia"})}});
  try {
    await page.waitForSelector(".gr-page");
    const css = await page.evaluate(() => [...document.styleSheets].map(s => (s.href || "").split("/").pop()));
    assert.ok(css.includes("gerencia.css") && css.includes("gestion.css"), css.join(","));
    await page.click("[data-go=gestion]");
    await page.waitForSelector(".gs-page");
  } finally { await close(); }
});
for (const [qué, archivo] of [["el código", "/js/ui/tablero.js"], ["el CSS", "/css/gestion.css"]]) test("si no llega " + qué + " de las pantallas de gerencia, se avisa y Reintentar las abre", async () => {
  const {page, context, close} = await openApp();
  const tab = u => u.pathname.endsWith(archivo);
  try {
    await page.waitForSelector("#codigo");
    await context.route(tab, r => r.abort("failed"));
    await page.evaluate(() => localStorage.setItem("sw7_sesion", JSON.stringify({codigo: "G", nombre: "Bianca", rol: "gerencia"})));
    await page.evaluate(() => localStorage.setItem("sw9_tuto_bianca", "1"));
    await page.reload();
    await page.waitForSelector("#view >> text=No se pudo abrir esta pantalla");
    assert.equal(await page.locator("#errbar").count(), 0);
    await context.unroute(tab);
    await page.click("#view >> text=Reintentar");
    await page.waitForSelector(".gr-bento");
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector(".gr-bento")).display), "grid");
    assert.equal(await page.evaluate(() => [...document.styleSheets].filter(s => /gestion\.css$/.test(s.href || "")).length), 1);
  } finally { await close(); }
});
test("si las pantallas de gerencia fallan dos veces, el botón pasa a Recargar y recarga la app", async () => {
  const {page, context, close} = await openApp();
  const tab = u => u.pathname.endsWith("/js/ui/tablero.js");
  try {
    await page.waitForSelector("#codigo");
    await context.route(tab, r => r.abort("failed"));
    await page.evaluate(() => { localStorage.setItem("sw7_sesion", JSON.stringify({codigo: "G", nombre: "Bianca", rol: "gerencia"})); localStorage.setItem("sw9_tuto_bianca", "1"); });
    await page.reload();
    await page.waitForSelector("#view >> text=No se pudo abrir esta pantalla");
    await page.click("#view >> text=Reintentar");
    await page.waitForSelector("#view >> button:has-text('Recargar')");
    assert.equal(await page.locator("#view >> text=Reintentar").count(), 0);
    await context.unroute(tab);
    await page.evaluate(() => { window.__antes = 1; });
    await Promise.all([page.waitForEvent("load"), page.click("#view >> text=Recargar")]);
    assert.equal(await page.evaluate(() => window.__antes), undefined, "no recargó");
    await page.waitForSelector(".gr-bento");
  } finally { await close(); }
});
test("mientras bajan las pantallas de gerencia se ve Cargando… y la pestaña marcada (sin animación con movimiento reducido)", async () => {
  const {page, context, close} = await openApp({reducedMotion: true});
  let soltar;
  const espera = new Promise(r => { soltar = r; });
  const tab = u => u.pathname.endsWith("/js/ui/tablero.js");
  try {
    await page.waitForSelector("#codigo");
    await context.route(tab, async r => { await espera; await r.continue(); });
    await page.evaluate(() => { localStorage.setItem("sw7_sesion", JSON.stringify({codigo: "G", nombre: "Bianca", rol: "gerencia"})); localStorage.setItem("sw9_tuto_bianca", "1"); });
    await page.reload();
    await page.waitForSelector("#view .vload");
    assert.match(await page.textContent("#view .vload"), /Cargando…/);
    assert.equal(await page.getAttribute("#view", "aria-busy"), "true");
    assert.match(await page.getAttribute('.nav [data-go="tablero"]', "class"), /\bon\b/);
    await page.click('.nav [data-go="historial"]');
    assert.match(await page.getAttribute('.nav [data-go="historial"]', "class"), /\bon\b/);
    assert.doesNotMatch(await page.getAttribute('.nav [data-go="tablero"]', "class"), /\bon\b/);
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector("#view .vload i")).animationName), "none");
    soltar();
    await page.waitForSelector(".gr-hist");
    assert.equal(await page.locator("#view .vload").count(), 0);
    assert.equal(await page.getAttribute("#view", "aria-busy"), null);
  } finally { soltar(); await close(); }
});
