# SulWay-V

La app de ventas de excursiones de SulWay. La versión actual (v8.3) es el `index.html` de la raíz:
`hangelarce93-blip.github.io/SulWay-V`.

## La versión nueva: `nueva/`

`nueva/` es SulWay v9, el rediseño: la misma app y los mismos datos, por fuera nueva. Se publica en
`hangelarce93-blip.github.io/SulWay-V/nueva/` y convive con la v8.3: usa el mismo Apps Script y las mismas claves
`sw7_*` del celular, así que se puede pasar de una a la otra sin perder ventas ni la cola pendiente.

### Publicar un cambio en `nueva/`

Cada vez que se cambia (o se suma) cualquier archivo de `nueva/`, antes de publicar hay que correr:

```
node scripts/sw-stamp.mjs
```

Ese paso actualiza `BUILD` y la lista `PRECACHE` de `nueva/sw.js`. **Si no se corre, las apps instaladas no se
actualizan:** siguen mostrando los archivos viejos guardados en el celular, sin ningún aviso. Pasa también si se edita
un archivo desde el editor web de GitHub: después hay que correr el paso y subir el `sw.js` nuevo. La prueba
automática de GitHub (Actions) falla si alguien se lo olvida.

### Pruebas

Se necesita Node 22. No hay dependencias que instalar para las unitarias:

```
node --test 'tests/unit/*.test.mjs'
```

Las de navegador usan Playwright con Chromium:

```
node --test --test-concurrency=1 --test-timeout=150000 tests/e2e/*.e2e.mjs
```

En GitHub corren solas las unitarias en cada push y pull request (`.github/workflows/tests.yml`).

### Nota para el lanzamiento

- **iPhone:** la app instalada en la pantalla de inicio puede no compartir los datos con Safari. Antes de pasar a la
  app nueva, abrí la versión vieja en Safari y esperá a que diga "Guardado en la nube": así no queda ninguna venta
  pendiente del otro lado. En Android (Chrome) la app instalada y el navegador comparten los datos.
- Cuando se use la app nueva, cerrá la pestaña de la versión vieja: si queda abierta sin usarse puede volver a escribir
  datos viejos.
