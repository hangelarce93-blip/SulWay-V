/* Tutorial de primer ingreso (reemplaza la presentación). Una vez por usuario: sw9_tuto_<slug>. */
import { ld, sv, userKey } from "../core/store.js";
import { esc } from "./dom.js";

const COORD = [
  ["Cargá al pasajero", "Si no tenés el teléfono o la habitación, seguí igual: lo completás después."],
  ["Elegí qué compró", "El total se suma solo."],
  ["Cobrá y guardá", "Pix, dinero o tarjeta. Si no pagó todavía, guardala igual."],
  ["Salidas", "Cuántos van a cada excursión y quiénes ya subieron."],
  ["Mi control", "Lo que vendiste, lo que tenés que rendir y el cierre de ciclo."],
];
const GER = [
  ["Tablero", "Cada grupo en destino y lo que vendió."],
  ["Salidas en riesgo", "En ámbar las que no llegan al mínimo: tocá para mover la fecha."],
  ["Gestión", "Coordinadores, grupos y cronogramas, y precios."],
];
const slug = nombre => userKey(nombre).slice(4, -1);
export const clave = nombre => "sw9_tuto_" + slug(nombre);

export function show(ses, { force } = {}) {
  if (!ses) return null;
  const k = clave(ses.nombre);
  if (!force && ld(k, null)) return null;
  const L = ses.rol === "gerencia" ? GER : COORD;
  let i = 0;
  const ov = document.createElement("div");
  ov.className = "tuto";
  document.body.appendChild(ov);
  const fin = () => { sv(k, 1); document.removeEventListener("keydown", onKey); ov.remove(); };
  const onKey = e => { if (!ov.isConnected) { document.removeEventListener("keydown", onKey); return; } if (e.key === "Escape") fin(); };
  document.addEventListener("keydown", onKey);
  function paint() {
    const ult = i === L.length - 1;
    ov.innerHTML = '<div class="glass tcard" role="dialog" aria-modal="true" aria-label="Tutorial">' +
      '<div class="tn" style="--d:0ms">' + (i + 1) + " / " + L.length + "</div>" +
      '<h2 style="--d:60ms">' + esc(L[i][0]) + "</h2>" +
      '<p style="--d:120ms">' + esc(L[i][1]) + "</p>" +
      '<div class="dots" style="--d:180ms">' + L.map((_, j) => '<i class="' + (j === i ? "on" : "") + '"></i>').join("") + "</div>" +
      '<div class="tbtn"><button class="btn ghost" type="button" data-s>Saltar</button>' +
      '<button class="btn pri" type="button" data-n>' + (ult ? "Empezar" : "Siguiente") + "</button></div></div>";
    ov.querySelector("[data-s]").onclick = fin;
    ov.querySelector("[data-n]").onclick = () => { if (i >= L.length - 1) fin(); else { i++; paint(); } };
    ov.querySelector("[data-n]").focus();
  }
  paint();
  return { close: fin };
}
