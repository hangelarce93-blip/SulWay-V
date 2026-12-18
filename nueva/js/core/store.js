/* Almacenamiento compatible con SulWay v8.3 (claves sw7_). Nuevas claves solo con prefijo sw9_. */
const def = () => globalThis.localStorage;

export const ld = (k, d, storage = def()) => {
  try { const s = storage.getItem(k); return s ? JSON.parse(s) : d; } catch (e) { return d; }
};
export const sv = (k, v, storage = def()) => {
  try { storage.setItem(k, JSON.stringify(v)); } catch (e) { /* cuota o sin storage */ }
};

// Misma fórmula que v8.3: sin acentos, minúsculas, no alfanumérico -> "_".
export function userKey(nombre) {
  return "sw7_" + String(nombre).toLowerCase().normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "_") + "_";
}

/* Ventas o ciclos cambiados sobre lo guardado: reemplaza por id y suma lo nuevo adelante (como unshift).
   Así se escribe solo lo que cambió y no se pisa lo que guardó otra copia de la app. */
export function fusionar(guardado, cambios) {
  const L = Array.isArray(guardado) ? guardado.slice() : [], nuevos = [];
  cambios.forEach(c => { const i = L.findIndex(x => x.id === c.id); if (i < 0) nuevos.push(c); else L[i] = c; });
  return nuevos.concat(L);
}
