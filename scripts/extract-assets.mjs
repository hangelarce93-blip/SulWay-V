// Genera nueva/img/* y nueva/fonts/* a partir del index.html v8.3 y de @fontsource.
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
const require = createRequire(import.meta.url);
const {chromium} = require('playwright');
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const img = path.join(root, 'nueva/img'), fonts = path.join(root, 'nueva/fonts'), tmp = path.join(root, 'tmp');
for (const d of [img, fonts, tmp]) fs.mkdirSync(d, {recursive: true});

const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
function dataUri(name) {
  const m = html.match(new RegExp('var ' + name + '="data:image/png;base64,([^"]+)"'));
  if (!m) throw new Error('No encontré var ' + name);
  return m[1];
}
// nueva/img/logo.png es la fuente de verdad (versionado); ya no se regenera desde v8.3.
// Logo e íconos se recomprimieron después sin pérdida (oxipng + zopfli, mismos píxeles): si los íconos se
// regeneran acá quedan con los mismos píxeles pero más pesados.
fs.writeFileSync(path.join(img, 'qr-pix.png'), Buffer.from(dataUri('QR'), 'base64'));

const logoB64 = fs.readFileSync(path.join(img, 'logo.png')).toString('base64');
const browser = await chromium.launch();
for (const size of [192, 512]) {
  const page = await browser.newPage({viewport: {width: size, height: size}, deviceScaleFactor: 1});
  await page.setContent('<body style="margin:0;background:#070d0a;display:flex;align-items:center;justify-content:center;width:' + size + 'px;height:' + size + 'px">' +
    '<img src="data:image/png;base64,' + logoB64 + '" style="width:78%;height:auto"></body>');
  await page.waitForFunction(() => document.images[0].complete);
  await page.screenshot({path: path.join(img, 'icon-' + size + '.png')});
  await page.close();
}
await browser.close();

for (const pkg of ['@fontsource/inter@5.3.2', '@fontsource/montserrat@5.3.1']) {
  const out = execFileSync('npm', ['pack', pkg, '--silent'], {cwd: tmp}).toString().trim().split('\n').pop();
  execFileSync('tar', ['-xzf', out], {cwd: tmp});
  const dir = path.join(tmp, 'package-' + path.basename(out, '.tgz'));
  fs.rmSync(dir, {recursive: true, force: true});
  fs.renameSync(path.join(tmp, 'package'), dir);
}
const copies = [['fontsource-inter-5.3.2', 'inter', [400, 600, 700]], ['fontsource-montserrat-5.3.1', 'montserrat', [600, 800]]];
for (const [d, fam, ws] of copies) for (const w of ws) {
  const f = fam + '-latin-' + w + '-normal.woff2';
  fs.copyFileSync(path.join(tmp, 'package-' + d, 'files', f), path.join(fonts, f));
}
console.log('assets ok');
