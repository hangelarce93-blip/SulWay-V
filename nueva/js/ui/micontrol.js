/* Mi control del coordinador (port de drawVentas / card / cerrarCiclo / drawPagos de v8.3).
   Lo vendido, lo sin cobrar, la comisión, el cierre de ciclo, los ciclos cerrados y atajos. */
import { state, salir, go } from "../app.js";
import { esc, toast, sheet, info, stagger } from "./dom.js";
import { sv, userKey } from "../core/store.js";
import { stats, estadoPago, pagadoDe, comis, comVenta, comCiclo, comTxt, comCorto, faltanDatos, paxDe, aDe, nDe, sDe } from "../core/negocio.js";
import { fmt, r2, dia, dm, hora, hoyISO, fcorta, paxTxt } from "../core/fmt.js";
import { fmtTel } from "../core/tel.js";
import { uid, enviarVenta, leerFaltantes, guardarFaltantes } from "./envio.js";
import * as vender from "./vender.js";
import { pedirAut } from "./auth.js";
import * as mensajes from "./mensajes.js";
import * as tutorial from "./tutorial.js";

const svg = d => '<svg viewBox="0 0 24 24" aria-hidden="true">' + d + "</svg>";
const IC = {
  back: svg('<path d="M15 5l-7 7 7 7"/>'),
  check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
  lock: svg('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/>'),
  wa: svg('<path d="M4 20l1.3-4.2A8 8 0 1112 20a8 8 0 01-3.8-1z"/><path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1-1.5-2-1-1 .8c-.8-.4-1.6-1.2-2-2l.8-1-1-2z"/>'),
  edit: svg('<path d="M4 20h4L19 9l-4-4L4 16z"/>'),
  x: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
  undo: svg('<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 010 12h-3"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  gift: svg('<rect x="4" y="9" width="16" height="11" rx="2"/><path d="M12 9v11M3 9h18M12 9c-3 0-5-1-5-3s3-2 5 3zm0 0c3 0 5-1 5-3s-3-2-5 3z"/>'),
  file: svg('<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4M10 12h5M10 16h5"/>'),
  clock: svg('<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>'),
  alert: svg('<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17.2v.01"/>'),
  cal: svg('<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>'),
  up: svg('<path d="M12 19V6M6 11l6-6 6 6"/>'),
  down: svg('<path d="M12 5v13M6 13l6 6 6-6"/>'),
  eq: svg('<path d="M5 9h14M5 15h14"/>'),
  play: svg('<circle cx="12" cy="12" r="9"/><path d="M10 8.5l5 3.5-5 3.5z"/>'),
  out: svg('<path d="M10 4H6a1 1 0 00-1 1v14a1 1 0 001 1h4M15 8l4 4-4 4M19 12H9"/>'),
  refresh: svg('<path d="M20 11a8 8 0 10-2.3 5.7M20 4v7h-7"/>'),
};

const K = () => userKey(state.ses.nombre);
let vista = "ciclo", page = null;
const find = id => state.ventas.find(x => x.id === id);
const pl = (n, s, p) => n + " " + (n === 1 ? s : p);
const viva = () => page && document.body.contains(page);

/* port de enviarCiclo / guardarLocal */
const enviarCiclo = c => { if (state.queue) state.queue.push({ tipo: "ciclo", id: c.id, ciclo: JSON.parse(JSON.stringify(c)) }); };
function guardarLocal(v, msg) {
  sv(K() + "ventas", state.ventas);
  enviarVenta(v);
  repintar();
  if (msg) toast(msg);
}

/* ---------- datos ---------- */
const abiertas = () => state.ventas.filter(v => !v.cicloId);
function visibles() {
  const hoy = hoyISO();
  return state.ventas.filter(v => vista === "todas" || (vista === "hoy" ? dia(v.ts) === hoy : !v.cicloId));
}

/* ---------- KPIs ---------- */
function pintarKpis() {
  const L = visibles().filter(v => !v.anulada), s = stats(L, state.ciclos, state.COM);
  const k = x => { const n = fmt(x).length; return "<b" + (n > 12 ? ' class="xl"' : n > 10 ? ' class="long"' : "") + ">" + fmt(x) + "</b>"; };
  page.querySelector("#mc-kpi").innerHTML =
    '<div class="tile mc-k"><small>Vendido (' + s.n + ')</small>' + k(s.vend) + "</div>" +
    '<div class="tile mc-k"><small>Cobrado</small>' + k(s.cobr) + "</div>" +
    '<div class="tile mc-k' + (s.pend > 0 ? " warn" : "") + '"><small>Sin cobrar' + info("rendir") + "</small>" + k(s.pend) + "</div>" +
    '<div class="tile mc-k' + (s.neta < 0 ? " neg" : "") + '"><small>Comisión neta · ' + esc(comCorto(state.COM)) + info("comision") + "</small>" + k(s.neta) + "</div>";
}

/* ---------- cola ---------- */
const MOTIVO = { autorizacion: "falta la autorización", justificacion: "falta el motivo", motivo: "falta el motivo", permiso: "sin permiso para este cambio", datos: "datos incompletos" };
function pintarCola() {
  const q = state.queue, el = page.querySelector("#mc-q");
  if (!q) { el.innerHTML = ""; return; }
  const todos = q.items(), fall = q.failed(), pend = todos.length - fall.length;
  let h = "";
  if (pend > 0) h += '<div class="note am mc-note"><span class="ic">' + IC.refresh + '</span><span class="grow">' + pend + " por subir</span></div>";
  fall.forEach(it => {
    const nom = it.tipo === "ciclo" ? "cierre de ciclo" : (it.venta && it.venta.nombre) || "venta";
    h += '<div class="note am mc-note mc-fail"><span class="ic">' + IC.alert + '</span><span class="grow">No se pudo subir: ' + esc(nom) + "<small>" + (MOTIVO[it.err] || "error del servidor") + '</small></span><button type="button" class="btn sm" data-retry="' + esc(it.id) + '">Reintentar</button></div>';
  });
  if (fall.length) h += '<p class="hint mc-help">Si sigue fallando, <a href="https://wa.me/554799980338" target="_blank" rel="noopener">escribile a la oficina</a>.</p>';
  el.innerHTML = h;
}
/* cambio de la cola: solo se repinta el aviso y se compensa el scroll si estaba por encima de lo que se ve */
let quiet = false;
function colaCambio() {
  if (!viva() || quiet) return;
  const el = page.querySelector("#mc-q"), de = document.documentElement, h0 = de.scrollHeight, y0 = scrollY, t0 = el.getBoundingClientRect().top;
  pintarCola();
  const d = de.scrollHeight - h0;
  if (d && t0 < 60) scrollTo(0, y0 + d);
}

/* ---------- lista de ventas ---------- */
const fechasItem = it => { const s = it.sal || []; return s.map(z => (s.length > 1 ? z.a + " " : "") + fcorta(z.f)).join(" · "); };

function card(v) {
  const COM = state.COM, locked = !!v.cicloId, off = locked || v.anulada, ep = estadoPago(v), pag = pagadoDe(v), falta = r2(v.total - pag);
  const lbl = v.anulada ? "Anulada" : ep === "cob" ? "Pagó todo" : ep === "par" ? "Pagó una parte" : "No pagó todavía";
  const cls = v.anulada ? "bad" : ep === "cob" ? "ok" : ep === "par" ? "warn" : "bad";
  const fd = faltanDatos(v), faltan = !off && (fd.tel || fd.hab);
  let h = '<article class="card mc-sale' + (v.anulada ? " anul" : "") + '" data-id="' + esc(v.id) + '"><div class="mc-sh"><b class="mc-nm">' + esc(v.nombre) + "</b>" +
    (locked ? '<span class="pill mc-lock">' + IC.lock + "Cerrada</span>" : '<span class="pill ' + cls + '">' + lbl + "</span>") + "</div>";
  h += '<div class="mc-sub">' + esc(v.hotel || "Sin hotel") + (v.hab ? " · Hab " + esc(v.hab) : "") + " · " + esc(paxTxt(aDe(v), nDe(v), sDe(v))) + "</div>";
  h += '<div class="mc-sub">' + (v.tel ? '<a class="mc-tl" href="https://wa.me/' + esc(v.tel) + '" target="_blank" rel="noopener">' + esc(fmtTel(v.tel)) + "</a> · " : "") + hora(v.ts) + " · " + dm(v.ts) +
    (v.editada ? " · editada" + (v.autorizo ? " (autorizó " + esc(v.autorizo) + ")" : "") : "") + "</div>";
  if (faltan) h += '<button type="button" class="pill warn mc-miss" data-miss="' + esc(v.id) + '">' + IC.alert + "Faltan datos" + (fd.tel ? " · teléfono" : "") + (fd.hab ? " · habitación" : "") + "</button>";
  if (v.at) h += '<div class="mc-sub">' + IC.clock + "Venta atrasada · se vendió el " + fcorta(v.at.f) + (v.at.por && ep !== "pen" ? " · lo pagado lo " + (v.at.por === "Yo" ? "cobraste vos" : "cobró " + esc(v.at.por === "Otro" ? v.at.quien : "la oficina")) : "") + "</div>";
  h += '<div class="mc-pg"><span class="mc-met">' + esc(v.metodo || "") + (ep === "par" ? "<small>Pagó " + fmt(pag) + " · falta " + fmt(falta) + "</small>" : "") + "</span>" +
    (ep === "cob" ? '<button type="button" class="btn sm mc-ok" data-p="' + esc(v.id) + '"' + (off ? " disabled" : "") + ">" + IC.check + "Pagó todo</button>"
      : '<button type="button" class="btn sm" data-rest="' + esc(v.id) + '"' + (off ? " disabled" : "") + ">" + (ep === "par" ? "Pagó el restante" : "Marcar: pagó todo") + "</button>") + "</div>";
  v.items.forEach((it, k) => {
    const fs = fechasItem(it);
    h += '<div class="mc-it' + (it.done ? " dn" : "") + '"><button type="button" class="mc-chk' + (it.done ? " on" : "") + '" data-k="' + esc(v.id) + ":" + k + '" role="checkbox" aria-checked="' + !!it.done + '" aria-label="Ya se realizó ' + esc(it.n) + '"' + (off ? " disabled" : "") + ">" + (it.done ? IC.check : "") + "</button>" +
      '<span class="mc-in"><b>' + esc(it.n) + "</b>" + (fs ? "<small>" + IC.cal + esc(fs) + (it.tarde ? " · cargada después de salir" : "") + "</small>" : "") + '</span><span class="mc-ip">' + fmt(it.p) + "</span></div>";
    if (it.g) h += '<div class="mc-it mc-x"><button type="button" class="mc-chk' + (it.mo ? " on" : "") + '" data-mo="' + esc(v.id) + ":" + k + '" role="checkbox" aria-checked="' + !!it.mo + '" aria-label="Regalo entregado"' + (off ? " disabled" : "") + ">" + (it.mo ? IC.check : "") + "</button>" +
      '<span class="mc-in"><small class="mc-g">' + IC.gift + esc(it.g) + " ×" + paxDe(v) + " · " + (it.mo ? "entregado" : "falta entregar") + "</small></span></div>";
  });
  h += '<div class="mc-it mc-x"><button type="button" class="mc-chk' + (v.comp ? " on" : "") + '" data-comp="' + esc(v.id) + '" role="checkbox" aria-checked="' + !!v.comp + '" aria-label="Comprobante recibido"' + (off ? " disabled" : "") + ">" + (v.comp ? IC.check : "") + "</button>" +
    '<span class="mc-in"><small class="mc-g">' + IC.file + "Comprobante " + (v.comp ? "recibido" : "no recibido todavía") + "</small></span></div>";
  h += '<div class="mc-tot"><b>' + fmt(v.total) + '</b><span class="muted">' + (v.anulada ? "Anulada" : "Comisión " + esc(comCorto(comVenta(v, state.ciclos, COM))) + ": " + fmt(comis(v, state.ciclos, COM))) + "</span></div>";
  if (v.anulada && v.motivo) h += '<div class="mc-sub">Motivo: ' + esc(v.motivo) + "</div>";
  const acc = [];
  if (!v.anulada) acc.push('<button type="button" class="btn sm" data-add="' + esc(v.id) + '">' + IC.plus + "Agregar actividades</button>");
  if (!locked) {
    if (v.anulada) acc.push('<button type="button" class="btn ghost sm" data-r="' + esc(v.id) + '">' + IC.undo + "Reactivar</button>");
    else {
      if (v.tel) acc.push('<button type="button" class="btn ghost sm" data-pc="' + esc(v.id) + '">' + IC.wa + "Primer contacto</button>");
      acc.push('<button type="button" class="btn ghost sm" data-e="' + esc(v.id) + '">' + IC.edit + "Editar</button>");
      acc.push('<button type="button" class="btn ghost sm mc-dngb" data-c="' + esc(v.id) + '">' + IC.x + "Cancelar venta</button>");
    }
  }
  if (acc.length) h += '<div class="mc-acts">' + acc.join("") + "</div>";
  return h + "</article>";
}

function pintarLista() {
  const L = visibles();
  page.querySelectorAll("#mc-seg [data-v]").forEach(b => { const on = b.dataset.v === vista; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); });
  page.querySelector("#mc-lista").innerHTML = L.length ? L.map(card).join("") : '<div class="card empty">' + (vista === "hoy" ? "Hoy todavía no vendiste." : "Todavía no hay ventas.") + '<br>Cargá la primera en "Vender".</div>';
}

/* ---------- acciones de venta ---------- */
const editable = v => v && !v.cicloId && !v.anulada;
function pagoRestante(id) { const v = find(id); if (!editable(v)) return; v.cobrado = true; v.pagado = v.total; guardarLocal(v, "Pagó todo"); }
function toggleComp(id) { const v = find(id); if (!editable(v)) return; v.comp = !v.comp; guardarLocal(v, v.comp ? "Comprobante recibido" : "Comprobante: no recibido"); }
function toggleMo(id, k) { const v = find(id); if (!editable(v)) return; const it = v.items[k]; it.mo = !it.mo; guardarLocal(v, it.mo ? "Regalo entregado" : "Regalo: falta entregar"); }
function toggleDone(id, k) { const v = find(id); if (!editable(v)) return; const it = v.items[k]; it.done = !it.done; guardarLocal(v, it.done ? "Actividad realizada" : "Marca quitada"); }

function pagoOv(id) {
  const v = find(id); if (!editable(v)) return;
  const est = estadoPago(v);
  let sp = est;
  const s = sheet("<h2>Pago de " + esc(v.nombre) + '</h2><p class="muted">Total ' + fmt(v.total) + '</p>' +
    '<div class="seg" id="mc-opg" role="group" aria-label="Estado del pago">' +
    ["cob:Pagó todo", "par:Pagó una parte", "pen:No pagó todavía"].map(x => { const [k, t] = x.split(":"); return '<button type="button" class="chip' + (est === k ? " on" : "") + '" data-p="' + k + '">' + t + "</button>"; }).join("") + "</div>" +
    '<input id="mc-opm" type="number" inputmode="decimal" step="0.01" placeholder="¿Cuánto pagó? R$" value="' + (est === "par" ? pagadoDe(v) : "") + '"' + (est === "par" ? "" : " hidden") + ">" +
    '<div class="msg-bt"><button type="button" class="btn ghost" data-x>Volver</button><button type="button" class="btn pri" data-ok>Guardar</button></div>');
  const q = x => s.el.querySelector(x);
  q("#mc-opg").onclick = e => {
    const b = e.target.closest("[data-p]"); if (!b) return;
    sp = b.dataset.p;
    q("#mc-opg").querySelectorAll("[data-p]").forEach(z => z.classList.toggle("on", z === b));
    q("#mc-opm").hidden = sp !== "par";
  };
  q("[data-x]").onclick = s.close;
  q("[data-ok]").onclick = () => {
    const m = parseFloat(q("#mc-opm").value);
    if (sp === "par" && !(m > 0 && m < (find(id) || v).total)) { q("#mc-opm").classList.add("bad"); toast("Escribí cuánto pagó (menos que el total)"); return; }
    const w = find(id); if (!editable(w)) { s.close(); return; }
    w.cobrado = sp === "cob"; w.pagado = sp === "cob" ? w.total : sp === "par" ? r2(m) : 0;
    s.close(); guardarLocal(w, "Pago actualizado");
  };
}

function cancelar(id) {
  const v = find(id); if (!v || v.cicloId) return;
  const s = sheet("<h2>¿Cancelar la venta de " + esc(v.nombre) + '?</h2><p class="muted">Queda registrada como anulada y se descuenta del total y de la comisión. No hay reembolsos. Para corregirla en vez de cancelarla, usá Editar (pide código).</p>' +
    '<input id="mc-mot" placeholder="Motivo (obligatorio)" autocomplete="off"><div class="msg-bt"><button type="button" class="btn ghost" data-x>Volver</button><button type="button" class="btn mc-dngb" data-ok>Cancelar venta</button></div>');
  const q = x => s.el.querySelector(x);
  q("[data-x]").onclick = s.close;
  q("[data-ok]").onclick = () => {
    const m = q("#mc-mot").value.trim();
    if (m.length < 3) { q("#mc-mot").classList.add("bad"); toast("Escribí el motivo"); return; }
    const w = find(id); if (!w || w.cicloId) { s.close(); return; }
    w.anulada = true; w.motivo = m;
    s.close(); guardarLocal(w, "Venta cancelada");
  };
}

async function reactivar(id) {
  const v = find(id); if (!v || v.cicloId) return;
  const a = await pedirAut("Reactivar la venta de " + v.nombre, "Volver a activar una venta cancelada necesita autorización.");
  const w = find(id);
  if (!a || !w || w.cicloId) return;
  w.anulada = false; w.motivo = ""; w.autorizo = a.nombre;
  sv(K() + "ventas", state.ventas);
  enviarVenta(w, a);
  repintar();
  toast("Venta reactivada (autorizó " + a.nombre + ")");
}

/* teléfono y/o habitación que faltan: misma carga que en Salidas, para una sola venta */
function completar(id) {
  const v = find(id); if (!editable(v)) return;
  const fd = faltanDatos(v);
  if (!fd.tel && !fd.hab) return;
  let h = "<h2>Datos que faltan</h2><p class=\"muted\">" + esc(v.nombre) + "</p>";
  if (fd.tel) h += '<label class="mc-lb">Teléfono<input type="tel" inputmode="tel" autocomplete="off" data-f="tel" placeholder="Ej. 47 99980338"></label><p class="hint err" data-e="tel" hidden></p>';
  if (fd.hab) h += '<label class="mc-lb">Habitación<input type="text" autocomplete="off" data-f="hab" placeholder="Ej: 304"></label>';
  h += '<div class="msg-bt"><button type="button" class="btn ghost" data-x>Cancelar</button><button type="button" class="btn pri" data-ok>Guardar</button></div>';
  const s = sheet(h), q = x => s.el.querySelector(x);
  q("[data-x]").onclick = s.close;
  q("[data-ok]").onclick = () => {
    const d = leerFaltantes(s.el);
    if (!d) return;
    const w = find(id);
    s.close();
    if (w && editable(w) && guardarFaltantes(w, d)) { sv(K() + "ventas", state.ventas); repintar(); toast("Datos guardados"); }
  };
}

/* ---------- cerrar ciclo (port de cerrarCiclo) ---------- */
const calcCierre = () => { const A = abiertas(), act = A.filter(v => !v.anulada); return { A, act, s: stats(act, state.ciclos, state.COM) }; };
function cerrarCiclo() {
  const COM = state.COM, { act, s } = calcCierre();
  if (!act.length) { toast("No hay ventas para cerrar"); return; }
  const npend = act.filter(v => estadoPago(v) !== "cob").length, neta = s.neta;
  const sh = sheet("<h2>Cerrar ciclo</h2><p class=\"muted\">" + pl(s.n, "venta", "ventas") + " · " + pl(s.exc, "excursión", "excursiones") + "</p>" +
    '<div class="mc-sumr"><span>Vendido</span><b>' + fmt(s.vend) + "</b></div>" +
    '<div class="mc-sumr"><span>Comisión ' + esc(comTxt(COM)) + "</span><b>" + fmt(s.com) + "</b></div>" +
    '<div class="mc-sumr"><span>Sin cobrar' + (npend ? " (" + pl(npend, "venta", "ventas") + ")" : "") + "</span><b>− " + fmt(s.pend) + "</b></div>" +
    '<div class="mc-sumr mc-fin ' + (neta < 0 ? "neg" : "ok") + '"><span>' + (neta < 0 ? "Queda debiendo" : "Comisión neta a pagar") + "</span><b>" + fmt(Math.abs(neta)) + "</b></div>" +
    (npend ? '<p class="hint">Hay ventas con pago pendiente o parcial. Si ya las cobraste, volvé y marcalas antes de cerrar.</p>' : "") +
    '<p class="hint">Al confirmar, las ventas quedan cerradas y el saldo vuelve a cero.</p>' +
    '<div class="msg-bt"><button type="button" class="btn ghost" data-x>Volver</button><button type="button" class="btn pri" data-ok>Confirmar cierre</button></div>');
  sh.el.querySelector("[data-x]").onclick = sh.close;
  sh.el.querySelector("[data-ok]").onclick = () => {
    /* se recalcula con lo que hay ahora, por si algo cambió mientras estaba la hoja */
    const { A, act: ac, s: t } = calcCierre();
    sh.close();
    if (!ac.length) { toast("No hay ventas para cerrar"); return; }
    const c = { id: uid("c"), ini: Math.min.apply(null, A.map(v => v.ts)), fin: Date.now(), n: t.n, vendido: t.vend, cobrado: t.cobr, pend: t.pend, com: t.com, neta: t.neta, exc: t.exc, uni: t.uni, tipo: COM.tipo, valor: COM.valor };
    state.ciclos.unshift(c);
    sv(K() + "ciclos", state.ciclos);
    quiet = true;
    try { A.forEach(v => { v.cicloId = c.id; enviarVenta(v); }); enviarCiclo(c); } finally { quiet = false; }
    sv(K() + "ventas", state.ventas);
    repintar();
    const e = page.querySelector("#mc-ciclos"); if (e && e.scrollIntoView) e.scrollIntoView({ block: "start" });
    toast("Ciclo cerrado");
  };
}

function pintarCierre() {
  const act = abiertas().filter(v => !v.anulada), s = stats(act, state.ciclos, state.COM);
  page.querySelector("#mc-cierre").innerHTML =
    '<div class="glass mc-cc"><div class="mc-cch"><h2>Cerrar ciclo' + info("cerrar_ciclo") + "</h2></div>" +
    '<p class="muted">' + (act.length ? pl(s.n, "venta abierta", "ventas abiertas") + " · sin cobrar " + fmt(s.pend) + ". Cerrá el ciclo cuando rindas cuentas con la oficina." : "No hay ventas abiertas para cerrar.") + "</p>" +
    '<button type="button" class="btn pri mc-full" id="mc-cerrar"' + (act.length ? "" : " disabled") + ">Cerrar ciclo</button></div>";
}

/* ---------- ciclos cerrados (port de drawPagos + chart + trend) ---------- */
function trend(a, b, label) {
  const d = b === 0 ? (a > 0 ? 100 : 0) : (a - b) / b * 100, r = Math.round(Math.abs(d));
  if (Math.abs(d) < 2) return '<div class="mc-tr eq">' + IC.eq + label + ": igual que el ciclo anterior</div>";
  return d > 0 ? '<div class="mc-tr up">' + IC.up + label + ": " + r + "% más que el ciclo anterior</div>" : '<div class="mc-tr dn">' + IC.down + label + ": " + r + "% menos que el ciclo anterior</div>";
}
function chart() {
  const C = state.ciclos.slice(0, 8).reverse(), n = C.length, W = 320, H = 160, pl_ = 6, pr = 6, pt = 24, pb = 26, max = Math.max.apply(null, C.map(c => c.vendido)) || 1;
  const step = (W - pl_ - pr) / n, bw = Math.min(36, step - 10), pts = [];
  let bs = "";
  C.forEach((c, i) => {
    const x = pl_ + step * i + (step - bw) / 2, h = Math.max((H - pt - pb) * c.vendido / max, 2), y = H - pb - h, r = Math.min(4, h), cx = x + bw / 2;
    pts.push([cx, y]);
    bs += '<g class="mc-bar" data-i="' + (n - 1 - i) + '"><title>' + dm(c.fin) + " · " + fmt(c.vendido) + "</title>" +
      '<rect x="' + (pl_ + step * i) + '" y="0" width="' + step + '" height="' + H + '" fill="transparent"/>' +
      '<path d="M' + x + "," + (H - pb) + "V" + (y + r) + "Q" + x + "," + y + " " + (x + r) + "," + y + "H" + (x + bw - r) + "Q" + (x + bw) + "," + y + " " + (x + bw) + "," + (y + r) + "V" + (H - pb) + 'Z" class="bf"/>' +
      '<text x="' + cx + '" y="' + (H - 9) + '" text-anchor="middle" class="lb">' + dm(c.fin) + "</text>" +
      (i === n - 1 ? '<text x="' + cx + '" y="' + (y - 8) + '" text-anchor="middle" class="vl">' + fmt(c.vendido) + "</text>" : "") + "</g>";
  });
  const line = n > 1 ? '<polyline points="' + pts.map(p => p.join(",")).join(" ") + '" class="ln"/>' : "";
  const dots = pts.map(p => '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="4" class="dt"/>').join("");
  return '<svg class="mc-ch" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Ventas por ciclo cerrado"><line x1="' + pl_ + '" x2="' + (W - pr) + '" y1="' + (H - pb) + '" y2="' + (H - pb) + '" class="ax"/>' + bs + line + dots + "</svg>";
}
function pintarCiclos() {
  const C = state.ciclos, el = page.querySelector("#mc-ciclos");
  let h = "<h2>Ciclos cerrados</h2>";
  if (!C.length) { el.innerHTML = h + '<div class="card empty">Todavía no cerraste ningún ciclo.<br>Cuando cierres uno, queda registrado acá junto con la estadística.</div>'; return; }
  const rec = C.reduce((s, c) => s + Math.max(c.neta, 0), 0);
  h += '<div class="bento"><div class="tile mc-k"><small>Total recibido</small><b>' + fmt(rec) + '</b></div><div class="tile mc-k"><small>Ciclos cerrados</small><b>' + C.length + "</b></div></div>";
  h += '<div class="card mc-chc"><h3>Ventas por ciclo</h3>';
  if (C.length > 1) h += trend(C[0].vendido, C[1].vendido, "Ventas en R$") + trend(C[0].exc, C[1].exc, "Excursiones vendidas");
  else h += '<div class="mc-tr eq">Cuando cierres un segundo ciclo vas a ver si vendés más, menos o igual.</div>';
  h += chart() + '<div id="mc-ctip" class="hint">Tocá una barra para ver el detalle.</div></div>';
  h += "<h3>Inventario de pagos</h3>";
  C.forEach(c => {
    h += '<div class="card mc-cic"><div class="mc-cit"><span>' + dm(c.ini) + " – " + dm(c.fin) + "</span><b class=\"" + (c.neta < 0 ? "neg" : "") + '">' + (c.neta < 0 ? "Debía " + fmt(-c.neta) : fmt(c.neta)) + "</b></div>" +
      '<div class="muted mc-cid">Vendido ' + fmt(c.vendido) + " · Comisión " + esc(comCorto(comCiclo(c))) + " " + fmt(c.com) + " · Sin cobrar " + fmt(c.pend) + " · " + pl(c.n, "venta", "ventas") + " · " + pl(c.exc, "excursión", "excursiones") + "</div></div>";
  });
  el.innerHTML = h;
}

/* ---------- vista ---------- */
function pintar() {
  pintarKpis(); pintarCola(); pintarLista(); pintarCierre(); pintarCiclos();
}
function repintar() {
  if (!viva()) return;
  const y = scrollY;
  pintar();
  scrollTo(0, y);
}

function onClick(e) {
  const b = e.target.closest("button, .mc-bar");
  if (!b || b.disabled || b.dataset.info != null) return;
  if (b.classList.contains("mc-bar")) {
    const c = state.ciclos[+b.dataset.i], t = page.querySelector("#mc-ctip");
    if (c && t) t.textContent = dm(c.ini) + " – " + dm(c.fin) + " · Vendido " + fmt(c.vendido) + " · " + pl(c.exc, "excursión", "excursiones") + " · Comisión neta " + fmt(c.neta);
    return;
  }
  const d = b.dataset;
  if (d.v) { vista = d.v; repintar(); return; }
  if (b.id === "mc-back") { go("venta"); return; }
  if (d.retry) { if (state.queue) { state.queue.retry(d.retry); state.queue.flush(); } repintar(); return; }
  if (b.id === "mc-cerrar") { cerrarCiclo(); return; }
  if (b.id === "mc-tuto") { tutorial.show(state.ses, { force: true }); return; }
  if (b.id === "mc-salir") { salir(); return; }
  if (d.e) vender.editar(d.e);
  else if (d.add) vender.agregarA(d.add);
  else if (d.c) cancelar(d.c);
  else if (d.r) reactivar(d.r);
  else if (d.p) pagoOv(d.p);
  else if (d.rest) pagoRestante(d.rest);
  else if (d.comp) toggleComp(d.comp);
  else if (d.miss) completar(d.miss);
  else if (d.pc) { const v = find(d.pc); if (v) mensajes.abrirPrimer(v); }
  else if (d.mo) { const a = d.mo.split(":"); toggleMo(a[0], +a[1]); }
  else if (d.k) { const a = d.k.split(":"); toggleDone(a[0], +a[1]); }
}

function render(el) {
  if (!state.ses) return;
  vista = "ciclo";
  el.innerHTML =
    '<div class="mc-page">' +
    '<div class="mc-top"><button type="button" class="btn ghost sm" id="mc-back">' + IC.back + "Vender</button><h1>Mi control</h1></div>" +
    '<div class="bento mc-kpi" id="mc-kpi"></div>' +
    '<div class="mc-q" id="mc-q"></div>' +
    '<section class="mc-ventas"><h2>Mis ventas</h2><div class="seg" id="mc-seg" role="group" aria-label="Qué ventas ver">' +
    '<button type="button" class="chip" data-v="ciclo">Ciclo</button><button type="button" class="chip" data-v="hoy">Hoy</button><button type="button" class="chip" data-v="todas">Todas</button></div>' +
    '<div class="mc-lista" id="mc-lista"></div></section>' +
    '<section id="mc-cierre"></section>' +
    '<section id="mc-ciclos"></section>' +
    '<div class="mc-pie"><button type="button" class="btn" id="mc-tuto">' + IC.play + "Ver tutorial</button>" +
    '<a class="btn" href="https://wa.me/554799980338" target="_blank" rel="noopener">' + IC.wa + "WhatsApp de la oficina</a>" +
    '<button type="button" class="btn ghost" id="mc-salir">' + IC.out + "Salir</button></div></div>";
  page = el.firstChild;
  page.onclick = onClick;
  pintar();
  stagger(page);
}

/* un sync o un cambio de la cola repinta conservando el scroll */
export const view = { render, refresh: () => { if (viva()) repintar(); }, cola: colaCambio, roles: ["coord", "demo"] };
export { render };
