import { $, esc, toast, sheet } from "./ui/dom.js";
import { ld, sv, userKey } from "./core/store.js";
import { createQueue, DEMO } from "./core/api.js";

export const state = { ses: null, COM: null, P: null, CRO: [], HOT: [], ventas: [], ciclos: [], queue: null };

const views = {};
export function registerView(name, def) { views[name] = def; }

const NAV = {
  coord: [["venta", "🧾", "Vender"], ["salidas", "🚌", "Salidas"]],
  demo: [["venta", "🧾", "Vender"], ["salidas", "🚌", "Salidas"]],
  gerencia: [["tablero", "📊", "Tablero"], ["historial", "🗂️", "Historial"], ["gestion", "⚙️", "Gestión"]],
};
let cur = null, curParams;
let lastErr = false;

export function dot() {
  const d = $("dot"), t = $("dt");
  if (!d || !state.ses) return;
  const n = state.queue ? state.queue.items().length : 0;
  let cls = "dot", txt;
  if (DEMO) { cls = "dot pen"; txt = "Modo prueba"; }
  else if (n) { cls = "dot " + (lastErr || !navigator.onLine ? "err" : "pen"); txt = n + " por subir"; }
  else if (!navigator.onLine) { cls = "dot err"; txt = "Sin internet"; }
  else txt = "Guardado en la nube";
  d.className = cls; t.textContent = txt;
}

export function salir() {
  if (state.queue && state.queue.items().length) { toast("Hay cambios sin subir. Esperá a tener internet"); return; }
  sv("sw7_sesion", null);
  location.reload();
}
state.salir = salir;

function expulsar(err) {
  sv("sw7_sesion", null);
  state.ses = null; state.queue = null;
  build();
  toast(err === "vencido" ? "Tu código ya venció. Pedile a la gerencia que lo reactive" : "Tu código ya no está activo");
}

function paint(el, name, params) {
  const v = views[name];
  el.innerHTML = "";
  if (v) v.render(el, params);
  else el.innerHTML = '<div class="card empty">Esta sección todavía no está disponible.</div>';
}

export function go(name, params) {
  const rol = state.ses && state.ses.rol;
  const v = views[name];
  if (v && v.roles && rol && v.roles.indexOf(rol) < 0) return;
  cur = name; curParams = params;
  const el = $("view");
  if (!el) return;
  document.querySelectorAll("[data-go]").forEach(b => b.classList.toggle("on", b.dataset.go === name));
  const draw = () => paint(el, name, params);
  if (document.startViewTransition && !matchMedia("(prefers-reduced-motion: reduce)").matches) document.startViewTransition(draw);
  else { draw(); if (!matchMedia("(prefers-reduced-motion: reduce)").matches) { el.classList.remove("enter"); void el.offsetWidth; el.classList.add("enter"); } }
  scrollTo(0, 0);
}

export function refresh() {
  dot();
  if (cur && $("view")) paint($("view"), cur, curParams);
}

function build() {
  const ses = state.ses;
  const root = $("app");
  const hdrBtn = !ses ? "" : ses.rol === "gerencia"
    ? '<button class="btn ghost sm" id="salir" type="button">Salir</button>'
    : '<button class="btn ghost sm" id="mc" type="button" data-go="micontrol">Mi control</button>';
  root.innerHTML =
    '<header class="top glass"><img class="lgo" src="img/logo.png" alt="SulWay" width="36" height="36">' +
    '<div class="who"><b id="quien">' + esc(ses ? ses.nombre : "SulWay") + '</b><span class="conn"' + (ses ? "" : " hidden") + '><i class="dot" id="dot"></i><span id="dt"></span></span></div>' + hdrBtn + "</header>" +
    '<main id="view"></main>' +
    (ses ? '<nav class="nav glass" aria-label="Secciones">' + (NAV[ses.rol] || NAV.coord).map(n => '<button type="button" data-go="' + n[0] + '"><span class="ic" aria-hidden="true">' + n[1] + "</span>" + n[2] + "</button>").join("") + "</nav>" : "");
  root.onclick = e => {
    const g = e.target.closest("[data-go]");
    if (g) { go(g.dataset.go); return; }
    if (e.target.closest("#salir")) salir();
  };
  if (!ses) {
    $("view").innerHTML = '<section class="glass"><h1>SulWay</h1><p class="muted">Acá va a ir el ingreso con tu código.</p><button class="btn pri" type="button" id="demo">Probar</button></section>';
    $("demo").onclick = () => sheet("<h2>Modo demostración</h2><p>Esta pantalla es provisoria.</p>");
    return;
  }
  dot();
  go((NAV[ses.rol] || NAV.coord)[0][0]);
}

export function start(ses) {
  state.ses = ses;
  if (ses) {
    const K = userKey(ses.nombre);
    state.COM = ses.com || { tipo: "pct", valor: 10 };
    state.P = ld("sw7_precios", null);
    state.HOT = ld("sw7_hot", []);
    state.CRO = ld("sw7_crof", []);
    state.ventas = ld(K + "ventas", []);
    state.ciclos = ld(K + "ciclos", []);
    state.queue = createQueue({ K, getSession: () => state.ses, onExpel: expulsar, onChange: () => { lastErr = false; dot(); } });
  }
  build();
  if (ses && state.queue) state.queue.flush();
}

addEventListener("online", () => { dot(); if (state.queue) state.queue.flush(); });
addEventListener("offline", dot);
setInterval(() => { if (state.queue) state.queue.flush(); }, 15000);

async function boot() {
  try { await Promise.race([Promise.all([document.fonts.load("400 16px Inter"), document.fonts.load("600 16px Inter")]), new Promise(r => setTimeout(r, 1500))]); } catch (e) { /* sigue con la fuente de respaldo */ }
  const s = ld("sw7_sesion", null);
  start(s && s.codigo ? s : null);
}
boot();
