/* Gestión: estado compartido, pedidos autorizados e íconos (port de gPost, gAut y cargarGestion de v8.3) */
import { toast, sheet, svg, ICONS } from "../dom.js";
import { pedirAut } from "../auth.js";
import { pedir, croDeGD } from "../gerencia.js";
import { normP } from "../../core/negocio.js";
import { hoyISO, fISO, nrm, DIAS, hora } from "../../core/fmt.js";

export const I = {
  ...ICONS,
  user: svg('<circle cx="12" cy="8" r="3.4"/><path d="M5 20c0-3.6 3.1-5.8 7-5.8s7 2.2 7 5.8"/>'),
  tag: svg('<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1"/>'),
  more: svg('<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>'),
  next: svg('<path d="M5 12h14M13 6l6 6-6 6"/>'),
  bell: svg('<path d="M6 17V11a6 6 0 0112 0v6l1.5 2h-15zM10 21h4"/>'),
  star: svg('<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 17l-5.2 2.7 1-5.9L3.5 9.7l5.9-.8z"/>'),
  log: svg('<path d="M7 3h10v18H7z"/><path d="M10 8h4M10 12h4M10 16h2"/>'),
  trash: svg('<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>'),
};

/* hoja de Gestión (clase propia para sus estilos) */
export function gsheet(html) { const h = sheet(html); h.el.classList.add("gs-sh"); return h; }

export const GERR = { autorizacion: "Ese código no puede autorizar", justificacion: "Falta la justificación", duplicado: "Esa fecha ya la tiene otra persona: agregale una letra al final (ej. 31072002A)", nombre: "Ese nombre ya existe o no se puede usar", fecha: "Fecha de nacimiento inválida: escribila así 31072002", datos: "Revisá los datos (precio y fecha de fin desde hoy)", permiso: "No se puede cambiar desde la app", lista: "La lista está vacía", noexiste: "No se encontró" };

export const S = {
  GD: null, GP: null, GC: null, dirty: false, dirtyC: false,
  tab: "coords", sub: "lista", GG: "General", cros: {}, gm: {},
  page: null, want: null, primera: false, error: null, cargando: false, repintar: null,
};
export const viva = () => S.page && document.body.contains(S.page);

/* nombres de grupo, con General primero */
export const gNames = () => ["General"].concat(((S.GD && S.GD.grupos) || []).map(x => x.g));
export const clone = o => JSON.parse(JSON.stringify(o));
/* copia editable de un cronograma */
export const borrador = L => L.map(c => ({ a: c.a, f: c.f, h: c.h, min: c.min || "" }));

export function limpiarBorradores() { S.cros = {}; S.gm = {}; }

/* port de cargarGestion: lista completa de gerencia */
/* conservar: borradores que sobreviven a la recarga (guardar otra cosa no tira lo que está a medio editar) */
export async function cargar(conservar) {
  let keptR = [];
  S.cargando = true; S.error = null;
  const prev = { cros: S.cros, gm: S.gm, GD: S.GD };
  const x = await pedir({ accion: "gestion" });
  if (!viva()) return;
  S.cargando = false;
  if (x.r) {
    S.GD = x.r; normP(x.r.precios);
    S.GP = clone(x.r.precios || []); S.dirty = false; S.GC = null; S.dirtyC = false; limpiarBorradores();
    S.error = null;
    if (conservar) {
      const pg = prev.GD, ex = g => g === "General" || (x.r.grupos || []).some(z => z.g === g), kept = [];
      const norm = L => JSON.stringify((L || []).map(c => ({ a: String(c.a), f: c.f || "", h: c.h || "", min: String(c.min || "") })));
      const srvCro = g => croDeGD(pg, g);
      const srvGm = g => (((pg && pg.grupos) || []).find(z => z.g === g) || {}).coords || [];
      /* solo sobrevive un borrador distinto de lo que el servidor tenía antes de recargar */
      Object.keys(prev.cros).forEach(g => { if (g !== conservar.grupo && ex(g) && norm(prev.cros[g]) !== norm(srvCro(g))) { S.cros[g] = prev.cros[g]; kept.push(g); } });
      if (!conservar.coords) Object.keys(prev.gm).forEach(g => { if (ex(g) && JSON.stringify(prev.gm[g].slice().sort()) !== JSON.stringify(srvGm(g).slice().sort())) { S.gm[g] = prev.gm[g]; if (kept.indexOf(g) < 0) kept.push(g); } });
      keptR = kept;
    }
  } else S.error = x.offline ? "offline" : "x";
  if (S.want && S.GD) { if (gNames().indexOf(S.want) >= 0) S.GG = S.want; S.want = null; }
  const an = S.primera; S.primera = false;
  if (S.repintar) S.repintar(an);
  return keptR;
}

/* port de gAut: pide código + justificación; devuelve {codigo,motivo,nombre} o null */
export const gAut = titulo => pedirAut(titulo, "Escribí tu código para autorizar el cambio y la justificación. Queda registrado en la hoja Modificaciones.");
const authDe = a => ({ codigo: a.codigo, motivo: a.motivo });

/* port de gPost: envía, avisa y recarga. Devuelve true si el servidor aceptó */
export async function gPost(o, okMsg, cb) {
  if (o.auth) o.auth = authDe(o.auth); // solo viajan código y motivo
  const x = await pedir(o);
  if (x.offline) { toast("Sin conexión: no se guardó"); return false; }
  if (x.error) { if (x.error !== "codigo" && x.error !== "vencido") toast(GERR[x.error] || "No se pudo guardar"); return false; }
  toast(okMsg);
  if (cb) cb(x.r);
  const kept = await cargar({ grupo: o.accion === "cronograma" ? o.grupo : o.accion === "grupo" && o.op !== "coords" ? o.nombre : null, coords: o.accion === "grupo" || o.accion === "coordinador" });
  if (kept && kept.length) toast(okMsg + ". Se conservaron tus cambios sin guardar en " + kept.join(", "));
  return true;
}

/* port de croVenGD: grupos con coordinadores activos y sin ninguna fecha desde hoy */
export function croVen() {
  const o = [], t = hoyISO(), GD = S.GD;
  if (!GD || !GD.cronos) return o;
  const act = GD.coords.filter(c => c.rol === "coord" && c.activo);
  Object.keys(GD.cronos).forEach(g => {
    const n = g === "General" ? act.filter(c => (c.grupo || "General") === "General").length : ((GD.grupos || []).find(x => x.g === g) || { coords: [] }).coords.length;
    if (n && !GD.cronos[g].some(c => c.f && c.f >= t)) o.push(g);
  });
  return o;
}

/* port de croNota */
export function croNota(c) {
  const d = fISO(c.f), t = hoyISO(), GD = S.GD;
  const n = GD && GD.precios && c.a && !GD.precios.some(x => nrm(x.n) === nrm(c.a) || (x.k || []).some(k => nrm(k) === nrm(c.a)));
  const base = d ? DIAS[d.getDay()] + (c.f < t || (c.f === t && c.h && c.h <= hora(Date.now())) ? " · ya pasó" : "") : "Sin fecha esta semana";
  return { txt: base, warn: n ? "no coincide con ninguna excursión de Precios" : "" };
}
