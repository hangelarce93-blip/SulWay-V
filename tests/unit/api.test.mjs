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
  let reply = { ok: false, error: "autorizacion" };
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
test("respuesta no ok desconocida o vacía se trata como red", async () => {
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
