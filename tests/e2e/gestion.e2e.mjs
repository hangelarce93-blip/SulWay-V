import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {openApp, isoOffset, URL_SCRIPT} from './helpers.mjs';

const FIX = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../fixtures');
const GESTION = JSON.parse(fs.readFileSync(path.join(FIX, 'gestion.json'), 'utf8'));
const GER = {sw7_sesion: JSON.stringify({codigo: "G1", nombre: "Bianca", rol: "gerencia", com: null, grupo: ""})};
const OK = {ok: true};
const AUTH = {codigo: "31072002", motivo: "Prueba de test"};
const shot = (page, n) => process.env.SHOT ? page.screenshot({path: path.join(process.env.SHOT, n)}) : null;

const fixtures = (extra = {}) => Object.assign({
  gestion: GESTION, autorizar: {ok: true, nombre: "Bianca"},
  coordinador: OK, grupo: OK, cronograma: OK, precios: OK, especial: OK, comisiones: OK, aviso: OK,
  avisoPrueba: {ok: true, aviso: GESTION.aviso, envio: {ok: true}},
}, extra);

async function abrir(opts = {}) {
  const app = await openApp(Object.assign({storage: GER, reducedMotion: true, fixtures: fixtures()}, opts));
  await app.page.click('[data-go="gestion"]');
  await app.page.waitForSelector('.gs-body .gs-hero');
  return app;
}
const tab = (page, k) => page.click('.gs-tab[data-tab="' + k + '"]');
const toastTxt = page => page.textContent("#ts");
async function autorizar(page) {
  await page.fill("#acod", AUTH.codigo);
  await page.fill("#amot", AUTH.motivo);
  await page.click("#ovy");
}
async function llamada(calls, pred) {
  for (let i = 0; i < 100; i++) { const c = calls.find(pred); if (c) return c; await new Promise(r => setTimeout(r, 50)); }
  throw new Error("no llegó la llamada esperada: " + JSON.stringify(calls.map(c => c.accion)));
}
const acc = n => c => c.accion === n && c.accion !== "gestion";
const grupo = async (page, g) => { await tab(page, "grupos"); await page.click('.gs-chips [data-gg="' + g + '"]'); };

test("pasar a la semana siguiente suma 7 días y pide autorización", async () => {
  const {page, calls, close} = await abrir();
  try {
    await grupo(page, "Mundo Andino");
    await page.click('[data-a="sem"]');
    await page.waitForSelector("#acod");
    assert.match(await page.textContent(".sheet h2"), /Pasar Mundo Andino a la semana del/);
    await autorizar(page);
    const c = await llamada(calls, acc("cronograma"));
    assert.ok(calls.some(x => x.accion === "autorizar" && x.auth.codigo === AUTH.codigo), "se validó el código antes");
    assert.equal(c.grupo, "Mundo Andino");
    assert.equal(c.codigo, "G1");
    assert.deepEqual(c.auth, AUTH);
    assert.deepEqual(c.lista, [
      {a: "Mariscal", f: isoOffset(8), h: "08:00", min: 20},
      {a: "Cristo Luz", f: isoOffset(8), h: "19:00", min: ""},
      {a: "Bombinhas en barco", f: isoOffset(9), h: "07:15", min: 20},
      {a: "Oceanic Aquarium", f: isoOffset(5), h: "10:00", min: ""},
      {a: "Interpraias", f: isoOffset(6), h: "10:00", min: 12},
    ]);
    await page.waitForFunction(() => /Semana nueva cargada/.test(document.querySelector("#ts").textContent));
  } finally { await close(); }
});

test("alta de coordinador con grupo", async () => {
  const {page, calls, close} = await abrir();
  try {
    await page.click('[data-a="alta"]');
    await page.fill("#gs-nom", "Joaquín");
    await page.fill("#gs-cod", "31072002");
    await page.selectOption("#gs-gru", "CST 15/12");
    await page.fill("#gs-val", "10");
    await page.click("#gs-ok");
    await autorizar(page);
    const c = await llamada(calls, acc("coordinador"));
    assert.deepEqual(c, {accion: "coordinador", codigo: "G1", alta: true, nombre: "Joaquín", nuevoCodigo: "31072002", tipo: "pct", valor: 10, desde: isoOffset(0), hasta: isoOffset(7), grupo: "CST 15/12", auth: AUTH});
  } finally { await close(); }
});

test("precios sin guardar bloquean el cambio de pestaña", async () => {
  const {page, calls, close} = await abrir();
  try {
    await tab(page, "precios");
    await page.waitForSelector('[data-gi="0"][data-k="a"]');
    assert.equal(await page.locator('[data-a="psave"]').isDisabled(), true);
    await page.fill('[data-gi="0"][data-k="a"]', "110");
    assert.equal(await page.locator('[data-a="psave"]').isDisabled(), false);
    await tab(page, "mas");
    assert.match(await toastTxt(page), /precios sin guardar/);
    assert.equal(await page.getAttribute('.gs-tab[data-tab="precios"]', "aria-selected"), "true");
    // guardar manda la lista editada
    await page.click('[data-a="psave"]');
    await autorizar(page);
    const c = await llamada(calls, acc("precios"));
    const esperado = JSON.parse(JSON.stringify(GESTION.precios)); esperado[0].a = 110;
    assert.deepEqual(c, {accion: "precios", codigo: "G1", lista: esperado, auth: AUTH});
    // ya guardado: deja cambiar
    await page.waitForFunction(() => document.querySelector('[data-a="psave"]').disabled);
    await tab(page, "mas");
    await page.waitForSelector(".gs-mas");
  } finally { await close(); }
});

test("crear grupo copiando el cronograma de General", async () => {
  const {page, calls, close} = await abrir();
  try {
    await tab(page, "grupos");
    await page.click('[data-a="gnew"]');
    await page.fill("#gs-gn", "KMB,2");
    await page.selectOption("#gs-gc", "General");
    await page.click("#gs-ok");
    await autorizar(page);
    const c = await llamada(calls, acc("grupo"));
    assert.deepEqual(c, {accion: "grupo", codigo: "G1", op: "crear", nombre: "KMB 2", copiarDe: "General", auth: AUTH});
  } finally { await close(); }
});

test("coordinadores del grupo: guardar y eliminar", async () => {
  const {page, calls, close} = await abrir();
  try {
    await grupo(page, "Patagonia Tours");
    await page.click('[data-gm="Lucas Ferreyra"]');
    await page.click('[data-gm="Camila Duarte"]');
    assert.equal(await page.getAttribute('[data-gm="Camila Duarte"]', "aria-pressed"), "true");
    await page.click('[data-a="gmsave"]');
    await autorizar(page);
    const c = await llamada(calls, acc("grupo"));
    assert.deepEqual(c, {accion: "grupo", codigo: "G1", op: "coords", nombre: "Patagonia Tours", coords: ["Lucas Ferreyra", "Camila Duarte"], auth: AUTH});
    await page.waitForFunction(() => document.querySelector("#ts.on") && /Guardado/.test(document.querySelector("#ts").textContent));
    calls.length = 0;
    await page.waitForSelector('[data-a="gdel"]');
    await page.click('[data-a="gdel"]');
    await autorizar(page);
    const d = await llamada(calls, acc("grupo"));
    assert.deepEqual(d, {accion: "grupo", codigo: "G1", op: "borrar", nombre: "Patagonia Tours", auth: AUTH});
  } finally { await close(); }
});

test("guardar cronograma manda a, f, h y min de cada fila", async () => {
  const {page, calls, close} = await abrir();
  try {
    await grupo(page, "Sol Brasil Viajes");
    const r0 = page.locator('.gs-cr[data-j="0"]');
    await r0.locator('[data-c="min"]').fill("15");
    await r0.locator('[data-c="f"]').fill(isoOffset(10));
    await r0.locator('[data-c="h"]').fill("11:30");
    await page.click('[data-a="cradd"]');
    const r3 = page.locator('.gs-cr[data-j="3"]');
    await r3.locator('[data-c="a"]').fill("  Outlet ");
    await r3.locator('[data-c="f"]').fill(isoOffset(11));
    await page.click('[data-del="1"]');
    await page.click('[data-a="csave"]');
    await autorizar(page);
    const c = await llamada(calls, acc("cronograma"));
    assert.deepEqual(c, {accion: "cronograma", codigo: "G1", grupo: "Sol Brasil Viajes", auth: AUTH, lista: [
      {a: "Interpraias", f: isoOffset(10), h: "11:30", min: 15},
      {a: "Beto Carrero", f: isoOffset(5), h: "08:00", min: 10},
      {a: "Outlet", f: isoOffset(11), h: "08:00", min: ""},
    ]});
  } finally { await close(); }
});

test("lista vacía no se guarda y correr fechas mueve todas", async () => {
  const {page, calls, close} = await abrir();
  try {
    await grupo(page, "Patagonia Tours");
    await page.click('[data-a="shift"]');
    await page.fill("#gs-cf", isoOffset(8));
    await page.click("#gs-ok");
    // Outlet estaba a +5 y Mariscal a +6: la primera pasa a +8 y la otra a +9
    assert.equal(await page.inputValue('.gs-cr[data-j="0"] [data-c="f"]'), isoOffset(8));
    assert.equal(await page.inputValue('.gs-cr[data-j="1"] [data-c="f"]'), isoOffset(9));
    await page.click('[data-del="1"]'); await page.click('[data-del="0"]');
    await page.click('[data-a="csave"]');
    assert.match(await toastTxt(page), /lista está vacía/);
    assert.equal(calls.filter(acc("cronograma")).length, 0);
  } finally { await close(); }
});

test("precio especial: crear y quitar", async () => {
  const {page, calls, close} = await abrir();
  try {
    await tab(page, "precios");
    await page.click('[data-sub="esp"]');
    await page.click('[data-a="nesp"]');
    await page.selectOption("#gs-eb", "1");
    await page.fill("#gs-en", "Mariscal · Test");
    await page.fill("#gs-ea", "120");
    await page.fill("#gs-eni", "60.5");
    await page.fill("#gs-eh", isoOffset(3));
    await page.click("#gs-ok");
    await autorizar(page);
    const c = await llamada(calls, acc("especial"));
    assert.deepEqual(c, {accion: "especial", codigo: "G1", base: "Mariscal", nombre: "Mariscal · Test", a: 120, ni: 60.5, my: null, hasta: isoOffset(3), auth: AUTH});
    await page.waitForFunction(() => document.querySelector("#ts.on") && /Precio especial creado/.test(document.querySelector("#ts").textContent));
    calls.length = 0;
    assert.equal(await page.locator('[data-qesp]').count(), 1, "el terminado no se puede quitar");
    await page.click('[data-qesp="E1"]');
    await autorizar(page);
    const q = await llamada(calls, acc("especial"));
    assert.deepEqual(q, {accion: "especial", codigo: "G1", quitar: "E1", auth: AUTH});
  } finally { await close(); }
});

test("comisión por atractivo: guarda la tabla y bloquea salir sin guardar", async () => {
  const {page, calls, close} = await abrir();
  try {
    await tab(page, "precios");
    await page.click('[data-sub="com"]');
    await page.waitForSelector('[data-gc="0"][data-g2="a"]');
    assert.equal(await page.locator('[data-a="csv"]').isDisabled(), true);
    await page.fill('[data-gc="0"][data-g2="a"]', "12");
    await page.click('[data-gct="0|ni"]');
    await page.fill('[data-gc="0"][data-g2="ni"]', "150");
    await tab(page, "grupos");
    assert.equal(await toastTxt(page), "Tenés comisiones sin guardar: tocá Guardar comisiones");
    await page.click('[data-a="csv"]');
    await autorizar(page);
    const c = await llamada(calls, acc("comisiones"));
    assert.deepEqual(c, {accion: "comisiones", codigo: "G1", auth: AUTH, lista: [
      {n: "Interpraias", a: {v: 12, t: "R$"}, ni: {v: 100, t: "%"}, my: {v: "", t: "R$"}},
      {n: "Mariscal", a: {v: 8, t: "%"}, ni: {v: 5, t: "%"}, my: {v: "", t: "R$"}},
      {n: "Cristo Luz", a: {v: "", t: "R$"}, ni: {v: "", t: "R$"}, my: {v: "", t: "R$"}},
    ]});
  } finally { await close(); }
});

test("aviso de WhatsApp: guardar y mandar prueba", async () => {
  const {page, calls, close} = await abrir();
  try {
    await tab(page, "mas");
    await page.fill("#gs-wtel", "123");
    await page.click('[data-a="wsave"]');
    assert.match(await toastTxt(page), /Revisá el número/);
    await page.fill("#gs-wtel", "+55 47 9998-0338");
    await page.fill("#gs-wkey", "445566");
    await page.click('[data-a="wsave"]');
    await autorizar(page);
    const c = await llamada(calls, acc("aviso"));
    assert.deepEqual(c, {accion: "aviso", codigo: "G1", tel: "+55 47 9998-0338", key: "445566", auth: AUTH});
    await page.waitForFunction(() => document.querySelector("#ts.on") && /Aviso guardado/.test(document.querySelector("#ts").textContent));
    await page.click('[data-a="wtest"]');
    const p = await llamada(calls, acc("avisoPrueba"));
    assert.deepEqual(p, {accion: "avisoPrueba", codigo: "G1"});
    await page.waitForFunction(() => /Prueba enviada/.test(document.querySelector("#ts").textContent));
    assert.equal(await page.locator(".gs-rg").count(), 1, "el registro está en Más");
  } finally { await close(); }
});

test("apagar, reactivar y cambiar la comisión de un coordinador", async () => {
  const {page, calls, close} = await abrir();
  try {
    await page.click('[data-a="off"][data-n="Lucas Ferreyra"]');
    await autorizar(page);
    const a = await llamada(calls, acc("coordinador"));
    assert.deepEqual(a, {accion: "coordinador", codigo: "G1", nombre: "Lucas Ferreyra", tipo: "pct", valor: 10, activo: false, auth: AUTH});
    await page.waitForFunction(() => /apagado/.test(document.querySelector("#ts").textContent));
    calls.length = 0;
    await page.click('[data-a="reac"][data-n="Marta Ruiz"]');
    await page.click("#gs-ok");
    await autorizar(page);
    const r = await llamada(calls, acc("coordinador"));
    assert.deepEqual(r, {accion: "coordinador", codigo: "G1", nombre: "Marta Ruiz", tipo: "pct", valor: 8, activo: true, reactivar: true, desde: isoOffset(0), hasta: isoOffset(7), auth: AUTH});
    calls.length = 0;
    await page.waitForFunction(() => /reactivado/.test(document.querySelector("#ts").textContent));
    await page.click('[data-a="com"][data-n="Camila Duarte"]');
    await page.click('#gs-tip [data-t="pct"]');
    await page.fill("#gs-val", "15");
    await page.click("#gs-ok");
    await autorizar(page);
    const k = await llamada(calls, acc("coordinador"));
    assert.deepEqual(k, {accion: "coordinador", codigo: "G1", nombre: "Camila Duarte", tipo: "pct", valor: 15, auth: AUTH});
  } finally { await close(); }
});

test("código de autorización inválido no envía el cambio", async () => {
  const {page, calls, close} = await abrir({fixtures: fixtures({autorizar: {ok: false, error: "autorizacion"}})});
  try {
    await page.click('[data-a="off"][data-n="Lucas Ferreyra"]');
    await autorizar(page);
    await page.waitForFunction(() => document.querySelector("#ts") && /no puede autorizar/.test(document.querySelector("#ts").textContent));
    assert.equal(calls.filter(acc("coordinador")).length, 0);
  } finally { await close(); }
});

test("aviso de cronograma vencido lleva al grupo", async () => {
  const G = JSON.parse(JSON.stringify(GESTION));
  G.cronos["Mundo Andino"].forEach(c => { c.f = "-3"; });
  const {page, close} = await abrir({fixtures: fixtures({gestion: G})});
  try {
    assert.match(await page.textContent(".gs-ven"), /Sin fechas desde hoy en: Mundo Andino/);
    await page.click('[data-a="goven"]');
    assert.equal(await page.getAttribute('.gs-tab[data-tab="grupos"]', "aria-selected"), "true");
    assert.match(await page.textContent('.gs-chips .chip.on'), /Mundo Andino/);
  } finally { await close(); }
});

test("el aviso de vencido cambia el grupo que se ve y el que se guarda", async () => {
  const G = JSON.parse(JSON.stringify(GESTION));
  G.cronos["Sol Brasil Viajes"].forEach(c => { c.f = "-3"; });
  const {page, calls, close} = await abrir({fixtures: fixtures({gestion: G})});
  try {
    await grupo(page, "Mundo Andino");
    assert.match(await page.textContent(".gs-ven"), /Sol Brasil Viajes/);
    await page.click('[data-a="goven"]');
    assert.equal((await page.textContent('.gs-chips .chip.on')).trim(), "Sol Brasil Viajes");
    assert.match(await page.textContent(".gs-cro h3"), /Semana de Sol Brasil Viajes/);
    assert.equal(await page.locator('[data-gm="Camila Duarte"]').getAttribute("aria-pressed"), "true");
    await page.click('[data-gm="Tomás Vega"]');
    assert.equal(await page.locator('[data-gm="Tomás Vega"]').getAttribute("aria-pressed"), "true");
    await page.click('[data-a="gmsave"]');
    await autorizar(page);
    const m = await llamada(calls, acc("grupo"));
    assert.deepEqual(m.coords, ["Camila Duarte", "Tomás Vega"]); assert.equal(m.nombre, "Sol Brasil Viajes");
    await page.waitForFunction(() => document.querySelector("#ts.on") && /Guardado/.test(document.querySelector("#ts").textContent));
    calls.length = 0;
    await page.click('[data-a="sem"]');
    await autorizar(page);
    const c = await llamada(calls, acc("cronograma"));
    assert.equal(c.grupo, "Sol Brasil Viajes");
    assert.deepEqual(c.lista.map(x => x.a), ["Interpraias", "Teleférico Unipraias", "Beto Carrero"]);
  } finally { await close(); }
});

test("guardar una cosa no tira el cronograma que está a medio editar", async () => {
  const {page, calls, close} = await abrir();
  try {
    await grupo(page, "Sol Brasil Viajes");
    await page.fill('.gs-cr[data-j="0"] [data-c="min"]', "33");
    await page.click('[data-a="gmsave"]');
    await autorizar(page);
    await llamada(calls, acc("grupo"));
    await page.waitForFunction(() => document.querySelector("#ts.on") && /Guardado/.test(document.querySelector("#ts").textContent));
    assert.equal(await page.inputValue('.gs-cr[data-j="0"] [data-c="min"]'), "33");
    assert.match(await toastTxt(page), /Se conservaron tus cambios sin guardar en Sol Brasil Viajes/);
  } finally { await close(); }
});

test("un grupo que solo se miró toma los datos nuevos del servidor", async () => {
  const G2 = JSON.parse(JSON.stringify(GESTION));
  G2.cronos["Sol Brasil Viajes"][0].min = 99;
  let cambio = false;
  const {page, calls, close} = await abrir({fixtures: fixtures({gestion: () => cambio ? G2 : GESTION, grupo: () => { cambio = true; return OK; }})});
  try {
    await grupo(page, "Sol Brasil Viajes");            // solo lo miro
    assert.equal(await page.inputValue('.gs-cr[data-j="0"] [data-c="min"]'), "12");
    await page.click('.gs-chips [data-gg="Patagonia Tours"]');
    await page.click('[data-gm="Lucas Ferreyra"]');
    await page.click('[data-a="gmsave"]');
    await autorizar(page);
    await llamada(calls, acc("grupo"));
    await page.waitForFunction(() => document.querySelector("#ts.on") && /Guardado/.test(document.querySelector("#ts").textContent));
    assert.doesNotMatch(await toastTxt(page), /conservaron/);
    await page.click('.gs-chips [data-gg="Sol Brasil Viajes"]');
    assert.equal(await page.inputValue('.gs-cr[data-j="0"] [data-c="min"]'), "99");
  } finally { await close(); }
});

test("Escape cierra solo la hoja de arriba", async () => {
  const {page, close} = await abrir();
  try {
    await page.click('[data-a="alta"]');
    await page.fill("#gs-nom", "Ana"); await page.fill("#gs-cod", "31072002"); await page.fill("#gs-val", "10");
    await page.click("#gs-ok");
    await page.waitForSelector("#acod");
    assert.equal(await page.locator(".sov").count(), 2);
    await page.keyboard.press("Escape");
    assert.equal(await page.locator(".sov").count(), 1);
    assert.equal(await page.locator("#gs-nom").count(), 1, "queda el formulario");
  } finally { await close(); }
});

test("sin conexión muestra el aviso y Reintentar, y vuelve al reconectar", async () => {
  const app = await openApp({storage: GER, reducedMotion: true, fixtures: fixtures()});
  await app.page.waitForSelector(".gr-page"); // las pantallas de gerencia ya bajaron (sin SW en la prueba)
  const corta = r => r.abort("internetdisconnected");
  const esUrl = u => u.href.startsWith(URL_SCRIPT);
  await app.context.route(esUrl, corta); // la ruta nueva gana: la red del Apps Script está caída
  await app.context.setOffline(true);
  try {
    await app.page.click('[data-go="gestion"]');
    await app.page.waitForSelector('[data-a="retry"]');
    assert.match(await app.page.textContent(".gs-err"), /No hay conexión con Sheets/);
    await app.context.setOffline(false); await app.context.unroute(esUrl, corta);
    await app.page.click('[data-a="retry"]');
    await app.page.waitForSelector(".gs-body .gs-hero");
  } finally { await app.close(); }
});

test("sin conexión muestra reintentar y en celular no hay scroll horizontal", async () => {
  const {page, close} = await abrir({viewport: {width: 360, height: 740}});
  try {
    for (const k of ["coords", "grupos", "precios", "mas"]) {
      await tab(page, k);
      await page.waitForTimeout(80);
      const w = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
      assert.ok(w[0] <= w[1], k + " desborda: " + w.join(" > "));
    }
    await tab(page, "precios"); await page.click('[data-sub="com"]');
    const w = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
    assert.ok(w[0] <= w[1], "comisiones desborda");
  } finally { await close(); }
  const off = await openApp({storage: GER, reducedMotion: true, fixtures: fixtures({gestion: {ok: false, error: "x"}})});
  try {
    await off.page.click('[data-go="gestion"]');
    await off.page.waitForSelector('[data-a="retry"]');
  } finally { await off.close(); }
});

test("en PC los cronogramas son una tabla de una fila por excursión", async () => {
  const {page, close} = await abrir({viewport: {width: 1440, height: 900}});
  try {
    await grupo(page, "Mundo Andino");
    const r = await page.locator(".gs-cr").evaluateAll(l => l.slice(0, 2).map(e => { const b = e.getBoundingClientRect(); return {y: b.y, h: b.height}; }));
    assert.ok(r[0].h < 90, "fila baja: " + r[0].h);
    const cols = await page.locator('.gs-cr[data-j="0"] input').evaluateAll(l => l.slice(0, 4).map(e => Math.round(e.getBoundingClientRect().y)));
    assert.ok(Math.max(...cols) - Math.min(...cols) < 4, "los campos van en una sola fila");
    assert.ok(await page.locator(".gs-cr-th").isVisible());
  } finally { await close(); }
});

test("capturas", {skip: !process.env.SHOT}, async () => {
  const m = await abrir({deviceScaleFactor: 2});
  try {
    await m.page.waitForTimeout(150);
    await shot(m.page, 't11-coords.png');
    await grupo(m.page, "Mundo Andino"); await m.page.waitForTimeout(150);
    await shot(m.page, 't11-grupos.png');
    await tab(m.page, "precios"); await m.page.waitForTimeout(150);
    await shot(m.page, 't11-precios.png');
  } finally { await m.close(); }
  const pc = await abrir({viewport: {width: 1440, height: 900}});
  try {
    await grupo(pc.page, "Mundo Andino"); await pc.page.waitForTimeout(150);
    await shot(pc.page, 't11-grupos-pc.png');
  } finally { await pc.close(); }
});

test("salir de Gestión con precios o comisiones sin guardar avisa y no los pierde (como v8.3)", async () => {
  const {page, close} = await abrir();
  try {
    await tab(page, "precios");
    await page.fill('[data-gi="0"][data-k="a"]', "110");
    await page.click('[data-go="tablero"]');
    assert.match(await toastTxt(page), /Tenés precios sin guardar en Gestión/);
    assert.ok(await page.isVisible(".gs-page"), "sigue en Gestión");
    assert.equal(await page.inputValue('[data-gi="0"][data-k="a"]'), "110");
    assert.equal(await page.getAttribute('[data-go="gestion"]', "class"), "on");
    // comisiones por atractivo sin guardar: tampoco deja salir
    await page.click('[data-a="psave"]');
    await autorizar(page);
    await page.waitForFunction(() => document.querySelector('[data-a="psave"]').disabled);
    await page.click('[data-sub="com"]');
    await page.fill('[data-gc="0"][data-g2="a"]', "11");
    await page.click('[data-go="historial"]');
    assert.match(await toastTxt(page), /comisiones sin guardar/);
    assert.ok(await page.isVisible(".gs-page"));
  } finally { await close(); }
});
