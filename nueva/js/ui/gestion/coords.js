/* Coordinadores: alta, comisión, apagar y reactivar (ports de altaCoordinador, comisionCoordinador, goff y reactivarCoordinador) */
import { esc, toast, info } from "../dom.js";
import { hoyISO, masDias } from "../../core/fmt.js";
import { comTxt } from "../../core/negocio.js";
import { S, I, gsheet, gAut, authDe, gPost, ddmm } from "./base.js";

const CTAB = '<p class="hint" id="gs-ctab" hidden>Cobra lo que diga la tabla de Precios → Comisión por atractivo: por atractivo y por edad, en R$ o en %.</p>';
const segTipo = t => '<div class="seg gs-seg" id="gs-tip">' +
  [["pct", "Porcentaje"], ["fija", "Fija por excursión"], ["tabla", "Por atractivo"]].map(([v, n]) => '<button type="button" class="chip' + ((t === v || (v === "pct" && t !== "fija" && t !== "tabla")) ? " on" : "") + '" data-t="' + v + '">' + n + "</button>").join("") + "</div>";
const BTN = (txt, ic, cls, attr) => '<button type="button" class="btn ' + cls + '" ' + attr + ">" + (ic || "") + txt + "</button>";

function usarSegTipo(el, o) {
  const seg = el.querySelector("#gs-tip"), val = el.querySelector("#gs-val"), tab = el.querySelector("#gs-ctab");
  const pint = () => { val.hidden = o.t === "tabla"; tab.hidden = o.t !== "tabla"; val.placeholder = o.t === "fija" ? "R$ por excursión (ej. 10)" : "Porcentaje (ej. 10)"; };
  seg.onclick = e => {
    const b = e.target.closest("[data-t]"); if (!b) return;
    o.t = b.dataset.t; seg.querySelectorAll("[data-t]").forEach(z => z.classList.toggle("on", z === b)); pint();
  };
  pint();
}

export function html() {
  const GD = S.GD, hoy = hoyISO();
  const L = GD.coords.filter(c => c.rol === "coord");
  let h = '<section class="gs-hero card"><div class="gs-hero-t"><span class="gs-ic">' + I.user + "</span><div><h2>Nuevo coordinador</h2><p>Cargá su nombre, su fecha de nacimiento (es su código), cuánto cobra y hasta cuándo trabaja. Entra con eso.</p></div></div>" +
    '<button type="button" class="btn pri gs-big" data-a="alta">' + I.plus + "Nuevo coordinador</button></section>";
  if (!L.length) return h + '<p class="gs-empty">Todavía no hay coordinadores.</p>';
  h += '<section class="gs-sec"><h2 class="gs-h">Coordinadores</h2>' +
    '<div class="gs-th gs-co-th" aria-hidden="true"><span>Nombre</span><span>Grupo</span><span>Código</span><span>Comisión</span><span>Vigencia</span><span>Estado</span><span></span></div><div class="gs-list">';
  L.forEach(c => {
    const ven = c.hasta && c.hasta < hoy, vivo = c.activo && !ven;
    const est = !c.activo ? '<span class="pill bad">Apagado</span>' : ven ? '<span class="pill warn">Vencido</span>' : '<span class="pill ok">Activo</span>';
    h += '<article class="gs-co' + (vivo ? "" : " off") + '"><div class="gs-co-n"><b>' + esc(c.nombre) + "</b>" + (c.msg && c.msg !== c.nombre ? "<small>(" + esc(c.msg) + ")</small>" : "") + "</div>" +
      '<span class="gs-c gs-co-g" data-l="Grupo">' + esc(c.grupo && c.grupo !== "General" ? c.grupo : "General") + "</span>" +
      '<span class="gs-c" data-l="Código">' + esc(c.tieneCodigo ? c.codigo : "sin cargar") + "</span>" +
      '<span class="gs-c" data-l="Comisión">' + esc(comTxt(c)) + "</span>" +
      '<span class="gs-c" data-l="Vigencia">' + (c.hasta ? "hasta " + esc(ddmm(c.hasta)) : "fijo") + "</span>" +
      '<span class="gs-c gs-st">' + est + "</span>" +
      '<div class="gs-act">' + BTN("Comisión", "", "sm", 'data-a="com" data-n="' + esc(c.nombre) + '"') +
      (vivo ? BTN("Apagar", "", "sm", 'data-a="off" data-n="' + esc(c.nombre) + '"') : BTN("Reactivar", "", "sm pri", 'data-a="reac" data-n="' + esc(c.nombre) + '"')) + "</div></article>";
  });
  return h + "</div></section>";
}

export async function click(b) {
  const a = b.dataset.a, n = b.dataset.n;
  if (a === "alta") { alta(); return true; }
  if (a === "com") { comision(n); return true; }
  if (a === "reac") { reactivar(n); return true; }
  if (a === "off") {
    const c = S.GD.coords.find(z => z.nombre === n); if (!c) return true;
    const au = await gAut("Apagar el código de " + n); if (!au) return true;
    gPost({ accion: "coordinador", nombre: n, tipo: c.tipo, valor: c.valor, activo: false, auth: authDe(au) }, "Código de " + n + " apagado");
    return true;
  }
  return false;
}

function alta() {
  const o = { t: "pct" }, GD = S.GD, gl = GD.grupos || [];
  const h = gsheet("<h2>Nuevo coordinador</h2>" +
    '<input id="gs-nom" placeholder="Nombre (ej. Lucas)" autocomplete="off"><input id="gs-cod" inputmode="numeric" placeholder="Fecha de nacimiento: 31072002" autocomplete="off">' +
    '<div class="grid"><label class="gs-lb">Desde<input id="gs-des" type="date" value="' + hoyISO() + '"></label><label class="gs-lb">Hasta<input id="gs-has" type="date" value="' + masDias(hoyISO(), 7) + '"></label></div>' +
    (gl.length ? '<label class="gs-lb">Cronograma' + info("grupo") + '<select class="gs-sel" id="gs-gru"><option value="">General</option>' + gl.map(x => '<option value="' + esc(x.g) + '"' + (S.GG === x.g ? " selected" : "") + ">" + esc(x.g) + "</option>").join("") + "</select></label>" : "") +
    '<div class="gs-lb">Comisión</div>' + segTipo("pct") + '<input id="gs-val" type="number" inputmode="decimal" step="0.01" placeholder="Porcentaje (ej. 10)">' + CTAB +
    '<p class="hint">Fija: cada persona en cada excursión cuenta 1 (una familia de 3 en Interpraias = 3 excursiones).</p>' +
    '<div class="msg-bt"><button type="button" class="btn ghost" data-x>Cancelar</button><button type="button" class="btn pri" id="gs-ok">Seguir</button></div>');
  const $$ = s => h.el.querySelector(s);
  usarSegTipo(h.el, o);
  $$("[data-x]").onclick = h.close;
  $$("#gs-ok").onclick = async () => {
    const gr = $$("#gs-gru") ? $$("#gs-gru").value : "", n = $$("#gs-nom").value.trim().replace(/,/g, " "), c = $$("#gs-cod").value.replace(/[^0-9a-z]/gi, ""),
      v = parseFloat($$("#gs-val").value), d1 = $$("#gs-des").value, d2 = $$("#gs-has").value;
    if (!n) { $$("#gs-nom").classList.add("bad"); return; }
    if (!/^\d{8}[a-z]?$/i.test(c)) { $$("#gs-cod").classList.add("bad"); toast("Fecha así: 31072002"); return; }
    if (o.t !== "tabla" && (!(v >= 0) || (o.t === "pct" && v > 100))) { $$("#gs-val").classList.add("bad"); return; }
    if (!d1 || !d2 || d2 < d1) { $$("#gs-has").classList.add("bad"); return; }
    const au = await gAut("Alta de " + n); if (!au) return;
    h.close();
    gPost({ accion: "coordinador", alta: true, nombre: n, nuevoCodigo: c, tipo: o.t, valor: o.t === "tabla" ? 0 : v, desde: d1, hasta: d2, grupo: gr, auth: authDe(au) }, n + " ya puede entrar con su fecha de nacimiento");
  };
}

function comision(n) {
  const c = S.GD.coords.find(z => z.nombre === n); if (!c) return;
  const o = { t: c.tipo };
  const h = gsheet("<h2>Comisión de " + esc(n) + '</h2><p class="muted">Ahora: ' + esc(comTxt(c)) + ". Vale para todo su ciclo abierto.</p>" + segTipo(c.tipo) +
    '<input id="gs-val" type="number" inputmode="decimal" step="0.01" value="' + (c.tipo === "tabla" ? "" : c.valor) + '">' + CTAB +
    '<div class="msg-bt"><button type="button" class="btn ghost" data-x>Cancelar</button><button type="button" class="btn pri" id="gs-ok">Seguir</button></div>');
  const $$ = s => h.el.querySelector(s);
  usarSegTipo(h.el, o);
  $$("[data-x]").onclick = h.close;
  $$("#gs-ok").onclick = async () => {
    const v = parseFloat($$("#gs-val").value);
    if (o.t !== "tabla" && (!(v >= 0) || (o.t === "pct" && v > 100))) { $$("#gs-val").classList.add("bad"); return; }
    const au = await gAut("Comisión de " + n); if (!au) return;
    h.close();
    gPost({ accion: "coordinador", nombre: n, tipo: o.t, valor: o.t === "tabla" ? 0 : v, auth: authDe(au) }, "Comisión de " + n + " actualizada");
  };
}

function reactivar(n) {
  const c = S.GD.coords.find(z => z.nombre === n); if (!c) return;
  const fijo = !c.hasta;
  const h = gsheet("<h2>Reactivar a " + esc(n) + '</h2><p class="muted">Entra con la misma fecha de nacimiento y sigue con su historial.</p>' +
    (fijo ? "" : '<div class="grid"><label class="gs-lb">Desde<input id="gs-des" type="date" value="' + hoyISO() + '"></label><label class="gs-lb">Hasta<input id="gs-has" type="date" value="' + masDias(hoyISO(), 7) + '"></label></div>') +
    '<div class="msg-bt"><button type="button" class="btn ghost" data-x>Cancelar</button><button type="button" class="btn pri" id="gs-ok">Seguir</button></div>');
  const $$ = s => h.el.querySelector(s);
  $$("[data-x]").onclick = h.close;
  $$("#gs-ok").onclick = async () => {
    const o = { accion: "coordinador", nombre: n, tipo: c.tipo, valor: c.valor, activo: true, reactivar: true };
    if (!fijo) { o.desde = $$("#gs-des").value; o.hasta = $$("#gs-has").value; if (!o.desde || !o.hasta || o.hasta < o.desde) { $$("#gs-has").classList.add("bad"); return; } }
    const au = await gAut("Reactivar a " + n); if (!au) return;
    h.close();
    o.auth = authDe(au);
    gPost(o, n + " reactivado");
  };
}
