# SulWay v9 · Checklist de equivalencia con v8.3

Fecha: 18/12/2026 · Task 13, pasos 1 y 3.

Referencia: v8.3 = `index.html` de la raíz (sin tocar). v9 = `nueva/`. Autoridad sobre lo que cambia a propósito: `docs/superpowers/specs/2026-12-17-sulway-rediseno-design.md` (§ = sección de la spec).

Estados: ✅ equivalente · 🔁 cambiado a propósito (sección de la spec o decisión) · ❌ faltaba o estaba roto → corregido (F#) · ❓ decisión pendiente (resueltas al final) · — código muerto en v8.3.

## Resumen

170 filas (funciones y acciones de v8.3). Una fila puede llevar dos marcas (por ejemplo "✅ / 🔁").

| Estado | Filas |
|---|---|
| ✅ equivalente | 125 |
| 🔁 cambiado a propósito | 35 (incluye las decisiones D1 y D3) |
| ❌ faltaba → corregido | 14 filas, 9 correcciones (F1–F9; F9 = decisión D2) |
| ❓ decisión pendiente | 0 (D1–D3 resueltas, ver abajo) |
| — código muerto en v8.3 | 1 |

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
| `window.onerror` → barra roja "Error al abrir la app… Mandale una captura de esto a Ángel" | `index.html` (script clásico) hasta que `app.js` `boot` pone `__swok`; antes no existía | ❌ → F8 corregido |
| Tema claro/oscuro (`sw_tema`, `aplicarTema`, ⚙️ "Modo oscuro") | solo oscuro (`css/tokens.css`) | 🔁 §4.1 |
| Polyfills (`matches`, `closest`, `find`…) | no hacen falta | 🔁 §6.7 |
| Logo y QR Pix en base64 | `img/logo.png`, `img/qr-pix.png` | 🔁 §6.5 |
| `ld` / `sv` | `js/core/store.js` `ld`/`sv` | ✅ |
| `K = "sw7_"+slug(nombre)+"_"` | `store.js` `userKey` (misma fórmula) | ✅ §6.1 |
| `arrancar`: `COM = mkCom(ses.com) \|\| 10 %` | `js/app.js` `start` (antes usaba `ses.com` sin `mkCom`) | ❌ → F1 corregido |
| `arrancar`: `P = normP(sw7_precios) \|\| DEF` | `app.js` `start` con `normP` (antes crudo) + `vender.js` cae en `DEF` | ❌ → F1 corregido |
| `arrancar`: `CRO = normCro(sw7_crof, local)` (semana por defecto si no hay fechas) | `app.js` `start`: `normCro(sw7_crof, false)` (F1); sin la semana por defecto inventada: el login necesita internet y el `sync` corre enseguida | ❌ → F1 corregido / 🔁 D3: A |
| `arrancar`: carga `ventas`, `ciclos`, `q`, `pres`, `msgs`, `salc` | `app.js` `start`, `ui/salidas.js`, `ui/mensajes.js` | ✅ §6.1 |
| `arrancar`: borra los presentes de más de 10 días (`K+"pres"`) | `core/salidas.js` `podarPres` en `app.js` `start` (antes no se borraban) | ❌ → F1 corregido |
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
| `dot` gerencia: "Conectado" / "Sin internet" | `app.js` `dot` (antes decía "Guardado en la nube") | ❌ → F7 corregido |
| `go(v)`: cambia de pantalla y sube al principio | `app.js` `go` | ✅ |
| Salir de Vender editando/agregando → se limpia el formulario | `vender.js` `leave` (antes conservaba el modo edición y podía pisar un pago marcado después) | ❌ → F5 corregido |
| Salir de Gestión con precios sin guardar → "Tenés precios sin guardar en Gestión" | `gestion/index.js` `leave` + `app.js` `go` (también comisiones sin guardar); antes los descartaba sin avisar | ❌ → F4 corregido |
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
| Horario de salida (`shora`) compartido con el mensaje | `mensajes.js` `shora`, usado también por `salidas.js` (antes dos separados) | ❌ → F3 corregido |
| WhatsApp individual: el día de la salida abre "No te vemos" | `salidas.js` → `mensajes.abrir` sin tipo (antes abría "Recordatorio") | ❌ → F2 corregido |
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
| KPI Cobrado | no se muestra | 🔁 §4.5 ("los pagos pendientes son del coordinador para rendir"; D1: A) |
| KPI Sin cobrar | Tablero sin pagos pendientes; Historial tampoco | 🔁 §4.5 ("los pagos pendientes son del coordinador para rendir"; D1: A) |
| KPI Comisiones, Pasajeros, Excursiones vendidas | Historial (pasajeros también en el Tablero) | ✅ |
| Por coordinador: ventas, cobrado, sin cobrar, comisión | Historial "Por coordinador" (ventas y comisión) | ✅ / 🔁 §4.5 ("los pagos pendientes son del coordinador para rendir"; D1: A) |
| Qué vendió cada uno (excursiones y tickets) | Tablero (esta semana, por grupo) e Historial (período y grupo elegidos), `gerencia.js` `queVendio`; en Historial faltaba | ❌ → F6 corregido |
| Atracciones más vendidas | Historial | ✅ |
| Cierres de ciclo recientes (vendido, sin cobrar, comisión, neta) | Historial (sin "Sin cobrar") | ✅ / 🔁 §4.5 ("los pagos pendientes son del coordinador para rendir"; D1: A) |
| Sin conexión / no se pudo cargar | con los últimos datos guardados + Reintentar | ✅ |

## 9. Semana (gerencia) → Tablero

| v8.3 | v9 (`tablero.js`) | Estado |
|---|---|---|
| `drawSemana` `{accion:"semana",codigo}` | `pedirTodo` | ✅ |
| Excursiones que quedan: pax / mín., barra, "Faltan N", A/N/S y por coordinador, grupo | tarjeta 2 (+ "Mover fecha") | ✅ §4.5 |
| ↻ y "Al momento · hh:mm" | "Actualizar" y "Actualizado hh:mm" | ✅ |
| Enviar por WhatsApp (`texto`) | tarjeta 4 | ✅ |
| Estado del aviso automático (`ultTxt`) | tarjeta 4 `avisoTxt` | ✅ |

## 10. Tickets (gerencia) → Tablero + Historial

| v8.3 | v9 (`tablero.js`, `historial.js`) | Estado |
|---|---|---|
| Tickets vendidos (total) | tarjeta 3 "N tickets en total" (esta semana) | ✅ |
| Monto en tickets | Historial, bloque "Tickets": "Monto en tickets" del período y grupo elegidos (antes no se mostraba) | ❌ → F9 corregido (D2: B) |
| Tickets por coordinador (cantidad, detalle, monto) | Tablero tarjeta 3: grupales / individuales de esta semana (🔁 §4.5, §4.6); Historial "Tickets": cantidad, detalle y monto por coordinador | ❌ → F9 corregido (D2: B) |
| Por tipo de ticket (cantidad y monto) | Historial "Tickets" → "Por tipo de ticket" | ❌ → F9 corregido (D2: B) |
| Períodos 7 / 30 / Todo para tickets | Tablero: esta semana; Historial: 7 días / 30 días / Todo, por grupo o "Todos juntos" (F6, F9) | ✅ tras F6 y F9 |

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
| F1 | Datos guardados sin normalizar al entrar (comisión, precios, cronograma) y presentes viejos sin borrar | `app.js` `start`: `mkCom`, `normP`, `normCro(…, false)`; `core/salidas.js` `podarPres` | unit `salidas.test.mjs` "podarPres borra los presentes de más de 10 días…"; e2e `entrada.e2e.mjs` "al entrar normaliza lo guardado como v8.3…" | 2e27fbf |
| F2 | WhatsApp individual el día de la salida no abría "No te vemos" | `ui/salidas.js`: `mensajes.abrir` sin tipo (elige "No te vemos" el día de la salida, "Recordatorio" otro día) | e2e `salidas.e2e.mjs` "WhatsApp a un pasajero: el día de la salida abre 'No te vemos'…" | 9b81c58 |
| F3 | Horario de salida no compartido entre Salidas y el mensaje | `ui/mensajes.js` exporta `shora`; `ui/salidas.js` usa el mismo | e2e `salidas.e2e.mjs` "el horario de salida es uno solo para la salida y sus mensajes…" | 3782800 |
| F4 | Salir de Gestión descartaba precios (y comisiones) sin guardar | `app.js` `go` respeta `leave() === false`; `gestion/index.js` `leave` avisa y se queda | e2e `gestion.e2e.mjs` "salir de Gestión con precios o comisiones sin guardar avisa y no los pierde…" | ea137fa |
| F5 | Salir de Vender no cerraba el modo edición/agregado | `ui/vender.js` `leave` vuelve a una venta nueva si estaba editando o agregando | e2e `vender.e2e.mjs` "salir de Vender editando o agregando limpia el formulario…" | 21c5fd6 |
| F6 | Historial sin "Qué vendió cada uno" | `ui/gerencia.js` `queVendio` (compartido con el Tablero); `ui/historial.js` tarjeta ancha + `css/gerencia.css` `.gr-qv` | e2e `gerencia.e2e.mjs` "historial: qué vendió cada uno en el período…" | d800339 |
| F7 | Estado de conexión de gerencia decía "Guardado en la nube" | `app.js` `dot`: gerencia ve "Conectado" / "Sin internet" | e2e `shell.e2e.mjs` "gerencia no guarda nada en el celular: la barra dice Conectado o Sin internet…" | ad4438b |
| F8 | Sin aviso cuando la app no abre (`window.onerror`) | `index.html`: script clásico con la barra de v8.3 (errores de sintaxis, módulos que no cargan, fallas al arrancar; `nomodule` para navegadores viejos); `app.js` `boot` pone `__swok` | e2e `shell.e2e.mjs` "si la app no arranca, muestra la barra de error para mandarle a Ángel…" | 0e7757b |
| F9 | Historial sin el dinero de los tickets (decisión D2: B) | `ui/historial.js` `tickets`: bloque "Tickets" con total y monto, por coordinador (detalle y monto) y por tipo; `css/gerencia.css` `.gr-ht*`; mismos datos de `panel` | e2e `gerencia.e2e.mjs` "historial: tickets del período con monto, por coordinador y por tipo…" y "historial: período sin tickets lo dice…" | 40b8414 |

## Decisiones (❓ → resueltas)

- **D1 · Cobrado y Sin cobrar para la gerencia → A (queda como está).** v8.3 los mostraba en el Panel (KPIs, por coordinador y en cada cierre de ciclo). En v9 no aparecen: §4.5, "los pagos pendientes son del coordinador para rendir". Filas marcadas 🔁.
- **D2 · Dinero en tickets → B (corregido, F9).** El Historial tiene un bloque "Tickets" del período y grupo elegidos: tickets vendidos y monto, por coordinador (detalle y monto) y por tipo de ticket, como la pestaña Tickets de v8.3, con los mismos datos de `panel` (sin cambios en el servidor).
- **D3 · Semana de salidas por defecto antes del primer sync → A (queda como está).** v8.3 inventaba una semana con `croIni()`/`CRO_DEF` si no había fechas guardadas. v9 no la inventa: el login necesita internet y el `sync` corre enseguida, así que las fechas reales llegan en segundos. Fila marcada 🔁.

## Medición (paso 3)

Primer ingreso con el navegador limpio (Playwright, Chromium, 390 px, service worker habilitado), entrando con código y pasando el tutorial. Se cuentan del lado del servidor los bytes de cuerpo servidos (sin comprimir) y se estima gzip nivel 9 por archivo (GitHub Pages comprime HTML, CSS y JS; PNG y WOFF2 ya vienen comprimidos). `page.on('response')` se usó como control. Hay dos servidores de prueba:

- **Como GitHub Pages**: `ETag`, `Last-Modified` y `Cache-Control: max-age=600`; responde 304 si no cambió.
- **Local**: sin validadores, como el de las pruebas; todo pedido baja el archivo entero.

El Apps Script falso se simula dentro de la página, porque las rutas de Playwright apagan el caché HTTP.

### Después de los cambios (logo e íconos sin pérdida, pantallas de gerencia solo para la gerencia, precache con `no-cache`)

| | Coordinador | Gerencia | v8.3 |
|---|---|---|---|
| **Primera pantalla sin fuentes** (lo que pide la página, con `sw.js`) | **232.369 B (227 KB)** · gzip ≈ 121 KB | 324.420 B (317 KB) · gzip ≈ 152 KB ¹ | 260.294 B (254 KB) · gzip ≈ 131 KB |
| Primera pantalla con fuentes | 280.485 B (274 KB) · gzip ≈ 168 KB (Inter 400/600, 48 KB; las otras tres llegan por el precache) | 434.592 B (424 KB), con las 5 fuentes (110 KB) ¹ | 254 KB (fuentes en base64 adentro) |
| Precache del service worker, como GitHub Pages (27 de 46 pedidos son 304) | 209.238 B (204 KB) | igual ² | — |
| Precache, servidor local sin validadores | 487.439 B (476 KB) | igual ² | — |
| **Total del primer ingreso, como GitHub Pages** | **489.723 B (478 KB)** · gzip ≈ 310 KB | igual ² | 254 KB · gzip ≈ 131 KB |
| Total del primer ingreso, servidor local | 767.924 B (750 KB) | igual ² | 254 KB |
| Segunda visita | 0 B de cuerpo (`sw.js` responde 304; 2.284 B sin validadores) | igual | 254 KB sin caché HTTP; 304 con GitHub Pages |

¹ Sin service worker (primera pantalla de gerencia con las pantallas de gerencia bajadas por la página). Con el service worker, el precache termina antes de que la gerencia entre y esas pantallas salen de ahí, así que la página pide lo mismo que el coordinador.
² El precache baja lo mismo para los dos: todo `nueva/`, para que la app abra sin internet.

**Objetivo cumplido:** la primera pantalla del coordinador sin fuentes pesa 227 KB, por debajo de los 254 KB de v8.3. Con gzip pesa ≈ 121 KB, también por debajo de los ≈ 131 KB de v8.3. El coordinador ya no baja Tablero, Historial, Gestión ni su CSS.

### Antes de los cambios (para comparar)

| | Coordinador = Gerencia |
|---|---|
| Primera pantalla sin fuentes | 326.518 B (319 KB) · gzip ≈ 155 KB |
| Primera pantalla con fuentes | 374.634 B (366 KB) · gzip ≈ 202 KB |
| Precache (`cache: "reload"`: volvía a bajar todo) | 512.806 B (501 KB) |
| Total del primer ingreso | 887.440 B (867 KB) · gzip ≈ 538 KB |

### Qué se cambió

| Cambio | Ahorro | Commit |
|---|---|---|
| Logo e íconos recomprimidos sin pérdida (oxipng + zopfli; píxeles idénticos al decodificar con Pillow y en canvas de Chromium sobre transparente, oscuro y blanco). Se probó también WebP sin pérdida para el logo (50.930 B): los datos son idénticos, pero Chromium redondea distinto los bordes semitransparentes (±1/255), así que el logo queda en PNG | logo 66.358 → 63.113 B; icon-512 60.182 → 38.569 B; icon-192 12.566 → 8.723 B | 38cb8ee |
| Precache con `cache: "no-cache"`: revalida y recibe 304 en vez de bajar de nuevo lo que la página ya pidió | precache 501 KB → 204 KB con GitHub Pages | e0f8807 |
| Tablero, Historial, Gestión y su CSS (`gerencia.css`, `gestion.css`) con `import()` solo para la gerencia; siguen en el precache | ≈ 95 KB menos sin comprimir en la primera pantalla del coordinador | 3f546a6 |
| Fuentes: sin cambios | — | — |

Lo que más pesa ahora en la primera pantalla del coordinador es `img/logo.png` (63 KB), seguido de `vender.js` (30 KB) y `micontrol.js` (26 KB).
