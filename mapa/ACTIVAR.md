# Activar el panel y el punto de encuentro en vivo (una sola vez, unos 5 minutos)

Conviene hacerlo desde una computadora, con la misma cuenta de Google dueña de la planilla.

1. Entrá a https://script.new
2. Borrá lo que aparece y pegá todo el contenido de [`google/Codigo.gs`](google/Codigo.gs).
3. En la línea `const CLAVE = "CAMBIAR";` poné tu clave (8 caracteres o más). Guardá con Ctrl+S.
4. Arriba elegí la función **autorizar** y tocá **Ejecutar**. Google pide permisos: elegí tu cuenta, **Configuración avanzada**, **Ir a… (no seguro)**, **Permitir**. Ese aviso sale porque el código es tuyo y Google no lo revisó.
5. **Implementar** → **Nueva implementación** → engranaje → **Aplicación web**. Ejecutar como: **Yo**. Quién tiene acceso: **Cualquier persona**. Tocá **Implementar**.
6. Copiá la URL que termina en `/exec` y pegala en la planilla: hoja **Ajustes**, fila **panel_url**, columna **valor**.

Listo: `panel.html` te pide la clave y guarda con un toque.

- La clave queda solo en tu proyecto de Google. No la escribas en la planilla ni en GitHub.
- Para cambiar la clave: editá el código y después **Implementar** → **Administrar implementaciones** → lápiz → Versión: **Nueva versión**. La URL no cambia.
- Para que otro coordinador solo pueda marcar el punto, poné otra clave en `CLAVE_COORDINADORES`.
