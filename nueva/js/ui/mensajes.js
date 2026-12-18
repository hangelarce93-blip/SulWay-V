/* Mensajes de WhatsApp (port de abrirMsg/abrirPrimer/abrirSuma/pintMsg de v8.3).
   Sin costo: abre WhatsApp con el texto escrito. Se muestran en una hoja (sheet). */
import { state } from "../app.js";
import { esc, toast, sheet } from "./dom.js";
import { ld, sv, userKey } from "../core/store.js";
import { DEFMSG, croDe, paxDe, aDe, nDe, sDe, estadoPago, pagadoDe } from "../core/negocio.js";
import { fmtTel } from "../core/tel.js";
import { fmt, r2, p2, fISO, flarga, hoyISO, primer, paxTxt, DIAS } from "../core/fmt.js";

/* horario de salida elegido a mano (clave del grupo); lo comparten Salidas y los mensajes, como shora de v8.3 */
export const shora = {};
const K = () => userKey(state.ses.nombre);
const yo = () => (state.ses && (state.ses.msg || state.ses.nombre)) || "";
const hrDe = g => shora[g.k] || g.h || "";
const llenar = (t, V) => t.replace(/\{(\w+)\}/g, (m, k) => V[k] != null ? V[k] : m);
const paxV = v => paxTxt(aDe(v), nDe(v), sDe(v));

function plantilla(msgs, a, t) { return (msgs[a] && msgs[a][t]) || DEFMSG[t]; }
function valores(x, g) {
  return { nombre: primer(x.nombre), actividad: g.a, dia: flarga(g.f), hora: hrDe(g) || "(horario)", hotel: x.hotel || "el hotel", hab: x.hab || "", coordinador: yo() };
}
/* Primer contacto: presentación + itinerario de la semana + pago */
export function itinerario(v) {
  const L = [], extra = [], ing = [];
  v.items.forEach(it => {
    if (it.sal && it.sal.length) {
      it.sal.forEach(s => { const c = croDe(state.CRO, s.a); L.push({ f: s.f, h: (c && c.h) || "", t: s.a }); });
      if (it.g) extra.push("(" + it.n + ", incluye " + it.g + " de regalo)");
    } else ing.push("Ingreso: " + it.n);
  });
  L.sort((a, b) => a.f < b.f ? -1 : a.f > b.f ? 1 : (a.h < b.h ? -1 : 1));
  const out = L.map(x => { const d = fISO(x.f); return (d ? DIAS[d.getDay()] + " " + p2(d.getDate()) + "/" + p2(d.getMonth() + 1) : "") + (x.h ? ", " + x.h : "") + ", " + x.t; }).concat(extra, ing);
  if (paxDe(v) > 1 || nDe(v) || sDe(v)) out.push("Para " + paxV(v) + ".");
  return out.join("\n");
}
export function txtPago(v) {
  const m = v.metodo === "Dinero" ? "en efectivo" : v.metodo === "Tarjeta" ? "con tarjeta" : "por Pix", ep = estadoPago(v), pag = pagadoDe(v);
  if (ep === "cob") return "Total: " + fmt(v.total) + ", pagado " + m + ".";
  if (ep === "par") return "Total: " + fmt(v.total) + ". Pagaste " + fmt(pag) + " " + m + "; quedan " + fmt(r2(v.total - pag)) + ".";
  return "Total: " + fmt(v.total) + ", queda pendiente de pago.";
}
const valoresPC = v => ({ nombre: primer(v.nombre), coordinador: yo(), hotel: String(v.hotel || "").replace(/^hotel\s+/i, ""), itinerario: itinerario(v), pago: txtPago(v) });
function valoresSU(v) {
  const L = []; let grupo = false;
  v.items.forEach(it => {
    const s = it.sal || [];
    if (!s.length) { L.push(it.n); return; }
    grupo = true;
    const t = s.map(z => { const c = croDe(state.CRO, z.a), dd = fISO(z.f); return (s.length > 1 ? z.a + " el " : "") + (dd ? DIAS[dd.getDay()].toLowerCase() + " " + p2(dd.getDate()) + "/" + p2(dd.getMonth() + 1) : "") + (c && c.h ? " a las " + c.h : ""); });
    L.push(s.length > 1 ? it.n + " (" + t.join(" y ") + ")" : it.n + " para el " + t[0]);
  });
  const act = L.length > 1 ? L.slice(0, -1).join(", ") + " y " + L[L.length - 1] : L[0] || "";
  return { nombre: primer(v.nombre), actividades: act, cierre: grupo ? "nos vemos ahí" : "que lo disfrutes mucho", coordinador: yo() };
}
const ventaDe = x => x && state.ses && x.vend === state.ses.nombre ? state.ventas.find(v => v.id === x.id) : null;

export function abrirPrimer(v) {
  if (!v || !v.tel) { toast("Esta venta no tiene teléfono"); return; }
  abrir({ tipo: "pc", g: { k: "pc", a: "", f: hoyISO(), h: "" }, solo: true, L: [{ id: v.id, nombre: v.nombre, hotel: v.hotel, hab: v.hab, tel: v.tel, vend: state.ses.nombre }] });
}
export function abrirSuma(v) {
  if (!v || !v.tel) { toast("Esta venta no tiene teléfono"); return; }
  abrir({ tipo: "su", g: { k: "su", a: "", f: hoyISO(), h: "" }, solo: true, su: true, L: [{ id: v.id, nombre: v.nombre, hotel: v.hotel, hab: v.hab, tel: v.tel, vend: state.ses.nombre }] });
}

/* abrir({tipo:"pc"|"su"|"rec"|"nv", L, g, solo?, su?}) */
export function abrir({ tipo, L, g, solo, su }) {
  if (!L || !L.length) return null;
  const st = { L, i: 0, g, tipo: tipo || (g.f === hoyISO() ? "nv" : "rec"), sent: 0, solo: !!solo, su: !!su };
  const msgs = ld(K() + "msgs", {});
  const h = sheet("", {});
  const body = h.el.querySelector(".sbody");
  function pint() {
    const x = st.L[st.i], bulk = st.L.length > 1, ult = st.i >= st.L.length - 1, vv = ventaDe(x);
    if ((st.tipo === "pc" || st.tipo === "su") && !vv) st.tipo = "rec";
    const pc = st.tipo === "pc", sua = st.tipo === "su";
    const V = sua ? valoresSU(vv) : pc ? valoresPC(vv) : valores(x, g);
    const tpl = sua ? (msgs.__su || DEFMSG.su) : pc ? (msgs.__pc || DEFMSG.pc) : plantilla(msgs, g.a, st.tipo);
    const seg = (t, lbl) => '<button type="button" class="chip' + (st.tipo === t ? " on" : "") + '" data-t="' + t + '">' + lbl + "</button>";
    body.innerHTML = '<h2 class="msg-h">WhatsApp a ' + esc(x.nombre) + (bulk ? ' <span class="muted">(' + (st.i + 1) + " de " + st.L.length + ")</span>" : "") + "</h2>" +
      '<p class="muted msg-sub">' + esc(fmtTel(x.tel)) + " · " + esc(x.hotel || "") + " · Hab " + esc(x.hab || "–") + "</p>" +
      '<div class="chips" id="mtip">' + (vv && st.su ? seg("su", "Actividad nueva") : "") + (vv ? seg("pc", "Primer contacto") : "") + (st.solo ? "" : seg("rec", "Recordatorio") + seg("nv", "No te vemos")) + "</div>" +
      (pc || sua ? "" : '<div class="row"><span class="grow muted">Horario de salida</span><input type="time" id="mh" value="' + esc(hrDe(g)) + '" style="width:140px"></div>') +
      '<textarea id="mt" aria-label="Mensaje"' + (pc ? ' style="min-height:260px"' : "") + ">" + esc(llenar(tpl, V)) + "</textarea>" +
      '<button class="btn ghost sm" type="button" id="msv">' + (sua ? "Guardar este texto para las próximas" : pc ? "Guardar este texto como mi primer contacto" : "Guardar este texto para " + esc(g.a)) + "</button>" +
      '<div class="msg-bt"><button class="btn ghost" type="button" id="mx">' + (bulk && !ult ? "Saltar" : "Cerrar") + '</button><button class="btn pri" type="button" id="mgo">Abrir WhatsApp</button></div>';
    const $ = s => body.querySelector(s);
    $("#mtip").onclick = e => { const b = e.target.closest("[data-t]"); if (!b) return; st.tipo = b.dataset.t; pint(); };
    if ($("#mh")) $("#mh").onchange = function () { shora[g.k] = this.value; g.h = this.value; pint(); };
    $("#msv").onclick = () => {
      let t = $("#mt").value;
      const V2 = sua ? valoresSU(vv) : pc ? valoresPC(vv) : valores(x, g);
      (sua ? ["actividades", "cierre", "coordinador", "nombre"] : pc ? ["itinerario", "pago", "coordinador", "hotel", "nombre"] : ["dia", "hora", "actividad", "coordinador", "hotel", "nombre"])
        .forEach(k => { if (V2[k] && V2[k].length > 1) t = t.split(V2[k]).join("{" + k + "}"); });
      if (sua) { msgs.__su = t; toast("Texto guardado"); }
      else if (pc) { msgs.__pc = t; toast("Primer contacto guardado"); }
      else { msgs[g.a] = msgs[g.a] || {}; msgs[g.a][st.tipo] = t; toast("Texto guardado para " + g.a); }
      sv(K() + "msgs", msgs);
    };
    $("#mx").onclick = () => { if (bulk && !ult) { st.i++; pint(); } else h.close(); };
    $("#mgo").onclick = () => {
      const url = "https://wa.me/" + x.tel + "?text=" + encodeURIComponent($("#mt").value);
      let w = null;
      try { w = window.open(url, "_blank"); } catch (err) { /* bloqueado: se navega */ }
      if (!w) location.href = url;
      st.sent++;
      if (bulk && !ult) { st.i++; pint(); } else { const n = st.sent; h.close(); if (bulk) toast("Listo: " + n + (n === 1 ? " mensaje" : " mensajes")); }
    };
  }
  pint();
  return h;
}
