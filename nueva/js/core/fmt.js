/* Formato y fechas (port de SulWay v8.3). Fechas en hora local. */
export const DIAS = ["Domingo","Lunes","Martes","Miércoles","Jueves","Viernes","Sábado"];
export const D3 = ["dom","lun","mar","mié","jue","vie","sáb"];

export const r2 = n => Math.round(n * 100) / 100;
export const p2 = n => { n = String(n); return n.length < 2 ? "0" + n : n; };

export function fmt(n) {
  n = r2(n);
  const abs = Math.abs(n);
  const [ent, dec] = abs.toFixed(2).split(".");
  const miles = ent.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const s = dec === "00" ? miles : miles + "," + dec;
  return (n < 0 ? "−" : "") + "R$ " + s;
}

export const dia = ts => { const d = new Date(ts); return d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate()); };
export const dm = ts => { const d = new Date(ts); return p2(d.getDate()) + "/" + p2(d.getMonth() + 1); };
export const hora = ts => { const d = new Date(ts); return p2(d.getHours()) + ":" + p2(d.getMinutes()); };
export const hoyISO = (now = Date.now()) => dia(now);
export const ddmm = f => f ? f.slice(8, 10) + "/" + f.slice(5, 7) : "";
export const cap = s => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;

export function fISO(f) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(f || "");
  return m ? new Date(+m[1], m[2] - 1, +m[3]) : null;
}
export function masDias(iso, n, now = Date.now()) {
  const d = fISO(iso) || new Date(now);
  d.setDate(d.getDate() + n);
  return dia(d.getTime());
}
export function lunesISO(now = Date.now()) {
  const t = new Date(now);
  t.setHours(12, 0, 0, 0);
  t.setDate(t.getDate() - ((t.getDay() + 6) % 7));
  return dia(t.getTime());
}
export function fcorta(f) { const d = fISO(f); return d ? D3[d.getDay()] + " " + p2(d.getDate()) + "/" + p2(d.getMonth() + 1) : ""; }
export function flarga(f) { const d = fISO(f); return d ? DIAS[d.getDay()].toLowerCase() + " " + p2(d.getDate()) + "/" + p2(d.getMonth() + 1) : ""; }

const NRM = new Map(); // nrm es pura y se llama cientos de veces con los mismos pocos nombres
export function nrm(s) {
  const k = String(s || "");
  let v = NRM.get(k);
  if (v === undefined) {
    v = k.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();
    if (NRM.size > 2000) NRM.clear();
    NRM.set(k, v);
  }
  return v;
}
export const primer = n => String(n || "").trim().split(/\s+/)[0] || "";

export const pl = (n, s, p) => n + " " + (n === 1 ? s : p);

export function paxTxt(A, N, S) {
  const s = [];
  if (A) s.push(A + (A === 1 ? " adulto" : " adultos"));
  if (N) s.push(N + (N === 1 ? " niño" : " niños"));
  if (S) s.push(S + (S === 1 ? " mayor de 60" : " mayores de 60"));
  return s.join(" + ") || "1 pax";
}
