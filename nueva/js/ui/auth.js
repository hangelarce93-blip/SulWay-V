/* Autorización de gerencia (port de pedirAut de v8.3): código + justificación */
import { state } from "../app.js";
import { esc, toast, sheet } from "./dom.js";
import { post, DEMO } from "../core/api.js";

/* ---------- autorización (port de pedirAut): Promise<{codigo,motivo,nombre}|null> ---------- */
export function pedirAut(titulo, desc) {
  return new Promise(resolve => {
    let hecho = false;
    const fin = v => { if (!hecho) { hecho = true; resolve(v); } };
    const h = sheet("<h2>" + esc(titulo) + '</h2><p class="muted">' + esc(desc) + '</p><input id="acod" type="password" inputmode="numeric" autocomplete="off" placeholder="Código de Bianca, Belén o Carlos">' +
      '<textarea id="amot" placeholder="Justificación: por qué y para qué (obligatoria)"></textarea><div class="msg-bt"><button type="button" class="btn ghost" id="ovn">Cancelar</button><button type="button" class="btn pri" id="ovy">Autorizar</button></div>', { onClose: () => fin(null) });
    const $$ = s => h.el.querySelector(s);
    $$("#acod").focus();
    $$("#ovn").onclick = h.close;
    $$("#ovy").onclick = function () {
      const c = $$("#acod").value.replace(/[^0-9a-z]/gi, ""), m = $$("#amot").value.trim(), bt = this;
      if (!c) { $$("#acod").classList.add("bad"); return; }
      if (m.length < 3) { $$("#amot").classList.add("bad"); toast("Escribí la justificación"); return; }
      if (DEMO) { fin({ codigo: c, motivo: m, nombre: "Gerencia (prueba)" }); h.close(); return; }
      bt.disabled = true;
      post({ accion: "autorizar", codigo: state.ses.codigo, auth: { codigo: c } }).then(r => {
        bt.disabled = false;
        if (!r.ok) { if (r.error === "vencido" && state.expulsar) { h.close(); state.expulsar(r.error); return; } $$("#acod").classList.add("bad"); toast("Ese código no puede autorizar"); return; }
        fin({ codigo: c, motivo: m, nombre: r.nombre }); h.close();
      }).catch(() => { bt.disabled = false; toast("Necesitás internet para autorizar"); });
    };
  });
}
