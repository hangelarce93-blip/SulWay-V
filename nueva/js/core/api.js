/* API + cola de envío (port de SulWay v8.3). La cola nunca descarta una venta: si el servidor
   la rechaza queda marcada con err/errTs hasta retry(id) o hasta que se edite y se vuelva a subir.
   Un error del servidor (respuesta que no es JSON, vacía o con un error desconocido) avisa y, a la 3.ª falla seguida
   de la misma venta, la marca err "servidor": queda en la cola con Reintentar y la cola sigue con lo demás. Sin red
   (fetch tira) es solo reintentar más tarde. Al abrir la app (o volver a entrar) lo marcado "servidor" se intenta de nuevo.
   Lo guardado en el celular manda: otra copia abierta (la v8.3 en otra pestaña, otra pestaña de v9, la app
   instalada al lado del navegador) escribe la misma cola K+"q". Por eso cada cambio relee la cola guardada y se
   aplica por tipo+id, y un envío solo se saca si lo guardado sigue siendo lo mismo que se mandó (misma huella).
   Lo que esta copia encoló y otra borró sin que llegara al servidor, se repone. La cola guarda solo los campos
   de v8.3 (más err/errTs, que la v8.3 ignora); lo que lleva v9 para esto va en la clave sw9_<usuario>_cola. */
import { ld, sv } from "./store.js";

export const URL_SCRIPT = "https://script.google.com/macros/s/AKfycbxD7jTrou1VXLDD0JHYqxvt4-GhwwNRmHpg8rmeEdWfXCs_AlaBM19-2p07gp2iAm7R/exec";
export const DEMO = URL_SCRIPT.indexOf("PEGAR_AQUI") === 0;
const RECHAZOS = ["autorizacion", "justificacion", "motivo", "permiso", "datos"];
/* rechazos que se resuelven con una autorización nueva de la gerencia: el código viejo se borra de la cola */
export const PIDE_AUT = ["autorizacion", "permiso"];
const ACC = { venta: "guardar", ciclo: "ciclo" };

const pedido = body => ({ method: "POST", headers: { "Content-Type": "text/plain" }, body: JSON.stringify(body) });
export function post(body, fetchImpl = globalThis.fetch) {
  return fetchImpl(URL_SCRIPT, pedido(body)).then(r => r.json());
}
const FALLAS = 3; // errores del servidor seguidos antes de marcar la venta

const clave = x => x.tipo + "|" + x.id;
const copia = x => JSON.parse(JSON.stringify(x));
/* cyrb53: hash de 53 bits, de sobra para distinguir envíos */
function hash(s) {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}
/* huella de un envío: lo que viaja al servidor. Misma huella = mismo envío (sirve también para lo que encoló la v8.3) */
const huella = x => hash(JSON.stringify([x.tipo, x.id, x.codigo, x.venta || null, x.ciclo || null, x.auth || null]));

export function createQueue({ K, getSession, fetchImpl, onExpel, onChange, onReply, onServerError, onNetError, storage } = {}) {
  const st = storage || globalThis.localStorage, fx = fetchImpl || ((u, o) => globalThis.fetch(u, o));
  const key = K + "q", bkey = K.replace(/^sw7_/, "sw9_") + "cola";
  /* lo que esta copia encoló o cambió y todavía no llegó al servidor: clave -> { h, it } */
  const propios = new Map();
  const propio = it => { propios.set(clave(it), { h: huella(it), it: copia(it) }); };
  let sending = null;

  const libro = () => { const b = ld(bkey, null, st); return b && typeof b === "object" && !Array.isArray(b) ? b : {}; };
  /* fallas seguidas del servidor por envío: clave -> { h, n }. n = null borra la cuenta */
  function cuenta(k, h, n) {
    const b = libro(), f = b.f && typeof b.f === "object" ? b.f : {};
    if (n == null) { if (!(k in f)) return; delete f[k]; } else f[k] = { h, n };
    b.f = f; sv(bkey, b, st);
  }
  /* lo que ya llegó al servidor (lo lee otra pestaña de v9 para no reponerlo) */
  function subido(k, h) {
    const b = libro();
    b.ok = (Array.isArray(b.ok) ? b.ok : []).filter(x => x !== h).concat(h).slice(-60);
    if (b.f && b.f[k]) delete b.f[k];
    sv(bkey, b, st);
  }
  /* error del servidor: avisa y suma una falla; a la 3.ª seguida marca la venta. true si la marcó */
  function falla(it, h, motivo) {
    const k = clave(it), f = libro().f, prev = f && f[k] && f[k].h === h ? f[k].n : 0, n = prev + 1;
    if (onServerError) onServerError(motivo);
    if (n < FALLAS) { cuenta(k, h, n); return false; }
    cuenta(k, h, null);
    cambiar(it, h, x => { x.err = "servidor"; x.errTs = Date.now(); }); // si se editó mientras viajaba, sigue la versión nueva
    return true;
  }

  /* la cola guardada; si otra copia borró algo propio que no llegó al servidor, vuelve a la cola */
  function leer() {
    let q = ld(key, [], st);
    if (!Array.isArray(q)) q = [];
    if (!propios.size) return q;
    let ok = null, repuso = false;
    propios.forEach((p, k) => {
      const s = q.find(x => clave(x) === k);
      if (s) { if (huella(s) !== p.h) propios.delete(k); return; } // otra copia lo reemplazó por una versión suya
      if (!ok) { const b = libro(); ok = Array.isArray(b.ok) ? b.ok : []; }
      if (ok.indexOf(p.h) >= 0) { propios.delete(k); return; } // otra pestaña de v9 ya lo subió
      q.push(copia(p.it)); repuso = true; // lo borró otra copia sin subirlo: vuelve
    });
    if (repuso) sv(key, q, st);
    return q;
  }
  const save = q => { sv(key, q, st); if (onChange) onChange(); };

  function push(it) {
    const ses = getSession && getSession();
    if (DEMO || !ses) return;
    it.codigo = ses.codigo;
    const q = leer();
    const prev = q.find(x => clave(x) === clave(it));
    if (prev && prev.auth && !it.auth) it.auth = prev.auth;
    delete it.err; delete it.errTs;
    const nq = q.filter(x => clave(x) !== clave(it));
    nq.push(it);
    propio(it);
    save(nq);
    return flush();
  }

  /* cambia lo guardado si sigue siendo el mismo envío (si se editó mientras viajaba, manda la versión nueva) */
  function cambiar(it, h, fn) {
    const q = leer(), s = q.find(x => clave(x) === clave(it) && huella(x) === h);
    if (!s) return false;
    fn(s); propio(s); save(q);
    return true;
  }
  function quitar(it, h) {
    const p = propios.get(clave(it));
    if (p && p.h === h) propios.delete(clave(it));
    subido(clave(it), h);
    const q = leer(), nq = q.filter(x => !(clave(x) === clave(it) && huella(x) === h));
    if (nq.length !== q.length) save(nq); else if (onChange) onChange();
  }

  function flush() {
    const ses = getSession && getSession();
    if (DEMO || !ses) return Promise.resolve();
    if (sending) return sending;
    const run = (async () => {
      await null; // nunca terminar de forma síncrona: sending se asigna antes del finally
      const hechos = new Set(); // si lo guardado no se pudo escribir, no se vuelve a mandar lo mismo en esta vuelta
      try {
        let it;
        while (getSession && getSession() && (it = leer().find(x => !x.err))) { // cola viva: incluye lo agregado durante el envío
          const h = huella(it);
          if (hechos.has(clave(it) + h)) return;
          hechos.add(clave(it) + h);
          const body = { accion: ACC[it.tipo], codigo: it.codigo };
          if (it.venta) body.venta = it.venta;
          if (it.ciclo) body.ciclo = it.ciclo;
          if (it.auth) body.auth = it.auth;
          let res, r;
          try { res = await fx(URL_SCRIPT, pedido(body)); } catch (e) { if (onNetError) onNetError(); return; } // sin red: cola intacta
          try { r = await res.json(); } catch (e) { r = null; } // página de error del servidor
          if (!r || typeof r !== "object") { if (falla(it, h, "respuesta")) continue; return; }
          if (!r.ok) {
            const err = r.error;
            if (err === "codigo" || err === "vencido") { if (onExpel) onExpel(err); return; }
            if (RECHAZOS.indexOf(err) < 0) { if (falla(it, h, err || "respuesta")) continue; return; } // desconocido: reintentar luego
            cuenta(clave(it), h, null);
            cambiar(it, h, x => { x.err = err; x.errTs = Date.now(); if (PIDE_AUT.indexOf(err) >= 0) delete x.auth; });
            continue;
          }
          if (onReply) { try { onReply(it, r); } catch (e) { /* el hook no debe trabar la cola */ } }
          quitar(it, h);
        }
      } finally { sending = null; }
    })();
    sending = run;
    return run;
  }

  /* auth: autorización nueva para lo rechazado por PIDE_AUT (viaja solo codigo y motivo, como en v8.3) */
  function retry(id, auth) {
    const q = leer();
    let hit = false;
    q.forEach(x => {
      if (x.id !== id || !x.err) return;
      delete x.err; delete x.errTs;
      if (auth) x.auth = { codigo: auth.codigo, motivo: auth.motivo };
      propio(x); cuenta(clave(x), null, null); hit = true;
    });
    if (hit) save(q);
    return hit;
  }

  /* al abrir la app o volver a entrar: lo que falló por error del servidor vuelve a intentarse (un rechazo, no: el
     servidor contestaría lo mismo; espera a que el coordinador toque Reintentar o lo edite) */
  const q0 = leer(), viejas = q0.filter(x => x.err === "servidor");
  if (viejas.length) { viejas.forEach(x => { delete x.err; delete x.errTs; propio(x); }); sv(key, q0, st); }

  return { push, flush, retry, revisar: () => { leer(); }, items: () => leer(), failed: () => leer().filter(x => x.err), enviando: () => !!sending };
}
