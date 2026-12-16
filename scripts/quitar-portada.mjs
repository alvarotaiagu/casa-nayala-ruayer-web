// Casa Nayala · deja UNA portada (y su pie) y quita la otra y su mando.
// Uso (desde la carpeta de la web):  node scripts/quitar-portada.mjs a   (o b: la que se QUEDA)
// Después: node scripts/quitar-mando.mjs --version=horizonte|sobria
// Lo comprueba scripts/probar-quitar.mjs sobre una copia (ver README, «Quitar los mandos»).
//
// Qué hace, con las marcas que hay en el código:
//  - borra los bloques «MANDO DE PORTADA» (index.html y js/main.js) y las líneas «solo-mando-portada»;
//  - borra el bloque «PIE <la otra>» (index.html y css/estilo.css) y las líneas «solo-portada-<la otra>»;
//  - si se queda la B: pone su marcado (el HTML que exporta js/portada-b.js, leído como texto) donde estaba
//    el de la A («PORTADA A»), cambia la hoja de la portada y la precarga de la foto;
//  - borra js/portada-<otra>.js, css/portada-<otra>.css y las fotos y datos que solo usaba la otra.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const deja = (process.argv[2] || '').toLowerCase();
if (!['a', 'b'].includes(deja)) { console.error('Uso: node scripts/quitar-portada.mjs a|b  (la portada que se QUEDA)'); process.exit(2); }
const quita = deja === 'a' ? 'b' : 'a';
const Q = quita.toUpperCase(), D = deja.toUpperCase();
const L = f => path.join(RAIZ, f);
const lee = f => fs.readFileSync(L(f), 'utf8');
const escribe = (f, s) => fs.writeFileSync(L(f), s);
const existe = f => fs.existsSync(L(f));

if (!existe(`js/portada-${quita}.js`) && !lee('index.html').includes('MANDO DE PORTADA')) {
  console.error(`La portada ${Q} ya no está: no hay nada que quitar.`); process.exit(1);
}

// bloque entre la línea que abre la marca y la que la cierra (ambas incluidas)
function sinBloque(s, marca) {
  const fuera = []; let dentro = 0;
  for (const l of s.split('\n')) {
    const cierra = l.includes('/' + marca);
    const abre = !cierra && new RegExp(`(^|[^/])${marca}\\b`).test(l);
    if (abre) { dentro++; continue; }
    if (cierra) { dentro = Math.max(0, dentro - 1); continue; }
    if (!dentro) fuera.push(l);
  }
  return fuera.join('\n');
}
const sinLineas = (s, marca) => s.split('\n').filter(l => !l.includes(marca)).join('\n');
const sinMarca = (s, marca) => s
  .replace(new RegExp(`\\s*<!-- ${marca} -->`, 'g'), '')
  .replace(new RegExp(`\\s*// ${marca}$`, 'gm'), '')
  .replace(new RegExp(`\\s*/\\* ${marca} \\*/`, 'g'), '');
// las líneas que solo abren o cierran un bloque que se queda
const sinMarcasDe = (s, marca) => s.split('\n').filter(l => !new RegExp(`^\\s*(<!--|/\\*)\\s*/?${marca}\\s*(-->|\\*/)\\s*$`).test(l)).join('\n');

// lo que usaba la otra portada (fotos y datos), para borrarlo si ya no lo usa nadie
const refs = t => [...t.matchAll(/(?:img|data)\/[\w./-]+\.(?:webp|jpg|png|json|txt)/g)].map(m => m[0]);
const html0 = lee('index.html'), css0 = lee('css/estilo.css');
const bloque = (s, marca) => { const i = s.indexOf(marca), f = s.indexOf('/' + marca.replace(/^<!-- |^\/\* /, '')); return i >= 0 && f > i ? s.slice(i, f) : ''; };
const candidatos = new Set([
  ...refs(lee(`js/portada-${quita}.js`)), ...refs(lee(`css/portada-${quita}.css`)),
  ...refs(bloque(html0, `<!-- PIE ${Q} -->`)), ...(quita === 'a' ? refs(bloque(html0, '<!-- PORTADA A -->')) : []),
]);

// ---- index.html ----
let html = html0;
if (deja === 'b') {
  const js = lee('js/portada-b.js');
  const m = js.match(/export const HTML = `([\s\S]*?)`;/);
  if (!m) { console.error('No encuentro «export const HTML = `…`;» en js/portada-b.js'); process.exit(1); }
  const marcadoB = m[1];
  const ini = html.indexOf('<!-- PORTADA A -->'), fin = html.indexOf('<!-- /PORTADA A -->');
  if (ini < 0 || fin < 0) { console.error('No encuentro el bloque <!-- PORTADA A --> en index.html'); process.exit(1); }
  html = html.slice(0, ini) + '    ' + marcadoB.trim() + '\n' + html.slice(fin + '<!-- /PORTADA A -->'.length + 1);
  const img = (marcadoB.match(/<img class="pb-fondo"[^>]*>/) || [])[0];
  if (!img) { console.error('No encuentro <img class="pb-fondo"> en el HTML de la B'); process.exit(1); }
  const at = n => (img.match(new RegExp(`${n}="([^"]*)"`)) || [])[1];
  const pre = `<link rel="preload" as="image" href="${at('src')}" imagesrcset="${at('srcset')}" imagesizes="${at('sizes')}" fetchpriority="high"><!-- permitido: imagesizes es el ancho de la foto, no un alto -->`;
  html = html.replace(/^.*<link rel="preload" as="image".*<!-- solo-portada-a -->.*$/m, pre);
  html = html.replace('href="css/portada-a.css" id="css-portada"', 'href="css/portada-b.css" id="css-portada"');
  html = html.replace("h.dataset.portada = 'a';", "h.dataset.portada = 'b';");
} else {
  html = sinBloque(html, 'PORTADA B');
  html = sinMarcasDe(html, 'PORTADA A');
}
html = sinBloque(html, 'MANDO DE PORTADA');
html = sinBloque(html, `PIE ${Q}`);
html = sinMarcasDe(html, `PIE ${D}`);
html = sinLineas(html, `solo-portada-${quita}`);
html = sinLineas(html, 'solo-mando-portada');
html = sinMarca(html, `solo-portada-${deja}`);
escribe('index.html', html);

// ---- js/main.js ----
let main = lee('js/main.js');
main = sinBloque(main, 'MANDO DE PORTADA');
main = sinLineas(main, `solo-portada-${quita}`);
main = sinMarca(main, `solo-portada-${deja}`);
escribe('js/main.js', main);

// ---- css/estilo.css ----
let css = css0;
css = sinBloque(css, `PIE ${Q}`);
css = sinMarcasDe(css, `PIE ${D}`);
css = sinLineas(css, 'solo-mando-portada');
css = sinLineas(css, `solo-portada-${quita}`);
css = sinMarca(css, `solo-portada-${deja}`);
escribe('css/estilo.css', css);

// ---- ficheros de la otra portada, y fotos y datos que ya no usa nadie ----
for (const f of [`js/portada-${quita}.js`, `css/portada-${quita}.css`]) if (existe(f)) fs.rmSync(L(f));
const textos = [];
const recoge = d => { if (!existe(d)) return; for (const e of fs.readdirSync(L(d), { withFileTypes: true })) {
  const r = path.posix.join(d, e.name);
  if (e.isDirectory()) { if (e.name !== 'vendor') recoge(r); }
  else if (/\.(js|mjs|css|html)$/.test(e.name)) textos.push(lee(r));
} };
recoge('js'); recoge('css');
for (const f of fs.readdirSync(RAIZ)) if (f.endsWith('.html')) textos.push(lee(f));
for (const c of candidatos) {
  if (!existe(c) || textos.some(t => t.includes(c))) continue;
  fs.rmSync(L(c)); console.log('borrado ' + c);
}
console.log(`Listo: queda la portada ${D}; la ${Q}, su pie y su mando, fuera.`);
