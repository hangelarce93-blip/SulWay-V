/* Teléfonos: número completo, cualquier país (port de SulWay v8.3). */
export function normTel(s) {
  s = String(s || "").trim();
  if (!s) return "";
  let plus = s.charAt(0) === "+", d = s.replace(/\D/g, "");
  if (!plus && d.indexOf("00") === 0) { d = d.slice(2); plus = true; }
  if (!plus) {
    d = d.replace(/^0+/, "");
    if (d.length === 10 || d.length === 11) d = "55" + d;
    else if (d.length < 12) return null;
  }
  if (d.indexOf("54") === 0) {
    let n = d.slice(2);
    if (n.charAt(0) === "9") n = n.slice(1);
    n = n.replace(/^0/, "");
    if (n.length === 12) {
      for (let L = 2; L <= 4; L++) { if (n.substr(L, 2) === "15") { n = n.slice(0, L) + n.slice(L + 2); break; } }
    }
    if (n.length !== 10) return null;
    d = "549" + n;
  } else if (d.indexOf("55") === 0) {
    const b = d.slice(2).replace(/^0/, "");
    if (b.length !== 10 && b.length !== 11) return null;
    d = "55" + b;
  }
  if (d.length < 9 || d.length > 15) return null;
  return d;
}

export function fmtTel(d) {
  d = String(d || "");
  if (/^55\d{10,11}$/.test(d)) { const r = d.slice(4); return "+55 " + d.slice(2, 4) + " " + r.slice(0, r.length - 4) + "-" + r.slice(-4); }
  if (/^549\d{10}$/.test(d)) return "+54 9 " + d.slice(3, d.length - 8) + " " + d.slice(-8, -4) + "-" + d.slice(-4);
  return "+" + d;
}

const PAISES = {"55":"Brasil","549":"Argentina","56":"Chile","598":"Uruguay","595":"Paraguay","591":"Bolivia","51":"Perú","57":"Colombia","58":"Venezuela","593":"Ecuador","52":"México","1":"EE.UU./Canadá","34":"España","351":"Portugal","39":"Italia"};
export function pais(d) {
  d = String(d || "");
  for (let l = 3; l >= 1; l--) { if (PAISES[d.slice(0, l)]) return PAISES[d.slice(0, l)]; }
  return "";
}
