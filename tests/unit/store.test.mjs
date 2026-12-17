import test from "node:test";
import assert from "node:assert/strict";
import { ld, sv, userKey, loadUser, saveUser } from "../../nueva/js/core/store.js";

export const fakeStorage = (init = {}) => {
  const m = { ...init };
  return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, _m: m };
};

test("userKey igual a v8.3", () => assert.equal(userKey("Belén Gómez"), "sw7_belen_gomez_"));
test("ld/sv redondean y devuelven default", () => {
  const s = fakeStorage();
  assert.deepEqual(ld("x", [1], s), [1]);
  sv("x", { a: 1 }, s);
  assert.deepEqual(ld("x", null, s), { a: 1 });
  s.setItem("bad", "{");
  assert.equal(ld("bad", 7, s), 7);
});
test("loadUser/saveUser usan claves v8.3", () => {
  const s = fakeStorage({ sw7_lu_q: JSON.stringify([{ id: "a" }]) });
  const u = loadUser("sw7_lu_", s);
  assert.deepEqual(u.q, [{ id: "a" }]);
  assert.deepEqual(u.ventas, []); assert.deepEqual(u.pres, {}); assert.equal(u.salc, null);
  saveUser("sw7_lu_", { ventas: [1], salc: { z: 1 } }, s);
  assert.equal(s._m.sw7_lu_ventas, "[1]"); assert.equal(s._m.sw7_lu_salc, '{"z":1}');
});
