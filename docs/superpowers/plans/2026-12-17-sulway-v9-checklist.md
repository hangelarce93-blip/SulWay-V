# SulWay v9 · Checklist de equivalencia con v8.3

Fecha: 18/12/2026 · Task 13, pasos 1 y 3.

Referencia: v8.3 = `index.html` de la raíz (sin tocar). v9 = `nueva/`. Autoridad sobre lo que cambia a propósito: `docs/superpowers/specs/2026-12-17-sulway-rediseno-design.md` (§ = sección de la spec).

Estados: ✅ equivalente · 🔁 cambiado a propósito (sección de la spec) · ❌ faltaba o estaba roto → corregido (F#) · ❓ decisión pendiente (dos opciones abajo) · — código muerto en v8.3.

## Cómo se verificó

1. **Lectura de los dos códigos**, función por función (lista completa de funciones y manejadores de v8.3 sacada del script).
2. **Diferencial de envíos al Apps Script** (Playwright + `tests/e2e/helpers.mjs`, mismo `URL_SCRIPT` falso y mismos fixtures): los mismos pasos en v8.3 (`/`) y en v9 (`/nueva/`), y se comparan los cuerpos `POST` completos (`deepEqual`; en ventas nuevas sin `id`/`ts`, en el ciclo sin `id`/`fin`).
   - Coordinador (6 escenarios): venta nueva completa (combo con regalo, ingreso, niño, Dinero, pago parcial, atrasada cobrada por "Otro"); hecho + regalo + comprobante + pagó el restante + cancelar con motivo + reactivar con autorización (y su `autorizar`); editar con autorización; agregar actividades (`suma`, y el texto de "Actividad nueva"); cerrar ciclo con una venta anulada (orden `guardar`, `guardar`, `ciclo`); `sync` y `salidas`. **Los 6 idénticos.**
   - Gestión (17 escenarios): `precios`, `cronograma`, pasar a la semana siguiente, `especial` (crear y quitar), `coordinador` (alta fija con grupo, alta por atractivo, comisión, apagar, reactivar con fechas), `comisiones`, `aviso`, `avisoPrueba`, `grupo` (crear copiando, coords, borrar) y copiar + correr fechas + guardar. **Los 17 idénticos** (incluido el orden de las claves).
   - `login` y `autorizar`: mismo objeto en el código (`{accion:"login",codigo}`, `{accion:"autorizar",codigo,auth:{codigo}}`); `autorizar` además capturado igual en el diferencial. `panel`: mismo formato `{accion,codigo,dias,grupo}`; el Tablero usa `grupo:"*"` (el "Todos juntos" de v8.3) y uno por grupo.
3. **Recorrido de v9 en el navegador** con los fixtures (`tests/fixtures/*.json`) en 390 px y 1440 px: coordinador (Vender, Salidas, Mi control) y gerencia (Tablero, Historial, Gestión).

## 0. Arranque, acceso, sesión y navegación

| v8.3 | v9 | Estado |
|---|---|---|
| Pantalla de carga `#splash` (1,1 s; se quita a los 4 s) | `js/ui/intro.js`: logo ≤ 1 s, una vez por día | 🔁 §4.3 |
| `window.onerror` → barra roja "Error al abrir la app… Mandale una captura de esto a Ángel" | no existía | ❌ → F8 |
| Tema claro/oscuro (`sw_tema`, `aplicarTema`, ⚙️ "Modo oscuro") | solo oscuro (`css/tokens.css`) | 🔁 §4.1 |
| Polyfills (`matches`, `closest`, `find`…) | no hacen falta | 🔁 §6.7 |
| Logo y QR Pix en base64 | `img/logo.png`, `img/qr-pix.png` | 🔁 §6.5 |
| `ld` / `sv` | `js/core/store.js` `ld`/`sv` | ✅ |
| `K = "sw7_"+slug(nombre)+"_"` | `store.js` `userKey` (misma fórmula) | ✅ §6.1 |
| `arrancar`: `COM = mkCom(ses.com) \|\| 10 %` | `js/app.js` `start`: usaba `ses.com` sin `mkCom` | ❌ → F1 |
| `arrancar`: `P = normP(sw7_precios) \|\| DEF` | `app.js` `start` (sin `normP`) + `vender.js` cae en `DEF` | ❌ → F1 |
| `arrancar`: `CRO = normCro(sw7_crof, local)` (semana por defecto si no hay fechas) | `app.js` `start`: leía `sw7_crof` crudo | ❌ → F1 |
| `arrancar`: carga `ventas`, `ciclos`, `q`, `pres`, `msgs`, `salc` | `app.js` `start`, `ui/salidas.js`, `ui/mensajes.js` | ✅ §6.1 |
| `arrancar`: borra los presentes de más de 10 días (`K+"pres"`) | no se borraban | ❌ → F1 |
| Pestañas por rol (coord: Vender/Ventas/Salidas; gerencia: Panel/Semana/Tickets/Gestión) | `app.js` `NAV`: coord Vender/Salidas + "Mi control"; gerencia Tablero/Historial/Gestión | 🔁 §4.4, §4.5 |
| `arrancar`: `flush()` + `sincronizar()` al entrar | `app.js` `start` | ✅ |
| `arrancar` (gerencia): precarga Gestión a los 2,5 s | el Tablero ya pide `gestion`; Gestión pide al abrir | 🔁 §4.5 |
| Sesión guardada `sw7_sesion` → entra directo | `app.js` `boot` | ✅ |
| Ingresar con código (`#entrar`, Enter, limpia caracteres) | `js/ui/login.js` | ✅ |
| `login`: guarda `{codigo,nombre,msg,rol,com,grupo}` | `login.js` (com con `mkCom`) | ✅ |
| Errores de login: vencido / incorrecto / "la primera vez necesitás internet" | `login.js` | ✅ |
| Modo prueba (`DEMO`) | `core/api.js` `DEMO`, `login.js` | ✅ |
| Salir: no deja si hay cambios sin subir | `app.js` `salir` (Mi control; encabezado en gerencia) | ✅ |
| `expulsar` (código inactivo / vencido) | `app.js` `expulsar` | ✅ |
| Encabezado: logo, nombre, punto de estado (y "v8.3") | `app.js` `build` (sin número de versión) | ✅ |
| `dot` coordinador: "N por subir" / "Guardado en la nube" / "Sin internet" | `app.js` `dot` (+ "N sin subir · revisá") | ✅ / 🔁 §6.2 |
| `dot` gerencia: "Conectado" / "Sin internet" | decía "Guardado en la nube" | ❌ → F7 |
| `go(v)`: cambia de pantalla y sube al principio | `app.js` `go` | ✅ |
| Salir de Vender editando/agregando → se limpia el formulario | v9 conservaba el modo edición (y podía pisar un pago marcado después) | ❌ → F5 |
| Salir de Gestión con precios sin guardar → "Tenés precios sin guardar en Gestión" | v9 los descartaba sin avisar | ❌ → F4 |
| `pintarAv12`: aviso de las 12 (martes a sábado antes de las 12) | `vender.js` `av12` (en el paso Pago) | ✅ |

## 1. Vender

| v8.3 | v9 (`nueva/js/ui/vender.js`) | Estado |
|---|---|---|
| Nombre y apellido obligatorio | paso 1 | ✅ |
| Hotel: botones de `HOT` (`sw7_hot`) + "+ Otro" (`renderHot`, `hotelVal`, `setHotel`) | `hotChips`, clic `hot` | ✅ |
| `addHotel`: hotel nuevo queda en `sw7_hot` | `guardar` | ✅ |
| Habitación obligatoria | "Lo completo después" | 🔁 §4.4 |
| Teléfono obligatorio + `normTel`/`fmtTel`/`pais`/`telHint` | `core/tel.js` + `telHint`; puede quedar pendiente | 🔁 §4.4 |
| Personas: adultos / niños / +60, tope 40, mínimo 1 (`pax.onclick`) | clic `pax` | ✅ |
| Personas bloqueadas si hay excursiones ya realizadas (`hasLock`) | `hasLock` + aviso | ✅ |
| Grilla de excursiones/combos e ingresos (`renderGrid`) | paso 2 `itemBtn` | ✅ |
| `etiquetaDia` (fecha/hora, "Ya salió", "Sin fecha esta semana · tocá para cargarla igual", varios días) | `etiquetaDia` | ✅ |
| `etiquetaPrecio` (adulto/niño/+60, precio único, "Sin precio aún", 🔒) | `precioTxt` | ✅ |
| Especiales vigentes ("Especial hasta dd/mm") y regalo del combo | `itemBtn` | ✅ |
| `onGrid`: elegir/quitar; realizada no se quita; sin precio avisa; sin fecha → `pedirPasada` | clic `item` | ✅ |
| `pedirPasada`: cargar una excursión que ya salió con fecha ≤ hoy | `pedirPasada` | ✅ |
| `fly` / pulso del total | transiciones CSS | 🔁 §4.1, §4.2 |
| `total` / `upd` (total con personas) | `total`, `totHtml` | ✅ |
| `renderFechas`: fecha de cada salida en edición autorizada | `fechasEdit` | ✅ |
| Pago Pix / Dinero / Tarjeta | paso 3 "Cómo paga" | ✅ |
| ¿Pagó? todo / una parte (monto) / todavía no | paso 3 | ✅ |
| Pix: QR, monto a cobrar, copiar llave `10201665000117` | `pixBox`, clic `copiar` | ✅ |
| Venta atrasada (fecha ≤ hoy, ayer por defecto, ¿quién cobró la seña? Yo/Oficina/Otro) | paso 3 "Más opciones" | ✅ §4.4 |
| Primer contacto al guardar (`K+"pc"`, encendido por defecto) | "Más opciones" | ✅ §4.4 |
| Validación al guardar (todos los faltantes juntos) | `validar1/2/3`, por paso | 🔁 §6.4 (tel/hab §4.4) |
| `guardar`: arma la venta y la manda a la cola | `guardar` | ✅ (diferencial: idéntico) |
| Después de guardar: aviso, formulario limpio, primer contacto o "Actividad nueva" a los 250 ms | igual; sin teléfono no abre WhatsApp | ✅ / 🔁 §4.4 |
| Al guardar una edición va a Ventas | va a Mi control | 🔁 §4.4 |
| Barras "Editando…" / "Agregando…" con Salir | `banner`, clic `salirEd` | ✅ |
| `resetForm` | `nuevo()` | ✅ |
| `marcar` (.bad) + scroll al primer error | `avisar` | ✅ |
| `agregarA`: agregar actividades a un pasajero (`suma`, sin primer contacto) | `agregarA` | ✅ (diferencial: idéntico) |

## 2. Ventas → Mi control

| v8.3 | v9 (`nueva/js/ui/micontrol.js`) | Estado |
|---|---|---|
| Filtros Ciclo actual / Hoy (Todas solo desde ⚙️) | Ciclo / Hoy / Todas siempre | 🔁 §4.4 |
| KPIs Vendido (n), Cobrado, Sin cobrar, Comisión neta | `pintarKpis` | ✅ |
| Contador en la pestaña Ventas (`badge`) | no hay pestaña Ventas | 🔁 §4.4 |
| `card`: estado de pago, hotel/hab/pax, teléfono (wa.me), hora, editada (autorizó), atrasada, método, ítems con fechas y "cargada después de salir", regalo, comprobante, total y comisión, motivo | `card` | ✅ |
| Menú ⋮ (`closeMenus`) | acciones a la vista en cada venta | 🔁 §4.4 |
| Marcar: pagó todo / pagó el restante (`pagoRestante`) | `pagoRestante` | ✅ (diferencial) |
| Cuadro de pago (`pagoOv`) | `pagoOv` | ✅ |
| Comprobante (`toggleComp`), regalo (`toggleMo`), realizada (`toggleDone`) | ídem | ✅ (diferencial) |
| Editar venta con código (`editar`, `cargarEdicion`, `pedirAut`) | `vender.editar`, `ui/auth.js` `pedirAut` | ✅ (diferencial) |
| Cancelar venta con motivo (`cancelar`) | `cancelar` | ✅ (diferencial) |
| Reactivar con autorización (`reactivar`) | `reactivar` | ✅ (diferencial) |
| Primer contacto desde la venta | `mensajes.abrirPrimer` | ✅ |
| Agregar actividades | `vender.agregarA` | ✅ |
| Ventas ya vistas atenuadas (`seen`) | no | 🔁 §4.1 |
| — (nuevo) "Faltan datos" y completar tel/hab | `completar` | §4.4 |

## 3. Cerrar ciclo y Pagos

| v8.3 | v9 (`micontrol.js`) | Estado |
|---|---|---|
| `cerrarCiclo`: resumen (ventas, excursiones, vendido, comisión, sin cobrar, neta / queda debiendo, avisos) | `cerrarCiclo` | ✅ |
| Confirmar: ciclo `{id,ini,fin,n,vendido,cobrado,pend,com,neta,exc,uni,tipo,valor}`, `cicloId` en cada venta, sube | ídem | ✅ (diferencial: idéntico y en el mismo orden) |
| `drawPagos`: total recibido y ciclos cerrados | `pintarCiclos` | ✅ |
| `trend` (vs. ciclo anterior) | `trend` | ✅ |
| `chart` (8 ciclos) + tocar una barra | `chart` + clic `.mc-bar` | ✅ |
| Inventario de pagos | `pintarCiclos` | ✅ |

## 4. Salidas

| v8.3 | v9 (`nueva/js/ui/salidas.js`, `js/core/salidas.js`) | Estado |
|---|---|---|
| `cargarSalidas`: `{accion:"salidas",codigo,desde:lunes}`, guarda `salc`, cronograma y grupo | `cargar` | ✅ (diferencial) |
| Sin conexión: avisos con la hora de los datos | `pintarLista` | ✅ |
| Mis pasajeros / Salida completa (`entradas`) | `mode`, `todas` | ✅ |
| ↻ Actualizar | `#sl-ref` | ✅ |
| Nota "Cronograma del grupo…" | `pintarLista` | ✅ |
| `cardsMinimo`: total de la semana por excursión, mínimo, barra, "Faltan N", tus pasajeros | `tile`: una tarjeta por salida con todo eso | 🔁 §4.4 |
| "Todavía no hay datos de los otros coordinadores" | — (la tarjeta muestra lo que hay) | 🔁 §4.4 |
| `grupos`: por fecha + excursión; las que ya salieron al final | `grupos` + `buckets`: Hoy → Mañana → Próximos días; "Ya salieron" plegado | 🔁 §4.4 |
| Lista: Hoy/Mañana/Ya salió, pax, presentes | `tile` | ✅ |
| `drawDetalle`: hoja hotel/coordinador/pax, conteo con barra, horario, mensaje a todos, compartir, lista por hotel, presentes, WhatsApp, regalo, "sin teléfono" | `pintarDetalle` (+ completar datos §4.4) | ✅ |
| Marcar presente (`pres`, `pkey`) | igual (misma clave) | ✅ |
| Horario de salida (`shora`) compartido con el mensaje | dos `shora` separados (Salidas y mensaje) | ❌ → F3 |
| WhatsApp individual: el día de la salida abre "No te vemos" | abría "Recordatorio" | ❌ → F2 |
| Mensaje a todos con teléfono ("Recordatorio") | `#sl-all`, `data-wa` | ✅ |
| Compartir lista (`navigator.share` / portapapeles) | `compartir` | ✅ |
| `textoLista` | `textoLista` (mismo texto) | ✅ |

## 5. Mensajes de WhatsApp

| v8.3 | v9 (`nueva/js/ui/mensajes.js`) | Estado |
|---|---|---|
| `plantilla`, `valores`, `llenar`, `hrDe`, `yo`, `ventaDe` | ídem | ✅ |
| `abrirMsg`: recordatorio / no te vemos, varios con Saltar y contador | `abrir` | ✅ |
| `pintMsg`: tipos, horario, texto, guardar texto (por excursión, `__pc`, `__su`; `K+"msgs"`) | `abrir` → `pint` | ✅ |
| Abrir WhatsApp (`wa.me`, `window.open` o navegación) | `#mgo` | ✅ |
| `itinerario`, `txtPago`, `valoresPC`, `abrirPrimer` | ídem | ✅ |
| `valoresSU`, `abrirSuma` | ídem | ✅ (diferencial: mismo texto) |

## 6. Nube: cola y sincronización

| v8.3 | v9 | Estado |
|---|---|---|
| `post` (text/plain + JSON, mismo `URL_SCRIPT`) | `core/api.js` `post` | ✅ |
| `push` (una por tipo+id; conserva la autorización previa) | `createQueue().push` | ✅ |
| `enviarVenta` / `enviarCiclo` | `ui/envio.js`, `micontrol.js` | ✅ |
| `flush`: en orden; código inactivo/vencido expulsa | `flush` | ✅ |
| Rechazo (`autorizacion`, `justificacion`, `motivo`, `permiso`, `datos`): se descartaba | queda en la cola, "No se pudo subir" + Reintentar | 🔁 §6.2 |
| Respuesta: `r.com` → `setCom`; `r.ciclo` → actualiza el ciclo local | `app.js` `onReply` | ✅ |
| Reintento cada 15 s y al volver internet | `app.js` `once` | ✅ |
| `sincronizar` cada 5 min (visible) y al volver a la app | `app.js` `once` | ✅ |
| `sincronizar`: com, msg, precios (sin pisar una venta a medias), cronograma + aviso de cambio de grupo, hoteles (unión), ventas (sin pisar pendientes), ciclos | `app.js` `sincronizar` | ✅ (diferencial `sync`) |
| `setCom` + aviso "Tu comisión ahora es…" | `app.js` `setCom` | ✅ |
| `formOcupado` | `vender.js` `ocupado` | ✅ |

## 7. ⚙️ Herramientas (coordinador)

| v8.3 | v9 | Estado |
|---|---|---|
| Modo oscuro | solo oscuro | 🔁 §4.1 |
| Cerrar ciclo | Mi control → Cerrar ciclo | 🔁 §4.4 |
| Pagos y ciclos cerrados | Mi control → Ciclos cerrados | 🔁 §4.4 |
| Ver todas las ventas | Mi control → filtro Todas | 🔁 §4.4 |
| — (nuevo) Ver tutorial, WhatsApp de la oficina, Salir | Mi control | §4.4, §4.7 |

## 8. Panel (gerencia) → Tablero + Historial

| v8.3 | v9 (`nueva/js/ui/tablero.js`, `historial.js`) | Estado |
|---|---|---|
| `panelDatos` `{accion:"panel",codigo,dias,grupo}` con caché (`PC`) | Tablero (`dias:-1`, `grupo:"*"` y por grupo, `sw9_tablero`); Historial (`memo`, `sw9_hist`) | ✅ |
| Períodos Esta semana / 7 / 30 / Todo | Tablero = esta semana; Historial = 7 / 30 / Todo | 🔁 §4.5 |
| `chipsGrupo` (grupos + Todos juntos) | Historial; el Tablero muestra una fila por grupo | ✅ / 🔁 §4.5 |
| KPI Vendido (n) | Historial; Tablero (vendido esta semana) | ✅ |
| KPI Cobrado | no se muestra | ❓ D1 |
| KPI Sin cobrar | Tablero sin pagos pendientes (§4.5); Historial tampoco | 🔁 §4.5 / ❓ D1 |
| KPI Comisiones, Pasajeros, Excursiones vendidas | Historial (pasajeros también en el Tablero) | ✅ |
| Por coordinador: ventas, cobrado, sin cobrar, comisión | Historial "Por coordinador" (ventas y comisión) | ✅ / ❓ D1 |
| Qué vendió cada uno (excursiones y tickets) | Tablero: esta semana, por grupo. Historial: faltaba | ❌ → F6 |
| Atracciones más vendidas | Historial | ✅ |
| Cierres de ciclo recientes (vendido, sin cobrar, comisión, neta) | Historial (sin "Sin cobrar") | ✅ / ❓ D1 |
| Sin conexión / no se pudo cargar | con los últimos datos guardados + Reintentar | ✅ |

## 9. Semana (gerencia) → Tablero

| v8.3 | v9 (`tablero.js`) | Estado |
|---|---|---|
| `drawSemana` `{accion:"semana",codigo}` | `pedirTodo` | ✅ |
| Excursiones que quedan: pax / mín., barra, "Faltan N", A/N/S y por coordinador, grupo | tarjeta 2 (+ "Mover fecha") | ✅ §4.5 |
| ↻ y "Al momento · hh:mm" | "Actualizar" y "Actualizado hh:mm" | ✅ |
| Enviar por WhatsApp (`texto`) | tarjeta 4 | ✅ |
| Estado del aviso automático (`ultTxt`) | tarjeta 4 `avisoTxt` | ✅ |

## 10. Tickets (gerencia) → Tablero

| v8.3 | v9 (`tablero.js`) | Estado |
|---|---|---|
| Tickets vendidos (total) | tarjeta 3 "N tickets en total" (esta semana) | ✅ |
| Monto en tickets | no se muestra | ❓ D2 |
| Tickets por coordinador (cantidad, detalle, monto) | tarjeta 3: grupales / individuales, sin monto | 🔁 §4.5, §4.6 / ❓ D2 |
| Por tipo de ticket (cantidad y monto) | Historial "Atracciones más vendidas" (incluye tickets y excursiones) | ❓ D2 |
| Períodos 7 / 30 / Todo para tickets | Tablero: esta semana; Historial: tickets por coordinador en "Qué vendió cada uno" (F6) | ✅ tras F6 |

## 11. Gestión

| v8.3 | v9 (`nueva/js/ui/gestion/*.js`) | Estado |
|---|---|---|
| `cargarGestion` `{accion:"gestion",codigo}` + `normP` | `base.js` `cargar` | ✅ |
| `gPost` (código, errores `GERR`, recarga) | `base.js` `gPost` | ✅ (diferencial: 17 iguales) |
| `gAut` | `base.js` `gAut` | ✅ |
| Aviso de cronograma vencido (`croVenGD`) | `base.js` `croVen` + botón "Cargar" | ✅ |
| 7 pestañas (Precios, Especiales, Cronograma, Avisos, Comisión fija, Coordinadores, Registro) | 4 apartados: Coordinadores · Grupos y cronogramas · Precios (lista, especiales, comisiones) · Más (avisos, registro) | 🔁 §4.5 |
| Precios sin guardar al cambiar de pestaña (`confirmarSalir`); comisiones sin guardar | `index.js` `ir` | ✅ |
| **Precios:** editar adulto/niño/+60 (0 = sin precio), quitar, agregar (`nuevaExcursion`), guardar (`precios`) | `precios.js` | ✅ (diferencial) |
| **Especiales:** lista (vigentes primero), quitar, nuevo (`nuevoEspecial`) | `precios.js` `esp`, `nuevoEspecial` | ✅ (diferencial) |
| **Cronograma:** chips de grupos; General y quién lo usa | `grupos.js` | ✅ |
| Grupo nuevo (`grupoNuevo`, copiar de) | `grupoNuevo` | ✅ (diferencial) |
| Coordinadores del grupo: marcar y guardar; eliminar grupo | `click` `gmsave` / `gdel` | ✅ (diferencial) |
| Filas excursión / mín. / fecha / hora + `croNota` (ya pasó, no coincide con Precios); agregar y quitar filas | `row`, `input` | ✅ |
| Correr fechas (`correrFechas`), copiar de otro grupo (`copiarCrono`) | `correr`, `copiar` | ✅ (diferencial) |
| Guardar cronograma; pasar a la semana siguiente (`semanaSig`) | `guardar` | ✅ (diferencial) |
| **Avisos:** estado, último envío, cómo activarlo, tel y clave, guardar (`aviso`), enviar prueba (`avisoPrueba`), cómo conseguir la clave | `mas.js` | ✅ (diferencial) |
| **Comisión fija** (por atractivo, R$/% por edad): editar, R$ ↔ %, guardar (`comisiones`) | `precios.js` `com` | ✅ (diferencial) |
| **Coordinadores:** lista (activo / apagado / vencido, grupo, código, comisión, hasta) | `coords.js` `html` | ✅ |
| Nuevo coordinador temporal (`altaCoordinador`) | `alta` | ✅ (diferencial ×2) |
| Comisión (`comisionCoordinador`, `segTipo`/`pintTipo`/`usarSegTipo`) | `comision`, `usarSegTipo` | ✅ (diferencial) |
| Apagar; Reactivar (`reactivarCoordinador`, fijo sin fechas) | `click` `off`, `reactivar` | ✅ (diferencial) |
| **Registro** de modificaciones | `mas.js` | ✅ |

## 12. ⚙️ Herramientas (gerencia)

| v8.3 | v9 | Estado |
|---|---|---|
| Modo oscuro (única opción) | solo oscuro | 🔁 §4.1 |

## 13. Funciones puras (formato, fechas, negocio)

| v8.3 | v9 | Estado |
|---|---|---|
| `esc`, `fmt`, `r2`, `p2`, `dia`, `dm`, `hora`, `hoyISO`, `cap`, `fISO`, `fcorta`, `flarga`, `masDias`, `lunesISO`, `nrm`/`sinAc`, `primer`, `paxTxt` | `core/fmt.js`, `ui/dom.js` `esc` | ✅ (unit) |
| `normTel`, `fmtTel`, `pais`, `PAISES` | `core/tel.js` | ✅ (unit) |
| `DEF`, `CRO_DEF`, `HOT_DEF`, `DEFMSG` | `core/negocio.js` | ✅ |
| `numTxt`, `comTxt`, `comCorto`, `comCiclo`, `comVenta`, `unid`, `mkCom`, `porAtr`, `comisRaw`, `comis`, `pagadoDe`, `estadoPago`, `stats` | `core/negocio.js` | ✅ (unit) |
| `croIni`, `normCro`, `setCro`, `normP`, `croDe`, `ahoraHM`, `salio`, `dispAct`, `dispItem`, `fechaAct`, `cuando`, `acts`, `precioNi`, `precioMy`, `precioItem`, `aDe`, `nDe`, `sDe`, `paxDe`, `paxV`, `vigente`, `semanaSig` | `core/negocio.js`, `vender.js` | ✅ (unit) |
| `misEntradas`, `entradas`, `grupos`, `pkey`, `cuenta` | `core/salidas.js` | ✅ (unit) |
| `uid` | `ui/envio.js` | ✅ |
| `toast`, `ov`/`ovx` | `ui/dom.js` `toast`, `sheet` (hoja desde abajo) | ✅ / 🔁 §4.7 |
| `porQueNo`, `croLista`, `croVencido`, `cerrarOv` | no se llaman en v8.3 | — |

## Correcciones (❌ → F#)

| F# | Qué faltaba | Arreglo | Prueba | Commit |
|---|---|---|---|---|
| F1 | Datos guardados sin normalizar al entrar (comisión, precios, cronograma) y presentes viejos sin borrar | pendiente | pendiente | — |
| F2 | WhatsApp individual el día de la salida no abría "No te vemos" | pendiente | pendiente | — |
| F3 | Horario de salida no compartido entre Salidas y el mensaje | pendiente | pendiente | — |
| F4 | Salir de Gestión descartaba precios sin guardar | pendiente | pendiente | — |
| F5 | Salir de Vender no cerraba el modo edición/agregado | pendiente | pendiente | — |
| F6 | Historial sin "Qué vendió cada uno" | pendiente | pendiente | — |
| F7 | Estado de conexión de gerencia decía "Guardado en la nube" | pendiente | pendiente | — |
| F8 | Sin aviso cuando la app no abre (`window.onerror`) | pendiente | pendiente | — |

## Decisiones pendientes (❓)

- **D1 · Cobrado y Sin cobrar para la gerencia.** v8.3 los mostraba en el Panel (KPIs, por coordinador y en cada cierre de ciclo). La spec (§4.5) saca los pagos pendientes del *Tablero* ("son del coordinador para rendir") y pide un Historial con 7 días / 30 días / todo / ciclos cerrados, pero no dice si el Historial los muestra. Hoy la v9 no los muestra en ningún lado.
  - Opción A: dejarlo así (la gerencia ve la neta de cada ciclo cerrado, no lo pendiente).
  - Opción B: mostrar Cobrado y Sin cobrar solo en el Historial (KPIs, por coordinador y en cada cierre), nunca en el Tablero.
- **D2 · Dinero en tickets.** v8.3 tenía la pestaña Tickets con "Monto en tickets", el monto por coordinador y "Por tipo de ticket", para cualquier período. La v9 (§4.5) tiene "Tickets por coordinador" en el Tablero con grupales/individuales, solo cantidades y solo esta semana; el dinero por atracción queda en el Historial ("Atracciones más vendidas", mezclado con excursiones).
  - Opción A: dejarlo así.
  - Opción B: agregar al Historial un bloque "Tickets" del período elegido (total, monto, por tipo de ticket).

## Medición (paso 3)

Pendiente.
