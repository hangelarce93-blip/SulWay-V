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
    await page.click("text=Siguiente");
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
    await page.click("text=Siguiente"); await page.click("text=Siguiente");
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

test("capturas de login y tutorial (SHOT)", {skip: !process.env.SHOT}, async () => {
  const {page, close} = await openApp({viewport: {width: 360, height: 740}, fixtures: {login: loadFixture("login-coord"), sync: loadFixture("sync")}});
  try {
    await page.waitForSelector("#codigo"); await page.waitForTimeout(300);
    await page.screenshot({path: process.env.SHOT + "-login.png"});
    await entrar(page); await page.waitForSelector(".tuto"); await page.waitForTimeout(500);
    await page.screenshot({path: process.env.SHOT + "-tuto.png"});
  } finally { await close(); }
});
