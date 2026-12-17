/* Vender en 3 pasos (port de la venta de v8.3: guardar, etiquetaDia, etiquetaPrecio, pedirPasada,
   pedirAut, editar, agregarA). El estado del formulario vive en F: sobrevive a refresh() y a los pasos. */
import { state, go } from "../app.js";
import { $, esc, toast, sheet, info, stagger } from "./dom.js";
import { ld, sv, userKey } from "../core/store.js";
import { post, DEMO } from "../core/api.js";
import { DEF, acts, croDe, salio, dispAct, dispItem, precioItem, aDe, nDe, sDe, paxDe, estadoPago, pagadoDe } from "../core/negocio.js";
import { normTel, fmtTel, pais } from "../core/tel.js";
import { fmt, r2, hoyISO, masDias, fISO, fcorta, nrm, cap, D3, DIAS, paxTxt, primer } from "../core/fmt.js";
import * as mensajes from "./mensajes.js";

const svg = d => '<svg viewBox="0 0 24 24" aria-hidden="true">' + d + "</svg>";
const IC = {
  cal: svg('<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M8 3v4M16 3v4"/>'),
  clock: svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
  lock: svg('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/>'),
  star: svg('<path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.5 6.7 19.4l1.2-6L3.4 9.3l6-.7z"/>'),
  gift: svg('<rect x="4" y="9" width="16" height="11" rx="2"/><path d="M12 9v11M3 9h18M12 9c-3 0-5-1-5-3s3-2 5 3zm0 0c3 0 5-1 5-3s-3-2-5 3z"/>'),
  back: svg('<path d="M15 5l-7 7 7 7"/>'),
  copy: svg('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 00-2-2H6a2 2 0 00-2 2v8a2 2 0 002 2h2"/>'),
  edit: svg('<path d="M4 20h4L19 9l-4-4L4 16z"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  minus: svg('<path d="M5 12h14"/>'),
  user: svg('<circle cx="12" cy="8" r="4"/><path d="M4 20c1-4 4-6 8-6s7 2 8 6"/>'),
  sun: svg('<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4"/>'),
};

/* ---------- estado del formulario ---------- */
let F = null;
const uid = p => (p || "v") + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const K = () => userKey(state.ses.nombre);
const reduce = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const pcDefault = () => !state.ses || ld(K() + "pc", true) !== false;

function nuevo() {
  return { step: 1, nombre: "", hotelSel: "", otro: false, hotelOtro: "", hab: "", tel: "", habP: false, telP: false,
    A: 1, N: 0, S: 0, sel: {}, pas: {}, lock: {}, keep: [], custom: {}, fechas: {}, editId: null, editAuth: null, extraDe: null, extraNom: "",
    met: "Pix", pst: "pen", parc: "", atr: false, atrF: "", atrQ: "", atrO: "", pc: pcDefault(), moreOpen: false, bad: {},
    P: state.P || DEF };
}
const P = () => F.P;
const hotels = () => state.HOT || [];
const hasLock = () => Object.keys(F.lock).length > 0 || F.keep.length > 0;
const ocupado = () => Object.keys(F.sel).length > 0 || !!F.editId || !!F.extraDe;
const vigente = x => !x.esp || !x.hasta || x.hasta >= hoyISO();
const hotelVal = () => F.otro ? F.hotelOtro.trim() : F.hotelSel;
const pIt = (x, i) => precioItem(x, { A: F.A, N: F.N, S: F.S }, F.lock[i], F.custom[i]);
function total() {
  let t = 0;
  P().forEach((x, i) => { if (F.sel[i]) t += pIt(x, i); });
  F.keep.forEach(k => { t += k.p; });
  return r2(t);
}
const ni = x => x.ni != null ? x.ni : x.a;
const my = x => x.my != null ? x.my : x.a;
const fechaAct = ac => { const c = croDe(state.CRO, ac); return (c && c.f) || ""; };
const cuando = c => { const t = hoyISO(); return c.f === t ? "Hoy" : c.f === masDias(t, 1) ? "Mañana" : DIAS[c.d] + " " + c.f.slice(8, 10) + "/" + c.f.slice(5, 7); };

/* ---------- etiquetas (port de etiquetaDia / etiquetaPrecio) ---------- */
function etiquetaDia(x, i) {
  const a = acts(x); if (!a.length) return null;
  if (F.sel[i] && F.pas[i]) return { t: "Ya salió · " + Object.keys(F.pas[i]).map(k => fcorta(F.pas[i][k])).join(" + "), ic: "clock", cls: "late" };
  if (!dispItem(state.CRO, x)) {
    const ya = a.some(ac => { const cz = croDe(state.CRO, ac); return cz && cz.f && salio(cz); });
    return { t: (ya ? "Ya salió" : "Sin fecha esta semana") + " · tocá para cargarla igual", ic: "clock", cls: "off" };
  }
  const c = a.map(ac => croDe(state.CRO, ac));
  if (a.length === 1) return { t: cuando(c[0]) + (c[0].h ? " · " + c[0].h : ""), ic: "cal", cls: "" };
  return { t: c.map(z => cap(D3[z.d]) + " " + z.f.slice(8, 10) + "/" + z.f.slice(5, 7)).join(" + "), ic: "cal", cls: "" };
}
function precioTxt(x, i) {
  if (F.lock[i] !== undefined) return { main: fmt(F.lock[i]), sub: "" };
  if (x.q) return { main: "Sin precio aún", sub: "" };
  if (ni(x) === x.a && my(x) === x.a) return { main: fmt(x.a), sub: x.c === "I" ? "precio único" : "" };
  return { main: fmt(x.a), sub: "Niño " + fmt(ni(x)) + " · +60 " + fmt(my(x)) };
}

/* ---------- paso 1: pasajero ---------- */
const B = k => F.bad[k] ? " bad" : "";
function telHint() {
  const v = F.tel.trim(), t = normTel(v);
  if (!v) return { t: F.telP ? "Queda pendiente: lo completás después desde Salidas" : "Si no es de Brasil, escribilo con + y el código del país", c: "" };
  if (t) return { t: fmtTel(t) + (pais(t) ? " · " + pais(t) : ""), c: "ok" };
  return { t: "Número incompleto. Si no es de Brasil, empezá con + y el código del país (ej. +54 9 11…)", c: "err" };
}
function hotChips() {
  return hotels().map(n => '<button type="button" class="chip' + (!F.otro && F.hotelSel === n ? " on" : "") + '" data-vd="hot" data-h="' + esc(n) + '">' + esc(n) + "</button>").join("") +
    '<button type="button" class="chip' + (F.otro ? " on" : "") + '" data-vd="hot" data-h="__otro">Otro</button>';
}
function pend(k, on) {
  return '<button type="button" class="chip vd-pend' + (on ? " on" : "") + '" data-vd="pend" data-k="' + k + '" aria-pressed="' + (on ? "true" : "false") + '">Lo completo después</button>';
}
function ctr(k, lbl, n, sub) {
  return '<div class="row vd-ctr"><span class="grow">' + lbl + (sub ? '<small class="muted">' + sub + "</small>" : "") + '</span><button type="button" class="vd-cb" data-vd="pax" data-x="' + k + '-" aria-label="Uno menos: ' + lbl + '">' + IC.minus + '</button><b data-n="' + k + '">' + n + '</b><button type="button" class="vd-cb" data-vd="pax" data-x="' + k + '+" aria-label="Uno más: ' + lbl + '">' + IC.plus + "</button></div>";
}
function step1() {
  const h = telHint();
  return '<div class="card vd-fl">' +
    '<label class="vd-lbl" for="vd-nombre">Nombre y apellido</label><input id="vd-nombre" data-f="nombre" class="' + B("nombre").trim() + '" value="' + esc(F.nombre) + '" autocomplete="off" placeholder="Ej. María Pérez"></div>' +
    '<div class="card vd-fl"><div class="vd-lbl">Hotel</div><div class="chips' + B("hotel") + '" id="vd-hots">' + hotChips() + "</div>" +
    '<input id="vd-hotelOtro" data-f="hotelOtro" class="' + B("hotelOtro").trim() + '" value="' + esc(F.hotelOtro) + '" placeholder="Nombre del hotel" autocomplete="off"' + (F.otro ? "" : " hidden") + "></div>" +
    '<div class="card vd-fl"><div class="vd-lbl2"><label class="vd-lbl" for="vd-hab">Habitación</label>' + pend("hab", F.habP) + "</div>" +
    '<input id="vd-hab" data-f="hab" class="' + (B("hab") + (F.habP ? " vd-pnd" : "")).trim() + '" value="' + esc(F.hab) + '" autocomplete="off" placeholder="Ej. 304">' +
    '<div class="vd-lbl2 vd-sp"><label class="vd-lbl" for="vd-tel">Teléfono</label>' + pend("tel", F.telP) + "</div>" +
    '<input id="vd-tel" data-f="tel" type="tel" class="' + (B("tel") + (F.telP ? " vd-pnd" : "")).trim() + '" value="' + esc(F.tel) + '" autocomplete="off" placeholder="Ej. 47 99980338">' +
    '<div class="hint ' + h.c + '" id="vd-telh">' + esc(h.t) + "</div></div>" +
    '<div class="card vd-fl"><div class="vd-lbl">Personas</div><div id="vd-pax" class="' + (hasLock() ? "vd-dis" : "") + '">' +
    ctr("A", "Adultos", F.A) + ctr("N", "Niños", F.N) + ctr("S", "Mayores de 60", F.S) + "</div></div>";
}

/* ---------- paso 2: qué compró ---------- */
function itemBtn(x, i) {
  const on = !!F.sel[i], lk = F.lock[i] !== undefined, nf = !on && !dispItem(state.CRO, x), ed = etiquetaDia(x, i), pr = precioTxt(x, i);
  const dd = x.esp ? "Especial hasta " + (x.hasta ? x.hasta.slice(8, 10) + "/" + x.hasta.slice(5, 7) : "") : x.d;
  const meta = [];
  if (dd) meta.push('<small class="d">' + (x.esp ? '<i class="ic">' + IC.star + "</i>" : "") + esc(dd) + "</small>");
  if (x.g) meta.push('<small class="d"><i class="ic">' + IC.gift + "</i>" + esc(x.g) + "</small>");
  if (ed) meta.push('<small class="d dd ' + ed.cls + '"><i class="ic">' + IC[ed.ic] + "</i>" + esc(ed.t) + "</small>");
  return '<button type="button" class="it' + (on ? " on" : "") + (lk ? " lk" : "") + (x.esp ? " esp" : "") + (x.q ? " nq" : "") + (nf ? " nf" : "") + '" data-vd="item" data-i="' + i + '" aria-pressed="' + on + '">' +
    '<span class="ck">' + (lk ? IC.lock : IC.check) + '</span><span class="tx"><b>' + esc(x.n) + "</b>" + meta.join("") + (pr.sub ? '<small class="d">' + esc(pr.sub) + "</small>" : "") + "</span>" +
    '<span class="pr">' + esc(pr.main) + "</span></button>";
}
function fechasEdit() {
  if (!F.editId) return "";
  let h = "";
  P().forEach((x, i) => {
    if (!F.sel[i]) return;
    const a = acts(x); if (!a.length) return;
    a.forEach(ac => {
      const k = i + "|" + ac, c = croDe(state.CRO, ac);
      if (F.fechas[k] == null) F.fechas[k] = fechaAct(ac);
      const dd = fISO(F.fechas[k]), warn = c && c.f && F.fechas[k] && F.fechas[k] !== c.f;
      h += '<div class="row"><span class="grow"><b>' + esc(ac) + "</b>" + (a.length > 1 ? "<small class=\"muted\">" + esc(x.n) + "</small>" : "") +
        '<small class="' + (warn ? "vd-wrn" : "muted") + '">' + (dd ? DIAS[dd.getDay()] : "Elegí la fecha") + (warn ? " · el cronograma dice " + fcorta(c.f) : "") + "</small></span>" +
        '<input type="date" data-vd="fecha" data-k="' + esc(k) + '" value="' + esc(F.fechas[k]) + '"' + (F.lock[i] !== undefined ? " disabled" : "") + ' aria-label="Fecha de ' + esc(ac) + '"></div>';
    });
  });
  return h ? '<div class="card vd-fl"><div class="vd-lbl">Fecha de cada salida <small class="muted">(edición autorizada)</small></div>' + h + "</div>" : "";
}
function step2() {
  const E = [], I = [];
  P().forEach((x, i) => { if (!vigente(x) && !F.sel[i]) return; (x.c === "I" ? I : E).push(itemBtn(x, i)); });
  return (hasLock() ? '<div class="note">Hay excursiones ya realizadas: la cantidad de personas no se cambia.</div>' : "") +
    '<div class="vd-sec"><h2>Excursiones y combos ' + info("combo") + '</h2><div class="grid">' + E.join("") + "</div></div>" + fechasEdit() +
    '<div class="vd-sec"><h2>Ingresos</h2><div class="grid">' + I.join("") + "</div></div>";
}

/* ---------- paso 3: pago ---------- */
const av12 = () => { const n = new Date(), d = n.getDay(); return state.ses && state.ses.rol !== "gerencia" && d >= 2 && d <= 6 && n.getHours() < 12; };
function seg(items, cur, key) { return '<div class="seg">' + items.map(([v, l]) => '<button type="button" class="chip' + (cur === v ? " on" : "") + '" data-vd="' + key + '" data-v="' + v + '">' + l + "</button>").join("") + "</div>"; }
function cobra() { return F.pst === "par" ? (parseFloat(F.parc) || 0) : total(); }
function pixBox() {
  const t = total();
  if (!(F.met === "Pix" && t > 0)) return "";
  return '<div class="vd-pixbox"><img src="img/qr-pix.png" alt="QR Pix SulWay" width="112" height="112"><div class="vd-px"><span class="muted">Cobrar</span><b id="vd-pixm">' + fmt(cobra()) +
    '</b><button type="button" class="btn sm" data-vd="copiar">' + IC.copy + 'Copiar llave Pix</button><small class="muted">Llave: 10201665000117</small></div></div>';
}
function resumen() {
  const rows = [];
  P().forEach((x, i) => { if (F.sel[i]) rows.push('<div class="row"><span class="grow">' + esc(x.n) + "</span><b>" + fmt(pIt(x, i)) + "</b></div>"); });
  F.keep.forEach(k => rows.push('<div class="row"><span class="grow">' + esc(k.n) + "</span><b>" + fmt(k.p) + "</b></div>"));
  return rows.join("");
}
function step3() {
  const atrB = F.atr ? '<div class="sub" id="vd-atrB"><label class="vd-lbl" for="vd-atrF">¿Qué día se vendió?</label><input id="vd-atrF" type="date" data-f="atrF" class="' + B("atrF").trim() + '" value="' + esc(F.atrF) + '" max="' + hoyISO() + '">' +
    (F.pst !== "pen" ? '<div class="vd-lbl vd-sp">¿Quién cobró lo que ya pagó (la seña)?</div><div class="' + B("atrQ").trim() + '" id="vd-atrQ">' + seg([["Yo", "Yo"], ["Oficina", "Oficina"], ["Otro", "Otro"]], F.atrQ, "atrq") + "</div>" +
      (F.atrQ === "Otro" ? '<input id="vd-atrO" data-f="atrO" class="' + B("atrO").trim() + '" value="' + esc(F.atrO) + '" placeholder="¿Quién la cobró?" autocomplete="off">' : "") : "") +
    '<div class="hint">La seña se carga arriba, en "Parte". La venta queda con la fecha de hoy en tu lista y anotada como atrasada.</div></div>' : "";
  return '<div class="card vd-fl"><div class="vd-lbl">Resumen</div>' + resumen() + "</div>" +
    '<div class="card vd-fl"><div class="vd-lbl">Cómo paga ' + info("pago") + "</div>" + seg([["Pix", "Pix"], ["Dinero", "Dinero"], ["Tarjeta", "Tarjeta"]], F.met, "met") + "</div>" +
    '<div class="card vd-fl"><div class="vd-lbl">¿Pagó? ' + info("pago_estado") + "</div>" + seg([["cob", "Todo"], ["par", "Parte"], ["pen", "Todavía no"]], F.pst, "pst") +
    '<input id="vd-parc" data-f="parc" type="number" inputmode="decimal" step="0.01" class="' + B("parc").trim() + '" value="' + esc(F.parc) + '" placeholder="¿Cuánto pagó? R$"' + (F.pst === "par" ? "" : " hidden") + ">" + "</div>" +
    '<div id="vd-pix">' + pixBox() + "</div>" +
    (av12() ? '<div class="note am"><i class="ic">' + IC.sun + "</i>A las 12 la oficina recibe el resumen: cargá antes todo lo que vendiste.</div>" : "") +
    '<details class="vd-more card"' + (F.moreOpen ? " open" : "") + "><summary>Más opciones</summary>" +
    '<label class="vd-swc"><input type="checkbox" data-vd="atr"' + (F.atr ? " checked" : "") + "><span>Venta atrasada (se vendió antes y recién la cargo) " + info("atrasada") + "</span></label>" + atrB +
    (F.extraDe ? "" : '<label class="vd-swc"><input type="checkbox" data-vd="pc"' + (F.pc ? " checked" : "") + "><span>Mandar primer contacto al guardar</span></label>") + "</details>";
}

/* ---------- pintado ---------- */
const STEPS = ["Pasajero", "Qué compró", "Pago"];
function barHtml() {
  return '<ol class="vd-sbar" aria-label="Pasos">' + STEPS.map((s, i) => '<li class="' + (F.step === i + 1 ? "on" : F.step > i + 1 ? "done" : "") + '"' + (F.step === i + 1 ? ' aria-current="step"' : "") + '><button type="button" data-vd="goto" data-s="' + (i + 1) + '"' + (F.step > i + 1 ? "" : " disabled") + "><i>" + (F.step > i + 1 ? IC.check : i + 1) + "</i><span>" + s + "</span></button></li>").join("") + "</ol>";
}
function banner() {
  if (F.editId) return '<div class="note"><i class="ic">' + IC.edit + '</i><span class="grow">Editando la venta de <b>' + esc(F.nombre || "") + '</b>' + (F.editAuth ? " · autorizó " + esc(F.editAuth.nombre) : "") + '</span><button type="button" class="btn sm" data-vd="salirEd">Salir</button></div>';
  if (F.extraDe) return '<div class="note"><i class="ic">' + IC.plus + '</i><span class="grow">Agregando para <b>' + esc(F.extraNom) + '</b></span><button type="button" class="btn sm" data-vd="salirEd">Salir</button></div>';
  return "";
}
function totHtml() {
  return '<button type="button" class="btn ghost vd-bk" data-vd="back" aria-label="Volver al paso anterior"' + (F.step === 1 ? " hidden" : "") + ">" + IC.back + "</button>" +
    '<div class="vd-tt"><small>Total · ' + esc(paxTxt(F.A, F.N, F.S)) + '</small><b id="vd-total">' + fmt(total()) + "</b></div>" +
    '<button type="button" class="btn pri" data-vd="next">' + (F.step === 3 ? (F.editId ? "Guardar cambios" : "Guardar venta") : "Siguiente") + "</button>";
}
let R = null; // { bar, ban, content, tot }
function paintTot() { if (R) R.tot.innerHTML = totHtml(); }
function paintStep(change) {
  if (!R) return;
  const d = R.content.querySelector("details.vd-more"); if (d) F.moreOpen = d.open;
  R.bar.innerHTML = barHtml(); R.ban.innerHTML = banner();
  R.content.classList.remove("stagger");
  R.content.innerHTML = F.step === 1 ? step1() : F.step === 2 ? step2() : step3();
  if (change) stagger(R.content);
  paintTot();
}
function setStep(n) { F.step = n; paintStep(true); scrollTo(0, 0); }

/* ---------- validación y guardado (port de guardar) ---------- */
function validar1() {
  const f = [], tel = normTel(F.tel.trim());
  F.bad = {};
  if (!F.nombre.trim()) { F.bad.nombre = 1; f.push("nombre"); }
  if (!hotelVal()) { F.bad[F.otro ? "hotelOtro" : "hotel"] = 1; f.push("hotel"); }
  if (!F.hab.trim() && !F.habP) { F.bad.hab = 1; f.push("habitación (o tocá Lo completo después)"); }
  if (!F.tel.trim()) { if (!F.telP) { F.bad.tel = 1; f.push("teléfono (o tocá Lo completo después)"); } }
  else if (!tel) { F.bad.tel = 1; f.push("teléfono válido"); }
  return f;
}
/* items de la venta; también detecta salidas sin fecha */
function armarItems() {
  const items = [], r = { sinFecha: false, salieron: [] }, pv = F.editId && state.ventas.find(v => v.id === F.editId);
  P().forEach((x, i) => {
    if (!F.sel[i]) return;
    const it = { n: x.n, p: pIt(x, i), done: F.lock[i] !== undefined }, a = acts(x);
    if (F.pas[i]) it.tarde = 1; else if (pv) { const o2 = pv.items.find(z => z.n === x.n); if (o2 && o2.tarde) it.tarde = 1; }
    if (x.g) { it.g = x.g; const old = pv && pv.items.find(z => z.n === x.n); it.mo = !!(old && old.mo); }
    if (a.length) it.sal = a.map(ac => {
      const f = F.pas[i] && F.pas[i][ac] ? F.pas[i][ac] : (F.editId ? F.fechas[i + "|" + ac] : fechaAct(ac));
      if (!F.editId && !(F.pas[i] && F.pas[i][ac]) && !dispAct(state.CRO, ac) && r.salieron.indexOf(x.n) < 0) r.salieron.push(x.n);
      if (!f) r.sinFecha = true;
      return { a: ac, f: f || "" };
    });
    items.push(it);
  });
  F.keep.forEach(k => { const it = { n: k.n, p: k.p, done: !!k.done }; if (k.sal) it.sal = k.sal; if (k.tarde) it.tarde = 1; if (k.g) { it.g = k.g; it.mo = !!k.mo; } items.push(it); });
  r.items = items;
  return r;
}
function validar2() {
  const f = [], r = armarItems();
  if (!r.items.length) f.push("elegir una excursión");
  if (r.salieron.length) f.push(r.salieron.join(", ") + " ya no tiene fecha esta semana (quitala)");
  else if (r.sinFecha) f.push("fecha de la salida");
  return f;
}
function validar3() {
  const f = [], t = total(), pp = parseFloat(F.parc);
  if (F.pst === "par" && !(pp > 0 && pp < t)) { F.bad.parc = 1; f.push("cuánto pagó (menos que el total)"); }
  if (F.atr) {
    const malF = !F.atrF || F.atrF > hoyISO();
    if (malF) { F.bad.atrF = 1; f.push("día en que se vendió"); }
    if (F.pst !== "pen") {
      if (!F.atrQ) { F.bad.atrQ = 1; f.push("quién cobró la seña"); }
      else if (F.atrQ === "Otro" && !F.atrO.trim()) { F.bad.atrO = 1; f.push("nombre de quien cobró"); }
    }
  }
  return f;
}
function avisar(f, step) {
  const ir = F.step !== step;
  F.step = step;
  paintStep(ir);
  toast("Falta: " + f.join(", "));
  if (R) { const b = R.content.querySelector(".bad"); if (b && b.scrollIntoView) b.scrollIntoView({ block: "center", behavior: reduce() ? "auto" : "smooth" }); }
}
function siguiente() {
  if (F.step === 1) { const f = validar1(); if (f.length) return avisar(f, 1); return setStep(2); }
  if (F.step === 2) { const f = validar2(); if (f.length) return avisar(f, 2); return setStep(3); }
  guardar();
}
function guardar() {
  F.bad = {};
  const f1 = validar1(); if (f1.length) return avisar(f1, 1);
  const f2 = validar2(); if (f2.length) return avisar(f2, 2);
  const f3 = validar3(); if (f3.length) return avisar(f3, 3);
  const r = armarItems(), tel = normTel(F.tel.trim()), pp = parseFloat(F.parc), edit = !!F.editId;
  let v;
  if (edit) v = state.ventas.find(x => x.id === F.editId);
  else { v = { id: uid(), ts: Date.now(), anulada: false, motivo: "", cicloId: null }; state.ventas.unshift(v); }
  if (!v) { toast("No se encontró la venta"); return; }
  v.nombre = F.nombre.trim(); v.hotel = hotelVal(); v.hab = F.hab.trim(); v.tel = tel || "";
  v.A = F.A; v.N = F.N; v.S = F.S; delete v.M; delete v.tarifa;
  v.items = r.items; v.total = total(); v.metodo = F.met; v.cobrado = F.pst === "cob"; v.pagado = F.pst === "cob" ? v.total : F.pst === "par" ? r2(pp) : 0;
  if (F.atr) v.at = { f: F.atrF, por: F.pst === "pen" ? "" : F.atrQ, quien: F.pst !== "pen" && F.atrQ === "Otro" ? F.atrO.trim() : "" }; else delete v.at;
  const auth = edit ? F.editAuth : null;
  if (edit) { v.editada = true; v.autorizo = auth && auth.nombre; }
  const su = !edit && !!F.extraDe, mandar = !edit && !su && F.pc;
  if (su) v.suma = F.extraDe;
  const h = hotelVal();
  if (h && !state.HOT.some(x => nrm(x) === nrm(h))) { state.HOT.push(h); sv("sw7_hot", state.HOT); }
  sv(K() + "ventas", state.ventas);
  const it = { tipo: "venta", id: v.id, venta: JSON.parse(JSON.stringify(v)) };
  if (auth) it.auth = { codigo: auth.codigo, motivo: auth.motivo };
  if (state.queue) state.queue.push(it);
  toast(edit ? "Cambios guardados (autorizó " + (auth ? auth.nombre : "") + ")" : su ? "Actividad agregada" : "Venta guardada");
  F = nuevo();
  if (edit) go("micontrol"); else { paintStep(true); scrollTo(0, 0); }
  if (mandar && v.tel) setTimeout(() => mensajes.abrirPrimer(v), 250);
  if (su && v.tel) setTimeout(() => mensajes.abrirSuma(v), 250);
}

/* ---------- ya salió (port de pedirPasada) ---------- */
function pedirPasada(i) {
  const x = P()[i], a = acts(x), hoy = hoyISO();
  let t = "<h2>" + esc(x.n) + ' ya salió ' + info("pasada") + '</h2><p class="muted">Podés cargarla igual: se suma a la salida y a tus ventas. Confirmá el día en que salió.</p>';
  a.forEach((ac, j) => {
    const c = croDe(state.CRO, ac); if (c && c.f && !salio(c)) return;
    const def = c && c.f && c.f <= hoy ? c.f : masDias(hoy, -1);
    t += '<label class="vd-lbl vd-sp" for="pas' + j + '">' + esc(ac) + '</label><input type="date" id="pas' + j + '" value="' + def + '" max="' + hoy + '">';
  });
  t += '<div class="msg-bt"><button type="button" class="btn ghost" data-x="n">Cancelar</button><button type="button" class="btn pri" data-x="y">Cargar igual</button></div>';
  const h = sheet(t);
  h.el.querySelector('[data-x="n"]').onclick = h.close;
  h.el.querySelector('[data-x="y"]').onclick = () => {
    const o = {}; let bad = false;
    a.forEach((ac, j) => {
      const el = h.el.querySelector("#pas" + j); if (!el) return;
      if (!el.value || el.value > hoy) { el.classList.add("bad"); bad = true; } else o[ac] = el.value;
    });
    if (bad) return;
    F.pas[i] = o;
    if (F.editId) Object.keys(o).forEach(ac => { F.fechas[i + "|" + ac] = o[ac]; });
    F.sel[i] = true;
    h.close(); paintStep(false); toast(x.n + ": se carga como excursión que ya salió");
  };
}

/* ---------- autorización (port de pedirAut): Promise<{codigo,motivo,nombre}|null> ---------- */
export function pedirAut(titulo, desc) {
  return new Promise(resolve => {
    let hecho = false;
    const fin = v => { if (!hecho) { hecho = true; resolve(v); } };
    const h = sheet("<h2>" + esc(titulo) + '</h2><p class="muted">' + esc(desc) + '</p><input id="acod" type="password" inputmode="numeric" autocomplete="off" placeholder="Código de Bianca, Belén o Carlos">' +
      '<textarea id="amot" placeholder="Justificación: por qué y para qué (obligatoria)"></textarea><div class="msg-bt"><button type="button" class="btn ghost" id="ovn">Cancelar</button><button type="button" class="btn pri" id="ovy">Autorizar</button></div>', { onClose: () => fin(null) });
    const $$ = s => h.el.querySelector(s);
    $$("#acod").focus();
    $$("#ovn").onclick = h.close;
    $$("#ovy").onclick = function () {
      const c = $$("#acod").value.replace(/[^0-9a-z]/gi, ""), m = $$("#amot").value.trim(), bt = this;
      if (!c) { $$("#acod").classList.add("bad"); return; }
      if (m.length < 3) { $$("#amot").classList.add("bad"); toast("Escribí la justificación"); return; }
      if (DEMO) { fin({ codigo: c, motivo: m, nombre: "Gerencia (prueba)" }); h.close(); return; }
      bt.disabled = true;
      post({ accion: "autorizar", codigo: state.ses.codigo, auth: { codigo: c } }).then(r => {
        bt.disabled = false;
        if (!r.ok) { if (r.error === "vencido" && state.expulsar) { h.close(); state.expulsar(r.error); return; } $$("#acod").classList.add("bad"); toast("Ese código no puede autorizar"); return; }
        fin({ codigo: c, motivo: m, nombre: r.nombre }); h.close();
      }).catch(() => { bt.disabled = false; toast("Necesitás internet para autorizar"); });
    };
  });
}

/* ---------- editar / agregar a (ports) ---------- */
function setHotel(h) {
  h = String(h || "").trim();
  const m = hotels().find(x => nrm(x) === nrm(h));
  if (m) { F.hotelSel = m; F.otro = false; F.hotelOtro = ""; }
  else if (h) { F.otro = true; F.hotelSel = ""; F.hotelOtro = h; }
  else { F.otro = false; F.hotelSel = ""; F.hotelOtro = ""; }
}
export async function editar(id) {
  const v = state.ventas.find(x => x.id === id);
  if (!v || v.cicloId) return;
  const a = await pedirAut("Editar la venta de " + v.nombre, "Para cambiar una venta hace falta el código de Bianca, Belén o Carlos. Queda registrado quién autorizó y por qué.");
  if (a) cargarEdicion(v, a);
}
function cargarEdicion(v, a) {
  F = nuevo();
  let falt = 0;
  v.items.forEach(it => {
    const i = P().findIndex(x => x.n === it.n);
    if (i >= 0 && !F.sel[i]) { F.sel[i] = true; if (it.done) F.lock[i] = it.p; (it.sal || []).forEach(s => { F.fechas[i + "|" + s.a] = s.f; }); }
    else { F.keep.push({ n: it.n, p: it.p, sal: it.sal, done: it.done, g: it.g, mo: it.mo, tarde: it.tarde }); falt++; }
  });
  F.editId = v.id; F.editAuth = a; F.A = aDe(v); F.N = nDe(v); F.S = sDe(v); F.met = v.metodo || "Pix"; F.pst = estadoPago(v);
  F.nombre = v.nombre; setHotel(v.hotel); F.hab = v.hab || ""; F.tel = v.tel ? fmtTel(v.tel) : "";
  F.habP = !F.hab; F.telP = !F.tel;
  F.parc = F.pst === "par" ? String(pagadoDe(v)) : "";
  F.atr = !!v.at; F.atrF = v.at ? v.at.f : ""; F.atrQ = (v.at && v.at.por) || ""; F.atrO = (v.at && v.at.quien) || "";
  go("venta");
  if (falt) toast("Hay excursiones que ya no están en la lista: se mantienen igual");
}
export function agregarA(id) {
  const v = state.ventas.find(x => x.id === id);
  if (!v) return;
  F = nuevo();
  F.nombre = v.nombre; setHotel(v.hotel); F.hab = v.hab || ""; F.tel = v.tel ? fmtTel(v.tel) : "";
  F.habP = !F.hab; F.telP = !F.tel;
  F.A = aDe(v); F.N = nDe(v); F.S = sDe(v);
  F.extraDe = v.id; F.extraNom = primer(v.nombre) + (v.hab ? " · Hab " + v.hab : "");
  go("venta");
  toast("Datos de " + primer(v.nombre) + " cargados: elegí la actividad");
}

/* ---------- eventos ---------- */
function onClick(e) {
  const b = e.target.closest("[data-vd]");
  if (!b || !F || !R || !R.content.isConnected) return;
  const k = b.dataset.vd;
  if (k === "next") return siguiente();
  if (k === "back") return setStep(Math.max(1, F.step - 1));
  if (k === "goto") return setStep(+b.dataset.s);
  if (k === "salirEd") { F = nuevo(); paintStep(true); return; }
  if (k === "hot") {
    delete F.bad.hotel; delete F.bad.hotelOtro;
    if (b.dataset.h === "__otro") { F.otro = !F.otro; F.hotelSel = ""; } else { F.otro = false; F.hotelSel = b.dataset.h; }
    const hs = $("vd-hots"), ho = $("vd-hotelOtro");
    hs.classList.remove("bad"); hs.innerHTML = hotChips(); ho.hidden = !F.otro;
    if (F.otro) ho.focus();
    return;
  }
  if (k === "pend") {
    const f = b.dataset.k === "hab" ? "habP" : "telP";
    F[f] = !F[f]; delete F.bad[b.dataset.k];
    const inp = $("vd-" + b.dataset.k);
    b.classList.toggle("on", F[f]); b.setAttribute("aria-pressed", F[f]);
    inp.classList.toggle("vd-pnd", F[f]); inp.classList.remove("bad");
    if (b.dataset.k === "tel") { const h = telHint(), el = $("vd-telh"); el.textContent = h.t; el.className = "hint " + h.c; }
    return;
  }
  if (k === "pax") {
    if (hasLock()) { toast("Hay excursiones ya realizadas: la cantidad no se cambia"); return; }
    const x = b.dataset.x, tot = F.A + F.N + F.S;
    if (x === "A+") F.A = Math.min(F.A + 1, 40); if (x === "N+") F.N = Math.min(F.N + 1, 40); if (x === "S+") F.S = Math.min(F.S + 1, 40);
    if (tot > 1) { if (x === "A-" && F.A > 0) F.A--; if (x === "N-" && F.N > 0) F.N--; if (x === "S-" && F.S > 0) F.S--; }
    ["A", "N", "S"].forEach(z => { R.content.querySelector('[data-n="' + z + '"]').textContent = F[z]; });
    return paintTot();
  }
  if (k === "item") {
    const i = +b.dataset.i, x = P()[i];
    if (F.lock[i] !== undefined) { toast("Ya se realizó: no se puede quitar"); return; }
    if (!F.sel[i] && x.q) { toast("Todavía no tiene precio: lo carga la gerencia"); return; }
    if (!F.sel[i] && !dispItem(state.CRO, x)) return pedirPasada(i);
    F.sel[i] = !F.sel[i]; if (!F.sel[i]) delete F.pas[i];
    const sc = scrollY; paintStep(false); scrollTo(0, sc);
    return;
  }
  if (k === "met") { F.met = b.dataset.v; return paintStep(false); }
  if (k === "pst") { F.pst = b.dataset.v; paintStep(false); if (F.pst === "par") $("vd-parc").focus(); return; }
  if (k === "atrq") { F.atrQ = b.dataset.v; delete F.bad.atrQ; paintStep(false); if (F.atrQ === "Otro") $("vd-atrO").focus(); return; }
  if (k === "copiar") {
    const llave = "10201665000117";
    try { navigator.clipboard.writeText(llave).then(() => toast("Llave Pix copiada"), () => prompt("Llave Pix:", llave)); } catch (err) { prompt("Llave Pix:", llave); }
  }
}
function onChange(e) {
  const t = e.target;
  if (!F || !R || !R.content.contains(t)) return;
  if (t.dataset.vd === "atr") {
    F.atr = t.checked; F.moreOpen = true;
    if (F.atr && !F.atrF) F.atrF = masDias(hoyISO(), -1);
    paintStep(false);
  } else if (t.dataset.vd === "pc") { F.pc = t.checked; if (state.ses) sv(K() + "pc", F.pc); }
  else if (t.dataset.vd === "fecha") { F.fechas[t.dataset.k] = t.value; paintStep(false); }
}
function onInput(e) {
  const t = e.target, f = t.dataset && t.dataset.f;
  if (!f || !F || !R || !R.content.contains(t)) return;
  F[f] = t.value; t.classList.remove("bad"); delete F.bad[f];
  if (f === "tel") { const h = telHint(), el = $("vd-telh"); if (el) { el.textContent = h.t; el.className = "hint " + h.c; } }
  if (f === "parc") { const m = $("vd-pixm"); if (m) m.textContent = fmt(cobra()); }
}

/* ---------- vista ---------- */
function render(el, params) {
  if (!state.ses) return;
  if (!F) F = nuevo();
  else if (!ocupado()) F.P = state.P || DEF; // como v8.3: los precios nuevos entran solo si no hay venta a medias
  if (params && params.editId && F.editId !== params.editId) { editar(params.editId); }
  else if (params && params.addTo && F.extraDe !== params.addTo) { agregarA(params.addTo); return; }
  const mk = c => { const d = document.createElement("div"); d.className = c; el.appendChild(d); return d; };
  R = { bar: mk("vd-bar"), ban: mk("vd-ban"), content: mk("vd-content"), tot: mk("vd-tot glass") };
  if (!el._vd) { el._vd = 1; el.addEventListener("click", onClick); el.addEventListener("change", onChange); el.addEventListener("input", onInput); }
  R.bar.innerHTML = barHtml(); R.ban.innerHTML = banner();
  R.content.innerHTML = F.step === 1 ? step1() : F.step === 2 ? step2() : step3();
  stagger(R.content);
  paintTot();
}

/* sync/refresh: no se repinta el formulario (foco, texto y "Más opciones" quedan); solo se ponen al día
   los datos externos: hoteles en el paso 1 y precios/fechas en el paso 2 si todavía no hay nada elegido. */
function refrescar() {
  if (!F || !R || !R.content.isConnected) return;
  if (!ocupado()) F.P = state.P || DEF;
  if (F.step === 1) { const hs = $("vd-hots"); if (hs) hs.innerHTML = hotChips(); }
  else if (F.step === 2 && !ocupado()) paintStep(false);
}
export const view = { render, refresh: refrescar, roles: ["coord", "demo"] };
/* para pruebas */
export const _estado = () => F;
