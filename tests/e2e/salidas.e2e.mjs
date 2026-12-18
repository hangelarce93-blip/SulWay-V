import test from 'node:test';
import assert from 'node:assert/strict';
import {openApp, loadFixture, isoOffset} from './helpers.mjs';

const COORD = {sw7_sesion: JSON.stringify({codigo: "A1", nombre: "Lucas", rol: "coord"})};
const K = "sw7_lucas_";
const vta = (id, nombre, exc, off, extra = {}) => Object.assign({
  id, ts: Date.now(), nombre, hotel: "Ilha da Madeira", hab: "304", tel: "554799980338", A: 2, N: 0, S: 0, total: 280, cobrado: true, pagado: 280, metodo: "Pix", anulada: false,
  items: [{n: exc, p: 280, sal: [{a: exc, f: isoOffset(off)}]}]}, extra);
const VENTAS = () => [vta("v1", "María Pérez", "Barco Pirata Laranjeiras", 0), vta("v2", "João Lima", "Mariscal", 1, {tel: ""}), vta("v3", "Ana Díaz", "Bombinhas en barco", 5)];

async function abrir({ventas = VENTAS(), viewport, storage = {}, extra} = {}) {
  const fx = loadFixture("salidas");
  if (extra) extra(fx);
  const app = await openApp({storage: Object.assign({[K + "ventas"]: JSON.stringify(ventas)}, COORD, storage), viewport, reducedMotion: true,
    fixtures: {sync: fx.sync, salidas: fx.salidas, guardar: {ok: true}}});
  await app.page.waitForSelector('[data-go="salidas"]');
  await app.page.click('[data-go="salidas"]');
  await app.page.waitForSelector(".sl-tile");
  return app;
}
const tile = (page, nombre) => page.locator('.sl-tile:has(.sl-name:text-is("' + nombre + '"))');

test("orden hoy, mañana, próximos y barra de mínimo", async () => {
  const {page, calls, close} = await abrir();
  try {
    await page.waitForFunction(() => /Faltan 6/.test(document.body.textContent)); // llegó la lista de otros coordinadores
    assert.deepEqual(await page.locator(".sl-h").allTextContents(), ["Hoy", "Mañana", "Próximos días"]);
    const t = tile(page, "Barco Pirata Laranjeiras");
    assert.match(await t.textContent(), /14\s*\/ 20/);
    assert.match(await t.textContent(), /Faltan 6 para el mínimo/);
    assert.ok(await t.locator(".sl-bar.warn").count());
    // sin mínimo: solo la cantidad de pasajeros, sin barra ni "Faltan"
    const m = tile(page, "Mariscal");
    assert.equal(await m.locator(".sl-bar").count(), 0);
    assert.doesNotMatch(await m.textContent(), /Faltan \d+ para/);
    assert.ok(calls.some(c => c.accion === "salidas" && c.desde));
  } finally { await close(); }
});

test("completar teléfono desde la salida", async () => {
  const {page, calls, close} = await abrir();
  try {
    const m = tile(page, "Mariscal");
    assert.match(await m.locator(".sl-miss").textContent(), /1 sin teléfono/);
    assert.ok(await m.locator(".sl-miss.warn").count(), "Mañana va en ámbar");
    await m.locator(".sl-miss").click();
    await page.fill('.sheet [data-f="tel"]', "123");
    await page.click(".sheet [data-ok]");
    assert.ok(await page.isVisible(".sheet .hint.err"), "teléfono inválido: error en línea");
    assert.equal(calls.filter(c => c.accion === "guardar").length, 0);
    await page.fill('.sheet [data-f="tel"]', "47 99980338");
    await page.click(".sheet [data-ok]");
    await page.waitForFunction(() => !document.querySelector(".sheet"));
    await page.waitForTimeout(150);
    const g = calls.filter(c => c.accion === "guardar");
    assert.equal(g.length, 1);
    assert.equal(g[0].venta.tel, "554799980338");
    assert.equal(g[0].venta.id, "v2");
    assert.equal(g[0].auth, undefined);
    assert.equal(await tile(page, "Mariscal").locator(".sl-miss").count(), 0);
    const st = await page.evaluate(k => JSON.parse(localStorage.getItem(k)), K + "ventas");
    assert.equal(st.find(v => v.id === "v2").tel, "554799980338");
  } finally { await close(); }
});

test("marcar presente persiste", async () => {
  const {page, close} = await abrir();
  try {
    await tile(page, "Barco Pirata Laranjeiras").locator(".sl-head").click();
    await page.waitForSelector(".sl-cube");
    await page.locator(".sl-cube").first().click();
    assert.equal(await page.locator(".sl-cube").first().getAttribute("aria-checked"), "true");
    await page.reload();
    await page.waitForSelector('[data-go="salidas"]');
    await page.click('[data-go="salidas"]');
    await page.waitForSelector(".sl-tile");
    assert.match(await tile(page, "Barco Pirata Laranjeiras").textContent(), /2 presentes/);
    await tile(page, "Barco Pirata Laranjeiras").locator(".sl-head").click();
    await page.waitForSelector(".sl-cube");
    assert.equal(await page.locator(".sl-cube").first().getAttribute("aria-checked"), "true");
  } finally { await close(); }
});

test("una venta sin teléfono ni habitación aparece y cuenta", async () => {
  const {page, close} = await abrir({ventas: [vta("v9", "Sin Datos", "Mariscal", 1, {tel: "", hab: "", A: 3})]});
  try {
    const m = tile(page, "Mariscal");
    assert.match(await m.locator(".sl-n").textContent(), /^\s*5/); // 3 propios + 2 de Carla
    assert.match(await m.locator(".sl-miss").textContent(), /1 sin teléfono · 1 sin habitación/);
  } finally { await close(); }
});

test("no hay scroll horizontal a 360 px", async () => {
  const {page, close} = await abrir({viewport: {width: 360, height: 740}});
  try {
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  } finally { await close(); }
});

test("salida completa: los pasajeros de otros se ven de solo lectura", async () => {
  const {page, close} = await abrir({extra: fx => fx.salidas.lista.push({id: "c9", vend: "Carla", nombre: "Ajeno Sin Datos", hotel: "Sagres", hab: "", tel: "", A: 1, N: 0, S: 0, a: "Mariscal", f: isoOffset(1), n: "Mariscal"})});
  try {
    await page.waitForFunction(() => /Faltan 6/.test(document.body.textContent));
    await page.click('[data-s="todos"]');
    const m = tile(page, "Mariscal");
    assert.match(await m.locator(".sl-miss").textContent(), /2 sin teléfono · 1 sin habitación/);
    await m.locator(".sl-miss").click();
    assert.match(await page.textContent(".sheet"), /Lo completa Carla/);
    assert.equal(await page.locator('.sheet [data-f="tel"]').count(), 1, "solo el pasajero propio es editable");
    await page.click(".sheet [data-x]");
  } finally { await close(); }
});

test("ya salieron: colapsado y lo más reciente primero", async () => {
  const cro = [{a: "Pasada A", f: "+0", h: "00:00", min: ""}, {a: "Pasada B", f: "+0", h: "00:01", min: ""}, {a: "Mariscal", f: "+1", h: "08:00", min: ""}];
  const {page, close} = await abrir({
    ventas: [vta("p1", "Uno", "Pasada A", 0), vta("p2", "Dos", "Pasada B", 0), vta("v2", "João", "Mariscal", 1)],
    extra: fx => { fx.sync.cronograma = cro; fx.salidas.cronograma = cro; fx.salidas.lista = []; }});
  try {
    assert.equal(await page.locator(".sl-tile").count(), 1, "colapsado: solo Mariscal");
    assert.match(await page.textContent("#sl-past"), /Ya salieron \(2\)/);
    await page.click("#sl-past");
    assert.deepEqual(await page.locator(".sl-tile.past .sl-name").allTextContents(), ["Pasada B", "Pasada A"]);
  } finally { await close(); }
});

test("guardar solo la habitación sube hab y conserva el teléfono", async () => {
  const {page, calls, close} = await abrir({ventas: [vta("v2", "João Lima", "Mariscal", 1, {hab: ""})]});
  try {
    await tile(page, "Mariscal").locator(".sl-miss").click();
    assert.equal(await page.locator('.sheet [data-f="tel"]').count(), 0);
    await page.fill('.sheet [data-f="hab"]', "12B");
    await page.click(".sheet [data-ok]");
    await page.waitForFunction(() => !document.querySelector(".sheet"));
    await page.waitForTimeout(150);
    const g = calls.filter(c => c.accion === "guardar");
    assert.equal(g.length, 1);
    assert.equal(g[0].venta.hab, "12B");
    assert.equal(g[0].venta.tel, "554799980338");
  } finally { await close(); }
});

test("detalle: presentes y mínimo en filas separadas", async () => {
  const {page, close} = await abrir();
  try {
    await page.waitForFunction(() => /Faltan 6/.test(document.body.textContent));
    await tile(page, "Barco Pirata Laranjeiras").locator(".sl-head").click();
    assert.match(await page.textContent("#sl-fal"), /Presentes 0 de 2/);
    assert.match(await page.textContent(".sl-minrow"), /14 \/ 20 · faltan 6/);
  } finally { await close(); }
});

test("WhatsApp a un pasajero: el día de la salida abre 'No te vemos', otro día 'Recordatorio' (como v8.3)", async () => {
  const {page, close} = await abrir();
  try {
    await tile(page, "Barco Pirata Laranjeiras").locator(".sl-head").click();
    await page.click('.sl-px:has-text("María Pérez") [data-wa1]');
    await page.waitForSelector(".sheet #mt");
    assert.equal(await page.textContent('.sheet #mtip .chip.on'), "No te vemos");
    assert.match(await page.inputValue(".sheet #mt"), /^Hola María, estamos saliendo para Barco Pirata Laranjeiras/);
    await page.click(".sheet #mx");
    await page.click("#sl-back");
    await tile(page, "Bombinhas en barco").locator(".sl-head").click();
    await page.click('.sl-px:has-text("Ana Díaz") [data-wa1]');
    await page.waitForSelector(".sheet #mt");
    assert.equal(await page.textContent('.sheet #mtip .chip.on'), "Recordatorio");
  } finally { await close(); }
});

test("el horario de salida es uno solo para la salida y sus mensajes (como shora de v8.3)", async () => {
  const {page, close} = await abrir();
  try {
    await tile(page, "Bombinhas en barco").locator(".sl-head").click();
    await page.click("#sl-all");
    await page.waitForSelector(".sheet #mh");
    await page.fill(".sheet #mh", "18:30");
    await page.waitForFunction(() => /a las 18:30/.test(document.querySelector(".sheet #mt").value));
    await page.click(".sheet #mx");
    await page.click('.sl-px:has-text("Ana Díaz") [data-pr]'); // repinta el detalle
    assert.equal(await page.inputValue("#sl-hr"), "18:30");
    await page.fill("#sl-hr", "19:00");
    await page.click("#sl-all");
    await page.waitForSelector(".sheet #mt");
    assert.match(await page.inputValue(".sheet #mt"), /a las 19:00/);
  } finally { await close(); }
});
