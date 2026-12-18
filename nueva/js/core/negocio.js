/* Lógica de negocio pura (port de SulWay v8.3). Sin DOM; los globales de v8.3
   (COM, ciclos, CRO, nA/nN/nS, lock, custom) son parámetros. */
import { r2, hoyISO, hora, fISO, masDias, lunesISO, nrm } from "./fmt.js";

/* Lista base = flyer "Excursiones de la semana" */
export const DEF=[
{n:"Interpraias",c:"E",a:100},{n:"Mariscal",c:"E",a:140},{n:"Bombinhas en barco",c:"E",a:190},{n:"Beto Carrero",c:"E",a:0,q:1},{n:"Outlet",c:"E",a:100},
{n:"Combo Gold",c:"E",a:300,d:"Mariscal + Bombinhas en barco",k:["Mariscal","Bombinhas en barco"],g:"Mochila SulWay"},
{n:"Teleférico Unipraias",c:"I",a:80,ni:40,my:40,d:"Niño 6 a 10 años"},{n:"Cristo Luz",c:"I",a:90,ni:45,my:45,d:"Niño 6 a 12 años"},
{n:"Oceanic Aquarium",c:"I",a:99.9,d:"A partir de 5 años"},{n:"Rueda Gigante",c:"I",a:62,ni:40,my:40,d:"Niño 5 a 12 años"},
{n:"Barco Pirata Laranjeiras",c:"I",a:85,ni:42,my:42,d:"Niño 6 a 10 años"}];
/* semana de lunes a domingo: d = día de la semana (0 = domingo); las fechas las pone la gerencia */
export const CRO_DEF=[{a:"Interpraias",d:3,h:"10:00"},{a:"Mariscal",d:4,h:"08:00"},{a:"Bombinhas en barco",d:5,h:"07:15"},{a:"Beto Carrero",d:6,h:"08:00"},{a:"Outlet",d:0,h:"09:30"}];
export const HOT_DEF=["Ilha da Madeira","Dos Açores","Sagres"];
export const DEFMSG={
 rec:"¡Hola {nombre}! 👋 Te recordamos tu excursión a {actividad} el {dia}. Te esperamos a las {hora} en {hotel}. Cualquier duda, escribime por acá. ¡Nos vemos! {coordinador} · SulWay Turismo",
 nv:"Hola {nombre}, estamos saliendo para {actividad} desde {hotel} y no te encontramos 😟 ¿Ya estás llegando? Avisame por acá, por favor. {coordinador} · SulWay",
 su:"¡Genial, {nombre}! Ya te sumé {actividades}. Gracias por elegirnos de nuevo, {cierre}. Cualquier cosa me escribís. {coordinador}",
 pc:"¡Hola {nombre}! Soy {coordinador}, tu coordinador de SulWay Turismo en el hotel {hotel}. Muchas gracias por elegirnos.\n\nTe paso tu itinerario de la semana:\n{itinerario}\n\n{pago}\n\nSiempre estoy en el hotel en el desayuno, antes de cada excursión y en las excursiones. El día anterior a cada salida te confirmo el horario exacto. Te sugiero fijar esta conversación durante la semana, así me tenés a mano para lo que necesites.\n\n¡Que tengas una hermosa semana!\n{coordinador}, SulWay Turismo"};

const numTxt = n => String(n).replace(".", ",");
export function comTxt(c) { return c.tipo === "tabla" ? "por atractivo" : c.tipo === "fija" ? "R$ " + numTxt(c.valor) + " por excursión" : numTxt(c.valor) + "%"; }
export function comCorto(c) { return c.tipo === "tabla" ? "por atractivo" : c.tipo === "fija" ? "R$ " + numTxt(c.valor) + "/exc." : numTxt(c.valor) + "%"; }

function croIni(now) {
  const l = lunesISO(now);
  return CRO_DEF.map(c => ({ a: c.a, f: masDias(l, (c.d + 6) % 7, now), d: c.d, h: c.h }));
}
/* local=true: cronograma por defecto de la semana si no hay fechas. local=false y L inválida => []. */
export function normCro(L, local, now = Date.now()) {
  if (!Array.isArray(L) || (local && !L.some(c => c && c.f))) return local ? croIni(now) : [];
  return L.filter(c => c && c.a).map(c => {
    const d = fISO(c.f);
    return { a: String(c.a), f: d ? c.f : "", d: d ? d.getDay() : -1, h: c.h || "", min: +c.min > 0 ? Math.round(+c.min) : 0 };
  });
}
export function normP(L) {
  (L || []).forEach(x => { if (x && x.m != null) { if (x.ni == null) x.ni = x.m; if (x.my == null) x.my = x.m; delete x.m; } });
  return L;
}

export function aDe(v) { return v.A != null ? +v.A : (v.tarifa === "media" ? 0 : 1); }
export function nDe(v) { if (v.N == null && v.M == null) return v.tarifa === "media" ? 1 : 0; return (+v.N || 0) + (+v.M || 0); }
export function sDe(v) { return +v.S || 0; }
export function paxDe(x) { return (aDe(x) + nDe(x) + sDe(x)) || 1; }
const unid = v => paxDe(v) * (v.items || []).length;

export function comCiclo(c) { return c && c.tipo ? { tipo: c.tipo, valor: c.valor } : { tipo: "pct", valor: c && c.pct != null ? c.pct : 10 }; }
export function comVenta(v, ciclos, COM) {
  if (v.cicloId) { const c = (ciclos || []).find(z => z.id === v.cicloId); if (c) return comCiclo(c); }
  return COM;
}
export function mkCom(c) {
  if (!c || !(c.valor >= 0)) return null;
  const t = c.tipo === "fija" ? "fija" : c.tipo === "tabla" ? "tabla" : "pct", o = { tipo: t, valor: +c.valor };
  if (t === "tabla") {
    const T = c.tabla || {};
    o.tabla = { reglas: {}, precios: {} };
    Object.keys(T.reglas || {}).forEach(k => { o.tabla.reglas[nrm(k)] = T.reglas[k]; });
    Object.keys(T.precios || {}).forEach(k => { o.tabla.precios[nrm(k)] = T.precios[k]; });
  }
  return o;
}

/* comisión por atractivo: por edad, en R$ por persona o en % de lo que pagó esa persona */
export function porAtr(v, COM) {
  const T = (COM && COM.tabla) || {}, R = T.reglas || {}, PR = T.precios || {};
  let A = aDe(v), N = nDe(v), S = sDe(v), s = 0;
  if (!(A + N + S)) A = 1;
  const tot = A + N + S, cnt = [A, N, S];
  (v.items || []).forEach(it => {
    const k = nrm(it.n), r = R[k];
    if (!r) return;
    const pr = PR[k] || { a: 0 }, p = +it.p || 0, a0 = pr.a || 0,
      base = [a0, pr.ni == null ? a0 : pr.ni, pr.my == null ? a0 : pr.my],
      den = A * base[0] + N * base[1] + S * base[2];
    ["a", "ni", "my"].forEach((g, j) => {
      if (!cnt[j]) return;
      const rg = r[g] && r[g].v !== "" ? r[g] : r.a, precio = den > 0 ? base[j] * p / den : p / tot;
      s += cnt[j] * (rg.t === "%" ? precio * rg.v / 100 : rg.v);
    });
  });
  return s;
}
export function comisRaw(v, ciclos, COM) {
  if (v.anulada) return 0;
  const c = comVenta(v, ciclos, COM);
  if (c.tipo === "tabla") return porAtr(v, COM);
  return c.tipo === "fija" ? c.valor * unid(v) : v.total * c.valor / 100;
}
export function comis(v, ciclos, COM) {
  if (v.anulada) return 0;
  const c = comVenta(v, ciclos, COM);
  if (c.tipo === "tabla") return r2(porAtr(v, COM));
  return c.tipo === "fija" ? r2(c.valor * unid(v)) : Math.round(v.total * c.valor) / 100;
}
export function pagadoDe(v) { const t = +v.total || 0; if (v.cobrado) return t; return r2(Math.max(0, Math.min(+v.pagado || 0, t))); }
export function estadoPago(v) { const p = pagadoDe(v); return p >= v.total && v.total > 0 ? "cob" : p > 0 ? "par" : "pen"; }

export function stats(ventas, ciclos, COM) {
  let vend = 0, cobr = 0, raw = 0;
  ventas.forEach(v => { vend += v.total; cobr += pagadoDe(v); raw += comisRaw(v, ciclos, COM); });
  vend = r2(vend); cobr = r2(cobr);
  const pend = r2(vend - cobr), com = r2(raw);
  return { n: ventas.length, vend, cobr, pend, com, neta: r2(com - pend),
    exc: ventas.reduce((s, v) => s + v.items.length, 0), uni: ventas.reduce((s, v) => s + unid(v), 0) };
}

/* cronograma */
export function acts(x) { return x.k && x.k.length ? x.k : (x.c === "E" ? [x.n] : []); }
export function croDe(cro, a) { const n = nrm(a); for (let i = 0; i < cro.length; i++) if (nrm(cro[i].a) === n) return cro[i]; return null; }
const ahoraHM = now => hora(now);
export function salio(c, now = Date.now()) { const t = hoyISO(now); return c.f < t || (c.f === t && !!c.h && c.h <= ahoraHM(now)); }
export function dispAct(cro, a, now = Date.now()) { const c = croDe(cro, a); return !!(c && c.f && !salio(c, now)); }
export function dispItem(cro, x, now = Date.now()) { return acts(x).every(a => dispAct(cro, a, now)); }

/* precios: Adulto, Niño (ni) y Mayor de 60 (my) */
export const precioNi = x => x.ni != null ? x.ni : x.a;
export const precioMy = x => x.my != null ? x.my : x.a;
export function precioItem(x, { A, N, S }, lockP, customP) {
  if (lockP !== undefined) return lockP;
  if (x.q) return customP || 0;
  return r2(x.a * A + precioNi(x) * N + precioMy(x) * S);
}

export function semanaSig(L, now = Date.now()) {
  const M = L.map(c => ({ a: c.a, f: c.f ? masDias(c.f, 7) : "", h: c.h, min: c.min })), lun = lunesISO(now);
  for (let k = 0; k < 8 && M.some(c => c.f) && !M.some(c => c.f && c.f >= lun); k++) M.forEach(c => { if (c.f) c.f = masDias(c.f, 7); });
  return M;
}

/* venta guardada sin teléfono y/o habitación */
export function faltanDatos(v) {
  return { tel: !String(v.tel || "").trim(), hab: !String(v.hab || "").trim() };
}
