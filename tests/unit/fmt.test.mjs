import test from "node:test";
import assert from "node:assert/strict";
import { fmt, masDias, lunesISO, nrm, hoyISO, fcorta, flarga, primer, cap, paxTxt, dia, dm, hora, r2 } from "../../nueva/js/core/fmt.js";

test("fmt miles y decimales", () => assert.equal(fmt(1234.5), "R$ 1.234,50"));
test("fmt entero", () => { assert.equal(fmt(100), "R$ 100"); assert.equal(fmt(1000), "R$ 1.000"); });
test("fmt decimales", () => assert.equal(fmt(99.9), "R$ 99,90"));
test("fmt negativo", () => assert.equal(fmt(-10), "−R$ 10"));
test("fmt cero", () => assert.equal(fmt(0), "R$ 0"));
test("masDias cruza año", () => assert.equal(masDias("2026-12-31", 1), "2027-01-01"));
test("lunesISO", () => assert.equal(lunesISO(new Date("2026-12-17T12:00").getTime()), "2026-12-14"));
test("lunesISO en domingo", () => assert.equal(lunesISO(new Date("2026-12-20T23:30").getTime()), "2026-12-14"));
test("nrm", () => assert.equal(nrm(" Açores  "), "acores"));
test("hoyISO/dia/dm/hora locales", () => {
  const t = new Date("2026-12-07T08:05").getTime();
  assert.equal(hoyISO(t), "2026-12-07"); assert.equal(dia(t), "2026-12-07");
  assert.equal(dm(t), "07/12"); assert.equal(hora(t), "08:05");
});
test("fcorta/flarga", () => { assert.equal(fcorta("2026-12-17"), "jue 17/12"); assert.equal(flarga("2026-12-17"), "jueves 17/12"); assert.equal(fcorta("x"), ""); });
test("primer/cap/r2", () => { assert.equal(primer("  Ana María "), "Ana"); assert.equal(cap("hola"), "Hola"); assert.equal(r2(1.005 + 1e-9), 1.01); });
test("paxTxt", () => {
  assert.equal(paxTxt(2, 1, 1), "2 adultos + 1 niño + 1 mayor de 60");
  assert.equal(paxTxt(0, 0, 0), "1 pax");
});
