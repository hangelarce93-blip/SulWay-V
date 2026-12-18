// Otra copia abierta de la app (v8.3 en otra pestaña, otra pestaña de v9, la app instalada al lado del navegador)
// guarda una venta sin internet: v9 no la tiene que perder nunca, ni de las ventas ni de la cola.
import test from 'node:test';
import assert from 'node:assert/strict';
import {openApp, loadFixture, URL_SCRIPT} from './helpers.mjs';

const K = 'sw7_lucas_';
const COORD = {sw7_sesion: JSON.stringify({codigo: 'A1', nombre: 'Lucas', rol: 'coord', com: {tipo: 'pct', valor: 10}})};
const venta = (id, nombre) => ({id, ts: Date.now(), nombre, hotel: 'Sagres', hab: '1', tel: '554799980338', A: 1, N: 0, S: 0,
  items: [{n: 'Mariscal', p: 140, done: false}], total: 140, metodo: 'Pix', cobrado: false, pagado: 0, anulada: false, motivo: '', cicloId: null});
/* nombres de las ventas guardadas en el celular: en la cola y en la lista de ventas */
const guardadas = page => page.evaluate(k => ({
  q: (JSON.parse(localStorage.getItem(k + 'q')) || []).map(x => x.venta.nombre).sort(),
  v: (JSON.parse(localStorage.getItem(k + 'ventas')) || []).map(x => x.nombre).sort(),
}), K);
const until = async (f, ms = 8000) => { const t = Date.now(); for (;;) { if (await f()) return; if (Date.now() - t > ms) throw new Error('timeout'); await new Promise(r => setTimeout(r, 50)); } };
const subidas = calls => [...new Set(calls.filter(c => c.accion === 'guardar').map(c => c.venta.nombre))].sort();

/* "sin señal" para las ventas: guardar falla como falla fetch sin red. Lo demás (sync) contesta. */
async function sinSenal(context) {
  const st = {on: true};
  await context.route(u => u.href.startsWith(URL_SCRIPT), r => {
    let b = {}; try { b = JSON.parse(r.request().postData() || '{}'); } catch (e) { /* cuerpo inválido */ }
    if (st.on && (b.accion === 'guardar' || b.accion === 'ciclo')) return r.abort('failed');
    return r.fallback();
  });
  return st;
}
/* una venta en v9 por la pantalla Vender (el camino real) */
async function venderEnV9(page, nombre) {
  await page.click('nav [data-go="venta"]');
  await page.waitForSelector('#vd-nombre');
  await page.fill('#vd-nombre', nombre);
  await page.click('[data-vd="hot"][data-h="Ilha da Madeira"]');
  await page.fill('#vd-hab', '304');
  await page.fill('#vd-tel', '47 99980338');
  await page.click('[data-vd="next"]');
  await page.click('.it:has-text("Mariscal")');
  await page.click('[data-vd="next"]');
  await page.click('[data-vd="next"]');
  await page.waitForFunction(() => /Venta guardada/.test((document.querySelector('#ts') || {}).textContent || ''));
  await page.waitForSelector('.sheet'); // primer contacto
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('.sov'));
}
/* una venta en la v8.3 real (index.html de la raíz), por su pantalla */
async function venderEnV83(p, nombre) {
  await p.fill('#nombre', nombre);
  await p.click('#hots [data-h="Ilha da Madeira"]');
  await p.fill('#hab', '12');
  await p.fill('#tel', '47 99980338');
  await p.click('#gE .sb:has-text("Mariscal")');
  await p.uncheck('#pc');
  await p.click('#guardar');
  await p.waitForFunction(() => /Venta guardada/.test(document.getElementById('ts').textContent));
}
const abrir = () => openApp({storage: COORD, reducedMotion: true, fixtures: {sync: loadFixture('sync'), guardar: {ok: true}}});

test('una venta guardada sin internet en otra copia no se pierde cuando v9 vuelve al frente y guarda otra', async () => {
  const {page, context, calls, close} = await abrir();
  try {
    const red = await sinSenal(context);
    await page.waitForSelector('#vd-nombre', {timeout: 15000});
    // Otra página del mismo origen (como v8.3 en otra pestaña) guarda la venta B sin internet: queda en ventas y en la cola, como lo escribe v8.3
    const p2 = await context.newPage();
    await p2.goto(page.url().replace('/nueva/', '/nueva/manifest.webmanifest'));
    await p2.evaluate(([B, k]) => {
      const v = JSON.parse(localStorage.getItem(k + 'ventas') || '[]'); v.unshift(B); localStorage.setItem(k + 'ventas', JSON.stringify(v));
      const q = JSON.parse(localStorage.getItem(k + 'q') || '[]'); q.push({tipo: 'venta', id: 'vB', codigo: 'A1', venta: B}); localStorage.setItem(k + 'q', JSON.stringify(q));
    }, [venta('vB', 'Venta B'), K]);
    assert.deepEqual(await guardadas(page), {q: ['Venta B'], v: ['Venta B']});
    // v9 vuelve al frente: visibilitychange -> sincronizar (el servidor todavía no tiene B)
    await page.bringToFront();
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await until(() => calls.filter(c => c.accion === 'sync').length >= 2);
    await page.waitForTimeout(300);
    assert.deepEqual(await guardadas(page), {q: ['Venta B'], v: ['Venta B']}, 'el sync no borra B de las ventas');
    // el coordinador guarda C en v9 (sigue sin señal)
    await venderEnV9(page, 'Venta C');
    await page.waitForTimeout(200);
    assert.deepEqual(await guardadas(page), {q: ['Venta B', 'Venta C'], v: ['Venta B', 'Venta C']}, 'guardar C no saca a B');
    // vuelve la señal: suben las dos y la cola queda vacía
    red.on = false;
    await page.evaluate(() => dispatchEvent(new Event('online')));
    await until(async () => (await guardadas(page)).q.length === 0);
    assert.deepEqual(subidas(calls), ['Venta B', 'Venta C']);
    assert.deepEqual((await guardadas(page)).v, ['Venta B', 'Venta C']);
  } finally { await close(); }
});

test('v8.3 abierta con su cola vieja en memoria no le saca a v9 una venta pendiente (v9 la repone)', async () => {
  const {page, context, calls, close} = await abrir();
  try {
    const red = await sinSenal(context);
    await page.waitForSelector('#vd-nombre', {timeout: 15000});
    // la v8.3 real, abierta antes de que v9 guarde: lee la cola y las ventas (vacías) una sola vez, al arrancar
    const v8 = await context.newPage();
    await v8.goto(page.url().replace('/nueva/', '/index.html'));
    await v8.waitForSelector('#gE .sb');
    await page.bringToFront();
    await venderEnV9(page, 'Venta de v9');
    assert.deepEqual(await guardadas(page), {q: ['Venta de v9'], v: ['Venta de v9']});
    // en v8.3 se vende D por su pantalla: escribe sus ventas y su cola en memoria, que no tienen la venta de v9
    await venderEnV83(v8, 'Venta de v8.3');
    const ambas = ['Venta de v8.3', 'Venta de v9'];
    await until(async () => JSON.stringify(await guardadas(page)) === JSON.stringify({q: ambas, v: ambas}));
    // v9 sigue mostrando su venta en Mi control
    await page.click('[data-go="micontrol"]');
    await page.waitForFunction(() => /Venta de v9/.test(document.querySelector('#mc-lista').textContent));
    // vuelve la señal: las dos llegan al servidor
    red.on = false;
    await page.evaluate(() => dispatchEvent(new Event('online')));
    await until(() => subidas(calls).length === 2);
    assert.deepEqual(subidas(calls), ambas);
  } finally { await close(); }
});

test('dos pestañas de v9: la venta guardada en una no se pierde cuando la otra guarda o sincroniza', async () => {
  const {page, context, calls, close} = await abrir();
  try {
    const red = await sinSenal(context);
    await page.waitForSelector('#vd-nombre', {timeout: 15000});
    const p2 = await context.newPage();
    await p2.goto(page.url());
    await p2.waitForSelector('#vd-nombre', {timeout: 15000});
    await venderEnV9(p2, 'Venta pestaña 2');
    // la primera pestaña la ve sin recargar
    await page.bringToFront();
    await page.click('[data-go="micontrol"]');
    await page.waitForFunction(() => /Venta pestaña 2/.test(document.querySelector('#mc-lista').textContent));
    // vuelve al frente, sincroniza y guarda otra venta
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await page.waitForTimeout(300);
    await venderEnV9(page, 'Venta pestaña 1');
    assert.deepEqual(await guardadas(page), {q: ['Venta pestaña 1', 'Venta pestaña 2'], v: ['Venta pestaña 1', 'Venta pestaña 2']});
    // la segunda pestaña guarda otra más
    await p2.bringToFront();
    await venderEnV9(p2, 'Otra de la pestaña 2');
    const tres = ['Otra de la pestaña 2', 'Venta pestaña 1', 'Venta pestaña 2'];
    assert.deepEqual(await guardadas(page), {q: tres, v: tres});
    // vuelve la señal en las dos: suben las tres y no queda nada en la cola
    red.on = false;
    await page.evaluate(() => dispatchEvent(new Event('online')));
    await p2.evaluate(() => dispatchEvent(new Event('online')));
    await until(async () => (await guardadas(page)).q.length === 0);
    assert.deepEqual(subidas(calls), tres);
    assert.deepEqual((await guardadas(page)).v, tres);
  } finally { await close(); }
});
