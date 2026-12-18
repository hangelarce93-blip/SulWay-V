import { $, esc, toast, sheet, stagger, svg, reducedMotion } from "./ui/dom.js";
import { ld, sv, userKey, fusionar } from "./core/store.js";
import { createQueue, post, DEMO } from "./core/api.js";
import { normP, normCro, mkCom, comTxt, HOT_DEF } from "./core/negocio.js";
import { nrm } from "./core/fmt.js";
import { podarPres } from "./core/salidas.js";
import * as login from "./ui/login.js";
import * as tutorial from "./ui/tutorial.js";
import * as intro from "./ui/intro.js";
import * as vender from "./ui/vender.js";
import * as salidas from "./ui/salidas.js";
import * as micontrol from "./ui/micontrol.js";

export const state = { ses: null, COM: null, P: null, CRO: [], HOT: [], ventas: [], ciclos: [], queue: null };

/* Una vista es { render, roles, refresh?, cola?, leave?, load?, ocupado? }. Sin refresh/cola no hacen nada.
   ocupado() dice si hay algo a medio hacer en esa pantalla (aunque no esté a la vista): una versión nueva no recarga encima.
   Con load (devuelve una promesa) la vista todavía no está: go() la espera, avisa "Cargando…" y, si falla, ofrece Reintentar. */
const views = {};
export function registerView(name, def) { views[name] = Object.assign({ refresh() {}, cola() {} }, def); }

const NAV = {
  coord: [["venta", "receipt", "Vender"], ["salidas", "bus", "Salidas"]],
  demo: [["venta", "receipt", "Vender"], ["salidas", "bus", "Salidas"]],
  gerencia: [["tablero", "chart", "Tablero"], ["historial", "list", "Historial"], ["gestion", "gear", "Gestión"]],
};
const ICON = {
  receipt: svg('<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>'),
  bus: svg('<rect x="4" y="3" width="16" height="14" rx="3"/><path d="M4 11h16M7 21v-4M17 21v-4"/><circle cx="8" cy="14" r=".6"/><circle cx="16" cy="14" r=".6"/>'),
  chart: svg('<path d="M4 20V4M4 20h16M8 16v-5M13 16V8M18 16v-3"/>'),
  list: svg('<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>'),
  gear: svg('<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/>'),
};
let cur = null, curParams;
/* por qué no subió el último envío: "red" (sin internet) o "servidor" (respondió con un error); false si no falló */
let lastErr = false;

export function dot() {
  const d = $("dot"), t = $("dt");
  if (!d || !state.ses) return;
  const its = state.queue ? state.queue.items() : [], fail = its.filter(x => x.err).length, n = its.length - fail;
  let cls = "dot", txt;
  if (DEMO) { cls = "dot pen"; txt = "Modo prueba"; }
  else if (fail) { cls = "dot err"; txt = fail + " sin subir · revisá"; }
  else if (n) {
    const sinRed = !navigator.onLine || lastErr === "red";
    cls = "dot " + (sinRed || lastErr ? "err" : "pen");
    txt = n + " por subir" + (sinRed ? " · sin internet" : lastErr ? " · error del servidor" : "");
  }
  else if (!navigator.onLine) { cls = "dot err"; txt = "Sin internet"; }
  else txt = state.ses.rol === "gerencia" ? "Conectado" : "Guardado en la nube"; // gerencia no guarda nada en el celular (como v8.3)
  d.className = cls; t.textContent = txt;
  const b = t.closest("button");
  if (b) b.setAttribute("aria-label", txt + ". Abrir Mi control");
}

/* Salir: lo que todavía se está subiendo frena; lo que no se pudo subir queda guardado en el celular (bajo la clave
   del coordinador) y se sube al volver a entrar, así que se puede salir confirmando. Salir borra solo sw7_sesion. */
export function salir() {
  const its = state.queue ? state.queue.items() : [], fall = its.filter(x => x.err).length, pend = its.length - fall;
  const cambios = n => n === 1 ? "1 cambio" : n + " cambios";
  if (pend) {
    toast(!navigator.onLine || lastErr === "red" ? "Hay " + cambios(pend) + " sin subir. Esperá a tener internet para salir"
      : "Todavía hay " + cambios(pend) + " por subir. Esperá un momento y probá de nuevo");
    return;
  }
  if (!fall) { cerrarSesion(); return; }
  const s = sheet("<h2>¿Salir igual?</h2><p class=\"muted\">" + (fall === 1
    ? "Hay 1 venta que no se pudo subir. Queda guardada en este celular y se sube cuando vuelvas a entrar. Si sigue sin subir, la vas a ver en Mi control."
    : "Hay " + fall + " ventas que no se pudieron subir. Quedan guardadas en este celular y se suben cuando vuelvas a entrar. Si alguna sigue sin subir, la vas a ver en Mi control.") +
    '</p><div class="msg-bt"><button type="button" class="btn ghost" data-x>Volver</button><button type="button" class="btn pri" data-ok>Salir</button></div>');
  s.q("[data-ok]").onclick = () => { s.close(); cerrarSesion(); };
}
function cerrarSesion() {
  sv("sw7_sesion", null);
  location.reload();
}
registerView("venta", vender.view);
registerView("salidas", salidas.view);
registerView("micontrol", micontrol.view);

/* Las pantallas de gerencia (Tablero, Historial, Gestión) y su CSS se bajan solo para la gerencia: el coordinador
   no las pide nunca. Siguen en el precache del service worker, así que también abren sin internet. */
const GER_CSS = ["css/gerencia.css", "css/gestion.css"];
let gerencia = null, fallas = 0;
const css = href => new Promise((ok, no) => {
  if (document.querySelector('link[href="' + href + '"]')) { ok(); return; }
  const l = document.createElement("link");
  l.rel = "stylesheet"; l.href = href; l.onload = () => ok();
  l.onerror = () => { l.remove(); no(new Error("no llegó " + href)); }; // Reintentar lo vuelve a pedir
  document.head.appendChild(l);
});
function cargarGerencia() {
  if (!gerencia) {
    gerencia = Promise.all([import("./ui/tablero.js"), import("./ui/historial.js"), import("./ui/gestion/index.js")].concat(GER_CSS.map(css)))
      .then(([t, h, g]) => { registerView("tablero", t.view); registerView("historial", h.view); registerView("gestion", g.view); })
      .catch(e => { gerencia = null; throw e; });
  }
  return gerencia;
}
["tablero", "historial", "gestion"].forEach(n => registerView(n, { roles: ["gerencia"], load: cargarGerencia }));

/* tutorial y hojas abiertas (Pago, Cerrar ciclo, autorización…): con otra sesión o sin sesión quedarían colgadas */
const cerrarCapas = () => document.querySelectorAll(".tuto, .sov").forEach(t => t.remove());
/* deja la app en la pantalla de ingreso (la sesión ya no está guardada) */
function sinSesion(msg) {
  state.ses = null; state.queue = null;
  cerrarCapas();
  build();
  if (msg) toast(msg);
}
function expulsar(err) {
  sv("sw7_sesion", null);
  sinSesion(err === "vencido" ? "Tu código ya venció. Pedile a la gerencia que lo reactive" : "Tu código ya no está activo");
}
state.expulsar = expulsar;

/* Ventas o ciclos cambiados (nombre: "ventas" | "ciclos"): relee lo guardado y reemplaza o suma solo estos, por id.
   Otra copia de la app (la v8.3, otra pestaña, la app instalada) puede haber guardado algo que esta no tiene en memoria. */
export function guardarLista(nombre, cambios) {
  if (!state.ses) return;
  const k = userKey(state.ses.nombre) + nombre;
  state[nombre] = fusionar(ld(k, []), cambios);
  sv(k, state[nombre]);
}

/* Lo guardado en el celular manda: vuelve a leer ventas y ciclos. Lo que está en la cola y falta en la lista
   (otra copia escribió su lista vieja) se repone desde la cola: una venta pendiente nunca desaparece de la pantalla.
   true si cambió lo que hay en memoria. */
function leerDatos() {
  const ses = state.ses;
  if (!ses) return false;
  const K = userKey(ses.nombre), q = state.queue ? state.queue.items() : [];
  let cambio = false;
  [["ventas", "venta", (a, b) => b.ts - a.ts], ["ciclos", "ciclo", (a, b) => b.fin - a.fin]].forEach(([nombre, tipo, orden]) => {
    let L = ld(K + nombre, []);
    if (!Array.isArray(L)) L = [];
    const faltan = q.filter(it => it.tipo === tipo && it[tipo] && !L.some(x => x.id === it.id));
    if (faltan.length) { L = L.concat(faltan.map(it => JSON.parse(JSON.stringify(it[tipo])))).sort(orden); sv(K + nombre, L); }
    if (JSON.stringify(L) !== JSON.stringify(state[nombre])) { state[nombre] = L; cambio = true; }
  });
  return cambio;
}
/* la sesión guardada por otra copia: si salió (o lo expulsaron) se vuelve al ingreso; si entró otro, se cambia a esa
   sesión; si es la misma, se toman comisión, grupo y mensaje. true si cambió algo. */
function leerSesion() {
  const s = ld("sw7_sesion", null), guardada = s && s.codigo ? s : null, ses = state.ses;
  if (!guardada && !ses) return false;
  if (!guardada) { sinSesion("Se cerró la sesión"); return true; }
  if (!ses || guardada.codigo !== ses.codigo || guardada.nombre !== ses.nombre) {
    cerrarCapas();
    start(guardada);
    return true;
  }
  if (JSON.stringify(guardada) === JSON.stringify(ses)) return false;
  Object.keys(guardada).forEach(k => { ses[k] = guardada[k]; }); // mismo objeto: los envíos en curso lo siguen reconociendo
  const com = mkCom(ses.com);
  if (com) state.COM = com;
  return true;
}
/* al volver a la app o cuando otra copia escribe: todo desde lo guardado */
function recargar() {
  const ses = state.ses;
  if ((leerSesion() && state.ses !== ses) || !state.ses) return;
  if (state.queue) state.queue.revisar();
  leerDatos();
  refresh();
}

/* guarda solo si lo guardado es distinto (mismo texto JSON que escribe sv): true si cambió */
function guardar(k, v) {
  try { if (localStorage.getItem(k) === JSON.stringify(v)) return false; } catch (e) { /* sin storage: sv no hace nada */ }
  sv(k, v);
  return true;
}

/* comisión que manda el servidor (port de setCom de v8.3) */
function setCom(c) {
  const ses = state.ses, com = mkCom(c);
  if (!com || !ses) return false;
  const cambio = JSON.stringify(com) !== JSON.stringify(state.COM), habia = !!ses.com;
  state.COM = com; ses.com = com; guardar("sw7_sesion", ses);
  if (cambio && habia && ses.rol === "coord") toast(com.tipo === "tabla" ? "Se actualizaron tus comisiones por atractivo" : "Tu comisión ahora es " + comTxt(com));
  return cambio;
}
const CICLO_K = ["tipo", "valor", "n", "exc", "vendido", "cobrado", "pend", "com", "neta"];
const mezclarCiclo = (lc, rc) => CICLO_K.forEach(k => { if (rc[k] != null) lc[k] = rc[k]; });
/* respuesta del servidor a un envío de la cola (port del then de flush de v8.3) */
function onReply(it, r) {
  const ses = state.ses;
  if (!ses) return;
  const cambio = r.com ? setCom(r.com) : false;
  let tocoCiclo = false;
  if (it.tipo === "ciclo" && r.ciclo) {
    const lc = state.ciclos.find(c => c.id === r.ciclo.id);
    if (lc) { mezclarCiclo(lc, r.ciclo); guardarLista("ciclos", [lc]); tocoCiclo = true; }
  }
  if ((cambio || tocoCiclo)) refresh();
}

function paint(el, name, params) {
  const v = views[name];
  el.innerHTML = "";
  if (v) v.render(el, params);
  else el.innerHTML = '<div class="card empty">Esta sección todavía no está disponible.</div>';
  stagger(el);
}

/* vista que todavía se está bajando: la pestaña queda marcada y se ve "Cargando…"; el último destino pedido gana */
function esperar(el, name, params, v) {
  el.setAttribute("aria-busy", "true");
  if (!el.querySelector(".vload")) el.innerHTML = '<div class="glass vload" role="status"><i aria-hidden="true"></i>Cargando…</div>';
  const p = v.load();
  p.then(() => { if (cur === name && state.ses) { el.removeAttribute("aria-busy"); fallas = 0; go(name, params); } }, () => {
    if (!p.contada) { p.contada = true; fallas++; }
    if (cur !== name || !document.body.contains(el)) return;
    el.removeAttribute("aria-busy");
    /* Safari y Firefox pueden recordar un import() que falló: a la segunda falla se ofrece recargar la app */
    el.innerHTML = fallas < 2
      ? '<div class="card empty">No se pudo abrir esta pantalla. Revisá la conexión.<br><button type="button" class="btn sm" data-go="' + name + '">Reintentar</button></div>'
      : '<div class="card empty">Sigue sin abrir. Recargá la app.<br><button type="button" class="btn sm" data-recargar>Recargar</button></div>';
  });
}

export function go(name, params) {
  const rol = state.ses && state.ses.rol;
  const v = views[name];
  if (v && v.roles && rol && v.roles.indexOf(rol) < 0) return;
  /* la pantalla actual puede frenar la salida (cambios sin guardar) o limpiarse al irse, como las pestañas de v8.3 */
  const prev = views[cur];
  if (cur && cur !== name && prev && prev.leave && prev.leave(name) === false) return;
  cur = name; curParams = params;
  const el = $("view");
  if (!el) return;
  document.querySelectorAll("[data-go]").forEach(b => b.classList.toggle("on", b.dataset.go === name));
  if (v && v.load) { esperar(el, name, params, v); return; }
  el.dataset.view = name; el.dataset.params = JSON.stringify(params || {});
  const draw = () => paint(el, name, params);
  const quieto = reducedMotion();
  if (document.startViewTransition && !quieto) document.startViewTransition(draw);
  else { draw(); if (!quieto) { el.classList.remove("enter"); void el.offsetWidth; el.classList.add("enter"); } }
  scrollTo(0, 0);
}

/* un sync no repinta Vender si hay una venta en curso: la vista actualiza solo lo que depende de datos */
export function refresh() {
  dot();
  if (!cur || !$("view")) return;
  const v = views[cur];
  if (v) v.refresh(); else paint($("view"), cur, curParams);
}

function build() {
  const ses = state.ses;
  const root = $("app");
  /* el coordinador toca el estado ("1 sin subir · revisá") y va a Mi control, donde está el detalle y Reintentar */
  const conn = !ses ? '<span class="conn" hidden>' : ses.rol === "gerencia" ? '<span class="conn">' : '<button type="button" class="conn" data-go="micontrol">';
  const hdrBtn = !ses ? "" : ses.rol === "gerencia"
    ? '<button class="btn ghost sm" id="salir" type="button">Salir</button>'
    : '<button class="btn ghost sm" id="mc" type="button" data-go="micontrol">Mi control</button>';
  root.innerHTML =
    '<header class="top"><img class="lgo" src="img/logo.png" alt="SulWay" width="75" height="36">' +
    '<div class="who"><b id="quien">' + esc(ses ? ses.nombre : "SulWay") + '</b>' + conn + '<i class="dot" id="dot"></i><span id="dt"></span>' + (ses && ses.rol !== "gerencia" ? "</button>" : "</span>") + "</div>" + hdrBtn + "</header>" +
    '<main id="view"></main>' +
    (ses ? '<nav class="nav" aria-label="Secciones">' + (NAV[ses.rol] || NAV.coord).map(n => '<button type="button" data-go="' + n[0] + '">' + ICON[n[1]] + n[2] + "</button>").join("") + "</nav>" : "");
  root.onclick = e => {
    const g = e.target.closest("[data-go]");
    if (g) { go(g.dataset.go); return; }
    if (e.target.closest("[data-recargar]")) { location.reload(); return; }
    if (e.target.closest("#salir")) salir();
  };
  if (!ses) { login.render($("view"), s => start(s)); return; }
  dot();
  go((NAV[ses.rol] || NAV.coord)[0][0]);
}

/* port de sincronizar() de v8.3 */
function sincronizar() {
  const ses = state.ses;
  if (DEMO || !ses || ses.rol !== "coord") return;
  const K = userKey(ses.nombre);
  post({ accion: "sync", codigo: ses.codigo }).then(r => {
    if (state.ses !== ses) return;
    if (!r.ok) { if (r.error === "codigo" || r.error === "vencido") expulsar(r.error); return; }
    /* antes de mezclar, lo último guardado: otra copia pudo guardar ventas mientras viajaba el pedido */
    if (leerSesion() && state.ses !== ses) return;
    leerDatos();
    let cambio = false;
    const g = (k, v) => { if (guardar(k, v)) cambio = true; };
    if (r.com && setCom(r.com)) cambio = true;
    if (r.msg && ses.msg !== r.msg) { ses.msg = r.msg; g("sw7_sesion", ses); }
    if (r.precios && r.precios.length) { normP(r.precios); g("sw7_precios", r.precios); state.P = r.precios; }
    if (r.cronograma && (r.cronograma.length || r.grupo != null)) {
      state.CRO = normCro(r.cronograma, false); g("sw7_crof", state.CRO);
      if (r.grupo != null) {
        if (ses.grupo != null && ses.grupo !== r.grupo) toast("Tu cronograma ahora es el del grupo " + r.grupo);
        ses.grupo = r.grupo; g("sw7_sesion", ses);
      }
    }
    if (r.hoteles && r.hoteles.length) {
      const H = r.hoteles.slice();
      state.HOT.forEach(h => { if (!H.some(x => nrm(x) === nrm(h))) H.push(h); });
      state.HOT = H; g("sw7_hot", H);
    }
    if (r.ventas) {
      const pend = {}; state.queue.items().forEach(x => { pend[x.id] = 1; });
      r.ventas.forEach(rv => { const i = state.ventas.findIndex(v => v.id === rv.id); if (i < 0) state.ventas.push(rv); else if (!pend[rv.id]) state.ventas[i] = rv; });
      state.ventas.sort((a, b) => b.ts - a.ts); g(K + "ventas", state.ventas);
    }
    if (r.ciclos) {
      r.ciclos.forEach(rc => {
        const lc = state.ciclos.find(c => c.id === rc.id);
        if (!lc) state.ciclos.push(rc);
        else if (rc.tipo) mezclarCiclo(lc, rc);
      });
      state.ciclos.sort((a, b) => b.fin - a.fin); g(K + "ciclos", state.ciclos);
    }
    if (cambio) refresh(); else dot();
  }).catch(() => { /* sin red: sigue con lo guardado */ });
}

let started = false;
function once() {
  if (started) return;
  started = true;
  addEventListener("online", () => { dot(); if (state.queue) state.queue.flush(); sincronizar(); });
  addEventListener("offline", dot);
  setInterval(() => { if (state.queue) state.queue.flush(); }, 15000);
  setInterval(() => { if (!document.hidden) sincronizar(); }, 300000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { recargar(); sincronizar(); } });
  /* otra copia de la app (la v8.3, otra pestaña, la app instalada) cambió lo guardado */
  addEventListener("storage", e => {
    const ses = state.ses, K = ses && userKey(ses.nombre);
    if (e.key === null || e.key === "sw7_sesion") { recargar(); return; }
    if (!ses) return;
    if (e.key === K + "q") { if (state.queue) state.queue.revisar(); if (leerDatos()) refresh(); else { dot(); if (views[cur]) views[cur].cola(); } return; }
    if (e.key === K + "ventas" || e.key === K + "ciclos") { if (leerDatos()) refresh(); }
  });
}

export function start(ses) {
  once();
  state.ses = ses;
  if (ses && ses.rol === "gerencia") cargarGerencia().catch(() => { /* go() avisa en la pantalla */ });
  if (ses) {
    const K = userKey(ses.nombre);
    /* como arrancar de v8.3: comisión, precios y cronograma guardados pasan por mkCom / normP / normCro
       (sin la semana por defecto de v8.3 cuando no hay fechas: ver checklist, decisión D3) */
    state.COM = mkCom(ses.com) || { tipo: "pct", valor: 10 };
    state.P = normP(ld("sw7_precios", null));
    state.HOT = ld("sw7_hot", HOT_DEF.slice());
    state.CRO = normCro(ld("sw7_crof", null), false);
    sv(K + "pres", podarPres(ld(K + "pres", {})));
    state.ventas = ld(K + "ventas", []);
    state.ciclos = ld(K + "ciclos", []);
    state.queue = createQueue({ K, getSession: () => state.ses, onExpel: expulsar, onChange: () => { lastErr = false; dot(); if (views[cur]) views[cur].cola(); }, onReply,
      onServerError: () => { lastErr = "servidor"; dot(); }, onNetError: () => { lastErr = "red"; dot(); } });
    leerDatos(); // lo que está en la cola y otra copia sacó de la lista vuelve a verse
  }
  build();
  if (ses && state.queue) { state.queue.flush(); sincronizar(); }
  if (ses) tutorial.show(ses);
}

async function boot() {
  const s = ld("sw7_sesion", null);
  if (s && s.codigo && s.rol === "gerencia") cargarGerencia().catch(() => { /* go() avisa en la pantalla */ }); // mientras corre el logo
  const intro_ = intro.play();
  try { await Promise.race([Promise.all([document.fonts.load("400 16px Inter"), document.fonts.load("600 16px Inter")]), new Promise(r => setTimeout(r, 1500))]); } catch (e) { /* sigue con la fuente de respaldo */ }
  await intro_;
  start(s && s.codigo ? s : null);
  window.__swok = true; // ya arrancó: la barra de error de index.html deja de aparecer
}
boot();

/* algo a medio hacer: una venta a medio cargar (o precios sin guardar en Gestión), una hoja abierta o la cola enviando */
const ocupada = () => Object.keys(views).some(n => views[n].ocupado && views[n].ocupado()) ||
  !!document.querySelector(".sov") || !!(state.queue && state.queue.enviando());

if ("serviceWorker" in navigator) {
  /* Cuando una versión nueva toma el control, recarga una sola vez (no en la primera instalación). Si hay algo a medio
     hacer, espera: recarga cuando la app pasa a segundo plano o queda quieta un minuto, y ya sin nada en curso. */
  const yaControlada = !!navigator.serviceWorker.controller;
  let pendiente = false, recargada = false, toque = Date.now();
  const recargarVersion = () => {
    if (!pendiente || recargada || ocupada()) return;
    recargada = true;
    location.reload();
  };
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!yaControlada || pendiente) return;
    pendiente = true;
    if (!ocupada()) { recargarVersion(); return; }
    ["pointerdown", "keydown", "input"].forEach(t => addEventListener(t, () => { toque = Date.now(); }, { capture: true, passive: true }));
    document.addEventListener("visibilitychange", () => { if (document.hidden) recargarVersion(); });
    setInterval(() => { if (document.hidden || Date.now() - toque > 60000) recargarVersion(); }, 3000);
  });
  /* después de load: la instalación (unos 45 archivos) no compite con el primer pintado ni con la primera sincronización */
  const registrar = () => navigator.serviceWorker.register("sw.js").catch(() => { /* sin SW la app sigue funcionando con red */ });
  if (document.readyState === "complete") registrar(); else addEventListener("load", registrar);
}
