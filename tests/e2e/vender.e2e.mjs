import test from 'node:test';
import assert from 'node:assert/strict';
import {openApp, loadFixture, isoOffset} from './helpers.mjs';

const COORD = {sw7_sesion: JSON.stringify({codigo: "A1", nombre: "Lucas", rol: "coord"})};
const K = "sw7_lucas_";
const guardado = calls => calls.filter(c => c.accion === "guardar");
const ok = {ok: true};

async function abrir(extra = {}) {
  const sync = extra.sync || loadFixture("sync");
  const app = await openApp({storage: COORD, fixtures: {sync, guardar: ok, autorizar: {ok: true, nombre: "Bianca"}}, viewport: extra.viewport, reducedMotion: true});
  await app.page.waitForSelector("#vd-nombre");
  await app.page.waitForSelector('[data-vd="hot"]');
  return app;
}
async function paso1(page, {nombre = "María Pérez", hotel = "Ilha da Madeira", hab = "304", tel = "47 99980338", adultos = 2} = {}) {
  await page.fill("#vd-nombre", nombre);
  if (hotel) await page.click('[data-vd="hot"][data-h="' + hotel + '"]');
  if (hab) await page.fill("#vd-hab", hab);
  if (tel) await page.fill("#vd-tel", tel);
  for (let i = 1; i < adultos; i++) await page.click('[data-vd="pax"][data-x="A+"]');
}
const siguiente = page => page.click('[data-vd="next"]');
const toastTxt = page => page.textContent("#ts");

test("venta completa en 3 pasos sube con el formato de v8.3", async () => {
  const {page, calls, close} = await abrir();
  try {
    await paso1(page);
    await siguiente(page);
    await page.click('.it:has-text("Mariscal")');
    await siguiente(page);
    await page.click('[data-vd="met"][data-v="Pix"]');
    await page.click('[data-vd="pst"][data-v="cob"]');
    assert.ok(await page.isVisible(".vd-pixbox img"));
    await page.click('[data-vd="next"]');
    await page.waitForFunction(() => document.querySelector("#ts.on") && /Venta guardada/.test(document.querySelector("#ts").textContent));
    await page.waitForFunction(() => document.querySelector(".sheet"));
    await page.waitForTimeout(100);
    const s = guardado(calls)[0];
    assert.ok(s, "se envió guardar");
    assert.equal(s.venta.tel, "554799980338");
    assert.equal(s.venta.total, 280);
    assert.equal(s.venta.cobrado, true);
    assert.equal(s.venta.pagado, 280);
    assert.equal(s.venta.nombre, "María Pérez");
    assert.equal(s.venta.hotel, "Ilha da Madeira");
    assert.equal(s.venta.hab, "304");
    assert.equal(s.venta.A, 2); assert.equal(s.venta.N, 0); assert.equal(s.venta.S, 0);
    assert.equal(s.venta.metodo, "Pix");
    assert.equal(s.venta.items[0].n, "Mariscal");
    assert.equal(s.venta.items[0].sal[0].f, isoOffset(2));
    assert.equal(s.venta.anulada, false);
    assert.equal(s.codigo, "A1");
    // primer contacto: hoja con el mensaje y el número
    const d = new Date(isoOffset(2) + "T12:00:00");
    const DIAS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
    const dd = DIAS[d.getDay()] + " " + String(d.getDate()).padStart(2, "0") + "/" + String(d.getMonth() + 1).padStart(2, "0");
    assert.equal(await page.inputValue(".sheet #mt"),
      "¡Hola María! Soy Lucas, tu coordinador de SulWay Turismo en el hotel Ilha da Madeira. Muchas gracias por elegirnos.\n\n" +
      "Te paso tu itinerario de la semana:\n" + dd + ", 08:00, Mariscal\nPara 2 adultos.\n\nTotal: R$ 280, pagado por Pix.\n\n" +
      "Siempre estoy en el hotel en el desayuno, antes de cada excursión y en las excursiones. El día anterior a cada salida te confirmo el horario exacto. Te sugiero fijar esta conversación durante la semana, así me tenés a mano para lo que necesites.\n\n" +
      "¡Que tengas una hermosa semana!\nLucas, SulWay Turismo");
    assert.match(await page.textContent(".sheet h2"), /María/);
    // el formulario se reinició
    await page.click('.sheet #mx');
    assert.equal(await page.inputValue("#vd-nombre"), "");
  } finally { await close(); }
});

test("sin teléfono ni habitación con 'Lo completo después'", async () => {
  const {page, calls, close} = await abrir();
  try {
    await paso1(page, {hab: "", tel: ""});
    await page.click('[data-vd="pend"][data-k="hab"]');
    await page.click('[data-vd="pend"][data-k="tel"]');
    assert.ok(await page.locator("#vd-tel.vd-pnd").count());
    await siguiente(page);
    await page.click('.it:has-text("Interpraias")');
    await siguiente(page);
    await page.click('[data-vd="next"]');
    await page.waitForFunction(() => /Venta guardada/.test(document.querySelector("#ts")?.textContent || ""));
    await page.waitForTimeout(400);
    assert.equal(await page.locator(".sheet").count(), 0, "sin teléfono no abre WhatsApp");
    const s = guardado(calls)[0];
    assert.ok(s);
    assert.equal(s.venta.tel, ""); assert.equal(s.venta.hab, "");
    assert.equal(s.venta.cobrado, false); assert.equal(s.venta.pagado, 0);
    assert.equal(s.venta.total, 200);
  } finally { await close(); }
});

test("sin teléfono y sin marcar bloquea", async () => {
  const {page, calls, close} = await abrir();
  try {
    await paso1(page, {tel: ""});
    await siguiente(page);
    assert.match(await toastTxt(page), /Falta: teléfono \(o tocá Lo completo después\)/);
    assert.ok(await page.isVisible("#vd-nombre"), "sigue en el paso 1");
    await page.fill("#vd-tel", "123");
    await siguiente(page);
    assert.match(await toastTxt(page), /teléfono válido/);
    await page.waitForTimeout(300);
    assert.equal(guardado(calls).length, 0);
  } finally { await close(); }
});

test("360 px con nombre y hotel largos y 40 pax no desborda", async () => {
  const {page, close} = await abrir({viewport: {width: 360, height: 740}});
  try {
    await paso1(page, {nombre: "N".repeat(30) + " " + "Ñ".repeat(29), hotel: "", adultos: 1});
    await page.click('[data-vd="hot"][data-h="__otro"]');
    await page.fill("#vd-hotelOtro", "Gran Hotel Internacional de la Ilha ".repeat(2).slice(0, 50));
    for (let i = 1; i < 40; i++) await page.click('[data-vd="pax"][data-x="A+"]');
    const check = async () => page.evaluate(() => {
      const r = document.querySelector(".vd-tot").getBoundingClientRect();
      return {sw: document.documentElement.scrollWidth, iw: innerWidth, vis: r.bottom <= innerHeight && r.top >= 0 && r.right <= innerWidth && r.left >= 0};
    });
    let c = await check(); assert.ok(c.sw <= c.iw, "paso 1 sin scroll horizontal"); assert.ok(c.vis, "barra visible paso 1");
    await siguiente(page);
    await page.click('.it:has-text("Combo Gold")');
    await page.click('.it:has-text("Cristo Luz")');
    c = await check(); assert.ok(c.sw <= c.iw, "paso 2"); assert.ok(c.vis);
    await siguiente(page);
    c = await check(); assert.ok(c.sw <= c.iw, "paso 3"); assert.ok(c.vis);
    assert.match(await page.textContent("#vd-total"), /R\$/);
    await page.evaluate(() => scrollTo(0, 99999));
    c = await check(); assert.ok(c.vis, "barra visible al final");
  } finally { await close(); }
});

test("excursión que ya salió se carga con fecha confirmada", async () => {
  const sync = loadFixture("sync");
  sync.cronograma = sync.cronograma.map(c => c.a === "Mariscal" ? Object.assign({}, c, {f: isoOffset(-1)}) : c);
  const {page, calls, close} = await abrir({sync});
  try {
    await paso1(page, {adultos: 1});
    await siguiente(page);
    await page.click('.it:has-text("Mariscal")');
    assert.match(await page.textContent(".sheet h2"), /Mariscal ya salió/);
    assert.equal(await page.inputValue(".sheet #pas0"), isoOffset(-1));
    await page.click('.sheet >> text=Cargar igual');
    assert.ok(await page.locator('.it.on:has-text("Mariscal")').count());
    await siguiente(page);
    await page.click('[data-vd="next"]');
    await page.waitForFunction(() => /Venta guardada/.test(document.querySelector("#ts")?.textContent || ""));
    await page.waitForTimeout(200);
    const s = guardado(calls)[0];
    assert.equal(s.venta.items[0].tarde, 1);
    assert.equal(s.venta.items[0].sal[0].f, isoOffset(-1));
  } finally { await close(); }
});

test("pago parcial pide el monto y 'Todavía no' guarda pagado 0", async () => {
  const {page, calls, close} = await abrir();
  try {
    await paso1(page, {adultos: 1});
    await siguiente(page);
    await page.click('.it:has-text("Interpraias")');
    await siguiente(page);
    await page.click('[data-vd="pst"][data-v="par"]');
    await page.click('[data-vd="next"]');
    assert.match(await toastTxt(page), /cuánto pagó/);
    await page.fill("#vd-parc", "40");
    await page.click('[data-vd="next"]');
    await page.waitForFunction(() => /Venta guardada/.test(document.querySelector("#ts")?.textContent || ""));
    await page.click(".sheet #mx");
    // segunda venta: Todavía no (por defecto) con la misma pantalla de pago
    await paso1(page, {nombre: "Otro Pax", adultos: 1});
    await siguiente(page);
    await page.click('.it:has-text("Teleférico")');
    await siguiente(page);
    assert.ok(await page.locator('[data-vd="pst"][data-v="pen"].on').count(), "Todavía no es el valor por defecto");
    await page.click('[data-vd="next"]');
    await page.waitForFunction(() => document.querySelector(".sheet"));
    await page.waitForTimeout(100);
    const [a, b] = guardado(calls);
    assert.equal(a.venta.pagado, 40); assert.equal(a.venta.cobrado, false);
    assert.equal(b.venta.pagado, 0); assert.equal(b.venta.cobrado, false); assert.equal(b.venta.total, 80);
  } finally { await close(); }
});

test("editar pide código y carga la venta en el formulario", async () => {
  const venta = {id: "vtest1", ts: Date.now(), anulada: false, motivo: "", cicloId: null, nombre: "Ana Gómez", hotel: "Sagres", hab: "12", tel: "554799980338", A: 1, N: 0, S: 0,
    items: [{n: "Interpraias", p: 100, done: false, sal: [{a: "Interpraias", f: isoOffset(1)}]}], total: 100, metodo: "Pix", cobrado: false, pagado: 0};
  const app = await openApp({storage: Object.assign({[K + "ventas"]: JSON.stringify([venta])}, COORD), fixtures: {sync: loadFixture("sync"), guardar: ok, autorizar: {ok: true, nombre: "Bianca"}}, reducedMotion: true});
  const {page, calls, close} = app;
  try {
    await page.waitForSelector("#vd-nombre");
    const p = page.evaluate(async () => { const m = await import("./js/ui/vender.js"); return m.editar("vtest1"); });
    await page.waitForSelector("#acod");
    await page.fill("#acod", "01011990");
    await page.click("#ovy");
    assert.match(await toastTxt(page), /justificación/);
    await page.fill("#amot", "corrección de nombre");
    await page.click("#ovy");
    await p.catch(() => {});
    await page.waitForSelector(".note:has-text('Editando la venta de')");
    assert.equal(await page.inputValue("#vd-nombre"), "Ana Gómez");
    assert.ok(calls.some(c => c.accion === "autorizar" && c.auth.codigo === "01011990"));
    await siguiente(page); await siguiente(page);
    assert.match(await page.textContent('[data-vd="next"]'), /Guardar cambios/);
    await page.click('[data-vd="next"]');
    await page.waitForTimeout(300);
    const s = guardado(calls)[0];
    assert.equal(s.venta.id, "vtest1"); assert.equal(s.venta.editada, true);
    assert.deepEqual(s.auth, {codigo: "01011990", motivo: "corrección de nombre"});
  } finally { await close(); }
});

test("dispositivo nuevo sin hoteles del sync: guardar con Sagres no deja solo ese hotel", async () => {
  const sync = loadFixture("sync"); delete sync.hoteles;
  const {page, close} = await abrir({sync});
  try {
    const nombres = async () => page.$$eval('[data-vd="hot"]', b => b.map(x => x.textContent));
    assert.deepEqual(await nombres(), ["Ilha da Madeira", "Dos Açores", "Sagres", "Otro"]);
    await paso1(page, {hotel: "Sagres", tel: "", adultos: 1});
    await page.click('[data-vd="pend"][data-k="tel"]');
    await siguiente(page);
    await page.click('.it:has-text("Interpraias")');
    await siguiente(page); await siguiente(page);
    await page.waitForFunction(() => /Venta guardada/.test(document.querySelector("#ts")?.textContent || ""));
    assert.deepEqual(await nombres(), ["Ilha da Madeira", "Dos Açores", "Sagres", "Otro"]);
  } finally { await close(); }
});

test("la barra de navegación tapa el contenido: elementFromPoint en el centro del nav", async () => {
  const {page, close} = await abrir({viewport: {width: 360, height: 740}});
  try {
    await paso1(page, {adultos: 1});
    await siguiente(page);
    await page.click('.it:has-text("Mariscal")');
    await siguiente(page);
    await page.evaluate(() => scrollTo(0, 99999));
    const r = await page.evaluate(() => {
      const n = document.querySelector(".nav").getBoundingClientRect(), t = document.querySelector(".vd-tot").getBoundingClientRect();
      const e = document.elementFromPoint(n.left + n.width / 2, n.top + n.height / 2);
      const bg = getComputedStyle(document.querySelector(".nav")).backgroundColor;
      const gap = document.elementFromPoint(t.left + 8, t.bottom + 1);
      return {inNav: !!e.closest(".nav"), gapNav: !!gap.closest(".nav"), flush: Math.abs(t.bottom - n.top) <= 1, bg};
    });
    assert.ok(r.inNav); assert.ok(r.gapNav, "debajo de la barra de total ya empieza el nav"); assert.ok(r.flush, "barra pegada al nav");
    assert.match(r.bg, /^rgb\(/, "nav opaco");
  } finally { await close(); }
});

test("un sync no repinta Vender: texto, foco y Más opciones quedan", async () => {
  const {page, close} = await abrir();
  try {
    await page.fill("#vd-nombre", "Pedro");
    await page.focus("#vd-nombre");
    await page.evaluate(async () => { const m = await import("./js/app.js"); window.__r = m.refresh; });
    await page.evaluate(() => window.__r());
    assert.equal(await page.inputValue("#vd-nombre"), "Pedro");
    assert.equal(await page.evaluate(() => document.activeElement.id), "vd-nombre");
    await page.fill("#vd-tel", "47 99980338");
    await page.click('[data-vd="pend"][data-k="hab"]');
    await page.click('[data-vd="hot"][data-h="Sagres"]');
    await siguiente(page);
    await page.click('.it:has-text("Interpraias")');
    await siguiente(page);
    await page.click("details.vd-more summary");
    await page.evaluate(() => window.__r());
    assert.ok(await page.evaluate(() => document.querySelector("details.vd-more").open), "Más opciones sigue abierto");
    assert.equal(await page.locator(".sheet").count(), 0);
  } finally { await close(); }
});

test("agregarA carga los datos del pasajero y guarda con suma como v8.3", async () => {
  const venta = {id: "vbase1", ts: Date.now(), anulada: false, motivo: "", cicloId: null, nombre: "Ana Gómez", hotel: "Sagres", hab: "12", tel: "554799980338", A: 2, N: 1, S: 0,
    items: [{n: "Interpraias", p: 250, done: false, sal: [{a: "Interpraias", f: isoOffset(1)}]}], total: 250, metodo: "Pix", cobrado: false, pagado: 0};
  const app = await openApp({storage: Object.assign({[K + "ventas"]: JSON.stringify([venta])}, COORD), fixtures: {sync: loadFixture("sync"), guardar: ok}, reducedMotion: true});
  const {page, calls, close} = app;
  try {
    await page.waitForSelector("#vd-nombre");
    await page.evaluate(async () => { const m = await import("./js/ui/vender.js"); m.agregarA("vbase1"); });
    await page.waitForSelector(".note:has-text('Agregando para')");
    assert.equal(await page.inputValue("#vd-nombre"), "Ana Gómez");
    assert.equal(await page.inputValue("#vd-hab"), "12");
    assert.equal(await page.inputValue("#vd-tel"), "+55 47 9998-0338");
    assert.equal(await page.textContent('[data-n="A"]'), "2");
    assert.equal(await page.textContent('[data-n="N"]'), "1");
    await siguiente(page);
    await page.click('.it:has-text("Mariscal")');
    await siguiente(page);
    assert.equal(await page.locator('[data-vd="pc"]').count(), 0, "sin toggle de primer contacto");
    await page.click('[data-vd="next"]');
    await page.waitForFunction(() => document.querySelector(".sheet"));
    const s = guardado(calls)[0];
    assert.equal(s.venta.suma, "vbase1");
    assert.notEqual(s.venta.id, "vbase1");
    assert.equal(s.venta.nombre, "Ana Gómez");
    assert.equal(s.venta.total, 420);
    assert.equal(s.venta.items[0].n, "Mariscal");
    assert.equal(s.venta.A, 2); assert.equal(s.venta.N, 1);
    // abre el mensaje "Actividad nueva"
    assert.match(await page.inputValue(".sheet #mt"), /^¡Genial, Ana! Ya te sumé Mariscal para el /);
  } finally { await close(); }
});

test("clases restauradas: pax atenuado con ya realizadas, aviso de fecha ámbar y ¿quién cobró? en rojo", async () => {
  const venta = {id: "vlock1", ts: Date.now(), anulada: false, motivo: "", cicloId: null, nombre: "Eva", hotel: "Sagres", hab: "1", tel: "554799980338", A: 1, N: 0, S: 0,
    items: [{n: "Interpraias", p: 100, done: true, sal: [{a: "Interpraias", f: isoOffset(5)}]}], total: 100, metodo: "Pix", cobrado: false, pagado: 0};
  const {page, close} = await openApp({storage: Object.assign({[K + "ventas"]: JSON.stringify([venta])}, COORD), fixtures: {sync: loadFixture("sync"), autorizar: {ok: true, nombre: "Bianca"}}, reducedMotion: true});
  try {
    await page.waitForSelector("#vd-nombre");
    const p = page.evaluate(async () => { const m = await import("./js/ui/vender.js"); return m.editar("vlock1"); });
    await page.fill("#acod", "01011990"); await page.fill("#amot", "prueba");
    await page.click("#ovy");
    await p.catch(() => {});
    await page.waitForSelector(".note:has-text('Editando')");
    assert.equal(await page.$eval("#vd-pax", e => getComputedStyle(e).opacity), "0.55");
    await siguiente(page);
    await page.waitForSelector(".vd-wrn");
    assert.equal(await page.$eval(".vd-wrn", e => getComputedStyle(e).color), "rgb(251, 184, 22)");
    await siguiente(page);
    await page.click('[data-vd="pst"][data-v="cob"]');
    await page.click("details.vd-more summary");
    await page.click('[data-vd="atr"]');
    await page.click('[data-vd="next"]');
    await page.waitForSelector("#vd-atrQ.bad");
    assert.equal(await page.$eval("#vd-atrQ", e => getComputedStyle(e).outlineColor), "rgb(255, 122, 102)");
  } finally { await close(); }
});

test("salir de Vender editando o agregando limpia el formulario (como v8.3); una venta común se conserva", async () => {
  const venta = {id: "vb1", ts: Date.now(), anulada: false, motivo: "", cicloId: null, nombre: "Ana Gómez", hotel: "Sagres", hab: "12", tel: "554799980338", A: 1, N: 0, S: 0,
    items: [{n: "Interpraias", p: 100, done: false, sal: [{a: "Interpraias", f: isoOffset(1)}]}], total: 100, metodo: "Pix", cobrado: false, pagado: 0};
  const {page, close} = await openApp({storage: Object.assign({[K + "ventas"]: JSON.stringify([venta])}, COORD), fixtures: {sync: loadFixture("sync"), guardar: ok, autorizar: {ok: true, nombre: "Bianca"}}, reducedMotion: true});
  try {
    await page.waitForSelector("#vd-nombre");
    // agregando
    await page.click('[data-go="micontrol"]');
    await page.click('[data-add="vb1"]');
    await page.waitForSelector(".note:has-text('Agregando para')");
    await page.click('[data-go="salidas"]');
    await page.click('[data-go="venta"]');
    await page.waitForSelector("#vd-nombre");
    assert.equal(await page.locator(".note:has-text('Agregando para')").count(), 0);
    assert.equal(await page.inputValue("#vd-nombre"), "");
    // editando: si se va a Mi control y marca el pago, al volver no queda la edición vieja
    await page.click('[data-go="micontrol"]');
    await page.click('[data-e="vb1"]');
    await page.fill("#acod", "01011990"); await page.fill("#amot", "corrección"); await page.click("#ovy");
    await page.waitForSelector(".note:has-text('Editando la venta de')");
    await page.click('[data-go="micontrol"]');
    await page.click('[data-rest="vb1"]');
    await page.click("#mc-back");
    await page.waitForSelector("#vd-nombre");
    assert.equal(await page.locator(".note:has-text('Editando')").count(), 0);
    assert.match(await page.textContent('[data-vd="next"]'), /Siguiente/);
    // una venta común a medio cargar sigue ahí
    await page.fill("#vd-nombre", "Pedro");
    await page.click('[data-go="salidas"]');
    await page.click('[data-go="venta"]');
    assert.equal(await page.inputValue("#vd-nombre"), "Pedro");
  } finally { await close(); }
});
