import test from 'node:test';
import assert from 'node:assert/strict';
import {openApp, loadFixture, isoOffset} from './helpers.mjs';

test('abre /nueva/ con título SulWay', async () => {
  const app = await openApp();
  try {
    assert.equal(await app.page.evaluate(() => document.title), 'SulWay');
  } finally { await app.close(); }
});

test('el mock responde por accion, registra calls y falla en desconocidas', async () => {
  const app = await openApp({fixtures: {sync: loadFixture('sync'), login: b => ({ok: true, nombre: b.codigo})}});
  try {
    const r = await app.page.evaluate(async () => {
      const u = 'https://script.google.com/macros/s/AKfycbxD7jTrou1VXLDD0JHYqxvt4-GhwwNRmHpg8rmeEdWfXCs_AlaBM19-2p07gp2iAm7R/exec';
      const p = a => fetch(u, {method: 'POST', headers: {'Content-Type': 'text/plain'}, body: JSON.stringify(a)}).then(x => x.json());
      return [await p({accion: 'sync'}), await p({accion: 'login', codigo: 'Z'}), await p({accion: 'nada'})];
    });
    assert.equal(r[0].cronograma[0].f, isoOffset(1));
    assert.equal(r[0].cronograma[4].min, 20);
    assert.equal(r[0].precios.length, 11);
    assert.equal(r[1].nombre, 'Z');
    assert.deepEqual(r[2], {ok: false, error: 'x'});
    assert.deepEqual(app.calls.map(c => c.accion), ['sync', 'login', 'nada']);
  } finally { await app.close(); }
});

test('storage precargado y reducedMotion', async () => {
  const app = await openApp({storage: {sw7_sesion: '{"nombre":"Lucas"}'}, reducedMotion: true});
  try {
    assert.equal(await app.page.evaluate(() => localStorage.getItem('sw7_sesion')), '{"nombre":"Lucas"}');
    assert.equal(await app.page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches), true);
  } finally { await app.close(); }
});
