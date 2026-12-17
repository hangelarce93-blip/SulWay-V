/* API + cola de envío (port de SulWay v8.3). La cola nunca descarta una venta: si el servidor
   la rechaza queda marcada con err/errTs hasta retry(id) o hasta que se edite y se vuelva a subir. */
import { ld, sv } from "./store.js";

export const URL_SCRIPT = "https://script.google.com/macros/s/AKfycbxD7jTrou1VXLDD0JHYqxvt4-GhwwNRmHpg8rmeEdWfXCs_AlaBM19-2p07gp2iAm7R/exec";
export const DEMO = URL_SCRIPT.indexOf("PEGAR_AQUI") === 0;
const ACC = { venta: "guardar", ciclo: "ciclo" };

export function post(body, fetchImpl = globalThis.fetch) {
  return fetchImpl(URL_SCRIPT, { method: "POST", headers: { "Content-Type": "text/plain" }, body: JSON.stringify(body) })
    .then(r => r.json());
}

export function createQueue({ K, getSession, fetchImpl, onExpel, onChange, onReply, storage } = {}) {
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
        for (const it of q.slice()) {
          if (it.err || !q.includes(it)) continue;
          const body = { accion: ACC[it.tipo], codigo: it.codigo };
          if (it.venta) body.venta = it.venta;
          if (it.ciclo) body.ciclo = it.ciclo;
          if (it.auth) body.auth = it.auth;
          let r;
          try { r = await post(body, fetchImpl); } catch (e) { return; } // red: cola intacta
          if (!r || !r.ok) {
            const err = (r && r.error) || "x";
            if (err === "codigo" || err === "vencido") { if (onExpel) onExpel(err); return; }
            if (q.includes(it)) { it.err = err; it.errTs = Date.now(); save(); }
            continue;
          }
          if (onReply) onReply(it, r);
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
