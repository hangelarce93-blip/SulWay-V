/* Gestión de gerencia en cuatro apartados: Coordinadores · Grupos y cronogramas · Precios · Más.
   Cada cambio pide código de gerencia + justificación (port de la Gestión de v8.3). */
import { esc, toast, stagger, repintarSinSaltar } from "../dom.js";
import { S, I, cargar, clone, viva, croVen, limpiarBorradores } from "./base.js";
import * as coords from "./coords.js";
import * as grupos from "./grupos.js";
import * as precios from "./precios.js";
import * as mas from "./mas.js";

const TABS = [["coords", "Coordinadores", "Coordinadores", "users"], ["grupos", "Grupos", "Grupos y cronogramas", "cal"], ["precios", "Precios", "Precios", "tag"], ["mas", "Más", "Más", "more"]];
const SEC = { coords, grupos, precios, mas };
const sk = n => '<div class="gr-sk" aria-hidden="true">' + Array.from({ length: n }, (_, i) => '<i style="--w:' + (96 - i * 12) + '%"></i>').join("") + "</div>";

/* vista actual para las guardas: "lista" | "esp" | "com" | "coords" | "grupos" | "mas" */
const clave = () => S.tab === "precios" ? S.sub : S.tab;

/* guardas de cambios sin guardar (gDirty / gDirtyC / confirmarSalir de v8.3) */
function confirmarSalir() { toast("Tenés precios sin guardar: tocá Guardar cambios"); return false; }
function ir(tab, sub) {
  const cur = clave(), dest = tab === "precios" ? (sub || S.sub) : tab;
  if (dest === cur) return;
  if (S.dirtyC && cur === "com" && dest !== "com") { toast("Tenés comisiones sin guardar: tocá Guardar comisiones"); return; }
  if (dest !== "com") { S.GC = null; S.dirtyC = false; }
  if (S.dirty && cur === "lista" && dest !== "lista" && !confirmarSalir()) return;
  S.tab = tab; if (tab === "precios") S.sub = dest;
  if (S.GP && dest !== "lista" && S.GD) { S.GP = clone(S.GD.precios || []); S.dirty = false; }
  pintar(true); scrollTo(0, 0);
}

function tabsHtml() {
  return TABS.map(([k, corto, largo, ic]) => '<button type="button" role="tab" class="gs-tab' + (S.tab === k ? " on" : "") + '" data-tab="' + k + '" aria-selected="' + (S.tab === k) + '" aria-label="' + esc(largo) + '">' + I[ic] +
    "<span>" + esc(corto) + (k === "grupos" ? '<span class="gs-lg"> y cronogramas</span>' : "") + "</span></button>").join("");
}

function pintar(anim) {
  if (!viva()) return;
  const tb = S.page.querySelector(".gs-tabs"), body = S.page.querySelector(".gs-body");
  tb.innerHTML = tabsHtml();
  let h;
  if (!S.GD) {
    h = S.cargando || !S.error ? sk(5) : '<div class="card empty gs-err"><p>' + (S.error === "offline" ? "No hay conexión con Sheets" : "No se pudo cargar") + '</p><button type="button" class="btn" data-a="retry">Reintentar</button></div>';
  } else {
    const cv = croVen();
    h = (cv.length ? '<div class="note am gs-ven"><span class="ic">' + I.alert + '</span><span class="grow">Sin fechas desde hoy en: ' + cv.map(esc).join(", ") + ". Sus coordinadores no pueden vender excursiones. Cargá la semana.</span>" +
      '<button type="button" class="btn sm" data-a="goven" data-g="' + esc(cv[0]) + '">Cargar</button></div>' : "") + SEC[S.tab].html();
  }
  if (anim) { body.innerHTML = h; stagger(body); }
  else repintarSinSaltar(() => { body.innerHTML = h; body.classList.remove("stagger"); });
}

async function onClick(e) {
  const t = e.target.closest("[data-tab]");
  if (t) { ir(t.dataset.tab); return; }
  const b = e.target.closest("button");
  if (!b || b.disabled) return;
  if (b.dataset.sub) { ir("precios", b.dataset.sub); return; }
  if (b.dataset.a === "retry") { S.error = null; S.cargando = true; pintar(false); cargar(); return; }
  if (b.dataset.a === "goven") { S.GG = b.dataset.g; if (S.tab === "grupos") pintar(true); else ir("grupos"); return; }
  if (b.closest(".ii")) return;
  await SEC[S.tab].click(b);
}
function onInput(e) {
  if (!S.GD) return;
  if (S.tab === "grupos") grupos.input(e); else if (S.tab === "precios") precios.input(e);
}

function render(el, params) {
  const p = params || {};
  S.GD = null; S.GP = null; S.GC = null; S.dirty = false; S.dirtyC = false; S.error = null; S.cargando = true; S.sub = "lista"; S.GG = "General";
  limpiarBorradores();
  S.tab = TABS.some(t => t[0] === p.tab) ? p.tab : "coords";
  if (p.grupo) { S.want = p.grupo; if (!p.tab) S.tab = "grupos"; }
  const page = document.createElement("div");
  page.className = "gs-page";
  page.innerHTML = '<h1 class="gs-h1">Gestión</h1><div class="gs-tabs" role="tablist" aria-label="Apartados de Gestión"></div><div class="gs-body"></div>';
  el.appendChild(page);
  S.page = page;
  S.repintar = anim => pintar(!!anim); S.primera = true;
  page.onclick = onClick; page.oninput = page.onchange = onInput;
  pintar(true);
  cargar();
}

/* salir de Gestión con cambios sin guardar: se avisa y no se sale (v8.3 lo hacía con los precios) */
function leave() {
  if (!viva()) return true;
  if (S.dirty) { toast("Tenés precios sin guardar en Gestión"); return false; }
  if (S.dirtyC) { toast("Tenés comisiones sin guardar en Gestión: tocá Guardar comisiones"); return false; }
  return true;
}

/* sin refresh: un sync no repinta Gestión, hay formularios en edición */
/* precios o comisiones sin guardar: una versión nueva no recarga encima */
export const view = { render, leave, ocupado: () => viva() && (S.dirty || S.dirtyC), roles: ["gerencia"] };
