/* Precios: lista, precios especiales y comisión por atractivo
   (ports de gsave, nuevaExcursion, nuevoEspecial, qesp y gcsave de v8.3) */
import { esc, toast, info } from "../dom.js";
import { fmt, hoyISO, masDias, nrm } from "../../core/fmt.js";
import { S, I, gsheet, gAut, authDe, gPost, clone, ddmm } from "./base.js";

export const SUBS = [["lista", "Precios", ""], ["esp", "Especiales", ""], ["com", "Comisiones", " por atractivo"]];

export function html() {
  const sub = S.sub;
  let h = '<div class="gs-sub" role="tablist" aria-label="Precios">' + SUBS.map(([k, n, x]) => '<button type="button" role="tab" class="chip' + (sub === k ? " on" : "") + '" data-sub="' + k + '" aria-selected="' + (sub === k) + '">' + n + (x ? '<span class="gs-lg">' + x + "</span>" : "") + "</button>").join("") + "</div>";
  return h + (sub === "esp" ? esp() : sub === "com" ? com() : lista());
}

/* ---------- lista de precios ---------- */
function lista() {
  const GP = S.GP;
  let h = '<p class="gs-lead">La lista que ven todos los coordinadores. Niño y +60 vacíos = mismo precio que el adulto (las excursiones en grupo cobran igual a todos). Cambiá lo que necesites y tocá Guardar: te pide tu código y la justificación.</p>' +
    '<div class="gs-th gs-pr-th" aria-hidden="true"><span>Excursión</span><span>Adulto</span><span>Niño</span><span>+60</span><span></span></div><div class="gs-prl">';
  h += GP.map((x, i) => '<div class="gs-pr"><div class="gs-pr-n"><b>' + esc(x.n) + "</b>" + (x.k && x.k.length > 1 ? "<small>" + esc(x.k.join(" + ")) + "</small>" : "") + (x.c === "I" ? "<small>Ingreso</small>" : "") + "</div>" +
    inp(i, "a", "Adulto", x.q ? "" : x.a, x.q ? "Sin precio" : "") + inp(i, "ni", "Niño", x.ni != null ? x.ni : "", "igual") + inp(i, "my", "+60", x.my != null ? x.my : "", "igual") +
    '<button type="button" class="gs-x" data-gdel="' + i + '" aria-label="Quitar ' + esc(x.n) + '">' + I.x + "</button></div>").join("");
  h += '</div><div class="gs-bt"><button type="button" class="btn sm" data-a="gadd">' + I.plus + "Agregar excursión</button></div>" +
    '<div class="gs-save"><button type="button" class="btn pri gs-big" data-a="psave"' + (S.dirty ? "" : " disabled") + ">Guardar cambios</button></div>";
  return h;
}
const inp = (i, k, lb, v, ph) => '<label class="gs-f"><span>' + lb + '</span><input type="number" inputmode="decimal" step="0.01" data-gi="' + i + '" data-k="' + k + '" value="' + v + '" placeholder="' + ph + '" aria-label="' + lb + " " + esc(S.GP[i].n) + '"></label>';

/* ---------- especiales ---------- */
function esp() {
  const E = S.GD.especiales.slice().sort((a, b) => (b.vigente ? 1 : 0) - (a.vigente ? 1 : 0) || (a.hasta < b.hasta ? 1 : -1));
  let h = '<p class="gs-lead">Un precio especial aparece como botón aparte para todos los coordinadores y desaparece solo el día que elijas.' + info("especial") + "</p>" +
    '<button type="button" class="btn pri gs-big" data-a="nesp">' + I.plus + "Nuevo precio especial</button>";
  h += E.length ? '<div class="gs-list gs-esl">' + E.map(x => '<article class="gs-es' + (x.vigente ? "" : " off") + '"><div class="gs-es-t"><span class="gs-es-n">' + I.star + esc(x.n) + "</span>" +
    (x.vigente ? '<button type="button" class="btn sm" data-qesp="' + esc(x.esp) + '">Quitar</button>' : '<span class="pill">Terminado</span>') + "</div>" +
    '<p class="gs-sm muted">' + esc(x.base) + " · Adulto " + fmt(x.a) + (x.ni != null ? " · Niño " + fmt(x.ni) : "") + (x.my != null ? " · +60 " + fmt(x.my) : "") + " · hasta " + esc(ddmm(x.hasta)) + (x.por ? " · creó " + esc(x.por) : "") + "</p></article>").join("") + "</div>"
    : '<p class="gs-empty">No hay precios especiales.</p>';
  return h;
}

/* ---------- comisión por atractivo ---------- */
function com() {
  if (!S.GC) S.GC = clone(S.GD.comfija || []);
  const ED = [["a", "Adulto"], ["ni", "Niño"], ["my", "+60"]];
  let h = '<p class="gs-lead">Lo que cobra un coordinador temporal con comisión <b>Por atractivo</b>, en cada atractivo y según la edad. Cada valor puede ser en <b>R$</b> por persona o en <b>%</b> del precio que pagó esa persona: tocá <b>R$</b> o <b>%</b> para cambiar. Niño o +60 vacío = igual que el adulto. Cargalo antes de las ventas: la comisión se calcula al cerrar el ciclo.' + info("com_tabla") + "</p>" +
    '<div class="gs-th gs-cf-th" aria-hidden="true"><span>Atractivo</span><span>Adulto</span><span>Niño</span><span>+60</span></div><div class="gs-cfl">';
  h += S.GC.map((x, i) => '<div class="gs-cf"><div class="gs-pr-n"><b>' + esc(x.n) + "</b>" + (x.c === "I" ? "<small>Ingreso</small>" : "") + "</div>" + ED.map(([k, lb]) => {
    const r = x[k] || (x[k] = { v: "", t: "R$" });
    return '<div class="gs-cx"><span class="gs-cl">' + lb + '</span><input type="number" inputmode="decimal" step="0.01" min="0" data-gc="' + i + '" data-g2="' + k + '" value="' + (r.v === "" ? "" : r.v) + '" placeholder="' + (k === "a" ? "sin valor" : "igual al adulto") + '" aria-label="Comisión ' + lb + " en " + esc(x.n) + '">' +
      '<button type="button" class="btn sm gs-tg" data-gct="' + i + "|" + k + '" aria-label="Cambiar entre reales y porcentaje">' + (r.t === "%" ? "%" : "R$") + "</button></div>";
  }).join("") + "</div>").join("");
  return h + '</div><div class="gs-save"><button type="button" class="btn pri gs-big" data-a="csv"' + (S.dirtyC ? "" : " disabled") + ">Guardar comisiones</button></div>";
}

/* ---------- eventos ---------- */
export function input(e) {
  const el = e.target;
  if (el.dataset.gi != null) {
    const x = S.GP[+el.dataset.gi], v = el.value === "" ? null : parseFloat(String(el.value).replace(",", "."));
    if (el.dataset.k === "a") { if (v > 0) { x.a = v; delete x.q; } else { x.a = 0; x.q = 1; } }
    else { const kk = el.dataset.k === "my" ? "my" : "ni"; if (v == null || isNaN(v)) delete x[kk]; else if (v >= 0) x[kk] = v; }
    S.dirty = true; const b = S.page.querySelector('[data-a="psave"]'); if (b) b.disabled = false;
    return true;
  }
  if (el.dataset.gc != null) {
    const xc = S.GC[+el.dataset.gc][el.dataset.g2], vc = parseFloat(String(el.value).replace(",", "."));
    xc.v = el.value === "" || isNaN(vc) ? "" : Math.max(0, xc.t === "%" ? Math.min(100, vc) : vc);
    S.dirtyC = true; const b = S.page.querySelector('[data-a="csv"]'); if (b) b.disabled = false;
    return true;
  }
  return false;
}

export async function click(b) {
  const a = b.dataset.a;
  if (b.dataset.gdel != null) { S.GP.splice(+b.dataset.gdel, 1); S.dirty = true; S.repintar(); return true; }
  if (a === "gadd") { nuevaExcursion(); return true; }
  if (a === "psave") {
    const au = await gAut("Guardar precios"); if (!au) return true;
    gPost({ accion: "precios", lista: S.GP, auth: authDe(au) }, "Precios guardados: ya les llegan a los coordinadores");
    return true;
  }
  if (b.dataset.gct) {
    const pp = b.dataset.gct.split("|"), rr = S.GC[+pp[0]][pp[1]];
    rr.t = rr.t === "%" ? "R$" : "%"; if (rr.t === "%" && rr.v > 100) rr.v = 100;
    S.dirtyC = true; S.repintar(); return true;
  }
  if (a === "csv") {
    const au = await gAut("Guardar comisiones por atractivo"); if (!au) return true;
    gPost({ accion: "comisiones", lista: S.GC.map(x => ({ n: x.n, a: x.a, ni: x.ni, my: x.my })), auth: authDe(au) }, "Comisiones guardadas");
    return true;
  }
  if (a === "nesp") { nuevoEspecial(); return true; }
  if (b.dataset.qesp) {
    const id = b.dataset.qesp;
    const au = await gAut("Quitar precio especial"); if (!au) return true;
    gPost({ accion: "especial", quitar: id, auth: authDe(au) }, "Precio especial quitado");
    return true;
  }
  return false;
}

function nuevaExcursion() {
  let t = "E";
  const h = gsheet('<h2>Agregar a la lista</h2><input id="gs-an" placeholder="Nombre (ej. Palmas do Arvoredo)" autocomplete="off"><div class="seg gs-seg" id="gs-atp"><button type="button" class="chip on" data-c="E">Excursión</button><button type="button" class="chip" data-c="I">Ingreso</button></div>' +
    '<input id="gs-aa" type="number" inputmode="decimal" step="0.01" placeholder="Adulto R$"><div class="grid"><input id="gs-ani" type="number" inputmode="decimal" step="0.01" placeholder="Niño R$ (opcional)"><input id="gs-amy" type="number" inputmode="decimal" step="0.01" placeholder="+60 R$ (opcional)"></div>' +
    '<p class="hint">Vacío = mismo precio que el adulto. Si es una excursión en grupo, cargale también la fecha en Grupos y cronogramas con el mismo nombre.</p><div class="msg-bt"><button type="button" class="btn ghost" data-x>Volver</button><button type="button" class="btn pri" id="gs-ok">Agregar</button></div>');
  const $$ = s => h.el.querySelector(s);
  $$("#gs-atp").onclick = e => { const b = e.target.closest("[data-c]"); if (!b) return; t = b.dataset.c; $$("#gs-atp").querySelectorAll("[data-c]").forEach(z => z.classList.toggle("on", z === b)); };
  $$("[data-x]").onclick = h.close;
  $$("#gs-ok").onclick = () => {
    const n = $$("#gs-an").value.trim(), a = parseFloat($$("#gs-aa").value), ni = $$("#gs-ani").value === "" ? null : parseFloat($$("#gs-ani").value), my = $$("#gs-amy").value === "" ? null : parseFloat($$("#gs-amy").value);
    if (!n || S.GP.some(x => nrm(x.n) === nrm(n))) { $$("#gs-an").classList.add("bad"); return; }
    if (!(a > 0)) { $$("#gs-aa").classList.add("bad"); return; }
    const o = { n, c: t, a }; if (ni != null && ni >= 0) o.ni = ni; if (my != null && my >= 0) o.my = my;
    S.GP.push(o); S.dirty = true; h.close(); S.repintar(); toast("Agregada: falta tocar Guardar cambios");
  };
}

function nuevoEspecial() {
  const base = S.GD.precios.filter(x => !x.q), hasta = masDias(hoyISO(), (7 - new Date().getDay()) % 7 || 7);
  const h = gsheet('<h2>Nuevo precio especial' + info("especial") + '</h2><select class="gs-sel" id="gs-eb">' + base.map((x, i) => '<option value="' + i + '">' + esc(x.n) + " (" + fmt(x.a) + ")</option>").join("") + "</select>" +
    '<input id="gs-en" placeholder="Nombre del botón (ej. Mariscal · Grupo López)" autocomplete="off"><input id="gs-ea" type="number" inputmode="decimal" step="0.01" placeholder="Adulto R$"><div class="grid"><input id="gs-eni" type="number" inputmode="decimal" step="0.01" placeholder="Niño R$ (opcional)"><input id="gs-emy" type="number" inputmode="decimal" step="0.01" placeholder="+60 R$ (opcional)"></div>' +
    '<label class="gs-lb">Válido hasta (después desaparece solo)<input id="gs-eh" type="date" value="' + hasta + '" min="' + hoyISO() + '"></label><div class="msg-bt"><button type="button" class="btn ghost" data-x>Cancelar</button><button type="button" class="btn pri" id="gs-ok">Seguir</button></div>');
  const $$ = s => h.el.querySelector(s);
  $$("[data-x]").onclick = h.close;
  $$("#gs-ok").onclick = async () => {
    const b = base[+$$("#gs-eb").value], a = parseFloat($$("#gs-ea").value), ni = $$("#gs-eni").value, my = $$("#gs-emy").value, hh = $$("#gs-eh").value, n = $$("#gs-en").value.trim() || b.n + " · Especial";
    if (!(a > 0)) { $$("#gs-ea").classList.add("bad"); return; }
    if (!hh || hh < hoyISO()) { $$("#gs-eh").classList.add("bad"); return; }
    const au = await gAut("Precio especial: " + n); if (!au) return;
    h.close();
    gPost({ accion: "especial", base: b.n, nombre: n, a, ni: ni === "" ? null : parseFloat(ni), my: my === "" ? null : parseFloat(my), hasta: hh, auth: authDe(au) }, "Precio especial creado: ya aparece en la app de los coordinadores");
  };
}
