import test from "node:test";
import assert from "node:assert/strict";
import { comis, comisRaw, estadoPago, precioItem, stats, porAtr, salio, faltanDatos, normP, normCro, acts, croDe,
  dispAct, dispItem, aDe, nDe, sDe, paxDe, mkCom, comVenta, comTxt, comCorto, semanaSig, pagadoDe, DEF, CRO_DEF, HOT_DEF, DEFMSG } from "../../nueva/js/core/negocio.js";

test("fija cuenta cada persona en cada excursión", () => {
  const v = {A:2,N:1,S:0,total:300,items:[{n:"Interpraias",p:300}]};
  assert.equal(comis(v, [], {tipo:"fija",valor:10}), 30);
});
test("pct sobre el total", () => assert.equal(comis({A:1,total:190,items:[{n:"x",p:190}]}, [], {tipo:"pct",valor:10}), 19));
test("anulada no comisiona", () => assert.equal(comis({anulada:true,total:100,items:[]},[],{tipo:"pct",valor:10}),0));
test("estadoPago", () => {
  assert.equal(estadoPago({total:100,pagado:0}), "pen");
  assert.equal(estadoPago({total:100,pagado:40}), "par");
  assert.equal(estadoPago({total:100,cobrado:true}), "cob");
});
test("precio por edades con niño y +60", () =>
  assert.equal(precioItem({n:"Cristo Luz",c:"I",a:90,ni:45,my:45},{A:2,N:1,S:1}), 270));
test("stats neta = comisión − sin cobrar", () => {
  const s = stats([{A:1,total:200,pagado:50,items:[{n:"a",p:200}]}], [], {tipo:"pct",valor:10});
  assert.deepEqual([s.vend,s.cobr,s.pend,s.com,s.neta], [200,50,150,20,-130]);
});
test("porAtr % y R$ por edad", () => {
  const COM = {tipo:"tabla",valor:0,tabla:{reglas:{"cristo luz":{a:{v:10,t:"R$"},ni:{v:50,t:"%"}}},precios:{"cristo luz":{a:90,ni:45}}}};
  assert.equal(porAtr({A:1,N:1,items:[{n:"Cristo Luz",p:135}]}, COM), 10 + 22.5);
});
test("salio: misma fecha y hora pasada", () =>
  assert.equal(salio({f:"2026-12-17",h:"08:00"}, new Date("2026-12-17T09:00:00").getTime()), true));
test("faltanDatos", () => assert.deepEqual(faltanDatos({tel:"",hab:"12"}), {tel:true,hab:false}));

const T = s => new Date(s).getTime();
test("salio: antes de la hora, otro día", () => {
  assert.equal(salio({f:"2026-12-17",h:"10:00"}, T("2026-12-17T09:00")), false);
  assert.equal(salio({f:"2026-12-16",h:"23:00"}, T("2026-12-17T00:10")), true);
  assert.equal(salio({f:"2026-12-18",h:""}, T("2026-12-17T09:00")), false);
  assert.equal(salio({f:"2026-12-17",h:""}, T("2026-12-17T23:00")), false);
});
test("precioItem: lock y custom", () => {
  assert.equal(precioItem({n:"x",a:100}, {A:1,N:0,S:0}, 77), 77);
  assert.equal(precioItem({n:"x",a:100}, {A:1,N:0,S:0}, 0), 0);
  assert.equal(precioItem({n:"Beto",a:0,q:1}, {A:1,N:0,S:0}, undefined, 250), 250);
  assert.equal(precioItem({n:"Beto",a:0,q:1}, {A:1,N:0,S:0}), 0);
  assert.equal(precioItem({n:"x",a:99.9}, {A:3,N:0,S:0}), 299.7);
});
test("pax legacy", () => {
  assert.equal(aDe({tarifa:"media"}), 0); assert.equal(nDe({tarifa:"media"}), 1);
  assert.equal(nDe({N:1,M:2}), 3); assert.equal(sDe({S:"2"}), 2); assert.equal(paxDe({A:0,N:0}), 1);
});
test("normP migra m", () => assert.deepEqual(normP([{n:"a",a:10,m:5}]), [{n:"a",a:10,ni:5,my:5}]));
test("normCro", () => {
  const now = T("2026-12-17T12:00");
  const d = normCro(null, true, now);
  assert.equal(d.length, CRO_DEF.length);
  assert.equal(d[0].a, "Interpraias"); assert.equal(d[0].f, "2026-12-16"); // miércoles de la semana del 14
  assert.equal(d[4].f, "2026-12-20"); // Outlet domingo
  assert.deepEqual(normCro([{a:"X",f:"2026-12-18",h:"09:00"},{a:""}], false), [{a:"X",f:"2026-12-18",d:5,h:"09:00",min:0}]);
  assert.deepEqual(normCro(null, false), []);
});
test("acts/croDe/dispAct/dispItem", () => {
  const cro = [{a:"Mariscal",f:"2026-12-18",h:"08:00"},{a:"Bombinhas en barco",f:"2026-12-17",h:"07:15"}];
  const now = T("2026-12-17T09:00");
  assert.deepEqual(acts({n:"Combo",c:"E",k:["Mariscal","Bombinhas en barco"]}), ["Mariscal","Bombinhas en barco"]);
  assert.deepEqual(acts({n:"Cristo",c:"I"}), []);
  assert.equal(croDe(cro, "mariscal").f, "2026-12-18");
  assert.equal(dispAct(cro, "Mariscal", now), true);
  assert.equal(dispAct(cro, "Bombinhas en barco", now), false);
  assert.equal(dispItem(cro, {n:"Combo",c:"E",k:["Mariscal","Bombinhas en barco"]}, now), false);
  assert.equal(dispItem(cro, {n:"Mariscal",c:"E"}, now), true);
});
test("comVenta usa el ciclo de la venta", () => {
  const ciclos = [{id:"c1",tipo:"fija",valor:5}];
  assert.deepEqual(comVenta({cicloId:"c1"}, ciclos, {tipo:"pct",valor:10}), {tipo:"fija",valor:5});
  assert.deepEqual(comVenta({cicloId:"zz"}, ciclos, {tipo:"pct",valor:10}), {tipo:"pct",valor:10});
  assert.equal(comisRaw({A:1,total:100,cicloId:"c1",items:[{n:"a",p:100}]}, ciclos, {tipo:"pct",valor:10}), 5);
});
test("mkCom", () => {
  assert.equal(mkCom(null), null); assert.equal(mkCom({valor:-1}), null);
  assert.deepEqual(mkCom({tipo:"fija",valor:"7"}), {tipo:"fija",valor:7});
  assert.deepEqual(mkCom({tipo:"tabla",valor:0,tabla:{reglas:{"Cristo Luz":1},precios:{"Cristo Luz":2}}}).tabla, {reglas:{"cristo luz":1},precios:{"cristo luz":2}});
});
test("comTxt/comCorto", () => {
  assert.equal(comTxt({tipo:"pct",valor:7.5}), "7,5%"); assert.equal(comTxt({tipo:"fija",valor:10}), "R$ 10 por excursión");
  assert.equal(comCorto({tipo:"fija",valor:10}), "R$ 10/exc."); assert.equal(comCorto({tipo:"tabla"}), "por atractivo");
});
test("pagadoDe acota", () => { assert.equal(pagadoDe({total:100,pagado:500}), 100); assert.equal(pagadoDe({total:100,pagado:-5}), 0); });
test("semanaSig adelanta una semana hasta la semana vigente", () => {
  const now = T("2026-12-17T12:00");
  assert.deepEqual(semanaSig([{a:"A",f:"2026-12-09",h:"10:00"},{a:"B",f:""}], now).map(c => c.f), ["2026-12-16","" ]);
});
test("constantes", () => {
  assert.equal(DEF.length, 11); assert.equal(CRO_DEF.length, 5); assert.deepEqual(HOT_DEF, ["Ilha da Madeira","Dos Açores","Sagres"]);
  assert.deepEqual(Object.keys(DEFMSG), ["rec","nv","su","pc"]);
});
test("faltanDatos sin tel ni hab", () => assert.deepEqual(faltanDatos({}), {tel:true,hab:true}));
