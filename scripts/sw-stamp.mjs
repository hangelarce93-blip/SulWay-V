// Recalcula BUILD en nueva/sw.js (hash de todo lo que se precachea). Uso: node scripts/sw-stamp.mjs
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';

export const NUEVA = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../nueva');

function walk(base = '') {
  return fs.readdirSync(path.join(NUEVA, base), {withFileTypes: true}).flatMap(e =>
    e.isDirectory() ? walk(base + e.name + '/') : [base + e.name]);
}

// Hash corto sobre ruta + bytes de cada archivo de nueva/ (menos sw.js), en orden.
export function computeBuild() {
  const h = crypto.createHash('sha256');
  for (const f of walk().filter(f => f !== 'sw.js').sort()) {
    h.update(f + '\0');
    h.update(fs.readFileSync(path.join(NUEVA, f)));
    h.update('\0');
  }
  return h.digest('hex').slice(0, 10);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const p = path.join(NUEVA, 'sw.js');
  const src = fs.readFileSync(p, 'utf8');
  const out = src.replace(/const BUILD = "[0-9a-f]*";/, 'const BUILD = "' + computeBuild() + '";');
  fs.writeFileSync(p, out);
  console.log('BUILD =', computeBuild());
}
