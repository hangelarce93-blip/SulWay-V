import test from "node:test";
import assert from "node:assert/strict";
import { createQueue, URL_SCRIPT, post } from "../../nueva/js/core/api.js";

const fakeStorage = (init = {}) => {
  const m = { ...init };
  return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, _m: m };
};
const res = o => Promise.resolve({ json: () => Promise.resolve(o) });
const okFetch = sent => (url, opt) => { sent.push(JSON.parse(opt.body)); return res({ ok: true }); };
const replyFetch = (reply, sent = []) => (url, opt) => { sent.push(JSON.parse(opt.body)); return res(reply); };
const SES = () => ({ codigo: "1" });
const mk = (fetchImpl, extra = {}, mem = fakeStorage()) =>
  createQueue({ K: "sw7_lucas_", getSession: SES, fetchImpl, storage: mem, ...extra });

test("post usa text/plain y la URL de v8.3", async () => {
  let seen;
  await post({ a: 1 }, (u, o) => { seen = [u, o]; return res({ ok: true }); });
  assert.equal(seen[0], URL_SCRIPT);
  assert.equal(seen[1].method, "POST");
  assert.equal(seen[1].headers["Content-Type"], "text/plain");
});
test("lee la cola de v8.3 y la sube", async () => {
  const mem = fakeStorage({ sw7_lucas_q: JSON.stringify([{ tipo: "venta", id: "v1", codigo: "1", venta: { id: "v1" } }]) });
  const sent = [];
  const q = mk(okFetch(sent), {}, mem);
  await q.flush();
  assert.equal(sent[0].accion, "guardar"); assert.equal(sent[0].codigo, "1");
  assert.equal(q.items().length, 0);
  assert.equal(mem._m.sw7_lucas_q, "[]");
});
test("ciclo usa accion ciclo", async () => {
  const sent = [];
  const q = mk(okFetch(sent));
  await q.push({ tipo: "ciclo", id: "c1", ciclo: { id: "c1" } });
  assert.equal(sent[0].accion, "ciclo"); assert.deepEqual(sent[0].ciclo, { id: "c1" });
});
for (const e of ["datos", "permiso", "autorizacion", "justificacion", "motivo"]) {
  test("rechazo '" + e + "' no borra la venta", async () => {
    const q = mk(replyFetch({ ok: false, error: e }));
    await q.push({ tipo: "venta", id: "v2", venta: { id: "v2" } });
    assert.equal(q.items().length, 1); assert.equal(q.failed()[0].err, e);
    assert.equal(typeof q.failed()[0].errTs, "number");
  });
}
test("item con err se saltea y retry lo reactiva", async () => {
  const sent = [];
  let reply = { ok: false, error: "datos" };
  const q = mk((u, o) => { sent.push(1); return res(reply); });
  await q.push({ tipo: "venta", id: "v3", venta: {} });
  await q.flush(); assert.equal(sent.length, 1);
  reply = { ok: true };
  q.retry("v3"); assert.equal(q.failed().length, 0);
  await q.flush(); assert.equal(sent.length, 2); assert.equal(q.items().length, 0);
});
test("un rechazado no bloquea a los siguientes", async () => {
  const q = mk((u, o) => res(JSON.parse(o.body).venta.id === "a" ? { ok: false, error: "datos" } : { ok: true }));
  await q.push({ tipo: "venta", id: "a", venta: { id: "a" } });
  await q.push({ tipo: "venta", id: "b", venta: { id: "b" } });
  assert.deepEqual(q.items().map(x => x.id), ["a"]);
});
test("editar y volver a subir reemplaza, limpia err y conserva auth", async () => {
  let reply = { ok: false, error: "datos" };
  const q = mk(() => res(reply));
  await q.push({ tipo: "venta", id: "v4", venta: { n: 1 }, auth: { codigo: "9", motivo: "m" } });
  assert.equal(q.failed().length, 1);
  reply = { ok: false, error: "datos" };
  await q.push({ tipo: "venta", id: "v4", venta: { n: 2 } });
  assert.equal(q.items().length, 1);
  assert.equal(q.items()[0].venta.n, 2);
  assert.deepEqual(q.items()[0].auth, { codigo: "9", motivo: "m" });
  assert.equal(q.items()[0].err, "datos"); // re-rechazado por el server, no heredado
});
for (const e of ["autorizacion", "permiso"]) {
  test("rechazo '" + e + "': el código de gerencia se borra de la cola guardada (hay que volver a autorizar)", async () => {
    const mem = fakeStorage();
    const q = mk(replyFetch({ ok: false, error: e }), {}, mem);
    await q.push({ tipo: "venta", id: "a", venta: { id: "a" }, auth: { codigo: "9", motivo: "m" } });
    assert.equal(guardada(mem)[0].err, e);
    assert.equal("auth" in guardada(mem)[0], false);
    escribir(mem, []); // si otra copia la borra, vuelve sin el código
    assert.equal("auth" in q.items()[0], false);
    assert.ok(!/"9"/.test(JSON.stringify(mem._m)), "el código no queda en el celular");
  });
}
test("un rechazo de otro tipo conserva la autorización", async () => {
  const q = mk(replyFetch({ ok: false, error: "datos" }));
  await q.push({ tipo: "venta", id: "a", venta: {}, auth: { codigo: "9", motivo: "m" } });
  assert.deepEqual(q.failed()[0].auth, { codigo: "9", motivo: "m" });
});
test("retry con una autorización nueva la manda con el envío (solo codigo y motivo)", async () => {
  const sent = [];
  let reply = { ok: false, error: "autorizacion" };
  const q = mk((u, o) => { sent.push(JSON.parse(o.body)); return res(reply); });
  await q.push({ tipo: "venta", id: "a", venta: { id: "a" }, auth: { codigo: "9", motivo: "m" } });
  reply = { ok: true };
  assert.equal(q.retry("a", { codigo: "7", motivo: "otra vez", nombre: "Bianca" }), true);
  await q.flush();
  assert.deepEqual(sent[1].auth, { codigo: "7", motivo: "otra vez" });
  assert.equal(q.items().length, 0);
});
test("reemplazo sin enviar no tiene err", async () => {
  const mem = fakeStorage();
  const q = mk(() => res({ ok: false, error: "datos" }), { getSession: () => ({ codigo: "1" }) }, mem);
  await q.push({ tipo: "venta", id: "v5", venta: {} });
  // simula red caída al reintentar
  const q2 = createQueue({ K: "sw7_lucas_", getSession: SES, storage: mem, fetchImpl: () => Promise.reject(new Error("net")) });
  await q2.push({ tipo: "venta", id: "v5", venta: { n: 2 } });
  assert.equal(q2.items().length, 1); assert.equal("err" in q2.items()[0], false);
});
test("error de red deja la cola intacta", async () => {
  let changes = 0;
  const q = mk(() => Promise.reject(new TypeError("fail")), { onChange: () => changes++ });
  await q.push({ tipo: "venta", id: "v6", venta: {} });
  await q.push({ tipo: "venta", id: "v7", venta: {} });
  assert.equal(q.items().length, 2);
  assert.ok(q.items().every(x => !("err" in x)));
  assert.ok(changes >= 2);
});
for (const e of ["vencido", "codigo"]) {
  test(e + " expulsa y deja la cola intacta", async () => {
    const exp = [];
    const q = mk(replyFetch({ ok: false, error: e }), { onExpel: x => exp.push(x) });
    await q.push({ tipo: "venta", id: "v8", venta: {} });
    assert.deepEqual(exp, [e]);
    assert.equal(q.items().length, 1); assert.equal("err" in q.items()[0], false);
  });
}
test("onChange se llama al cambiar la cola", async () => {
  let n = 0;
  const q = mk(okFetch([]), { onChange: () => n++ });
  await q.push({ tipo: "venta", id: "v9", venta: {} });
  assert.ok(n >= 2); // push + envío ok
});
test("sin sesión no encola", async () => {
  const q = mk(okFetch([]), { getSession: () => null });
  await q.push({ tipo: "venta", id: "x", venta: {} });
  assert.equal(q.items().length, 0);
});
test("una sola respuesta desconocida, vacía o que no es JSON no marca la venta: se reintenta", async () => {
  for (const reply of [{ ok: false, error: "boom" }, { ok: false }, null]) {
    const q = mk(() => res(reply));
    await q.push({ tipo: "venta", id: "t1", venta: {} });
    await q.push({ tipo: "venta", id: "t2", venta: {} });
    assert.equal(q.items().length, 2);
    assert.ok(q.items().every(x => !("err" in x)));
  }
  const q = mk(() => Promise.resolve({ json: () => Promise.reject(new SyntaxError("x")) }));
  await q.push({ tipo: "venta", id: "t3", venta: {} });
  assert.equal(q.items().length, 1); assert.equal("err" in q.items()[0], false);
});
test("lo pushed durante un flush en curso se envía en el mismo flush", async () => {
  const sent = [];
  let q; let first = true;
  q = mk(async (u, o) => {
    sent.push(JSON.parse(o.body).venta.id);
    if (first) { first = false; q.push({ tipo: "venta", id: "late", venta: { id: "late" } }); }
    return { json: async () => ({ ok: true }) };
  });
  await q.push({ tipo: "venta", id: "early", venta: { id: "early" } });
  assert.deepEqual(sent, ["early", "late"]); assert.equal(q.items().length, 0);
});
test("onReply recibe (item, reply) y si tira igual se quita el item", async () => {
  const got = [];
  const q = mk(replyFetch({ ok: true, com: 5 }), { onReply: (it, r) => { got.push([it.id, r.com]); throw new Error("hook"); } });
  await q.push({ tipo: "venta", id: "r1", venta: {} });
  assert.deepEqual(got, [["r1", 5]]); assert.equal(q.items().length, 0);
});

/* ---- lo guardado manda: otra copia de la app (v8.3, otra pestaña, la app instalada) escribe la misma cola ---- */
const Q = "sw7_lucas_q";
const guardada = mem => JSON.parse(mem._m[Q] || "[]");
const escribir = (mem, q) => { mem._m[Q] = JSON.stringify(q); };
const sinRed = () => Promise.reject(new TypeError("Failed to fetch"));
test("encolar relee la cola guardada: no pisa lo que sumó otra copia", async () => {
  const mem = fakeStorage();
  const q = mk(sinRed, {}, mem);
  await q.push({ tipo: "venta", id: "a", venta: { id: "a" } });
  escribir(mem, guardada(mem).concat({ tipo: "venta", id: "b", codigo: "1", venta: { id: "b" } })); // v8.3 suma b
  await q.push({ tipo: "venta", id: "c", venta: { id: "c" } });
  assert.deepEqual(guardada(mem).map(x => x.id), ["a", "b", "c"]);
  assert.deepEqual(q.items().map(x => x.id), ["a", "b", "c"]);
});
test("flush manda también lo que otra copia sumó después de crear la cola", async () => {
  const mem = fakeStorage(), sent = [];
  const q = mk(okFetch(sent), {}, mem);
  escribir(mem, [{ tipo: "venta", id: "b", codigo: "1", venta: { id: "b" } }]);
  await q.flush();
  assert.deepEqual(sent.map(x => x.venta.id), ["b"]);
  assert.deepEqual(guardada(mem), []);
});
test("tras subir saca solo lo que mandó: si otra copia lo cambió mientras viajaba, queda y se manda la versión nueva", async () => {
  const mem = fakeStorage(), sent = [];
  let first = true;
  const q = mk(async (u, o) => {
    const b = JSON.parse(o.body); sent.push(b.venta.n);
    if (first) { first = false; escribir(mem, [{ tipo: "venta", id: "a", codigo: "1", venta: { id: "a", n: 2 } }]); }
    return { json: async () => ({ ok: true }) };
  }, {}, mem);
  await q.push({ tipo: "venta", id: "a", venta: { id: "a", n: 1 } });
  assert.deepEqual(sent, [1, 2]);
  assert.deepEqual(guardada(mem), []);
});
test("rechazo: se marca lo guardado aunque otra copia haya sumado algo mientras viajaba", async () => {
  const mem = fakeStorage();
  const q = mk(async () => {
    if (!guardada(mem).some(x => x.id === "b")) escribir(mem, guardada(mem).concat({ tipo: "venta", id: "b", codigo: "1", venta: { id: "b" } }));
    return { json: async () => ({ ok: false, error: "datos" }) };
  }, {}, mem);
  await q.push({ tipo: "venta", id: "a", venta: { id: "a" } });
  const g = guardada(mem);
  assert.deepEqual(g.map(x => x.id), ["a", "b"]);
  assert.equal(g[0].err, "datos"); assert.equal(g[1].err, "datos");
});
test("repone lo que encoló y otra copia borró sin que llegara al servidor (v8.3 con su cola vieja)", async () => {
  const mem = fakeStorage();
  const q = mk(sinRed, {}, mem);
  await q.push({ tipo: "venta", id: "a", venta: { id: "a" } });
  escribir(mem, [{ tipo: "venta", id: "d", codigo: "1", venta: { id: "d" } }]); // v8.3 escribe su cola, sin a
  assert.deepEqual(q.items().map(x => x.id).sort(), ["a", "d"]);
  assert.deepEqual(guardada(mem).map(x => x.id).sort(), ["a", "d"]);
  escribir(mem, []); // otra vez
  q.revisar();
  assert.deepEqual(guardada(mem).map(x => x.id), ["a"]);
});
test("repone también lo que marcó como rechazado (la v8.3 lo descarta; v9 nunca)", async () => {
  const mem = fakeStorage();
  const q = mk(replyFetch({ ok: false, error: "datos" }), {}, mem);
  await q.push({ tipo: "venta", id: "a", venta: { id: "a" } });
  escribir(mem, []);
  assert.equal(q.failed().length, 1); assert.equal(q.failed()[0].err, "datos");
});
test("no repone lo que otra pestaña de v9 ya subió", async () => {
  const mem = fakeStorage(), sent = [];
  const a = mk(sinRed, {}, mem), b = mk(okFetch(sent), {}, mem);
  await a.push({ tipo: "venta", id: "x", venta: { id: "x" } });
  await b.flush();
  assert.deepEqual(sent.map(x => x.venta.id), ["x"]);
  assert.deepEqual(a.items(), []);
  assert.deepEqual(guardada(mem), []);
});
test("si otra copia reemplazó el envío con una versión suya, no se repone el viejo", async () => {
  const mem = fakeStorage();
  const q = mk(sinRed, {}, mem);
  await q.push({ tipo: "venta", id: "a", venta: { id: "a", n: 1 } });
  escribir(mem, [{ tipo: "venta", id: "a", codigo: "1", venta: { id: "a", n: 2 } }]);
  q.revisar();
  escribir(mem, []); // la otra copia la subió
  assert.deepEqual(q.items(), []);
});
test("retry relee lo guardado y no pisa lo que sumó otra copia", async () => {
  const mem = fakeStorage();
  const q = mk(replyFetch({ ok: false, error: "datos" }), {}, mem);
  await q.push({ tipo: "venta", id: "a", venta: { id: "a" } });
  escribir(mem, guardada(mem).concat({ tipo: "venta", id: "b", codigo: "1", venta: { id: "b" } }));
  assert.equal(q.retry("a"), true);
  assert.deepEqual(guardada(mem).map(x => x.id), ["a", "b"]);
  assert.equal("err" in guardada(mem)[0], false);
});
test("la cola guarda solo los campos de v8.3 (más err/errTs): la huella y lo subido van en sw9_", async () => {
  const mem = fakeStorage();
  const q = mk(() => res({ ok: true }), {}, mem);
  await q.push({ tipo: "venta", id: "a", venta: { id: "a" } });
  const q2 = mk(sinRed, {}, mem);
  await q2.push({ tipo: "venta", id: "b", venta: { id: "b" } });
  assert.deepEqual(Object.keys(guardada(mem)[0]).sort(), ["codigo", "id", "tipo", "venta"]);
  assert.ok(Object.keys(mem._m).every(k => k === Q || k.startsWith("sw9_")), Object.keys(mem._m).join());
});

/* ---- error del servidor (I1): avisa, y a las 3 fallas seguidas marca "servidor" y sigue con lo demás ---- */
const vueltas = async (q, n) => { for (let i = 0; i < n; i++) await q.flush(); };
test("error del servidor: avisa con el motivo y a la 3.ª falla seguida la marca 'servidor'; la cola sigue y no se descarta", async () => {
  const mem = fakeStorage(), errs = [], sent = [];
  const q = mk((u, o) => { const b = JSON.parse(o.body); sent.push(b.venta.id); return res(b.venta.id === "a" ? { ok: false, error: "boom" } : { ok: true }); },
    { onServerError: e => errs.push(e) }, mem);
  await q.push({ tipo: "venta", id: "a", venta: { id: "a" } }); // falla 1
  await q.push({ tipo: "venta", id: "b", venta: { id: "b" } }); // falla 2 (b espera detrás de a)
  assert.deepEqual(sent, ["a", "a"]);
  assert.equal(q.failed().length, 0);
  await q.flush(); // falla 3: se marca y sale b
  assert.deepEqual(sent, ["a", "a", "a", "b"]);
  assert.deepEqual(q.items().map(x => x.id), ["a"]);
  assert.equal(q.failed()[0].err, "servidor");
  assert.equal(typeof q.failed()[0].errTs, "number");
  assert.deepEqual(errs, ["boom", "boom", "boom"]);
  await q.flush(); assert.equal(sent.length, 4, "marcada: no se vuelve a mandar sola");
});
for (const [qué, fetchImpl] of [
  ["una respuesta que no es JSON (página de error)", () => Promise.resolve({ json: () => Promise.reject(new SyntaxError("<html>")) })],
  ["una respuesta vacía", () => res(null)],
  ["ok:false sin motivo", () => res({ ok: false })],
]) test(qué + " cuenta como error del servidor", async () => {
  const errs = [];
  const q = mk(fetchImpl, { onServerError: e => errs.push(e) });
  await q.push({ tipo: "venta", id: "a", venta: {} });
  await vueltas(q, 2);
  assert.equal(errs.length, 3);
  assert.equal(q.failed()[0].err, "servidor");
});
test("sin red (fetch tira) nunca se marca: reintento simple y aviso de sin internet", async () => {
  const net = [], srv = [];
  const q = mk(sinRed, { onNetError: () => net.push(1), onServerError: e => srv.push(e) });
  await q.push({ tipo: "venta", id: "a", venta: {} });
  await vueltas(q, 5);
  assert.equal(q.failed().length, 0); assert.equal(q.items().length, 1);
  assert.equal(net.length, 6); assert.equal(srv.length, 0);
});
test("la racha se corta si se edita, al reintentar o si llega una respuesta conocida", async () => {
  let reply = { ok: false, error: "boom" };
  const q = mk(() => res(reply));
  await q.push({ tipo: "venta", id: "a", venta: { n: 1 } });
  await q.flush(); // 2 fallas
  await q.push({ tipo: "venta", id: "a", venta: { n: 2 } }); // editada: cuenta de nuevo (1)
  await q.flush(); // 2
  assert.equal(q.failed().length, 0);
  await q.flush(); // 3
  assert.equal(q.failed()[0].err, "servidor");
  q.retry("a");
  await vueltas(q, 2);
  assert.equal(q.failed().length, 0, "Reintentar vuelve a dar 3 intentos");
  reply = { ok: false, error: "datos" }; await q.flush(); // rechazo conocido
  q.retry("a"); reply = { ok: false, error: "boom" };
  await vueltas(q, 2);
  assert.equal(q.failed().length, 0);
});
test("la cuenta de fallas queda guardada (sw9_) y sigue al abrir la app de nuevo", async () => {
  const mem = fakeStorage();
  const f = () => res({ ok: false, error: "boom" });
  const q = mk(f, {}, mem);
  await q.push({ tipo: "venta", id: "a", venta: {} });
  await q.flush();
  const q2 = mk(f, {}, mem);
  await q2.flush();
  assert.equal(q2.failed()[0].err, "servidor");
  assert.ok(Object.keys(mem._m).every(k => k === "sw7_lucas_q" || k.startsWith("sw9_")));
});
test("después de un envío que sale bien, la cuenta de la venta se borra", async () => {
  const mem = fakeStorage();
  let reply = { ok: false, error: "boom" };
  const q = mk(() => res(reply), {}, mem);
  await q.push({ tipo: "venta", id: "a", venta: {} });
  await q.flush();
  reply = { ok: true }; await q.flush();
  assert.equal(q.items().length, 0);
  assert.ok(!/venta\|a/.test(mem._m.sw9_lucas_cola || ""), mem._m.sw9_lucas_cola);
});
test("al abrir la app, lo marcado por error del servidor se vuelve a intentar; lo rechazado sigue marcado", async () => {
  const mem = fakeStorage({ sw7_lucas_q: JSON.stringify([
    { tipo: "venta", id: "a", codigo: "1", venta: { id: "a" }, err: "servidor", errTs: 1 },
    { tipo: "venta", id: "b", codigo: "1", venta: { id: "b" }, err: "datos", errTs: 1 },
  ]) });
  const sent = [];
  const q = mk(okFetch(sent), {}, mem);
  assert.deepEqual(q.items().map(x => [x.id, x.err || null]), [["a", null], ["b", "datos"]]);
  await q.flush();
  assert.deepEqual(sent.map(x => x.venta.id), ["a"]);
  assert.deepEqual(guardada(mem).map(x => x.id), ["b"]);
});
