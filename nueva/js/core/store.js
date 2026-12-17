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

export function loadUser(K, storage = def()) {
  return {
    ventas: ld(K + "ventas", [], storage),
    ciclos: ld(K + "ciclos", [], storage),
    q: ld(K + "q", [], storage),
    pres: ld(K + "pres", {}, storage),
    msgs: ld(K + "msgs", {}, storage),
    salc: ld(K + "salc", null, storage),
  };
}

export function saveUser(K, part, storage = def()) {
  Object.keys(part || {}).forEach(k => sv(K + k, part[k], storage));
}
