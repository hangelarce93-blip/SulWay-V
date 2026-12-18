/* Ingreso con código (port de `entrar` de v8.3). */
import { $, toast, info, stagger } from "./dom.js";
import { post, DEMO } from "../core/api.js";
import { mkCom } from "../core/negocio.js";
import { sv } from "../core/store.js";

export function render(el, onLogin) {
  el.innerHTML = '<section class="glass login"><img class="lgx" src="img/logo.png" alt="" width="150" height="72">' +
    "<h1>Ingresá tu código" + info("codigo") + "</h1>" +
    '<p class="muted">Tu fecha de nacimiento, sin barras (ej. 31072002).</p>' +
    '<input id="codigo" type="password" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="Tu código" aria-label="Código">' +
    '<button class="btn pri" id="entrar" type="button">Entrar</button>' +
    '<p class="muted lnote" id="lnote">' + (DEMO ? "Modo prueba: escribí cualquier número. Las ventas quedan solo en este celular." : "") + "</p></section>";
  stagger(el.firstChild);
  const inp = $("codigo"), btn = $("entrar");
  async function entrar() {
    const cd = inp.value.replace(/[^0-9a-z]/gi, "");
    if (!cd || btn.disabled) return;
    if (DEMO) { const d = { codigo: "demo", nombre: "Prueba", msg: "Prueba", rol: "demo" }; sv("sw7_sesion", d); onLogin(d); return; }
    btn.disabled = true;
    try {
      const r = await post({ accion: "login", codigo: cd });
      if (!r || !r.ok) { toast(r && r.error === "vencido" ? "Ese código ya venció" : "Código incorrecto"); return; }
      const s = { codigo: cd, nombre: r.nombre, msg: r.msg, rol: r.rol, com: mkCom(r.com), grupo: r.grupo || "" };
      sv("sw7_sesion", s);
      onLogin(s);
    } catch (e) {
      toast("Sin conexión: la primera vez necesitás internet para entrar");
    } finally { btn.disabled = false; }
  }
  btn.onclick = entrar;
  inp.onkeydown = e => { if (e.key === "Enter") entrar(); };
}
