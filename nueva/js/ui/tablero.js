/* Tablero de gerencia (bento): grupos en curso, salidas, tickets por coordinador y resumen por WhatsApp.
   Port de renderPanel / pintarSemana / renderTickets de v8.3, ordenado por grupo.
   Datos: panel {dias:-1, grupo:"*"} para la lista de grupos, panel por grupo (como PC de v8.3) y semana. */
import { go } from "../app.js";
import { esc, info, stagger } from "./dom.js";
import { fmt, hora, dia, fcorta, paxTxt } from "../core/fmt.js";
import { esGrupal } from "../core/salidas.js";
import { IC, pedir, cache, pl, num } from "./gerencia.js";

const CK = "sw9_tablero";
const GEN = "General";
let verTodo = false, page = null, tok = 0, data = null, offline = false, cargando = false;
const abiertos = new Set();
const viva = () => page && document.body.contains(page);

/* ---------- datos ---------- */
async function pedirTodo() {
  const prev = cache.get(CK, null);
  const [all, sem, ges] = await Promise.all([pedir({ accion: "panel", dias: -1, grupo: "*" }), pedir({ accion: "semana" }), pedir({ accion: "gestion" })]);
  if (all.offline || sem.offline) return { offline: true };
  if (!all.r || !sem.r) return { error: true };
  /* cronograma completo de cada grupo (gestion); si falla se usa el último guardado y, si no hay, la lista de semana */
  const cro = ges.r ? { cronos: ges.r.cronos || {}, cronograma: ges.r.cronograma || [] } : (prev && prev.cro) || null;
  const names = (all.r.grupos || []).length > 1 ? all.r.grupos : null;
  const groups = {}, order = [];
  if (names) {
    const rs = await Promise.all(names.map(g => pedir({ accion: "panel", dias: -1, grupo: g })));
    if (rs.every(x => x.offline)) return { offline: true };
    names.forEach((g, i) => {
      groups[g] = rs[i].r || (prev && prev.groups && prev.groups[g]) || { sinDatos: true, coord: [], kpis: null };
      order.push(g);
    });
  } else {
    const g = (all.r.grupos && all.r.grupos[0]) || GEN;
    groups[g] = all.r; order.push(g);
  }
  return { d: { t: Date.now(), order, groups, semana: sem.r, cro } };
}

async function cargar() {
  const t = ++tok;
  cargando = true; pintarTop();
  const res = await pedirTodo();
  if (t !== tok || !viva()) return;
  cargando = false;
  if (res.d) { data = res.d; offline = false; cache.set(CK, data); }
  else { offline = !!res.offline; if (!data) data = cache.get(CK, null); if (!data) { pintarVacio(res.offline); return; } }
  if (!res.d && !res.offline) offline = false;
  pintar();
}

/* ---------- derivados ---------- */
const lista = () => (data.semana.lista || []).slice().sort((a, b) => a.f < b.f ? -1 : a.f > b.f ? 1 : (a.h || "99") < (b.h || "99") ? -1 : (a.h || "99") > (b.h || "99") ? 1 : 0);
const gDe = x => x.g || GEN;
const croDeGrupo = g => {
  const c = data.cro, full = c && ((c.cronos && c.cronos[g]) || (g === GEN ? c.cronograma : null));
  if (full && full.length) return full.map(x => ({ a: x.a, f: x.f, h: x.h }));
  return (data.semana.lista || []).filter(x => gDe(x) === g).map(x => ({ a: x.a, f: x.f, h: x.h }));
};
const tkDe = r => (r.coord || []).reduce((s, x) => s + (+x.tkN || 0), 0);
const bajo = x => x.min > 0 && x.pax < x.min;

/* ---------- piezas ---------- */
const head = (ic, titulo, ayuda, sub) =>
  '<header class="gr-th2"><span class="gr-ic">' + ic + '</span><h2>' + titulo + info(ayuda) + "</h2>" + (sub ? '<small class="gr-sub">' + sub + "</small>" : "") + "</header>";
const vacio = t => '<p class="gr-empty">' + t + "</p>";
const sk = n => '<div class="gr-sk" aria-hidden="true">' + Array.from({ length: n }, (_, i) => '<i style="--w:' + (92 - i * 11) + '%"></i>').join("") + "</div>";

function tile1() {
  const gs = data.order.map(g => [g, data.groups[g]]);
  const riesgoT = lista().filter(bajo).length;
  const tv = gs.reduce((s, [, r]) => s + (r.kpis ? +r.kpis.vendido || 0 : 0), 0), tp = gs.reduce((s, [, r]) => s + (r.kpis && r.kpis.pax != null ? +r.kpis.pax : 0), 0), tt = gs.reduce((s, [, r]) => s + tkDe(r), 0);
  const L = lista();
  let h = head(IC.users, "Grupos en curso", "gr_grupos", pl(gs.length, "grupo", "grupos") + " en destino");
  h += '<div class="gr-fig"><div><b>' + fmt(tv) + "</b><small>Vendido esta semana</small></div><div><b>" + num(tp) + "</b><small>Pasajeros</small></div><div><b>" + num(tt) + "</b><small>Tickets</small></div><div class=\"gr-rk" + (riesgoT ? " warn" : "") + "\"><b>" + riesgoT + "</b><small>Salidas en riesgo</small></div></div>";
  if (!gs.length) return h + vacio("Todavía no hay grupos con ventas.");
  h += '<div class="gr-gh" aria-hidden="true"><span>Grupo</span><span>Coordinadores</span><span>Vendido</span><span>Pax</span><span>Tickets</span></div><div class="gr-gl">';
  gs.forEach(([g, r], i) => {
    const mine = L.filter(x => gDe(x) === g), riesgo = mine.filter(bajo).length, first = mine[0];
    const names = (r.coord || []).map(x => x.n);
    const op = abiertos.has(g);
    h += '<div class="gr-g' + (op ? " open" : "") + '"><button type="button" class="gr-gb" data-g="' + esc(g) + '" aria-expanded="' + op + '" aria-controls="gr-d' + i + '">' +
      '<span class="gr-gn"><b>' + esc(g) + "</b><small>" + (first ? "Primera salida " + esc(fcorta(first.f)) + " · " + pl(mine.length, "salida", "salidas") : "Sin salidas esta semana") + "</small>" +
      (riesgo ? '<span class="pill warn">' + pl(riesgo, "salida en riesgo", "salidas en riesgo") + "</span>" : "") + "</span>" +
      '<span class="gr-gc">' + (names.length ? esc(names.join(", ")) : "—") + "</span>" +
      '<span class="gr-c gr-money"><b>' + (r.sinDatos ? '<em class="gr-nd">Sin datos</em>' : fmt(r.kpis ? r.kpis.vendido : 0)) + "</b><small>Vendido</small></span>" +
      '<span class="gr-c gr-cp"><b>' + num(r.kpis && r.kpis.pax) + "</b><small>Pax</small></span>" +
      '<span class="gr-c gr-ct"><b>' + num(tkDe(r)) + "</b><small>Tickets</small></span>" +
      '<span class="gr-chev">' + IC.chev + "</span></button>" +
      '<div class="gr-gd" id="gr-d' + i + '"' + (op ? "" : " hidden") + "><h3>Qué vendió cada uno</h3>" + detalle(r) + "</div></div>";
  });
  return h + "</div>";
}
function detalle(r) {
  if (!(r.coord || []).length) return vacio("Sin ventas todavía.");
  const lst = L => L && L.length ? L.map(e => esc(e.n) + " ×" + e.c).join(" · ") : "—";
  return r.coord.map(x => '<div class="gr-cd"><div class="gr-cdh"><b>' + esc(x.n) + "</b><span>" + fmt(x.vendido) + '</span></div><p><span class="gr-k">Excursiones ' + num(x.exN) + "</span> " + lst(x.ex) + '</p><p><span class="gr-k">Tickets ' + num(x.tkN) + "</span> " + lst(x.tk) + "</p></div>").join("");
}

const MV = g => '<button type="button" class="btn sm gr-mv" data-mv="' + esc(g) + '">Mover fecha</button>';
function tile2() {
  const L = lista(), n = L.filter(bajo).length;
  let h = head(IC.cal, "Salidas de los próximos días", "gr_salidas", n ? pl(n, "con pocos pasajeros", "con pocos pasajeros") : "Todas llegan al mínimo");
  if (!L.length) return h + vacio("No quedan excursiones con fecha esta semana.");
  h += '<div class="gr-sl">';
  L.forEach(x => {
    const st = x.min ? (x.pax >= x.min ? "ok" : "bajo") : "sin", pct = x.min ? Math.min(100, Math.round(x.pax * 100 / x.min)) : 0, g = gDe(x);
    h += '<article class="gr-s ' + st + '"><div class="gr-st"><span class="gr-sn"><b>' + esc(x.a) + "</b><small>" + esc(fcorta(x.f)) + (x.h ? " · " + esc(x.h) : "") + " · " + esc(g) + "</small></span>" +
      '<span class="gr-sp"><b>' + num(x.pax) + "</b>" + (x.min ? "<small>/ " + x.min + "</small>" : "") + "</span></div>";
    if (x.min) h += '<div class="bar gr-bar ' + (st === "ok" ? "" : "warn") + '"><i style="width:' + pct + '%"></i></div><div class="gr-ss">' +
      (st === "ok" ? '<span class="pill ok">Llega al mínimo</span>' : '<span class="pill warn">Faltan ' + (x.min - x.pax) + " para el mínimo</span>") + MV(g) + "</div>";
    else h += '<div class="gr-ss"><span class="gr-mut">Sin mínimo cargado</span>' + MV(g) + "</div>";
    if (x.pax) h += '<div class="gr-por">' + esc(paxTxt(x.A, x.N, x.S)) + " · " + (x.por || []).map(p => esc(p.n) + " " + p.pax).join(" · ") + "</div>";
    h += "</article>";
  });
  return h + "</div>";
}

function porCoord() {
  const C = {};
  data.order.forEach(g => {
    const r = data.groups[g], cro = croDeGrupo(g);
    (r.coord || []).forEach(x => {
      const c = C[x.n] || (C[x.n] = { n: x.n, G: {}, I: {}, g: 0, i: 0 });
      (x.tk || []).forEach(e => {
        const gr = esGrupal({ c: "I", n: e.n }, cro), M = gr ? c.G : c.I;
        M[e.n] = (M[e.n] || 0) + e.c;
        if (gr) c.g += e.c; else c.i += e.c;
      });
    });
  });
  return Object.values(C).sort((a, b) => (b.g + b.i) - (a.g + a.i) || a.n.localeCompare(b.n));
}
function tile3() {
  const C = porCoord(), tot = C.reduce((s, c) => s + c.g + c.i, 0);
  let h = head(IC.ticket, "Tickets por coordinador", "gr_tickets", pl(tot, "ticket", "tickets") + " en total");
  if (!C.length) return h + vacio("Todavía no se vendieron tickets.");
  const ls = (M, suf) => Object.keys(M).sort((a, b) => M[b] - M[a]).map(k => "<span class=\"gr-ti\"><i>" + esc(k) + "</i><b>" + M[k] + suf + "</b></span>").join("");
  h += '<div class="gr-tl">';
  C.forEach(c => {
    const t = c.g + c.i, pg = t ? Math.round(c.g * 100 / t) : 0;
    h += '<article class="gr-tk"><div class="gr-tkh"><b>' + esc(c.n) + "</b><span><b>" + t + "</b><small>" + (t === 1 ? "ticket" : "tickets") + "</small></span></div>" +
      '<div class="bar gr-bar2" title="' + c.g + " grupales · " + c.i + ' individuales"><i style="width:' + pg + '%"></i></div>' +
      '<p class="gr-tkb"><em>Grupales</em><span class="gr-tv">' + (c.g ? ls(c.G, " pax") + "<small>sale todo el grupo</small>" : '<span class="gr-mut">ninguno</span>') + "</span></p>" +
      '<p class="gr-tkb"><em>Individuales</em><span class="gr-tv">' + (c.i ? ls(c.I, "") : '<span class="gr-mut">ninguno</span>') + "</span></p></article>";
  });
  return h + "</div>";
}

function avisoTxt(a) {
  a = a || {};
  if (a.activo === false) return "Aviso automático: falta activarlo";
  if (!a.tieneClave) return "Aviso automático: falta la clave del bot";
  if (!a.ult) return "Aviso automático: todavía no se mandó";
  return "Aviso automático a la oficina (martes a sábado, 12 h): último " + fcorta(dia(a.ult.t)) + " " + hora(a.ult.t) + (a.ult.ok ? " · enviado" : " · no se envió");
}
function tile4() {
  const s = data.semana, a = s.aviso || {};
  let h = head(IC.wa, "Resumen por WhatsApp", "gr_wa", "Para mandar a la oficina");
  const tx = s.texto || "Todavía no hay resumen de la semana.", largo = tx.split("\n").length > 4;
  h += '<pre class="gr-pre' + (largo && !verTodo ? " corto" : "") + '" id="gr-pre" tabindex="0">' + esc(tx) + "</pre>";
  if (largo) h += '<button type="button" class="btn sm gr-more" id="gr-more" aria-expanded="' + verTodo + '">' + (verTodo ? "Ver menos" : "Ver completo") + "</button>";
  h += '<a class="btn pri gr-wa" id="gr-wa" target="_blank" rel="noopener" href="https://wa.me/?text=' + encodeURIComponent(s.texto || "") + '">' + IC.wa + " Enviar por WhatsApp</a>";
  h += '<p class="gr-aviso' + (a.ult && !a.ult.ok ? " bad" : "") + '">' + esc(avisoTxt(a)) + " · Gestión → Avisos</p>";
  return h;
}

/* ---------- pintado ---------- */
function pintarTop() {
  if (!viva()) return;
  const el = page.querySelector("#gr-nota");
  let t = "";
  if (cargando && !data) t = "Cargando…";
  else if (offline && data) t = '<span class="gr-off">' + IC.wifi + "Sin conexión · datos de " + hora(data.t) + "</span>";
  else if (data) t = "Actualizado " + hora(data.t);
  el.innerHTML = t;
  page.querySelector("#gr-ref").classList.toggle("spin", cargando);
}
function pintar() {
  if (!viva()) return;
  pintarTop();
  const set = (id, h) => { const e = page.querySelector("#" + id); if (e) e.innerHTML = h; };
  set("gr-t1", tile1()); set("gr-t2", tile2()); set("gr-t3", tile3()); set("gr-t4", tile4());
  page.querySelectorAll(".gr-bento>.tile").forEach(t => t.removeAttribute("aria-busy"));
}
function pintarVacio(off) {
  pintarTop();
  const m = '<p class="gr-empty">' + (off ? "No hay conexión y todavía no hay datos guardados." : "No se pudo cargar.") + '</p><button type="button" class="btn sm" data-retry>Reintentar</button>';
  const e = page.querySelector("#gr-t1"); if (e) e.innerHTML = m;
  ["gr-t2", "gr-t3", "gr-t4"].forEach(id => { const x = page.querySelector("#" + id); if (x) x.innerHTML = ""; });
}

function render(el) {
  data = cache.get(CK, null); offline = false; cargando = true;
  el.innerHTML = '<div class="gr-page" id="gr-page"><div class="gr-top"><div class="gr-tt"><h1>Tablero</h1><p id="gr-nota" class="gr-nota"></p></div>' +
    '<button type="button" class="btn sm gr-rf" id="gr-ref" aria-label="Actualizar">' + IC.refresh + "<span>Actualizar</span></button></div>" +
    '<div class="bento gr-bento"><section class="tile lg glass gr-a" id="gr-t1" aria-busy="true">' + sk(4) + '</section><section class="tile md glass gr-b" id="gr-t2" aria-busy="true">' + sk(5) + '</section><section class="tile md glass gr-c3" id="gr-t3" aria-busy="true">' + sk(4) + '</section><section class="tile md glass gr-d" id="gr-t4" aria-busy="true">' + sk(3) + "</section></div></div>";
  page = el.firstChild;
  /* el stagger corre sobre los hijos de #view; las cuatro tarjetas entran escalonadas */
  stagger(page.querySelector(".gr-bento"));
  page.onclick = e => {
    const mv = e.target.closest("[data-mv]");
    if (mv) { go("gestion", { tab: "grupos", grupo: mv.dataset.mv }); return; }
    const gb = e.target.closest("[data-g]");
    if (gb) {
      const g = gb.dataset.g, box = gb.parentNode, open = !abiertos.has(g);
      if (open) abiertos.add(g); else abiertos.delete(g);
      box.classList.toggle("open", open); gb.setAttribute("aria-expanded", open);
      box.querySelector(".gr-gd").hidden = !open;
      return;
    }
    if (e.target.closest("#gr-more")) { verTodo = !verTodo; const t4 = page.querySelector("#gr-t4"); if (t4) t4.innerHTML = tile4(); return; }
    if (e.target.closest("#gr-ref,[data-retry]")) cargar();
  };
  if (data) { pintar(); pintarTop(); }
  cargar();
}

export const view = { render, refresh: () => {}, roles: ["gerencia"] };
export { render };
