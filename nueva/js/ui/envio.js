/* Piezas compartidas por Vender, Salidas y Mi control: id nuevo, envío de una venta a la cola
   (la cola conserva la autorización previa si no llega otra, como v8.3) y carga de teléfono/habitación. */
import { state } from "../app.js";
import { esc } from "./dom.js";
import { normTel } from "../core/tel.js";
import { userKey } from "../core/store.js";

/* prefijo de las claves sw7_ del usuario en sesión */
export const K = () => userKey(state.ses.nombre);
export const uid = p => (p || "v") + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

export function enviarVenta(v, auth) {
  if (!state.queue) return;
  const it = { tipo: "venta", id: v.id, venta: JSON.parse(JSON.stringify(v)) };
  if (auth) it.auth = { codigo: auth.codigo, motivo: auth.motivo };
  return state.queue.push(it);
}

/* Lee los campos [data-f=tel] / [data-f=hab] (y el aviso [data-e=tel]) de un contenedor.
   → null si el teléfono no es válido (marca el error en línea); si no, {tel, hab} con null en lo que no se cargó. */
export function leerFaltantes(el) {
  const ti = el.querySelector('[data-f="tel"]'), hi = el.querySelector('[data-f="hab"]'), er = el.querySelector('[data-e="tel"]');
  let tel = null, hab = null;
  if (ti) {
    const raw = ti.value.trim();
    if (raw) {
      const n = normTel(raw);
      if (n === null) { ti.classList.add("bad"); er.textContent = "Ese teléfono no parece válido. Probá con código de área, por ejemplo 47 99980338."; er.hidden = false; return null; }
      tel = n;
    }
    ti.classList.remove("bad"); if (er) er.hidden = true;
  }
  if (hi && hi.value.trim()) hab = hi.value.trim();
  return { tel, hab };
}

/* Campos de teléfono y/o habitación que faltan en una venta (f = faltanDatos). cls: clase del <label>; nombre: si va, se usa en el aria-label. */
export function camposFaltantes(f, cls, nombre) {
  const al = t => nombre != null ? ' aria-label="' + t + " de " + esc(nombre) + '"' : "";
  return (f.tel ? '<label class="' + cls + '">Teléfono<input type="tel" inputmode="tel" autocomplete="off" data-f="tel" placeholder="Ej. 47 99980338"' + al("Teléfono") + '></label><p class="hint err" data-e="tel" hidden></p>' : "") +
    (f.hab ? '<label class="' + cls + '">Habitación<input type="text" autocomplete="off" data-f="hab" placeholder="Ej: 304"' + al("Habitación") + "></label>" : "");
}

/* aplica lo cargado a la venta y la manda a la cola; true si cambió algo */
export function guardarFaltantes(v, { tel, hab }) {
  if (!tel && !hab) return false;
  if (tel) v.tel = tel;
  if (hab) v.hab = hab;
  enviarVenta(v);
  return true;
}
