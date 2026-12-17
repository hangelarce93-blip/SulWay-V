/* Más: aviso diario por WhatsApp (guardar y prueba) y registro de modificaciones (ports de avisos y registro de v8.3) */
import { esc, toast } from "../dom.js";
import { D3, dm, hora } from "../../core/fmt.js";
import { pedir } from "../gerencia.js";
import { S, I, gAut, authDe, gPost } from "./base.js";

const ultTxt = u => { if (!u) return "todavía no se mandó"; const d = new Date(u.t); return D3[d.getDay()] + " " + dm(u.t) + " " + hora(u.t) + (u.ok ? " · enviado" : " · no se envió"); };

export function html() {
  const GD = S.GD, av = GD.aviso || {};
  const falta = av.activo === false;
  let h = '<div class="gs-mas"><section class="gs-card"><div class="gs-card-h"><span class="gs-ic">' + I.bell + "</span><h2>Aviso diario por WhatsApp</h2></div>" +
    '<p class="muted gs-sm">De martes a sábado, cerca de las 12, le llega a la oficina un WhatsApp con cuántos pasajeros tiene cada excursión que queda en la semana.</p>' +
    '<div class="gs-kv"><span>Aviso diario</span><b class="' + (falta ? "gs-bad" : "gs-good") + '">' + (falta ? I.alert + "Falta activarlo" : I.check + "Activo") + "</b></div>" +
    '<div class="gs-kv"><span>Último envío</span><span>' + esc(ultTxt(av.ult)) + "</span></div>" +
    (av.ult && !av.ult.ok ? '<p class="gs-bad gs-sm">' + esc(av.ult.detalle || "") + "</p>" : "") +
    (falta ? '<p class="hint">Se activa una sola vez en el Google Sheet: menú <b>SulWay → Activar resumen diario (12 h)</b>.</p>' : "") +
    '<label class="gs-lb">WhatsApp de la oficina<input id="gs-wtel" inputmode="tel" value="' + esc(av.tel || "") + '"></label>' +
    '<label class="gs-lb">Clave del bot (APIKEY)<input id="gs-wkey" inputmode="numeric" autocomplete="off" placeholder="' + (av.tieneClave ? "Ya está cargada (vacío = no cambiar)" : "La que te manda el bot") + '"></label>' +
    '<div class="gs-bt"><button type="button" class="btn pri" data-a="wsave">Guardar</button><button type="button" class="btn" data-a="wtest">Enviar prueba ahora</button></div>' +
    '<details class="gs-como"><summary>Cómo conseguir la clave (una sola vez)</summary><ol><li>En el celular de la oficina abrí <a href="https://www.callmebot.com/blog/free-api-whatsapp-messages/" target="_blank" rel="noopener">la página de CallMeBot</a> y agendá el número del bot que figura ahí.</li><li>Desde el WhatsApp de la oficina mandale: <b>I allow callmebot to send me messages</b></li><li>El bot te responde con la clave (APIKEY). Pegala acá y tocá Guardar.</li><li>Tocá «Enviar prueba ahora»: a la oficina le tiene que llegar un mensaje.</li></ol></details></section>';
  h += '<section class="gs-card"><div class="gs-card-h"><span class="gs-ic">' + I.log + "</span><h2>Registro de modificaciones</h2></div>";
  const R = GD.registro || [];
  h += R.length ? '<div class="gs-reg">' + R.map(x => '<article class="gs-rg"><b>' + esc(x.tipo) + " · " + esc(x.det) + "</b><small>" + (x.antes ? esc(x.antes) + " → " : "") + esc(x.despues) + "</small><small>Autorizó " + esc(x.aut) + (x.desde && x.desde !== x.aut ? " (pedido desde " + esc(x.desde) + ")" : "") + " · " + dm(x.fecha) + " " + hora(x.fecha) + "</small><small>Justificación: " + esc(x.por) + "</small></article>").join("") + "</div>" : '<p class="gs-empty">Todavía no hay modificaciones.</p>';
  return h + "</section></div>";
}

export async function click(b) {
  const a = b.dataset.a, $$ = id => S.page.querySelector(id);
  if (a === "wsave") {
    const tel = $$("#gs-wtel").value.trim(), key = $$("#gs-wkey").value.trim(), dig = tel.replace(/\D/g, "");
    if (dig.length < 10 || dig.length > 15) { toast("Revisá el número: con código de país, ej. +55 47 9998-0338"); return true; }
    if (!key && !(S.GD.aviso && S.GD.aviso.tieneClave)) { toast("Pegá la clave que te mandó el bot"); return true; }
    const au = await gAut("Guardar aviso de WhatsApp"); if (!au) return true;
    gPost({ accion: "aviso", tel, key, auth: authDe(au) }, "Aviso guardado");
    return true;
  }
  if (a === "wtest") {
    const txt = b.textContent; b.disabled = true; b.textContent = "Enviando…";
    const x = await pedir({ accion: "avisoPrueba" });
    if (!S.page || !document.body.contains(S.page)) return true;
    if (x.offline) { toast("Sin conexión"); b.disabled = false; b.textContent = txt; return true; }
    if (x.error) { toast("No se pudo probar"); b.disabled = false; b.textContent = txt; return true; }
    S.GD.aviso = x.r.aviso; S.repintar();
    toast(x.r.envio.ok ? "Prueba enviada: fijate el WhatsApp de la oficina" : "No se envió: " + x.r.envio.detalle);
    return true;
  }
  return false;
}
