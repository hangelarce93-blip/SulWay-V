export const $ = id => document.getElementById(id);
export const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

let tt;
export function toast(msg) {
  let t = $("ts");
  if (!t) { t = document.createElement("div"); t.id = "ts"; t.className = "toast"; t.setAttribute("role", "status"); t.setAttribute("aria-live", "polite"); document.body.appendChild(t); }
  t.textContent = msg; t.classList.add("on");
  clearTimeout(tt); tt = setTimeout(() => t.classList.remove("on"), 2600);
}

// Hoja inferior en teléfono, diálogo centrado desde 900 px (CSS).
export function sheet(html, { onClose } = {}) {
  const ov = document.createElement("div");
  ov.className = "sov";
  ov.innerHTML = '<div class="sheet glass" role="dialog" aria-modal="true"><div class="grab"></div><div class="sbody">' + html + "</div></div>";
  document.body.appendChild(ov);
  let done = false;
  const onKey = e => { if (e.key === "Escape") close(); };
  function close() {
    if (done) return; done = true;
    document.removeEventListener("keydown", onKey);
    ov.remove();
    if (onClose) onClose();
  }
  ov.addEventListener("click", e => { if (e.target === ov) close(); });
  document.addEventListener("keydown", onKey);
  return { el: ov.firstChild, close };
}

export const AYUDA = {};
export const info = key => '<button type="button" class="ii" data-info="' + esc(key) + '" aria-label="Ayuda">ⓘ</button>';

document.addEventListener("click", e => {
  const b = e.target.closest && e.target.closest("[data-info]");
  if (!b) return;
  const txt = AYUDA[b.dataset.info];
  if (txt) sheet('<p>' + txt + '</p><button class="btn pri" type="button" data-x>Entendido</button>').el.querySelector("[data-x]").onclick = ev => ev.target.closest(".sov").click();
});
