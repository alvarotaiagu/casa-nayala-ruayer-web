// Casa Nayala · mide el contraste de las parejas de color de css/estilo.css (WCAG 2 y APCA).
// Uso (desde la carpeta de la web): node scripts/contraste.mjs
// Lee los valores de las variables del :root y del modo oscuro; falla (código 1) si una pareja de texto
// normal baja de 4,5:1 o una de texto grande (titulares, ≥ 24 px) de 3:1.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const css = fs.readFileSync(path.join(RAIZ, 'css/estilo.css'), 'utf8');
const bloque = (desde) => { const i = css.indexOf(desde); const a = css.indexOf('{', css.indexOf(':root', i)); let n = 0, j = a; for (; j < css.length; j++) { if (css[j] === '{') n++; if (css[j] === '}' && !--n) break; } return css.slice(a + 1, j); };
const vars = txt => Object.fromEntries([...txt.matchAll(/--([\w-]+):\s*([^;]+);/g)].map(m => [m[1], m[2].trim()]));
const claro = vars(bloque(':root {'));
const oscuro = { ...claro, ...vars(bloque('@media (prefers-color-scheme: dark)')) };

function valor(t, V, n = 0) {
  if (n > 8) throw new Error('bucle en ' + t);
  const m = t.match(/^var\(--([\w-]+)\)$/);
  if (m) return valor(V[m[1]], V, n + 1);
  if (V[t.replace(/^--/, '')] && t.startsWith('--')) return valor(V[t.slice(2)], V, n + 1);
  const h = t.match(/^#([0-9a-f]{6})$/i);
  if (h) return [0, 2, 4].map(i => parseInt(h[1].slice(i, i + 2), 16));
  throw new Error('color que no sé leer: ' + t);
}
const lin = c => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const lum = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const wcag = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
function apca(texto, fondo) {   // APCA 0.0.98G (W3 silver), en valor absoluto
  const Y = ([r, g, b]) => 0.2126729 * (r / 255) ** 2.4 + 0.7151522 * (g / 255) ** 2.4 + 0.0721750 * (b / 255) ** 2.4;
  const f = y => (y > 0.022 ? y : y + (0.022 - y) ** 1.414);
  const t = f(Y(texto)), b = f(Y(fondo));
  let c;
  if (b > t) { c = (b ** 0.56 - t ** 0.57) * 1.14; c = c < 0.1 ? 0 : c - 0.027; }
  else { c = (b ** 0.65 - t ** 0.62) * 1.14; c = c > -0.1 ? 0 : c + 0.027; }
  return Math.abs(c * 100);
}

// [qué, texto, fondo, grande]
const PAREJAS = [
  ['Texto', '--texto', '--fondo'],
  ['Texto suave', '--texto-suave', '--fondo'],
  ['Texto suave sobre la banda', '--texto-suave', '--fondo-2'],
  ['Acento (enlaces, cifras)', '--acento-texto', '--fondo'],
  ['Acento sobre la banda', '--acento-texto', '--fondo-2'],
  ['Botón: blanco sobre fucsia', '#FFFFFF', '--fucsia'],
  ['Botón al pasar: blanco sobre fucsia oscuro', '#FFFFFF', '--fucsia-osc'],
  ['Pie: texto claro', '--texto-claro', '--oscuro'],
  ['Pie: texto claro suave', '--texto-claro-suave', '--oscuro'],
  ['Pie: fucsia clara', '--fucsia-clara', '--oscuro'],
  ['Rótulos de la ruta: texto sobre la banda', '--texto', '--fondo-2'],
  ['Mapa: niebla sobre pizarra (variante elegida)', '--niebla', '--pizarra'],
];
let mal = 0;
const fila = (modo, V) => {
  console.log(`\n${modo}`);
  for (const [que, t, f, grande] of PAREJAS) {
    const a = valor(t, V), b = valor(f, V);
    const r = wcag(a, b), lc = apca(a, b), min = grande ? 3 : 4.5;
    const ok = r >= min;
    if (!ok) mal++;
    console.log(`  ${ok ? '✔' : '✘'} ${que}: ${r.toFixed(2).replace('.', ',')}:1 · APCA Lc ${lc.toFixed(0)}`);
  }
};
fila('Modo claro', claro);
fila('Modo oscuro', oscuro);
console.log(mal ? `\n${mal} parejas por debajo del mínimo` : '\nTodas las parejas pasan WCAG 2 AA');
process.exit(mal ? 1 : 0);
