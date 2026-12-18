/* Piezas compartidas de Tablero e Historial (gerencia): íconos, pedidos al servidor y datos guardados */
import { state } from "../app.js";
import { post } from "../core/api.js";
import { ld, sv } from "../core/store.js";
import { esc, svg, ICONS } from "./dom.js";
import { fmt } from "../core/fmt.js";

export const IC = {
  ...ICONS,
  ticket: svg('<path d="M4 8a2 2 0 002-2h12a2 2 0 002 2v2a2 2 0 000 4v2a2 2 0 00-2 2H6a2 2 0 00-2-2v-2a2 2 0 000-4z"/><path d="M14 6v12" stroke-dasharray="2 2.5"/>'),
  chev: svg('<path d="M7 10l5 5 5-5"/>'),
  wifi: svg('<path d="M3 9a14 14 0 0118 0M6 12.5a9.5 9.5 0 0112 0M9.3 16a5 5 0 015.4 0M12 19.5v.01"/><path d="M4 4l16 16"/>'),
};

export const sesionViva = () => state.ses && state.ses.rol === "gerencia";
/* pedido de gerencia: devuelve {r} con la respuesta ok, {error} con el motivo, o {offline:true} si no hay red */
export async function pedir(body) {
  const ses = state.ses;
  try {
    const r = await post(Object.assign({ codigo: ses.codigo }, body));
    if (!r || !r.ok) {
      const e = r && r.error;
      if ((e === "codigo" || e === "vencido") && state.expulsar && state.ses === ses) state.expulsar(e);
      return { error: e || "x" };
    }
    return { r };
  } catch (e) { return { offline: true }; }
}
export const cache = { get: (k, d) => ld(k, d), set: (k, v) => sv(k, v) };
export const pl = (n, s, p) => n + " " + (n === 1 ? s : p);
export const num = n => String(Math.round(+n || 0));
/* qué vendió cada coordinador: excursiones y tickets (port de "Qué vendió cada uno" de renderPanel); lo usan Tablero e Historial */
export function queVendio(r) {
  const lst = L => L && L.length ? L.map(e => esc(e.n) + " ×" + e.c).join(" · ") : "—";
  return (r.coord || []).map(x => '<div class="gr-cd"><div class="gr-cdh"><b>' + esc(x.n) + "</b><span>" + fmt(x.vendido) + '</span></div><p><span class="gr-k">Excursiones ' + num(x.exN) + "</span> " + lst(x.ex) + '</p><p><span class="gr-k">Tickets ' + num(x.tkN) + "</span> " + lst(x.tk) + "</p></div>").join("");
}
