export const $ = id => document.getElementById(id);
export const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

let tt;
export function toast(msg) {
  let t = $("ts");
  if (!t) { t = document.createElement("div"); t.id = "ts"; t.className = "toast"; t.setAttribute("role", "status"); t.setAttribute("aria-live", "polite"); document.body.appendChild(t); }
  t.textContent = msg; t.classList.add("on");
  clearTimeout(tt); tt = setTimeout(() => t.classList.remove("on"), 2600);
}

// Hoja inferior en teléfono, diálogo centrado desde 900 px (CSS).
export function sheet(html, { onClose } = {}) {
  const ov = document.createElement("div");
  ov.className = "sov";
  ov.innerHTML = '<div class="sheet glass" role="dialog" aria-modal="true"><div class="grab"></div><div class="sbody">' + html + "</div></div>";
  document.body.appendChild(ov);
  let done = false;
  const onKey = e => { if (e.key === "Escape" && ov === Array.from(document.querySelectorAll(".sov")).pop()) close(); };
  function close() {
    if (done) return; done = true;
    document.removeEventListener("keydown", onKey);
    ov.remove();
    if (onClose) onClose();
  }
  ov.addEventListener("click", e => { if (e.target === ov) close(); });
  document.addEventListener("keydown", onKey);
  return { el: ov.firstChild, close };
}

export const AYUDA = {
  codigo: "Es el código personal que te da la oficina: tu fecha de nacimiento sin barras, por ejemplo 31072002. Si no te funciona o ya venció, pedile a la gerencia que lo revise.",
  combo: "Un combo junta varias excursiones en una sola con precio especial. Al elegirlo se cargan todas sus salidas y, si tiene regalo, queda anotado para entregarlo.",
  pago: "Elegí cómo paga el pasajero. Con Pix te mostramos el QR y la llave para cobrar el monto exacto.",
  pago_estado: "Todo: ya pagó el total. Parte: pagó una seña, escribí cuánto. Todavía no: la venta se guarda igual y después marcás el pago desde Mi control.",
  atrasada: "Usala si el pasajero compró otro día y recién ahora lo cargás. La venta queda con la fecha de hoy en tu lista y anotada como atrasada, con el día real en que se vendió.",
  salidas_modo: "Mis pasajeros muestra solo a la gente que vendiste vos. Salida completa suma a todos los coordinadores: sirve para ver cuántos van en total a cada excursión. A los pasajeros de otros coordinadores los ves, pero no los podés editar.",
  salidas_min: "El mínimo es la cantidad de pasajeros que hacen falta para que la excursión salga. La barra suma a todos los coordinadores: verde si ya llega, ámbar si todavía falta gente. Si la excursión no tiene mínimo cargado, ves solo la cantidad de pasajeros.",
  rendir: "Es lo que tus pasajeros todavía no pagaron. Se descuenta de tu comisión cuando cerrás el ciclo, así que si ya lo cobraste, marcá la venta como pagada.",
  comision: "La comisión neta es lo que te toca por tus ventas menos lo que está sin cobrar. Si da negativo, quedás debiendo esa diferencia a la oficina.",
  cerrar_ciclo: "Cerrar el ciclo junta todas tus ventas abiertas, calcula lo que te toca (o lo que debés) y las deja cerradas. Después el saldo vuelve a cero y esas ventas ya no se pueden cambiar.",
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
  pasada: "Si la excursión ya salió pero el pasajero se sumó a último momento o paga después, podés cargarla igual confirmando el día en que salió. Queda marcada como cargada después de salir.",
};
export const info = key => '<button type="button" class="ii" data-info="' + esc(key) + '" aria-label="Ayuda">ⓘ</button>';

document.addEventListener("click", e => {
  const b = e.target.closest && e.target.closest("[data-info]");
  if (!b) return;
  const txt = AYUDA[b.dataset.info];
  if (!txt) return;
  const h = sheet('<p>' + txt + '</p><button class="btn pri" type="button" data-x>Entendido</button>');
  h.el.querySelector("[data-x]").onclick = h.close;
});

// Entrada escalonada: marca los hijos directos con --i (tope 10); el CSS de .stagger hace el resto.
export function stagger(el, max = 10) {
  el.classList.add("stagger");
  Array.prototype.forEach.call(el.children, (c, i) => c.style.setProperty("--i", Math.min(i, max)));
  return el;
}
