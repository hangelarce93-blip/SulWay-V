/* Historial de gerencia (port de drawPanel / renderPanel y renderTickets de v8.3): período, grupo, por coordinador,
   atracciones, qué vendió cada uno, tickets con su monto y ciclos cerrados.
   Sin "Sin cobrar" ni comparación con la semana anterior. */
import { esc, info, stagger } from "./dom.js";
import { fmt, dm, hora, pl } from "../core/fmt.js";
import { ld, sv } from "../core/store.js";
import { IC, pedir, num, queVendio } from "./gerencia.js";

const CK = "sw9_hist";
const PER = [[7, "7 días"], [30, "30 días"], [0, "Todo"]];
let dias = 7, grupo = "*", page = null, tok = 0, memo = {}; // memo: lo ya pedido, como PC de v8.3
const viva = () => page && document.body.contains(page);

const bars = (L, key, val, lab, sub) => {
  const mx = Math.max.apply(null, L.map(x => x[key])) || 1;
  return L.map(x => '<div class="gr-hb"><div class="gr-hbt"><b>' + esc(lab(x)) + "</b><span>" + val(x) + '</span></div><div class="bar"><i style="width:' + Math.max(x[key] / mx * 100, 2) + '%"></i></div>' + (sub ? '<small class="gr-mut">' + sub(x) + "</small>" : "") + "</div>").join("");
};

function chipsGrupo(r, grupos) {
  if (!grupos || grupos.length < 2) return "";
  return '<div class="chips gr-chg" role="group" aria-label="Grupo">' + grupos.map(g => '<button type="button" class="chip' + (grupo === g ? " on" : "") + '" data-pg="' + esc(g) + '">' + esc(g) + "</button>").join("") +
    '<button type="button" class="chip' + (grupo === "*" ? " on" : "") + '" data-pg="*">Todos juntos</button></div>';
}

function cuerpo(r) {
  const k = r.kpis || {}, vacio = '<p class="gr-empty">Sin ventas en este período</p>';
  const C = (r.coord || []).slice().sort((a, b) => b.vendido - a.vendido);
  let h = '<div class="gr-hk">' +
    '<div class="tile gr-hkk"><small>Vendido (' + num(k.n) + ")</small><b>" + fmt(k.vendido || 0) + "</b></div>" +
    '<div class="tile gr-hkk"><small>Pasajeros</small><b>' + num(k.pax) + "</b></div>" +
    '<div class="tile gr-hkk"><small>Excursiones vendidas</small><b>' + num(k.exc) + "</b></div>" +
    '<div class="tile gr-hkk"><small>Comisiones</small><b>' + fmt(k.com || 0) + "</b></div></div>";
  h += '<div class="gr-hg"><section class="tile gr-hc"><h2>Por coordinador</h2>' + (C.length ? bars(C, "vendido", x => fmt(x.vendido), x => x.n, x => pl(x.ventas, "venta", "ventas") + " · comisión " + esc(x.comTxt || "") + ": " + fmt(x.com)) : vacio) + "</section>";
  h += '<section class="tile gr-hc"><h2>Atracciones más vendidas</h2>' + ((r.top || []).length ? bars(r.top, "cant", x => x.cant + " pax", x => x.n, x => fmt(x.monto)) : vacio) + "</section>";
  h += '<section class="tile gr-hc gr-hw"><h2>Qué vendió cada uno</h2>' + ((r.coord || []).length ? '<div class="gr-qv">' + queVendio(r) + '</div><small class="gr-mut">Cada pasajero en cada actividad cuenta 1.</small>' : vacio) + "</section>";
  h += tickets(r);
  h += '<section class="tile gr-hc gr-hw"><h2>Cierres de ciclo recientes</h2>' + ((r.ciclos || []).length ? '<div class="gr-ci">' + r.ciclos.map(c =>
    '<div class="gr-cc"><div class="gr-cch"><span>' + esc(c.vendedor) + "</span><b" + (c.neta < 0 ? ' class="neg"' : "") + ">" + (c.neta < 0 ? "Debía " + fmt(-c.neta) : fmt(c.neta)) + "</b></div><small class=\"gr-mut\">" + dm(c.ini) + " – " + dm(c.fin) + " · Vendido " + fmt(c.vendido) + " · Comisión " + esc(c.comTxt || "") + " " + fmt(c.com) + "</small></div>").join("") + "</div>" : '<p class="gr-empty">Todavía no hay ciclos cerrados.</p>') + "</section></div>";
  return h;
}

/* tickets del período (port de renderTickets de v8.3): total y monto, por coordinador y por tipo de ticket */
function tickets(r) {
  const vacio = '<p class="gr-empty">Sin tickets en este período</p>', T = r.tickets || [];
  const n = T.reduce((s, x) => s + x.cant, 0), m = T.reduce((s, x) => s + x.monto, 0);
  const C = (r.coord || []).slice().sort((a, b) => b.tkN - a.tkN || a.n.localeCompare(b.n));
  return '<section class="tile gr-hc gr-hw gr-htk"><h2>Tickets</h2>' +
    '<div class="gr-htkk"><div><b>' + num(n) + "</b><small>Tickets vendidos</small></div><div><b>" + fmt(m) + "</b><small>Monto en tickets</small></div></div>" +
    '<div class="gr-htg"><div class="gr-htc"><h3>Por coordinador</h3>' + (C.length ? bars(C, "tkN", x => pl(x.tkN, "ticket", "tickets"), x => x.n,
      x => x.tk && x.tk.length ? x.tk.map(e => esc(e.n) + " ×" + e.c).join(" · ") + " · " + fmt(x.tkMonto) : "Todavía no vendió tickets") : vacio) + "</div>" +
    '<div class="gr-htt"><h3>Por tipo de ticket</h3>' + (T.length ? bars(T, "cant", x => x.cant + " pax", x => x.n, x => fmt(x.monto)) : vacio) + "</div></div>" +
    '<small class="gr-mut">Cada pasajero en cada ticket cuenta 1.</small></section>';
}

function pintar(r, grupos, t, off) {
  if (!viva()) return;
  page.querySelector("#gh-nota").innerHTML = off ? '<span class="gr-off">' + IC.wifi + "Sin conexión · datos de " + hora(t) + "</span>" : "Actualizado " + hora(t);
  page.querySelector("#gh-gr").innerHTML = chipsGrupo(r, grupos);
  page.querySelector("#gh-body").innerHTML = cuerpo(r);
  page.querySelector("#gh-body").removeAttribute("aria-busy");
}

let cacheH = null; // el caché se lee una sola vez
async function cargar() {
  const t = ++tok, key = dias + "|" + grupo;
  const C = cacheH || (cacheH = ld(CK, { g: [], d: {} }));
  const hit = memo[key] || C.d[key];
  if (hit) pintar(hit.r, C.g, hit.t, false);
  else page.querySelector("#gh-body").innerHTML = '<div class="gr-sk" aria-hidden="true"><i style="--w:90%"></i><i style="--w:75%"></i><i style="--w:82%"></i></div>';
  const res = await pedir({ accion: "panel", dias, grupo });
  if (t !== tok || !viva()) return;
  if (res.r) {
    const r = res.r, grupos = (r.grupos || []).length ? r.grupos : C.g, ent = { t: Date.now(), r };
    const antes = C.d[key], igual = antes && JSON.stringify(antes.r) === JSON.stringify(r) && JSON.stringify(C.g) === JSON.stringify(grupos);
    memo[key] = ent; C.g = grupos; C.d[key] = ent;
    if (!igual) sv(CK, C); // si la respuesta no cambió, no se reescribe todo el caché
    pintar(r, grupos, ent.t, false);
  } else if (hit) pintar(hit.r, C.g, hit.t, !!res.offline);
  else page.querySelector("#gh-body").innerHTML = '<p class="gr-empty">' + (res.offline ? "No hay conexión y todavía no hay datos guardados." : "No se pudo cargar.") + '</p><button type="button" class="btn sm" data-retry>Reintentar</button>';
}

function render(el) {
  el.innerHTML = '<div class="gr-page gr-hist"><div class="gr-top"><div class="gr-tt"><h1>Historial</h1><p id="gh-nota" class="gr-nota"></p></div>' + info("gr_hist") + "</div>" +
    '<div class="seg gr-seg" role="group" aria-label="Período">' + PER.map(p => '<button type="button" class="chip' + (dias === p[0] ? " on" : "") + '" data-d="' + p[0] + '">' + p[1] + "</button>").join("") + "</div>" +
    '<div id="gh-gr"></div><div id="gh-body" aria-busy="true"></div></div>';
  page = el.firstChild;
  stagger(page, 6);
  page.onclick = e => {
    const g = e.target.closest("[data-pg]"), d = e.target.closest("[data-d]");
    if (g) { grupo = g.dataset.pg; page.querySelectorAll("[data-pg]").forEach(b => b.classList.toggle("on", b === g)); cargar(); return; }
    if (d) { dias = +d.dataset.d; page.querySelectorAll("[data-d]").forEach(b => b.classList.toggle("on", b === d)); cargar(); return; }
    if (e.target.closest("[data-retry]")) cargar();
  };
  cargar();
}

export const view = { render, roles: ["gerencia"] };
