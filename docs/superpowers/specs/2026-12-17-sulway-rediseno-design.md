# SulWay v9 · Rediseño completo — Diseño

Fecha: 17/12/2026 · Estado: borrador para aprobar

## 1. Intención

SulWay es la app con la que los coordinadores venden excursiones y tickets a los pasajeros de cada grupo, y con la que la gerencia controla las ventas, los grupos y los cronogramas. Funciona bien, pero se ve recargada, tiene todo a la vista al mismo tiempo y los coordinadores temporales (que llegan con cada grupo y la usan pocos días) no la aprenden rápido: el PowerPoint de instrucciones casi no se abre.

La v9 es un **producto nuevo por fuera**, con las **mismas funciones y los mismos datos por dentro**:

- **Coordinador:** lo que más usa (vender y salidas) adelante y simple; su control (ventas, ciclos, comisión) aparte.
- **Gerencia:** una vista profesional que muestre de un vistazo cómo está la situación *ahora*, grupo por grupo.
- **Estética profesional y fluida:** modo oscuro, vidrio translúcido sobre un fondo degradado con los colores del logo, animación de entrada cuidada, la app se siente rápida incluso en celulares baratos.

### Éxito

- Un coordinador temporal nuevo vende su primera excursión sin haber leído ninguna guía.
- La gerencia abre la app en la PC y en segundos sabe cuánto vendió cada grupo en curso y qué salidas están en riesgo de no llegar al mínimo.
- Abre rápido (instantáneo desde la segunda vez) y no se traba.

### No es

- No cambia el backend: la misma Google Sheet y el mismo Apps Script, sin tocarlo.
- No cambia las reglas de negocio (comisiones, ciclos, autorizaciones, cronogramas, avisos).
- No agrega funciones nuevas de negocio fuera de las listadas acá.

### Sería un fracaso aunque funcione

- Que se pierda una venta, o que una venta pendiente de subir quede trabada al cambiar de versión.
- Que sea más lenta o más pesada que la actual.
- Que el vidrio y las animaciones traben celulares de gama baja.
- Que el coordinador tenga que hacer más toques que hoy para una venta común.

## 2. Situación actual (v8.3)

- Un solo `index.html` (~1.470 líneas, ~254 KB) con fuentes, logo y QR Pix en base64.
- Publicado en GitHub Pages: `hangelarce93-blip.github.io/SulWay-V`, enviado por WhatsApp.
- Backend: Google Apps Script (`URL_SCRIPT`) vía `POST` con `Content-Type: text/plain` y JSON. Acciones: `login`, `sync`, `guardar`, `ciclo`, `salidas`, `autorizar`, `panel`, `semana`, `gestion`, `precios`, `especial`, `cronograma`, `grupo` (`crear`/`coords`/`borrar`), `coordinador`, `comisiones`, `aviso`, `avisoPrueba`.
- Datos locales en `localStorage` con prefijo `sw7_` y la clave por usuario `K = "sw7_<nombre>_"` (`ventas`, `ciclos`, `q` = cola de envío, `pres`, `msgs`, `salc`, `pc`), más `sw7_sesion`, `sw7_precios`, `sw7_crof`, `sw7_hot`, `sw_tema`.
- Roles: `coord` (Vender, Ventas, Salidas), `gerencia` (Panel, Semana, Tickets, Gestión), `demo`.
- Ya existen: grupos con cronograma propio y coordinadores asignados, mínimo de pasajeros por salida, comisión por %/fija/por atractivo, autorización con código de gerencia para editar/reactivar, venta atrasada, excursión que ya salió, primer contacto y mensajes de WhatsApp, cola offline.

## 3. Enfoques considerados

| Enfoque | A favor | En contra |
|---|---|---|
| **A. HTML/CSS/JS propio, varios archivos, sin framework** *(elegido)* | Lo más liviano y rápido; sin paso de compilación; GitHub Pages lo sirve tal cual; fácil de cachear para usar sin internet | Hay que ordenar el código a mano |
| B. React + Tailwind + shadcn | Componentes modernos, ecosistema | Mucho más peso; requiere compilar antes de publicar; va contra el objetivo de fluidez |
| C. Reestilizar el `index.html` actual | Menos trabajo | No permite reorganizar pantallas ni bajar peso; el pedido es un producto nuevo |

Elegido A por el usuario ("sin framework por el momento") y porque es el que mejor cumple fluidez y peso. "Moderno" se logra con CSS actual, transiciones y tipografía, no con frameworks.

## 4. Decisiones tomadas con el usuario

### 4.1 Estética

- **Solo modo oscuro.** Se elimina el modo claro y su código.
- **Fondo:** degradado de varios colores (gradient mesh) con los colores del logo: verde SulWay profundo, brillo naranja/ámbar, sobre base casi negra. Quieto o con movimiento muy lento.
- **Tarjetas de vidrio** (glassmorphism) sobre el logo y el fondo.
- **Logo** de la empresa (el actual) en la entrada y en la cabecera.
- **Tipografía:** Montserrat solo en títulos; Inter para textos y números.
- Íconos de línea finos; botones que responden al toque; transiciones suaves entre pantallas.

### 4.2 Fluidez

- Sin framework.
- El desenfoque del vidrio solo en las tarjetas principales, no en cada botón.
- Con "reducir animaciones" activado en el celular: sin animaciones y vidrio reemplazado por color sólido semitransparente.
- **Instalable como app** (manifest + service worker): ícono con el logo, abre al instante, funciona sin internet aunque se cierre el navegador.

### 4.3 Animación de entrada

- El logo aparece con una animación corta (menos de 1 s) mientras cargan los datos, y después las tarjetas entran una tras otra.
- Solo **una vez al día**; el resto de las aperturas van directo.

### 4.4 Coordinador

- **Barra inferior con 2 botones grandes: Vender y Salidas.**
- **"Mi control"** (ícono arriba a la derecha): lo que vendió (filtros Ciclo / Hoy / Todas), lo que tiene que rendir y lo que le falta cobrar, cerrar ciclo y su comisión, ciclos cerrados, volver a ver el tutorial, WhatsApp de la oficina (+55 47 9998-0338). Reemplaza al ⚙️.
- **Vender en pasos cortos** con barra de progreso, pensado para una mano. Lo visible: pasajero, hotel, personas, excursiones, ingresos, pago, total.
- **Teléfono y habitación no frenan la venta:** botón "Lo completo después" en cada uno; la venta se guarda igual, queda marcada "Faltan datos" y **aparece en Salidas igual**.
- Se puede vender sin cobrar y cobrar después (ya existe "¿Pagó?": se mantiene).
- **"Más opciones" plegado:** venta atrasada, mandar primer contacto (encendido por defecto, como hoy), aviso de las 12.
- **Salidas:** una sola página hacia abajo: **Hoy → Mañana → Próximos días**. Cada salida es una tarjeta con pasajeros, barra hasta el mínimo (verde si llega, ámbar si falta), aviso de datos faltantes ("3 pasajeros sin teléfono · 1 sin habitación", tocás y los completás) y WhatsApp a todos. Al entrar a una salida: lista por hotel, marcar presentes, WhatsApp individual, compartir lista (como hoy).

### 4.5 Gerencia

- **Tablero bento** (tarjetas de distintos tamaños; en el celular se apilan en el mismo orden):
  1. **Grupos en curso:** una fila por grupo/cronograma activo, con coordinador(es), fecha de llegada, vendido, pasajeros y tickets. Al tocar: quién vendió qué dentro del grupo.
  2. **Salidas de los próximos días:** cada excursión con pasajeros vs. mínimo, verde si sale, ámbar si está en riesgo; acceso directo para modificar esa salida en su cronograma.
  3. **Tickets por coordinador:** separando grupales e individuales.
  4. **Enviar resumen por WhatsApp** (ya existe).
- Sin comparación con la semana anterior en el tablero. Los **pagos pendientes no** van en el tablero (son del coordinador para rendir).
- **Historial** como información secundaria: 7 días, 30 días, todo, ciclos cerrados.
- **Gestión** en 4 apartados:
  - **Coordinadores:** alta (código = fecha de nacimiento, fechas desde/hasta, grupo, comisión), comisión, apagar, reactivar.
  - **Grupos y cronogramas:** grupos, sus coordinadores, fechas, horas, mínimos, copiar, correr fechas, pasar a la semana siguiente.
  - **Precios:** lista, precios especiales, comisión por atractivo.
  - **Más:** avisos de WhatsApp y registro de modificaciones.
- Contexto de negocio: cada empresa llega en su propia fecha; un código nuevo corresponde a un cronograma nuevo (grupo); los coordinadores fijos se suman a esos cronogramas; las ventas son del coordinador que vino con el grupo, o de los fijos cuando SulWay hace de receptivo.

### 4.6 Grupal o individual

- Regla sin datos nuevos: **un ticket (ingreso) con fecha en el cronograma del grupo es grupal** (salen juntos, ej. Cristo Luz con 20+ pax); **sin fecha es individual** (cada uno va por su cuenta, ej. Acuario). Las excursiones (`c:"E"`) son siempre grupales.

### 4.7 Ayuda

- **ⓘ** junto a las acciones que confunden (cerrar ciclo, combo, tipo de pago, ¿pagó?, correr fechas, etc.): al tocar, cartel desde abajo con 1-2 líneas. Siempre disponible.
- **Tutorial** la primera vez que se entra con un código, con "Saltar" y repetible desde Mi control:
  - Coordinador, 5 tarjetas (basadas en el PowerPoint): cargá al pasajero (si te falta teléfono o habitación, seguí igual) · elegí qué compró (el total se suma solo) · cobrá y guardá (Pix, dinero o tarjeta; se puede guardar sin cobrar) · Salidas (cuántos van y quiénes subieron) · Mi control (ventas, rendir, cierre de ciclo).
  - Gerencia, 3 tarjetas.

### 4.8 Lanzamiento

- Se construye en la rama de trabajo, en la carpeta `nueva/`. Se publica por pull request a `main` → queda en `hangelarce93-blip.github.io/SulWay-V/nueva/`. La versión actual sigue en el link principal.
- Cuando el usuario la aprueba, otro pull request la pasa al link principal.
- Al terminar cada etapa se pasa `/simplify` para quitar código sobrante.

## 5. Restricciones

- El backend no se toca: mismas acciones, mismos formatos de envío y respuesta que v8.3.
- GitHub Pages estático; sin paso de compilación obligatorio.
- Español rioplatense con voseo, como hoy.
- Celulares Android de gama baja/media y iPhone; también PC (gerencia).

## 6. Decisiones del constructor (propuestas, se pueden corregir)

1. **Mismas claves de `localStorage` y mismos formatos de datos que v8.3** (`sw7_*`). Como `/nueva/` está en el mismo dominio, la sesión, las ventas y la cola pendiente se comparten: un coordinador puede pasar de una versión a la otra sin perder nada. `sw_tema` deja de usarse.
2. **La v9 nunca descarta una venta** por un error del servidor: si el Apps Script la rechaza, queda en la cola con un aviso visible. (La v8.3 descarta ante `datos`/`permiso`/`autorizacion`.)
3. **Riesgo a verificar en la prueba:** no sabemos si el Apps Script acepta ventas sin teléfono o sin habitación (v8.3 nunca las mandaba vacías). Se prueba con un código de prueba en `/nueva/` antes de lanzar. Si las rechaza, la alternativa es mandar el campo con un texto como "pendiente" y completarlo después; eso se decide con el usuario.
4. **Pasos de Vender:** 3 pasos (Pasajero y personas → Qué compró → Pago y confirmar), con el total siempre visible. Si en la prueba resulta lento para coordinadores con experiencia, se unen los dos primeros.
5. Fuentes Inter y Montserrat alojadas en el repo (woff2 recortadas a los caracteres latinos), no desde Google Fonts. Logo y QR Pix como archivos de imagen, no base64.
6. Estructura de archivos dentro de `nueva/`: `index.html`, `manifest.webmanifest`, `sw.js`, `css/` (tokens, base, componentes), `js/` (módulos por pantalla: api, datos, vender, salidas, mi-control, tablero, historial, gestión, tutorial, ayuda), `img/`, `fonts/`. Módulos ES nativos, sin compilar.
7. Navegadores objetivo: Chrome Android y Safari iOS de los últimos ~4 años y navegadores de escritorio actuales. Donde no haya `backdrop-filter`, vidrio como color sólido semitransparente.
8. El service worker usa caché versionada: al publicar una versión nueva, la app se actualiza sola en la siguiente apertura.
9. El aviso del día anterior en Salidas aparece desde el día previo a la salida; se ve en la tarjeta de esa salida.
10. Los textos de los ⓘ y del tutorial los escribe el constructor y los revisa el usuario.

## 7. Qué queda para el plan de implementación

- Orden de las etapas (sugerido: base visual y estructura → login, entrada y tutorial → Vender → Salidas → Mi control → tablero e historial de gerencia → Gestión → app instalable → prueba y lanzamiento).
- Equivalencia función por función con v8.3 para no perder ninguna (lista de verificación).
- Cómo probar cada pantalla en celular y PC antes de publicar.
