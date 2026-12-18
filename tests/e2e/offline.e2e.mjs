import test from 'node:test';
import assert from 'node:assert/strict';
import {openApp} from './helpers.mjs';

const coordSession = {sw7_sesion: JSON.stringify({codigo: 'A1', nombre: 'Lucas', rol: 'coord'})};

test('abre sin internet después de la primera visita', async () => {
  const {page, context, close} = await openApp({sw: true, storage: coordSession, fixtures: {sync: {ok: true}}});
  try {
    await page.waitForFunction(() => navigator.serviceWorker.controller, null, {timeout: 20000});
    assert.equal(await page.evaluate(() => navigator.serviceWorker.getRegistration().then(r => !!r)), true);
    await page.waitForSelector('nav', {timeout: 15000});
    await context.setOffline(true);
    await page.reload();
    await page.waitForSelector('nav', {timeout: 15000});
    assert.ok(await page.isVisible('nav'));
  } finally { await close(); }
});

test('primer ingreso sin internet avisa', async () => {
  const {page, close} = await openApp({sw: true, netFail: true});
  try {
    await page.waitForSelector('#codigo', {timeout: 15000});
    await page.fill('#codigo', '31072002');
    await page.click('#entrar');
    await page.waitForFunction(() => /la primera vez necesitás internet/.test((document.getElementById('ts') || {}).textContent || ''), null, {timeout: 10000});
  } finally { await close(); }
});

test('el manifest declara la app instalable', async () => {
  const {page, close} = await openApp({sw: true});
  try {
    const m = await page.evaluate(() => fetch(document.querySelector('link[rel=manifest]').href).then(r => r.json()));
    assert.equal(m.name, 'SulWay Ventas');
    assert.equal(m.display, 'standalone');
    assert.equal(m.theme_color, '#070d0a');
  } finally { await close(); }
});

test('gerencia funciona sin internet: Tablero, Historial y Gestión salen del service worker', async () => {
  const fs = await import('node:fs');
  const rd = n => JSON.parse(fs.readFileSync(new URL('../fixtures/' + n, import.meta.url), 'utf8'));
  const PANEL = rd('panel.json');
  const ger = {sw7_sesion: JSON.stringify({codigo: 'G1', nombre: 'Bianca', rol: 'gerencia', com: null, grupo: ''})};
  const {page, context, close} = await openApp({sw: true, storage: ger, reducedMotion: true, fixtures: {panel: b => PANEL[b.grupo || '*'] || PANEL['*'], semana: rd('semana.json'), gestion: rd('gestion.json')}});
  try {
    await page.waitForFunction(() => navigator.serviceWorker.controller, null, {timeout: 20000});
    await page.waitForSelector('.gr-bento .tile', {timeout: 15000});
    await context.setOffline(true);
    await page.reload();
    await page.waitForSelector('.gr-bento .tile', {timeout: 15000});
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.gr-bento')).display), 'grid');
    await page.click('[data-go="historial"]');
    await page.waitForSelector('.gr-hist', {timeout: 15000});
    await page.click('[data-go="gestion"]');
    await page.waitForSelector('.gs-page', {timeout: 15000});
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.gs-tabs')).position), 'sticky');
  } finally { await close(); }
});
