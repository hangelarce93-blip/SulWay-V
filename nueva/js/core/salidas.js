/* Salidas: pasajeros agrupados por excursión/fecha (port de v8.3) */
import { nrm, hoyISO, masDias, dia } from "./fmt.js";
import { aDe, nDe, sDe, paxDe, croDe, salio } from "./negocio.js";

export function misEntradas(ventas, vendedor, desdeISO) {
  const out = [];
  (ventas || []).forEach(v => {
    if (v.anulada) return;
    (v.items || []).forEach(it => (it.sal || []).forEach(s => {
      if (s && s.f && s.f >= desdeISO) {
        const e = { id: v.id, vend: vendedor, nombre: v.nombre, hotel: v.hotel || "", hab: v.hab || "", tel: v.tel || "",
          A: aDe(v), N: nDe(v), S: sDe(v), a: s.a, f: s.f, n: it.n };
        if (it.g) { e.g = it.g; e.mo = !!it.mo; }
        out.push(e);
      }
    }));
  });
  return out;
}

export function grupos(entradas, cro, shora, now = Date.now()) {
  const G = {};
  entradas.forEach(x => {
    const k = x.f + "|" + nrm(x.a);
    (G[k] = G[k] || { k, f: x.f, a: x.a, L: [] }).L.push(x);
  });
  return Object.keys(G).map(k => {
    const g = G[k], c = croDe(cro || [], g.a);
    g.h = (shora && shora[k]) || (c ? c.h : "") || "";
    return g;
  }).sort((a, b) => {
    const pa = salio(a, now) ? 1 : 0, pb = salio(b, now) ? 1 : 0;
    if (pa !== pb) return pa - pb;
    return a.f < b.f ? -1 : a.f > b.f ? 1 : (a.h || "99") < (b.h || "99") ? -1 : 1;
  });
}

export const pkey = x => x.f + "|" + nrm(x.a) + "|" + x.id + "|" + x.n;

/* presentes: se borran los de más de 10 días (port de arrancar de v8.3); la clave empieza con la fecha */
export function podarPres(pres, now = Date.now()) {
  const p = pres && typeof pres === "object" ? pres : {}, lim = dia(now - 10 * 86400000);
  Object.keys(p).forEach(k => { if (k.slice(0, 10) < lim) delete p[k]; });
  return p;
}

export function cuenta(g, pres) {
  let t = 0, ok = 0;
  g.L.forEach(x => { const p = paxDe(x); t += p; if (pres && pres[pkey(x)]) ok += p; });
  return { t, ok };
}

const porFechaHora = (a, b) => a.f < b.f ? -1 : a.f > b.f ? 1 : (a.h || "99") < (b.h || "99") ? -1 : (a.h || "99") > (b.h || "99") ? 1 : 0;

export function buckets(gs, now = Date.now()) {
  const hoy = hoyISO(now), man = masDias(hoy, 1, now);
  const r = { hoy: [], manana: [], prox: [], pasadas: [] };
  gs.forEach(g => {
    if (g.f < hoy || salio(g, now)) r.pasadas.push(g);
    else if (g.f === hoy) r.hoy.push(g);
    else if (g.f === man) r.manana.push(g);
    else r.prox.push(g);
  });
  Object.values(r).forEach(l => l.sort(porFechaHora));
  return r;
}

export function faltantes(g) {
  let tel = 0, hab = 0;
  g.L.forEach(x => { if (!String(x.tel || "").trim()) tel++; if (!String(x.hab || "").trim()) hab++; });
  return { tel, hab };
}

export function esGrupal(item, cro) {
  if (item.c === "E") return true;
  if (item.c === "I") { const c = croDe(cro || [], item.n); return !!(c && c.f); }
  return false;
}
