/* Lectura de la planilla de Google. Lo usan index.html, panel.html y qr.html. */
window.Datos = (() => {
  const ID = window.CONFIG.planilla;
  function csv(t){
    const F = []; let f = [""], q = false;
    for (let i = 0; i < t.length; i++){
      const c = t[i];
      if (q){ if (c === '"'){ if (t[i+1] === '"'){ f[f.length-1] += '"'; i++; } else q = false; } else f[f.length-1] += c; }
      else if (c === '"') q = true;
      else if (c === ",") f.push("");
      else if (c === "\n"){ F.push(f); f = [""]; }
      else if (c !== "\r") f[f.length-1] += c;
    }
    if (f.length > 1 || f[0]) F.push(f);
    const cab = (F.shift() || []).map(x => x.trim().toLowerCase());
    return F.filter(r => r.some(x => x.trim())).map(r => Object.fromEntries(cab.map((k, i) => [k, (r[i] || "").trim()])));
  }
  async function hoja(nombre){
    const ab = new AbortController(), t = setTimeout(() => ab.abort(), 12000);
    try {
      const r = await fetch(`https://docs.google.com/spreadsheets/d/${ID}/gviz/tq?tqx=out:csv&headers=1&sheet=${nombre}&_=${Date.now()}`, {cache:"no-store", signal:ab.signal});
      const x = await r.text();
      if (!r.ok || !/^"/.test(x)) throw new Error("No se pudo leer la planilla.");
      return csv(x);
    } finally { clearTimeout(t); }
  }
  /* Acepta "-26.98, -48.63" o un link largo de Google Maps */
  function ubicacion(s){
    s = String(s || "");
    const m = s.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/) || s.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/) || s.match(/(-?\d{1,2}\.\d+)\s*[,;\s]\s*(-?\d{1,3}\.\d+)/) || s.match(/(-?\d{1,2},\d+)\s*[;\s]\s*(-?\d{1,3},\d+)/);
    if (!m) return null;
    const lat = +m[1].replace(",", "."), lng = +m[2].replace(",", ".");
    return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? {lat, lng} : null;
  }
  const si = (v, def) => v ? /^(si|sí|s|x|true|verdadero|1)$/i.test(v) : def;
  const lugar = f => ({...f, ...(ubicacion(f.ubicacion) || {lat:NaN, lng:NaN}), tipo:(f.categoria || "").toLowerCase(), pulsera:si(f.pulsera, false), visible:si(f.visible, true), demo:si(f.ejemplo, false)});
  const ajustes = filas => Object.fromEntries(filas.map(f => [f.clave, f.valor]));
  const fotoOk = f => typeof f === "string" && /^https:\/\/[\w.\-\/=%?&:~+,@]+$/.test(f);
  const panelOk = u => /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(u || "") ? u : "";
  /* Escribe a través de la aplicación web de Google (Codigo.gs) */
  async function enviar(url, cuerpo){
    let r; try { r = await (await fetch(url, {method:"POST", headers:{"Content-Type":"text/plain;charset=utf-8"}, body:JSON.stringify(cuerpo)})).json(); }
    catch(e) { throw new Error(navigator.onLine === false ? "Sin internet: no se guardó. Probá de nuevo." : "No se pudo guardar. Probá de nuevo."); }
    if (!r.ok) throw new Error(r.error || "No se pudo guardar.");
    return r;
  }
  return {hoja, csv, ubicacion, lugar, ajustes, fotoOk, panelOk, enviar};
})();
