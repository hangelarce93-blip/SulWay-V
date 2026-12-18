/* Piezas compartidas de Tablero e Historial (gerencia): íconos, pedidos al servidor y datos guardados */
import { state } from "../app.js";
import { post } from "../core/api.js";
import { esc, svg, ICONS, registrarAyuda } from "./dom.js";
import { fmt } from "../core/fmt.js";

/* ayudas ⓘ de gerencia: viajan con su código, el coordinador no las baja */
registrarAyuda({
  gr_grupos: "Cada fila es un grupo de turistas que está en destino. Cada grupo llega en su fecha y tiene su propio cronograma. Tocá una fila para ver qué vendió cada coordinador.",
  gr_salidas: "Las excursiones que quedan en la semana, con cuántos pasajeros van sumando a todos los coordinadores. Verde: llega al mínimo. Ámbar: todavía faltan pasajeros; si no se llena, tocá Mover fecha para cambiarla en el cronograma del grupo.",
  gr_tickets: "Grupales: tickets de actividades que están en el cronograma del grupo, así que sale todo el grupo junto. Individuales: tickets que cada pasajero compró por su cuenta, sin fecha de grupo. Cada pasajero en cada ticket cuenta 1.",
  gr_wa: "Arma el resumen de las excursiones de la semana para mandarlo por WhatsApp. Se abre WhatsApp con el texto listo; elegí a quién enviarlo.",
  gr_hist: "Mirá lo vendido en los últimos 7 o 30 días, o todo junto. Si hay varios grupos, elegí uno para verlo aparte o \"Todos juntos\" para sumarlos.",
  correr_fechas: "Usala cuando la semana tiene que arrancar otro día. Elegís la fecha de la primera excursión y todas las demás se corren la misma cantidad de días. No se guarda hasta que tocás Guardar cronograma.",
  semana_sig: "Es lo que hacés cada semana: suma 7 días a todas las fechas del cronograma y lo guarda. Te pide tu código y la justificación. Si una excursión no sale esa semana, antes de pasar la semana dejala sin fecha.",
  minimo: "Es la cantidad de pasajeros que hacen falta para que la excursión salga. Con ese número, el Tablero y el aviso de las 12 te dicen si llega o si faltan pasajeros. Vacío = sin mínimo.",
  especial: "Un precio especial es un botón extra para un grupo o una promo, sobre una excursión de la lista. Lo ven todos los coordinadores y desaparece solo el día que elijas. Si te equivocás, tocá Quitar.",
  com_tabla: "Sirve solo para coordinadores con comisión Por atractivo. Para cada atractivo cargás cuánto cobran por adulto, niño y mayor de 60, en R$ por persona o en % de lo que pagó. Niño o +60 vacío = igual que el adulto.",
  grupo: "Cada grupo que llega tiene su propio cronograma semanal. Los coordinadores que sumás al grupo ven solo esas salidas. Los que no están en ningún grupo usan el cronograma General.",
});

export const IC = {
  ...ICONS,
  ticket: svg('<path d="M4 8a2 2 0 002-2h12a2 2 0 002 2v2a2 2 0 000 4v2a2 2 0 00-2 2H6a2 2 0 00-2-2v-2a2 2 0 000-4z"/><path d="M14 6v12" stroke-dasharray="2 2.5"/>'),
  chev: svg('<path d="M7 10l5 5 5-5"/>'),
  wifi: svg('<path d="M3 9a14 14 0 0118 0M6 12.5a9.5 9.5 0 0112 0M9.3 16a5 5 0 015.4 0M12 19.5v.01"/><path d="M4 4l16 16"/>'),
};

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
/* cronograma de un grupo dentro de lo que devuelve gestion (General usa `cronograma`) */
export const croDeGD = (GD, g) => (GD && ((GD.cronos && GD.cronos[g]) || (g === "General" ? GD.cronograma : null))) || [];
export const num = n => String(Math.round(+n || 0));
/* qué vendió cada coordinador: excursiones y tickets (port de "Qué vendió cada uno" de renderPanel); lo usan Tablero e Historial */
export function queVendio(r) {
  const lst = L => L && L.length ? L.map(e => esc(e.n) + " ×" + e.c).join(" · ") : "—";
  return (r.coord || []).map(x => '<div class="gr-cd"><div class="gr-cdh"><b>' + esc(x.n) + "</b><span>" + fmt(x.vendido) + '</span></div><p><span class="gr-k">Excursiones ' + num(x.exN) + "</span> " + lst(x.ex) + '</p><p><span class="gr-k">Tickets ' + num(x.tkN) + "</span> " + lst(x.tk) + "</p></div>").join("");
}
