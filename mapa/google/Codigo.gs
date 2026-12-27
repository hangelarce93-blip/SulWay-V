/* Mapa SulWay: guarda en la planilla lo que se carga desde el panel.
   1) Cambiá la CLAVE.  2) Implementar > Nueva implementación > Aplicación web
      (Ejecutar como: Yo · Quién tiene acceso: Cualquier persona).
   3) Pegá la URL que termina en /exec en la hoja Ajustes, fila panel_url. */
const CLAVE = "CAMBIAR";            // tu clave: 8 caracteres o más
const CLAVE_COORDINADORES = "";     // opcional: otra clave que solo permite marcar el punto de encuentro

const PLANILLA = "1Cfxr1ZWZUKqVpWZ7QY4_q0NGKpIfqaB47FplmY3-cW4";
const CARPETA_FOTOS = "Mapa SulWay · Fotos";

function doGet() { return salida({ok: true, listo: CLAVE.length >= 8}); }

function doPost(e) {
  const candado = LockService.getScriptLock();
  try {
    const d = JSON.parse(e.postData.contents);
    if (CLAVE.length < 8) throw new Error("Falta poner la clave en el código (8 caracteres o más).");
    const total = d.clave === CLAVE;
    const coord = total || (CLAVE_COORDINADORES.length >= 8 && d.clave === CLAVE_COORDINADORES);
    if (!coord) { Utilities.sleep(1500); throw new Error("Clave incorrecta."); }
    candado.waitLock(15000);
    if (d.accion === "punto") return salida(guardarFila("Encuentro", d.datos, ["nombre", "nota", "lat", "lng", "ts", "vence"]));
    if (d.accion === "quitarPunto") return salida(borrarFila("Encuentro", d.id));
    if (!total) throw new Error("Esta clave solo permite marcar el punto de encuentro.");
    if (d.accion === "probar") return salida({ok: true});
    if (d.accion === "lugar") {
      if (d.foto) d.datos.foto = guardarFoto(d.foto, d.datos.nombre);
      return salida(guardarFila("Lugares", d.datos, ["nombre", "categoria", "icono", "ubicacion", "beneficio", "recomienda", "horario", "info", "pulsera", "visible", "ejemplo", "foto"]));
    }
    if (d.accion === "borrarLugar") return salida(borrarFila("Lugares", d.id));
    if (d.accion === "link") return salida({ok: true, link: abrirLink(d.link)});
    throw new Error("Acción desconocida.");
  } catch (err) {
    return salida({ok: false, error: String(err.message || err)});
  } finally {
    candado.releaseLock();
  }
}

function salida(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function abrir(nombre) {
  const h = SpreadsheetApp.openById(PLANILLA).getSheetByName(nombre);
  const v = h.getDataRange().getDisplayValues();
  const cab = v[0].map(function (x) { return x.trim().toLowerCase(); });
  return {h: h, v: v, cab: cab, id: cab.indexOf("id")};
}

function guardarFila(nombre, datos, permitidos) {
  const t = abrir(nombre);
  const id = String(datos.id || "L" + Date.now().toString(36));
  let fila = -1;
  for (let i = 1; i < t.v.length; i++) if (t.v[i][t.id] === id) fila = i;
  if (fila < 0) {                                   // primera fila vacía
    fila = 1;
    while (fila < t.v.length && t.v[fila].some(function (x) { return x !== ""; })) fila++;
    if (fila >= t.h.getMaxRows()) t.h.insertRowsAfter(t.h.getMaxRows(), 20);
  }
  const vieja = t.v[fila] || [];
  const nueva = t.cab.map(function (k, i) {
    if (k === "id") return id;
    if (permitidos.indexOf(k) < 0 || datos[k] === undefined) return vieja[i] || "";
    return String(datos[k]).slice(0, 1000).replace(/^[=+]+/, "");   // nunca se guarda como fórmula
  });
  const r = t.h.getRange(fila + 1, 1, 1, nueva.length);
  r.setNumberFormat("@");
  r.setValues([nueva]);
  SpreadsheetApp.flush();
  return {ok: true, id: id};
}

function borrarFila(nombre, id) {
  const t = abrir(nombre);
  for (let i = t.v.length - 1; i > 0; i--) if (id && t.v[i][t.id] === String(id)) t.h.getRange(i + 1, 1, 1, t.cab.length).clearContent();
  SpreadsheetApp.flush();
  return {ok: true};
}

function guardarFoto(dato, nombre) {
  const m = String(dato).match(/^data:image\/jpeg;base64,([A-Za-z0-9+\/=]+)$/);
  if (!m || m[1].length > 1500000) throw new Error("La foto no es válida.");
  const c = DriveApp.getFoldersByName(CARPETA_FOTOS);
  const carpeta = c.hasNext() ? c.next() : DriveApp.createFolder(CARPETA_FOTOS);
  const f = carpeta.createFile(Utilities.newBlob(Utilities.base64Decode(m[1]), "image/jpeg", (nombre || "foto") + ".jpg"));
  f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return "https://lh3.googleusercontent.com/d/" + f.getId() + "=w800";
}

/* Links cortos de "Compartir" de Google Maps */
function abrirLink(link) {
  let u = String(link);
  for (let i = 0; i < 4; i++) {
    if (!/^https:\/\/(maps\.app\.goo\.gl|goo\.gl\/maps|(www\.|maps\.)?google\.com\/maps)/.test(u)) break;
    if (/!3d-?\d|@-?\d/.test(u)) return u;
    const r = UrlFetchApp.fetch(u, {followRedirects: false, muteHttpExceptions: true}), h = r.getHeaders();
    const sig = h.Location || h.location;
    if (!sig) break;
    u = sig;
  }
  return u;
}

/* Ejecutala una vez desde el editor para dar los permisos */
function autorizar() { abrir("Lugares"); DriveApp.getRootFolder(); UrlFetchApp.fetch("https://www.google.com", {muteHttpExceptions: true}); }
