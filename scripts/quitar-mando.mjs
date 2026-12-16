// Casa Nayala · quita el mando de la reunión y deja la versión elegida.
// Uso (desde la carpeta de la web):  node scripts/quitar-mando.mjs
// (La versión «Sobria» y su botón se quitaron el 2026-12-16 a petición de Álvaro: la web es siempre «Horizonte».)
// Antes hay que dejar una sola portada: node scripts/quitar-portada.mjs a|b (si no, se niega).
// Lo comprueba scripts/probar-quitar.mjs sobre una copia (ver README, «Quitar los mandos»).
//
// Qué hace:
//  - borra los bloques «MANDO DE MAQUETA» (index.html, js/main.js, css/estilo.css) y las líneas «solo-mando»
//    (entre ellas, la nota «fotos provisionales», que solo ve la reunión);
//  - --version=sobria: <html class="… sobria"> fija y se queda el bloque «VERSION SOBRIA» (sin sus marcas);
//  - --version=horizonte: fuera el bloque «VERSION SOBRIA».
//  Las hojas de Valle y Dentro no se tocan: leen la clase .sobria de <html>, que solo existe en la sobria.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = process.argv.find(a => a.startsWith('--version='));
const version = arg ? arg.split('=')[1] : 'horizonte';
if (version !== 'horizonte') { console.error('Uso: node scripts/quitar-mando.mjs (la versión «Sobria» ya no existe)'); process.exit(2); }
const L = f => path.join(RAIZ, f);
const lee = f => fs.readFileSync(L(f), 'utf8');
const escribe = (f, s) => fs.writeFileSync(L(f), s);

for (const f of ['index.html', 'js/main.js']) if (lee(f).includes('MANDO DE PORTADA')) {
  console.error(`${f} aún tiene el mando de portada. Primero: node scripts/quitar-portada.mjs a|b`); process.exit(1);
}
if (!lee('index.html').includes('MANDO DE MAQUETA')) { console.error('El mando ya no está: no hay nada que quitar.'); process.exit(1); }

function sinBloque(s, marca) {
  const fuera = []; let dentro = 0;
  for (const l of s.split('\n')) {
    const cierra = l.includes('/' + marca);
    const abre = !cierra && l.includes(marca);
    if (abre) { dentro++; continue; }
    if (cierra) { dentro = Math.max(0, dentro - 1); continue; }
    if (!dentro) fuera.push(l);
  }
  return fuera.join('\n');
}
const sinLineas = (s, marca) => s.split('\n').filter(l => !l.includes(marca)).join('\n');
const sinMarcasDe = (s, marca) => s.split('\n').filter(l => !(l.includes(marca) && /^\s*(<!--|\/\*|\/\/)/.test(l))).join('\n');

let html = lee('index.html');
html = sinBloque(html, 'MANDO DE MAQUETA');
html = sinLineas(html, 'solo-mando');
if (version === 'sobria') html = html.replace('<html lang="es" class="sin-js">', '<html lang="es" class="sin-js sobria">');
escribe('index.html', html);

let main = lee('js/main.js');
main = sinBloque(main, 'MANDO DE MAQUETA');
main = sinLineas(main, 'solo-mando');
escribe('js/main.js', main);

let css = lee('css/estilo.css');
css = sinBloque(css, 'MANDO DE MAQUETA');
css = sinLineas(css, 'solo-mando');
css = version === 'sobria' ? sinMarcasDe(css, 'VERSION SOBRIA') : sinBloque(css, 'VERSION SOBRIA');
escribe('css/estilo.css', css);
console.log(`Listo: sin mando; versión «${version === 'sobria' ? 'Sobria' : 'Horizonte'}».`);
