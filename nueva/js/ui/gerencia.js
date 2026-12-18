/* Piezas compartidas de Tablero e Historial (gerencia): íconos, pedidos al servidor y datos guardados */
import { state } from "../app.js";
import { post } from "../core/api.js";
import { ld, sv } from "../core/store.js";
import { esc } from "./dom.js";
import { fmt } from "../core/fmt.js";

const svg = d => '<svg viewBox="0 0 24 24" aria-hidden="true">' + d + "</svg>";
export const IC = {
  users: svg('<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.4 2.7-5.5 6-5.5s6 2.1 6 5.5M16 5.2a3.2 3.2 0 010 5.6M18 14.8c1.7.7 3 2.3 3 5.2"/>'),
  cal: svg('<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>'),
  ticket: svg('<path d="M4 8a2 2 0 002-2h12a2 2 0 002 2v2a2 2 0 000 4v2a2 2 0 00-2 2H6a2 2 0 00-2-2v-2a2 2 0 000-4z"/><path d="M14 6v12" stroke-dasharray="2 2.5"/>'),
  wa: svg('<path d="M4 20l1.3-4.2A8 8 0 1112 20a8 8 0 01-3.8-1z"/><path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1-1.5-2-1-1 .8c-.8-.4-1.6-1.2-2-2l.8-1-1-2z"/>'),
  refresh: svg('<path d="M20 11a8 8 0 10-2.3 5.7M20 4v7h-7"/>'),
  chev: svg('<path d="M7 10l5 5 5-5"/>'),
  alert: svg('<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17.2v.01"/>'),
  check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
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
