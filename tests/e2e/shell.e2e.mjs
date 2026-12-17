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
test("captura 360x740", async () => {
  const {page, close} = await openApp({viewport: {width: 360, height: 740}, storage: {sw7_sesion: JSON.stringify({codigo: "A1", nombre: "Lucas Fernández de la Vega Larga", rol: "coord"})}});
  try {
    await page.waitForSelector(".nav button");
    await page.evaluate(() => { const v = document.getElementById("view"); v.innerHTML = '<section class="glass"><h2>Vidrio</h2><p>Texto de ejemplo</p><button class="btn pri">Guardar</button> <button class="btn ghost">Cancelar</button> <span class="pill ok">ok</span> <span class="pill warn">falta</span> <span class="chip on">Chip</span><div class="bar" style="margin-top:12px"><i style="width:60%"></i></div></section>'; });
    await page.waitForTimeout(500);
    await page.screenshot({path: '/tmp/claude-0/s/310590393847/scratchpad/shell-360.png'});
  } finally { await close(); }
});
