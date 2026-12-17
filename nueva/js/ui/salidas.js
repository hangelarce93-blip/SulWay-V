/* Salidas en una sola página: Hoy → Mañana → Próximos días (port de cargarSalidas / drawSalidas /
   drawDetalle de v8.3). Los pasajeros sin teléfono o habitación aparecen igual y se completan acá. */
import { state } from "../app.js";
import { esc, toast, sheet, info, stagger } from "./dom.js";
import { ld, sv, userKey } from "../core/store.js";
import { post, DEMO } from "../core/api.js";
import { croDe, paxDe, normCro } from "../core/negocio.js";
import { misEntradas, grupos, cuenta, pkey, buckets, faltantes } from "../core/salidas.js";
import { normTel, fmtTel } from "../core/tel.js";
import { lunesISO, flarga, cap, nrm, hora, paxTxt } from "../core/fmt.js";
import * as mensajes from "./mensajes.js";

const svg = d => '<svg viewBox="0 0 24 24" aria-hidden="true">' + d + "</svg>";
const IC = {
  back: svg('<path d="M15 5l-7 7 7 7"/>'),
  chev: svg('<path d="M9 5l7 7-7 7"/>'),
  down: svg('<path d="M5 9l7 7 7-7"/>'),
  refresh: svg('<path d="M20 11a8 8 0 10-2.3 5.7M20 4v7h-7"/>'),
  wa: svg('<path d="M4 20l1.3-4.2A8 8 0 1112 20a8 8 0 01-3.8-1z"/><path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1-1.5-2-1-1 .8c-.8-.4-1.6-1.2-2-2l.8-1-1-2z"/>'),
  alert: svg('<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17.2v.01"/>'),
  check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
  share: svg('<path d="M12 15V4M8 8l4-4 4 4M5 13v6a1 1 0 001 1h12a1 1 0 001-1v-6"/>'),
  gift: svg('<rect x="4" y="9" width="16" height="11" rx="2"/><path d="M12 9v11M3 9h18M12 9c-3 0-5-1-5-3s3-2 5 3zm0 0c3 0 5-1 5-3s-3-2-5 3z"/>'),
};

const K = () => userKey(state.ses.nombre);
const yo = () => state.ses.nombre;
let mode = "mios", sdet = null, pastOpen = false, sOff = false, SALC = null, pres = {}, page = null, loaded = false;
const shora = {};

function todas() {
  const lun = lunesISO(), ses = state.ses;
  const mine = misEntradas(state.ventas, ses.nombre, lun);
  const otras = SALC && SALC.lista ? SALC.lista.filter(x => x.vend !== ses.nombre && x.f >= lun) : [];
  const vistos = {}, out = [];
  mine.concat(otras).forEach(x => {
    const u = x.id + "|" + x.f + "|" + nrm(x.a);
    if (vistos[u]) return;
    vistos[u] = 1; out.push(x);
  });
  return out;
}

/* grupos de la semana + excursiones del cronograma que todavía no tienen pasajeros */
function armar() {
  const G = grupos(todas(), state.CRO, shora);
  const lun = lunesISO(), hay = {};
  G.forEach(g => { hay[g.k] = 1; });
  (state.CRO || []).forEach(c => {
    const k = c.f + "|" + nrm(c.a);
    if (c.f && c.f >= lun && !hay[k]) G.push({ k, f: c.f, a: c.a, L: [], h: shora[k] || c.h || "" });
  });
  G.forEach(g => {
    const c = croDe(state.CRO || [], g.a);
    g.min = c && c.f === g.f && c.min > 0 ? c.min : 0;
    g.mios = g.L.filter(x => x.vend === yo());
    g.V = mode === "mios" ? g.mios : g.L;
  });
  return G;
}
const total = g => cuenta(g, {}).t;
const conTel = L => { const v = {}; return L.filter(x => x.tel && !v[x.id] && (v[x.id] = 1)); };

function cargar() {
  if (DEMO || !state.ses) return Promise.resolve();
  const ses = state.ses;
  return post({ accion: "salidas", codigo: ses.codigo, desde: lunesISO() }).then(r => {
    if (state.ses !== ses) return;
    if (!r.ok) { if (r.error === "codigo" || r.error === "vencido") state.expulsar(r.error); return; }
    SALC = { lista: r.lista || [], ts: Date.now() }; sv(K() + "salc", SALC); sOff = false;
    if (r.cronograma && (r.cronograma.length || r.grupo != null)) {
      state.CRO = normCro(r.cronograma, false); sv("sw7_crof", state.CRO);
      if (r.grupo != null) { ses.grupo = r.grupo; sv("sw7_sesion", ses); }
    }
    repintar();
  }).catch(() => { sOff = true; repintar(); });
}

const viva = () => page && document.body.contains(page);
function repintar() {
  if (!viva()) return;
  const y = scrollY;
  pintar(false);
  scrollTo(0, y);
}

/* ---------- lista ---------- */
function tile(g, quien, pasada) {
  const V = g.V, c = cuenta({ L: V }, pres), tot = total(g), f = faltantes({ L: V });
  const hoyMan = quien === "hoy" || quien === "man";
  const pill = quien === "hoy" ? '<span class="pill ok">Hoy</span>' : quien === "man" ? '<span class="pill">Mañana</span>' : pasada ? '<span class="pill">Ya salió</span>' : "";
  let h = '<article class="glass sl-tile' + (pasada ? " past" : "") + '" data-k="' + esc(g.k) + '">' +
    '<button type="button" class="sl-head" data-g="' + esc(g.k) + '" aria-label="Abrir ' + esc(g.a) + '"><span class="sl-id"><b class="sl-name">' + esc(g.a) + "</b>" +
    '<span class="sl-when">' + pill + " " + esc(cap(flarga(g.f))) + (g.h ? " · " + esc(g.h) : "") + "</span></span>" +
    '<span class="sl-n"><b>' + tot + "</b>" + (g.min ? "<small>/ " + g.min + "</small>" : "<small>pax</small>") + "</span>" + IC.chev + "</button>";
  if (g.min && !pasada) {
    const ok = tot >= g.min;
    h += '<div class="bar sl-bar ' + (ok ? "ok" : "warn") + '" role="img" aria-label="' + tot + " de " + g.min + '"><i style="width:' + Math.min(100, Math.round(tot * 100 / g.min)) + '%"></i></div>' +
      '<div class="sl-min ' + (ok ? "ok" : "warn") + '">' + (ok ? IC.check + "Llega al mínimo" : "Faltan " + (g.min - tot) + " para el mínimo") + "</div>";
  }
  const sub = [];
  if (mode === "mios" && tot !== total({ L: g.mios })) sub.push("Tus pasajeros: " + total({ L: g.mios }));
  else if (mode === "mios" && !g.mios.length) sub.push("Todavía no tenés pasajeros acá");
  if (c.ok) sub.push(c.ok + " presentes");
  if (sub.length) h += '<div class="sl-sub">' + esc(sub.join(" · ")) + "</div>";
  if (!pasada) {
    const partes = [];
    if (f.tel) partes.push(f.tel + " sin teléfono");
    if (f.hab) partes.push(f.hab + " sin habitación");
    if (partes.length) h += '<button type="button" class="sl-miss ' + (hoyMan ? "warn" : "mut") + '" data-m="' + esc(g.k) + '">' + IC.alert + "<span>" + partes.join(" · ") + "</span>" + IC.chev + "</button>";
    const n = conTel(V).length;
    if (n) h += '<button type="button" class="btn pri sl-wa" data-wa="' + esc(g.k) + '">' + IC.wa + "WhatsApp a todos (" + n + ")</button>";
  }
  return h + "</article>";
}

function seccion(titulo, L, quien) {
  if (!L.length) return "";
  return '<h2 class="sl-h">' + titulo + "</h2>" + L.map(g => tile(g, quien)).join("");
}

function pintarLista(G) {
  const b = buckets(G);
  const futuras = b.hoy.concat(b.manana, b.prox);
  const pasadas = b.pasadas.filter(g => g.V.length).sort((x, y) => x.f < y.f ? 1 : x.f > y.f ? -1 : (x.h || "") < (y.h || "") ? 1 : -1);
  const ses = state.ses;
  let h = '<div class="sl-top"><div class="seg" role="group" aria-label="Qué pasajeros ver">' +
    '<button type="button" class="chip' + (mode === "mios" ? " on" : "") + '" data-s="mios">Mis pasajeros</button>' +
    '<button type="button" class="chip' + (mode === "todos" ? " on" : "") + '" data-s="todos">Salida completa</button></div>' + info("salidas_modo") +
    '<button type="button" class="btn ghost sl-ref" id="sl-ref" aria-label="Actualizar" title="Actualizar">' + IC.refresh + "</button></div>";
  if (ses.grupo && ses.grupo !== "General") h += '<div class="note"><span class="grow">Cronograma del grupo <b>' + esc(ses.grupo) + "</b>. Acá ves solo a los coordinadores de tu grupo.</span></div>";
  if (sOff && mode === "todos") h += '<div class="note am"><span class="grow">Sin conexión: ' + (SALC ? "los pasajeros de los otros coordinadores son de las " + hora(SALC.ts) + "." : "solo ves tus pasajeros.") + "</span></div>";
  else if (sOff) h += '<div class="note am"><span class="grow">Sin conexión: los totales pueden estar desactualizados.</span></div>';
  if (futuras.some(g => g.min)) h += '<p class="sl-leg muted">Mínimo de pasajeros por excursión' + info("salidas_min") + "</p>";
  h += '<div class="sl-grid">';
  if (!futuras.length) h += '<div class="card empty sl-full">No hay salidas próximas.<br>Cuando vendas una excursión, aparece acá con su fecha.</div>';
  h += seccion("Hoy", b.hoy, "hoy") + seccion("Mañana", b.manana, "man") + seccion("Próximos días", b.prox, "prox");
  if (pasadas.length) {
    h += '<button type="button" class="sl-pastbtn" id="sl-past" aria-expanded="' + pastOpen + '">Ya salieron (' + pasadas.length + ")" + IC.down + "</button>" +
      (pastOpen ? pasadas.map(g => tile(g, "", true)).join("") : "");
  }
  return h + "</div>";
}

/* ---------- detalle ---------- */
function textoLista(g) {
  const c = cuenta({ L: g.V }, pres), by = {};
  let t = g.a.toUpperCase() + " · " + cap(flarga(g.f)) + (g.h ? " · " + g.h : "") + "\nTotal: " + c.t + " pax\n";
  g.V.forEach(x => { const k = x.hotel || "Sin hotel"; (by[k] = by[k] || []).push(x); });
  Object.keys(by).sort().forEach(ht => {
    t += "\n" + ht.toUpperCase() + "\n";
    by[ht].slice().sort((a, b) => a.vend.localeCompare(b.vend) || a.nombre.localeCompare(b.nombre))
      .forEach(x => { t += "• " + x.nombre + " · Hab " + (x.hab || "–") + " · " + paxDe(x) + " pax (" + x.vend + ")\n"; });
  });
  return t;
}

function pintarDetalle(g, warn) {
  const L = g.V, c = cuenta({ L }, pres), falta = c.t - c.ok, f = faltantes({ L });
  const H = {};
  L.forEach(x => { const hk = x.hotel || "Sin hotel"; H[hk] = H[hk] || {}; H[hk][x.vend] = (H[hk][x.vend] || 0) + paxDe(x); });
  const hk = Object.keys(H).sort((a, b) => a.localeCompare(b));
  let rows = "";
  hk.forEach(ht => { const vs = Object.keys(H[ht]).sort(); vs.forEach((vd, j) => { rows += "<tr>" + (j === 0 ? '<td rowspan="' + vs.length + '">' + esc(ht) + "</td>" : "") + "<td>" + esc(vd) + '</td><td class="n">' + H[ht][vd] + "</td></tr>"; }); });
  const con = conTel(L).length;
  let h = '<button type="button" class="btn ghost sm sl-back" id="sl-back">' + IC.back + "Salidas</button>";
  h += '<div class="glass sl-hoja"><div class="sl-ht"><b>' + esc(g.a) + "</b><span>" + esc(cap(flarga(g.f))) + (g.h ? " · " + esc(g.h) : "") + "</span></div>" +
    (L.length ? '<table><thead><tr><th>Hotel</th><th>Coordinador</th><th class="n">Pax</th></tr></thead><tbody>' + rows + '</tbody><tfoot><tr><td colspan="2">Total' + (mode === "mios" ? " (tus pasajeros)" : "") + '</td><td class="n">' + c.t + "</td></tr></tfoot></table>" : '<p class="muted">Todavía no hay pasajeros en esta salida.</p>') + "</div>";
  const tot = total(g), ok = tot >= g.min;
  h += '<div class="glass sl-cnt' + (falta || !L.length ? "" : " ok") + '"><div class="sl-cnt-r"><span class="sl-cnt-t"><b id="sl-fal">' + (L.length ? "Presentes " + c.ok + " de " + c.t : "Sin pasajeros") + "</b><small>" + (mode === "mios" ? "tus pasajeros" : "todos los coordinadores") + "</small></span>" +
    '<label class="sl-hr">Sale <input type="time" id="sl-hr" value="' + esc(g.h) + '" aria-label="Horario de salida"></label></div>' +
    '<div class="bar"><i style="width:' + (c.t ? Math.round(c.ok * 100 / c.t) : 0) + '%"></i></div><p class="hint">Tocá el cuadrito de cada pasajero cuando está en el grupo.</p>' +
    (g.min ? '<div class="sl-minrow ' + (ok ? "ok" : "warn") + '"><span>Mínimo para salir</span><b>' + (ok ? IC.check + "Cumplido · " + tot + " / " + g.min : tot + " / " + g.min + " · faltan " + (g.min - tot)) + "</b></div>" : "") + "</div>";
  if (f.tel || f.hab) {
    const partes = [];
    if (f.tel) partes.push(f.tel + " sin teléfono");
    if (f.hab) partes.push(f.hab + " sin habitación");
    h += '<button type="button" class="sl-miss ' + (warn ? "warn" : "mut") + '" data-m="' + esc(g.k) + '">' + IC.alert + "<span>" + partes.join(" · ") + "</span>" + IC.chev + "</button>";
  }
  h += '<div class="sl-acts"><button type="button" class="btn pri" id="sl-all"' + (con ? "" : " disabled") + ">" + IC.wa + "Mensaje a todos (" + con + ')</button><button type="button" class="btn" id="sl-share">' + IC.share + "Compartir lista</button></div>";
  const by = {};
  L.forEach((x, i) => { x._i = i; (by[x.hotel || "Sin hotel"] = by[x.hotel || "Sin hotel"] || []).push(x); });
  hk.forEach(ht => {
    const P = by[ht].slice().sort((a, b) => a.vend.localeCompare(b.vend) || a.nombre.localeCompare(b.nombre));
    const tp = P.reduce((s, x) => s + paxDe(x), 0);
    let last = "";
    h += '<div class="sl-hh"><h3>' + esc(ht) + '</h3><span class="pill">' + tp + " pax</span></div><div class=\"card sl-list\">";
    P.forEach(x => {
      if (mode === "todos" && x.vend !== last) { h += '<div class="sl-vd">' + esc(x.vend) + (x.vend === yo() ? " (vos)" : "") + "</div>"; last = x.vend; }
      const on = !!pres[pkey(x)];
      h += '<div class="sl-px' + (on ? " on" : "") + '"><button type="button" class="sl-cube' + (on ? " on" : "") + '" data-pr="' + x._i + '" role="checkbox" aria-checked="' + on + '" aria-label="' + esc(x.nombre) + ' está presente">' + (on ? IC.check : "") + "</button>" +
        '<div class="sl-pi"><b>' + esc(x.nombre) + "</b><small>Hab " + esc(x.hab || "–") + " · " + esc(paxTxt(x.A, x.N, x.S)) + (nrm(g.a) !== nrm(x.n) ? " · " + esc(x.n) : "") + "</small>" +
        (x.g ? '<span class="sl-mo' + (x.mo ? " ok" : "") + '">' + IC.gift + (x.mo ? "regalo entregado" : "falta entregar el regalo") + "</span>" : "") + "</div>" +
        (x.tel ? '<button type="button" class="btn sm sl-wb" data-wa1="' + x._i + '" aria-label="WhatsApp a ' + esc(x.nombre) + '">' + IC.wa + "</button>"
          : x.vend === yo() ? '<button type="button" class="sl-notel" data-m="' + esc(g.k) + '">sin teléfono</button>' : '<span class="sl-notel">sin teléfono</span>') + "</div>";
    });
    h += "</div>";
  });
  return h;
}

function pintar(primera) {
  const G = armar(), b = buckets(G);
  const todasG = b.hoy.concat(b.manana, b.prox, b.pasadas);
  let g = sdet && todasG.find(z => z.k === sdet);
  if (sdet && !g) sdet = null;
  page.innerHTML = g ? pintarDetalle(g, b.hoy.includes(g) || b.manana.includes(g)) : pintarLista(G);
  page._g = g || null;
  if (primera) stagger(page);
}

/* ---------- completar datos ---------- */
function abrirFaltantes(k) {
  const g = armar().find(z => z.k === k);
  if (!g) return;
  const vistos = {}, P = [];
  g.V.forEach(x => { if (vistos[x.id]) return; vistos[x.id] = 1; if (!String(x.tel || "").trim() || !String(x.hab || "").trim()) P.push(x); });
  if (!P.length) return;
  let h = "<h2>Datos que faltan</h2><p class=\"muted\">" + esc(g.a) + " · " + esc(cap(flarga(g.f))) + "</p>";
  P.forEach((x, i) => {
    const mio = x.vend === yo(), sinT = !String(x.tel || "").trim(), sinH = !String(x.hab || "").trim();
    h += '<div class="sl-fm" data-id="' + esc(x.id) + '"><b>' + esc(x.nombre) + '</b><small class="muted">' + esc(x.hotel || "Sin hotel") + " · " + esc(paxTxt(x.A, x.N, x.S)) + "</small>";
    if (!mio) h += '<p class="hint">Lo completa ' + esc(x.vend) + ".</p>";
    else {
      if (sinT) h += '<label class="sl-lb">Teléfono<input type="tel" inputmode="tel" autocomplete="off" data-f="tel" placeholder="Ej. 47 99980338" aria-label="Teléfono de ' + esc(x.nombre) + '"></label><p class="hint err" data-e="tel" hidden></p>';
      if (sinH) h += '<label class="sl-lb">Habitación<input type="text" autocomplete="off" data-f="hab" placeholder="Ej: 304" aria-label="Habitación de ' + esc(x.nombre) + '"></label>';
    }
    h += "</div>";
  });
  const hay = P.some(x => x.vend === yo());
  h += '<div class="msg-bt"><button type="button" class="btn ghost" data-x>' + (hay ? "Cancelar" : "Cerrar") + "</button>" + (hay ? '<button type="button" class="btn pri" data-ok>Guardar</button>' : "") + "</div>";
  const s = sheet(h);
  const el = s.el;
  el.querySelector("[data-x]").onclick = s.close;
  const ok = el.querySelector("[data-ok]");
  if (!ok) return;
  ok.onclick = () => {
    const cambios = [];
    let bad = false;
    el.querySelectorAll(".sl-fm").forEach(fm => {
      const v = state.ventas.find(z => z.id === fm.dataset.id);
      if (!v) return;
      const ti = fm.querySelector('[data-f="tel"]'), hi = fm.querySelector('[data-f="hab"]'), er = fm.querySelector('[data-e="tel"]');
      let tel = null, hab = null;
      if (ti) {
        const raw = ti.value.trim();
        if (raw) {
          const n = normTel(raw);
          if (n === null) { bad = true; ti.classList.add("bad"); er.textContent = "Ese teléfono no parece válido. Probá con código de área, por ejemplo 47 99980338."; er.hidden = false; return; }
          tel = n;
        }
        ti.classList.remove("bad"); if (er) er.hidden = true;
      }
      if (hi && hi.value.trim()) hab = hi.value.trim();
      if (tel || hab) cambios.push({ v, tel, hab });
    });
    if (bad) return;
    if (!cambios.length) { s.close(); return; }
    cambios.forEach(c => {
      if (c.tel) c.v.tel = c.tel;
      if (c.hab) c.v.hab = c.hab;
      /* como guardarLocal de v8.3: sin autorización, la cola conserva la que ya tenía */
      if (state.queue) state.queue.push({ tipo: "venta", id: c.v.id, venta: JSON.parse(JSON.stringify(c.v)) });
    });
    sv(K() + "ventas", state.ventas);
    s.close();
    toast(cambios.length === 1 ? "Datos guardados" : "Datos guardados en " + cambios.length + " ventas");
    repintar();
  };
}

/* ---------- eventos ---------- */
function compartir(g) {
  const t = textoLista(g);
  if (navigator.share) { navigator.share({ text: t }).catch(() => {}); return; }
  try { navigator.clipboard.writeText(t).then(() => toast("Lista copiada"), () => toast("No se pudo copiar la lista")); }
  catch (e) { toast("No se pudo copiar la lista"); }
}

function onClick(e) {
  const b = e.target.closest("button");
  if (!b || b.disabled || b.dataset.info != null) return;
  if (b.dataset.s) { mode = b.dataset.s; repintar(); return; }
  if (b.id === "sl-ref") { toast("Actualizando…"); cargar(); return; }
  if (b.id === "sl-past") { pastOpen = !pastOpen; repintar(); return; }
  if (b.dataset.g) { sdet = b.dataset.g; pintar(false); scrollTo(0, 0); return; }
  if (b.id === "sl-back") { sdet = null; pintar(false); scrollTo(0, 0); return; }
  if (b.dataset.m) { abrirFaltantes(b.dataset.m); return; }
  if (b.dataset.wa) {
    const g = armar().find(z => z.k === b.dataset.wa);
    if (g) mensajes.abrir({ tipo: "rec", L: conTel(g.V), g });
    return;
  }
  const g = page._g;
  if (!g) return;
  if (b.dataset.pr != null) {
    const x = g.V[+b.dataset.pr], k = pkey(x);
    if (pres[k]) delete pres[k]; else pres[k] = Date.now();
    sv(K() + "pres", pres); repintar(); return;
  }
  if (b.dataset.wa1 != null) { mensajes.abrir({ tipo: "rec", L: [g.V[+b.dataset.wa1]], g }); return; }
  if (b.id === "sl-all") { mensajes.abrir({ tipo: "rec", L: conTel(g.V), g }); return; }
  if (b.id === "sl-share") compartir(g);
}

function render(el) {
  const ses = state.ses;
  pres = ld(K() + "pres", {});
  SALC = ld(K() + "salc", null);
  if (!loaded) { sOff = false; loaded = true; }
  el.innerHTML = '<div class="sl-page"></div>';
  page = el.firstChild;
  page.onclick = onClick;
  page.onchange = e => {
    if (e.target.id !== "sl-hr" || !page._g) return;
    shora[page._g.k] = e.target.value; page._g.h = e.target.value;
  };
  pintar(true);
  cargar();
}

export function detalle(k) { sdet = k; if (viva()) { pintar(false); scrollTo(0, 0); } }
/* un sync no debe pisar lo que se está tocando: repinta conservando el scroll */
export const view = { render, refresh: () => { if (viva()) repintar(); }, roles: ["coord", "demo"] };
export { render };
