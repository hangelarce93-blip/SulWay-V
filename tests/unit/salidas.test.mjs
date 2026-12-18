import test from "node:test";
import assert from "node:assert/strict";
import { misEntradas, grupos, cuenta, pkey, buckets, faltantes, esGrupal, podarPres } from "../../nueva/js/core/salidas.js";

const T0 = new Date("2026-12-17T10:00:00").getTime();
const ent = (id, f, h, extra = {}) => ({ id, vend: "Lucas", nombre: id, hotel: "", hab: "1", tel: "1", A: 1, N: 0, S: 0, a: "X" + f + h, f, n: "X", ...extra });

test("venta sin teléfono ni habitación aparece en la salida", () => {
  const v = {id:"v1",nombre:"Ana",hotel:"Sagres",hab:"",tel:"",A:2,items:[{n:"Mariscal",p:280,sal:[{a:"Mariscal",f:"2026-12-18"}]}]};
  const g = grupos(misEntradas([v],"Lucas","2026-12-14"), [], {}, T0);
  assert.equal(g.length, 1); assert.equal(cuenta(g[0],{}).t, 2);
  assert.deepEqual(faltantes(g[0]), {tel:1,hab:1});
});

test("buckets hoy/mañana/próximos/pasadas", () => {
  const cro = [{a:"A",f:"",h:"12:00"},{a:"B",f:"",h:"09:00"},{a:"C",f:"",h:"09:00"},{a:"D",f:"",h:"09:00"},{a:"E",f:"",h:"08:00"}];
  const E = [
    ent("1","2026-12-17","",{a:"A"}), ent("2","2026-12-18","",{a:"B"}), ent("3","2026-12-20","",{a:"C"}),
    ent("4","2026-12-17","",{a:"E"}), ent("5","2026-12-16","",{a:"D"}),
  ];
  const b = buckets(grupos(E, cro, {}, T0), T0);
  assert.deepEqual(b.hoy.map(g => g.a), ["A"]);
  assert.deepEqual(b.manana.map(g => g.a), ["B"]);
  assert.deepEqual(b.prox.map(g => g.a), ["C"]);
  assert.deepEqual(b.pasadas.map(g => g.a).sort(), ["D", "E"]);
});

test("buckets ordena por fecha y hora", () => {
  const cro = [{a:"P",h:"15:00"},{a:"Q",h:"11:00"}];
  const E = [ent("1","2026-12-17","",{a:"P"}), ent("2","2026-12-17","",{a:"Q"})];
  assert.deepEqual(buckets(grupos(E, cro, {}, T0), T0).hoy.map(g => g.a), ["Q", "P"]);
});

test("ticket con fecha es grupal, sin fecha individual", () => {
  const cro = [{a:"Cristo Luz",f:"2026-12-19",h:"18:00"}];
  assert.equal(esGrupal({n:"Cristo Luz",c:"I"}, cro), true);
  assert.equal(esGrupal({n:"Oceanic Aquarium",c:"I"}, cro), false);
  assert.equal(esGrupal({n:"Mariscal",c:"E"}, []), true);
});

test("anuladas no cuentan", () => {
  const v = {id:"v1",anulada:true,nombre:"Ana",A:2,items:[{n:"Mariscal",sal:[{a:"Mariscal",f:"2026-12-18"}]}]};
  assert.deepEqual(misEntradas([v],"Lucas","2026-12-14"), []);
});

test("cuenta suma presentes por pkey y faltantes ignora espacios", () => {
  const E = [ent("a","2026-12-18","",{A:2,tel:"  ",hab:"5"}), ent("b","2026-12-18","",{A:1,tel:"9",hab:""})];
  const g = grupos(E, [], {}, T0)[0];
  assert.deepEqual(cuenta(g, { [pkey(E[0])]: true }), { t: 3, ok: 2 });
  assert.deepEqual(faltantes(g), { tel: 1, hab: 1 });
});

test("podarPres borra los presentes de más de 10 días, como arrancar de v8.3", () => {
  const pres = { "2026-12-06|mariscal|v1|Mariscal": 1, "2026-12-07|mariscal|v2|Mariscal": 2, "2026-12-17|interpraias|v3|Interpraias": 3 };
  const out = podarPres(pres, T0);
  assert.equal(out, pres, "modifica y devuelve el mismo objeto");
  assert.deepEqual(Object.keys(out), ["2026-12-07|mariscal|v2|Mariscal", "2026-12-17|interpraias|v3|Interpraias"]);
  assert.deepEqual(podarPres(null, T0), {});
});
