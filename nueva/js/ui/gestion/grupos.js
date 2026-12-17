/* Grupos y cronogramas: grupos, sus coordinadores y la semana de cada uno
   (ports de grupoNuevo, ggsave, ggdel, copiarCrono, correrFechas, semana siguiente y gcro de v8.3) */
import { esc, toast, info } from "../dom.js";
import { fISO, masDias } from "../../core/fmt.js";
import { semanaSig } from "../../core/negocio.js";
import { S, I, gsheet, gAut, authDe, gPost, gNames, croNota, ddmm } from "./base.js";

const nota = c => { const n = croNota(c); return esc(n.txt) + (n.warn ? ' <span class="gs-warn">' + I.alert + esc(n.warn) + "</span>" : ""); };
const miembros = () => S.gm[S.GG] || (S.gm[S.GG] = ((((S.GD.grupos || []).find(x => x.g === S.GG)) || {}).coords || []).slice());
const lista = () => {
  const GD = S.GD, g = S.GG;
  return S.cros[g] || (S.cros[g] = ((GD.cronos && GD.cronos[g]) || (g === "General" ? GD.cronograma : null) || []).map(c => ({ a: c.a, f: c.f, h: c.h, min: c.min || "" })));
};

export function html() {
  const GD = S.GD, GN = gNames();
  if (GN.indexOf(S.GG) < 0) S.GG = "General";
  const g = S.GG, L = lista();
  const acts = GD.coords.filter(c => c.rol === "coord" && c.activo);
  let h = '<div class="gs-chips" role="group" aria-label="Grupo">' + GN.map(n => '<button type="button" class="chip' + (n === g ? " on" : "") + '" data-gg="' + esc(n) + '" aria-pressed="' + (n === g) + '">' + esc(n) + "</button>").join("") +
    '<button type="button" class="chip gs-new" data-a="gnew">' + I.plus + "Grupo nuevo</button>" + info("grupo") + "</div>";
  if (g === "General") {
    const sg = acts.filter(c => (c.grupo || "General") === "General").map(c => esc(c.nombre));
    h += '<p class="gs-lead">Cronograma <b>General</b>: lo usan los coordinadores que no están en ningún grupo' + (sg.length ? " (" + sg.join(", ") + ")" : "") + ". Para darle otro cronograma a alguien, creá un grupo y sumalo ahí.</p>";
  }

  /* la semana del grupo: lo que más se usa va arriba */
  h += '<section class="gs-card gs-cro"><div class="gs-crohd"><h3>Semana de ' + esc(g) + "</h3></div>" +
    '<p class="muted gs-sm">Los coordinadores ven cada excursión con esta fecha y hora y no la pueden cambiar. Si una excursión no sale, dejala sin fecha.</p>' +
    '<div class="gs-sem"><button type="button" class="btn pri gs-big" data-a="sem">' + I.next + "Pasar a la semana siguiente</button>" + info("semana_sig") +
    '<p class="hint">Suma 7 días a todas las fechas y lo guarda (te pide tu código).</p></div>' +
    '<div class="gs-th gs-cr-th"><span>Excursión</span><span>Fecha</span><span>Hora</span><span>Mín.' + info("minimo") + '</span><span></span></div>' +
    '<div class="gs-crl" id="gs-crl">' + (L.length ? L.map(row).join("") : '<p class="gs-empty">No hay excursiones en este cronograma. Agregá una.</p>') + "</div>" +
    '<datalist id="gs-dl">' + (GD.precios || []).map(x => '<option value="' + esc(x.n) + '">').join("") + "</datalist>" +
    '<div class="gs-bt"><button type="button" class="btn sm" data-a="cradd">' + I.plus + "Agregar excursión</button>" +
    '<button type="button" class="btn sm" data-a="shift">Correr todas las fechas</button>' + info("correr_fechas") +
    (GN.length > 1 ? '<button type="button" class="btn sm" data-a="copy">' + I.copy + "Copiar de otro grupo</button>" : "") + "</div></section>";

  /* coordinadores del grupo (se marcan al crearlo, después casi no cambian) */
  if (g !== "General") {
    const G0 = (GD.grupos || []).find(x => x.g === g) || { coords: [] }, sel = miembros();
    const todos = acts.map(c => c.nombre); (G0.coords || []).forEach(n => { if (todos.indexOf(n) < 0) todos.push(n); });
    h += '<section class="gs-card"><h3>Coordinadores de este grupo</h3><p class="muted gs-sm">Los que marques usan el cronograma de <b>' + esc(g) + "</b>, ven solo las salidas de este grupo y quedan separados en el Tablero. Si marcás a alguien de otro grupo, pasa a este.</p>" +
      '<div class="gs-chips">' + (todos.length ? todos.map(n => {
        const c = GD.coords.find(z => z.nombre === n), og = c && c.grupo && c.grupo !== "General" && c.grupo !== g ? " · " + c.grupo : "", on = sel.indexOf(n) >= 0;
        return '<button type="button" class="chip' + (on ? " on" : "") + '" data-gm="' + esc(n) + '" aria-pressed="' + on + '">' + (on ? '<span class="gs-ck">' + I.check + "</span>" : "") + esc(n) + (og ? "<small>" + esc(og) + "</small>" : "") + "</button>";
      }).join("") : '<span class="muted gs-sm">No hay coordinadores activos.</span>') + "</div>" +
      '<div class="gs-bt"><button type="button" class="btn pri sm" data-a="gmsave">Guardar coordinadores</button><button type="button" class="btn ghost sm gs-danger" data-a="gdel">' + I.trash + "Eliminar grupo</button></div></section>";
  }
  return h + '<div class="gs-save"><button type="button" class="btn pri gs-big" data-a="csave">Guardar cronograma' + (g !== "General" ? " de " + esc(g) : "") + "</button></div>";
}

function row(c, j) {
  return '<div class="gs-cr" data-j="' + j + '">' +
    '<label class="gs-f gs-f-a"><span>Excursión</span><input data-c="a" list="gs-dl" value="' + esc(c.a) + '" placeholder="Excursión (igual que en Precios)" aria-label="Excursión" autocomplete="off"></label>' +
    '<label class="gs-f gs-f-f"><span>Fecha</span><input data-c="f" type="date" value="' + esc(c.f || "") + '" aria-label="Fecha"></label>' +
    '<label class="gs-f gs-f-h"><span>Hora</span><input data-c="h" type="time" value="' + esc(c.h || "") + '" aria-label="Hora"></label>' +
    '<label class="gs-f gs-f-m"><span>Mín. ' + info("minimo") + '</span><input data-c="min" type="number" inputmode="numeric" min="0" value="' + esc(c.min || "") + '" placeholder="–" aria-label="Mínimo de pasajeros"></label>' +
    '<button type="button" class="gs-x" data-del="' + j + '" aria-label="Quitar excursión">' + I.x + "</button>" +
    '<small class="gs-cd" id="gs-cd' + j + '">' + nota(c) + "</small></div>";
}

export function input(e) {
  const el = e.target, r = el.closest && el.closest("[data-j]");
  if (!r || !el.dataset.c) return false;
  const c = lista()[+r.dataset.j]; if (!c) return true;
  c[el.dataset.c] = el.value;
  const nt = document.getElementById("gs-cd" + r.dataset.j); if (nt) nt.innerHTML = nota(c);
  return true;
}

export async function click(b) {
  const a = b.dataset.a;
  if (b.dataset.gg != null) { S.GG = b.dataset.gg; S.repintar(); return true; }
  if (b.dataset.del != null) { lista().splice(+b.dataset.del, 1); S.repintar(); return true; }
  if (b.dataset.gm != null) {
    const sl = miembros(), i = sl.indexOf(b.dataset.gm);
    if (i < 0) sl.push(b.dataset.gm); else sl.splice(i, 1);
    S.repintar(); return true;
  }
  if (a === "gnew") { grupoNuevo(); return true; }
  if (a === "cradd") { lista().push({ a: "", f: "", h: "08:00", min: "" }); S.repintar(); return true; }
  if (a === "copy") { copiar(); return true; }
  if (a === "shift") { correr(); return true; }
  if (a === "gmsave") {
    const nm = S.GG, lst = miembros().slice();
    const au = await gAut("Coordinadores del grupo " + nm); if (!au) return true;
    gPost({ accion: "grupo", op: "coords", nombre: nm, coords: lst, auth: authDe(au) }, "Guardado: ya usan el cronograma de " + nm);
    return true;
  }
  if (a === "gdel") {
    const nd = S.GG;
    const au = await gAut("Eliminar el grupo " + nd + " y su cronograma"); if (!au) return true;
    gPost({ accion: "grupo", op: "borrar", nombre: nd, auth: authDe(au) }, "Grupo eliminado: sus coordinadores vuelven al cronograma General", () => { S.GG = "General"; });
    return true;
  }
  if (a === "csave" || a === "sem") { guardar(a === "sem"); return true; }
  return false;
}

/* port de gcro / gsem */
async function guardar(sem) {
  const g = S.GG;
  let L = lista().filter(c => String(c.a).trim()).map(c => ({ a: String(c.a).trim(), f: c.f || "", h: c.h || "", min: +c.min > 0 ? Math.round(+c.min) : "" }));
  if (!L.length) { toast("La lista está vacía"); return; }
  let tit = "Guardar cronograma" + (g !== "General" ? " de " + g : "");
  if (sem) {
    L = semanaSig(L);
    const fs = L.filter(c => c.f).map(c => c.f).sort();
    if (!fs.length) { toast("No hay fechas para pasar"); return; }
    tit = "Pasar " + (g !== "General" ? g + " " : "") + "a la semana del " + ddmm(fs[0]) + " al " + ddmm(fs[fs.length - 1]);
  }
  const au = await gAut(tit); if (!au) return;
  gPost({ accion: "cronograma", grupo: g, lista: L, auth: authDe(au) }, sem ? "Semana nueva cargada: ya la ven los coordinadores" : "Cronograma guardado");
}

function grupoNuevo() {
  const gl = (S.GD && S.GD.grupos) || [];
  const op = '<option value="">Empezar vacío</option><option value="General">Copiar el de General</option>' + gl.map(x => '<option value="' + esc(x.g) + '">Copiar el de ' + esc(x.g) + "</option>").join("");
  const h = gsheet('<h2>Grupo nuevo</h2><p class="muted">Un grupo es un cronograma semanal propio (por ejemplo CST 15/12) con sus coordinadores.</p><input id="gs-gn" placeholder="Nombre (ej. CST 15/12 o KMB)" autocomplete="off"><label class="gs-lb">Cronograma de partida<select class="gs-sel" id="gs-gc">' + op + '</select></label><div class="msg-bt"><button type="button" class="btn ghost" data-x>Cancelar</button><button type="button" class="btn pri" id="gs-ok">Seguir</button></div>');
  const $$ = s => h.el.querySelector(s);
  $$("[data-x]").onclick = h.close;
  $$("#gs-ok").onclick = async () => {
    const n = $$("#gs-gn").value.trim().replace(/,/g, " "), c = $$("#gs-gc").value;
    if (!n) { $$("#gs-gn").classList.add("bad"); return; }
    const au = await gAut("Crear el grupo " + n); if (!au) return;
    h.close();
    gPost({ accion: "grupo", op: "crear", nombre: n, copiarDe: c, auth: authDe(au) }, "Grupo creado: ahora marcá sus coordinadores", () => { S.GG = n; });
  };
}

function copiar() {
  const gl = gNames().filter(g => g !== S.GG);
  const h = gsheet("<h2>Copiar cronograma</h2><p class=\"muted\">Trae las excursiones, fechas y horas de otro grupo a <b>" + esc(S.GG) + '</b>. Después corrés las fechas y guardás.</p><select class="gs-sel" id="gs-cs">' + gl.map(g => '<option value="' + esc(g) + '">' + esc(g) + "</option>").join("") + '</select><div class="msg-bt"><button type="button" class="btn ghost" data-x>Cancelar</button><button type="button" class="btn pri" id="gs-ok">Copiar</button></div>');
  h.el.querySelector("[data-x]").onclick = h.close;
  h.el.querySelector("#gs-ok").onclick = () => {
    const g = h.el.querySelector("#gs-cs").value, src = (S.GD.cronos && S.GD.cronos[g]) || (g === "General" ? S.GD.cronograma : null) || [];
    S.cros[S.GG] = src.map(c => ({ a: c.a, f: c.f, h: c.h, min: c.min || "" }));
    h.close(); S.repintar(); toast("Copiado de " + g + ": ajustá las fechas y guardá");
  };
}

function correr() {
  const L = lista(), fs = L.filter(c => c.f).map(c => c.f).sort();
  if (!fs.length) { toast("No hay fechas para correr"); return; }
  const h = gsheet("<h2>Correr las fechas</h2><p class=\"muted\">Elegí el día en que sale la primera excursión (hoy es el " + ddmm(fs[0]) + '). Todas las demás se corren la misma cantidad de días.</p><input id="gs-cf" type="date" value="' + fs[0] + '"><div class="msg-bt"><button type="button" class="btn ghost" data-x>Cancelar</button><button type="button" class="btn pri" id="gs-ok">Correr</button></div>');
  h.el.querySelector("[data-x]").onclick = h.close;
  h.el.querySelector("#gs-ok").onclick = () => {
    const nf = h.el.querySelector("#gs-cf").value; if (!nf) return;
    const n = Math.round((fISO(nf) - fISO(fs[0])) / 86400000);
    L.forEach(c => { if (c.f) c.f = masDias(c.f, n); });
    h.close(); S.repintar(); toast("Fechas corridas: revisalas y guardá");
  };
}
