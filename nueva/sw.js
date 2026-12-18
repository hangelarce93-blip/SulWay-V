/* Service worker de SulWay v9: app instalable y sin internet. */
// Si cambia cualquier archivo de nueva/ (o se suma uno), corré: node scripts/sw-stamp.mjs (actualiza BUILD y PRECACHE)
const VERSION = "v9.0.0";
const BUILD = "2f52a4e6ff";
const CACHE = "sulway-" + VERSION + "-" + BUILD;
const PRECACHE = [
  "./",
  "css/base.css",
  "css/components.css",
  "css/gerencia.css",
  "css/gestion.css",
  "css/micontrol.css",
  "css/salidas.css",
  "css/tokens.css",
  "css/vender.css",
  "fonts/inter-latin-400-normal.woff2",
  "fonts/inter-latin-600-normal.woff2",
  "fonts/inter-latin-700-normal.woff2",
  "fonts/montserrat-latin-600-normal.woff2",
  "fonts/montserrat-latin-800-normal.woff2",
  "img/icon-192.png",
  "img/icon-512.png",
  "img/logo.png",
  "img/qr-pix.png",
  "index.html",
  "js/app.js",
  "js/core/api.js",
  "js/core/fmt.js",
  "js/core/negocio.js",
  "js/core/salidas.js",
  "js/core/store.js",
  "js/core/tel.js",
  "js/ui/auth.js",
  "js/ui/dom.js",
  "js/ui/envio.js",
  "js/ui/gerencia.js",
  "js/ui/gestion/base.js",
  "js/ui/gestion/coords.js",
  "js/ui/gestion/grupos.js",
  "js/ui/gestion/index.js",
  "js/ui/gestion/mas.js",
  "js/ui/gestion/precios.js",
  "js/ui/historial.js",
  "js/ui/intro.js",
  "js/ui/login.js",
  "js/ui/mensajes.js",
  "js/ui/micontrol.js",
  "js/ui/salidas.js",
  "js/ui/tablero.js",
  "js/ui/tutorial.js",
  "js/ui/vender.js",
  "manifest.webmanifest"
];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(PRECACHE.map(u => c.add(new Request(u, { cache: "no-cache" }))))).then(() => self.skipWaiting()));
});

/* borra solo las versiones viejas de esta app: el origen github.io lo comparten los otros sitios del dueño */
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("sulway-") && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // script.google.com y demás: solo red
  e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
    return res;
  }).catch(() => req.mode === "navigate" ? caches.match("index.html") : Response.error())));
});
