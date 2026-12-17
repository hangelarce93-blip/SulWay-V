/* API + cola de envío (port de SulWay v8.3). La cola nunca descarta una venta: si el servidor
   la rechaza queda marcada con err/errTs hasta retry(id) o hasta que se edite y se vuelva a subir. */
import { ld, sv } from "./store.js";

export const URL_SCRIPT = "https://script.google.com/macros/s/AKfycbxD7jTrou1VXLDD0JHYqxvt4-GhwwNRmHpg8rmeEdWfXCs_AlaBM19-2p07gp2iAm7R/exec";
export const DEMO = URL_SCRIPT.indexOf("PEGAR_AQUI") === 0;
const RECHAZOS = ["autorizacion", "justificacion", "motivo", "permiso", "datos"];
const ACC = { venta: "guardar", ciclo: "ciclo" };

export function post(body, fetchImpl = globalThis.fetch) {
  return fetchImpl(URL_SCRIPT, { method: "POST", headers: { "Content-Type": "text/plain" }, body: JSON.stringify(body) })
    .then(r => r.json());
}

export function createQueue({ K, getSession, fetchImpl, onExpel, onChange, onReply, onServerError, storage } = {}) {
  const st = storage || globalThis.localStorage;
  const key = K + "q";
  let q = ld(key, [], st);
  if (!Array.isArray(q)) q = [];
  let sending = null;
  const save = () => { sv(key, q, st); if (onChange) onChange(); };

  function push(it) {
    const ses = getSession && getSession();
    if (DEMO || !ses) return;
    it.codigo = ses.codigo;
    const prev = q.find(x => x.tipo === it.tipo && x.id === it.id);
    if (prev && prev.auth && !it.auth) it.auth = prev.auth;
    delete it.err; delete it.errTs;
    q = q.filter(x => !(x.tipo === it.tipo && x.id === it.id));
    q.push(it);
    save();
    return flush();
  }

  function flush() {
    const ses = getSession && getSession();
    if (DEMO || !ses) return Promise.resolve();
    if (sending) return sending;
    const run = (async () => {
      await null; // nunca terminar de forma síncrona: sending se asigna antes del finally
      try {
        let it;
        while ((it = q.find(x => !x.err))) { // cola viva: incluye lo agregado durante el envío
          const body = { accion: ACC[it.tipo], codigo: it.codigo };
          if (it.venta) body.venta = it.venta;
          if (it.ciclo) body.ciclo = it.ciclo;
          if (it.auth) body.auth = it.auth;
          let r;
          try { r = await post(body, fetchImpl); } catch (e) { return; } // red: cola intacta
          if (!r || typeof r !== "object") { if (onServerError) onServerError("vacio"); return; } // respuesta vacía
          if (!r.ok) {
            const err = r.error;
            if (err === "codigo" || err === "vencido") { if (onExpel) onExpel(err); return; }
            if (RECHAZOS.indexOf(err) < 0) { if (onServerError) onServerError(err); return; } // transitorio/desconocido: reintentar luego
            if (q.includes(it)) { it.err = err; it.errTs = Date.now(); save(); }
            continue;
          }
          if (onReply) { try { onReply(it, r); } catch (e) { /* el hook no debe trabar la cola */ } }
          q = q.filter(x => x !== it);
          save();
        }
      } finally { sending = null; }
    })();
    sending = run;
    return run;
  }

  function retry(id) {
    let hit = false;
    q.forEach(x => { if (x.id === id && x.err) { delete x.err; delete x.errTs; hit = true; } });
    if (hit) save();
    return hit;
  }

  return { push, flush, retry, items: () => q.slice(), failed: () => q.filter(x => x.err) };
}
