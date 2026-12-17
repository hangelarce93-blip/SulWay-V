/* Entrada animada: una vez por día (sw9_intro = fecha ISO), ≤ 1000 ms, sin bloquear toques. */
import { ld, sv } from "../core/store.js";
import { hoyISO } from "../core/fmt.js";

export const INTRO_MS = 900;

export function play(now = Date.now()) {
  const hoy = hoyISO(now);
  if (ld("sw9_intro", null) === hoy) return Promise.resolve();
  sv("sw9_intro", hoy);
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return Promise.resolve();
  return new Promise(res => {
    const el = document.createElement("div");
    el.id = "intro";
    el.setAttribute("aria-hidden", "true");
    el.innerHTML = '<div class="ring"></div><img src="img/logo.png" alt="" width="112" height="112">';
    document.body.appendChild(el);
    setTimeout(() => { el.remove(); res(); }, INTRO_MS);
  });
}
