import test from "node:test";
import assert from "node:assert/strict";
import { normTel, fmtTel, pais } from "../../nueva/js/core/tel.js";

test("normTel Brasil local", () => assert.equal(normTel("47 99980338"), "554799980338"));
test("normTel Argentina con 9", () => assert.equal(normTel("+54 9 11 1234-5678"), "5491112345678"));
test("normTel incompleto", () => assert.equal(normTel("123"), null));
test("normTel vacío", () => assert.equal(normTel(""), ""));
test("normTel prefijo 00", () => assert.equal(normTel("0055 47 99980338"), "554799980338"));
test("normTel Argentina con 15", () => assert.equal(normTel("+54 11 15 1234-5678"), "5491112345678"));
test("fmtTel Brasil", () => assert.equal(fmtTel("554799980338"), "+55 47 9998-0338"));
test("fmtTel Argentina", () => assert.equal(fmtTel("5491112345678"), "+54 9 11 1234-5678"));
test("pais", () => { assert.equal(pais("554799980338"), "Brasil"); assert.equal(pais("5491112345678"), "Argentina"); assert.equal(pais("999"), ""); });
