import test from "node:test";
import assert from "node:assert/strict";
import { ld, sv, userKey } from "../../nueva/js/core/store.js";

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
