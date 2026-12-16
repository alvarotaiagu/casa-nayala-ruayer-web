// Casa Nayala · prueba la receta de «Quitar los mandos» del README sobre COPIAS de la web (la web no se toca).
// Uso: node scripts/probar-quitar.mjs                 (las cuatro recetas: A y B, con Horizonte y con Sobria)
//      node scripts/probar-quitar.mjs a horizonte      (solo una)
//      SIN_VERIFICAR=1 node scripts/probar-quitar.mjs  (solo la receta y las referencias, sin navegador)
// En cada copia: quitar-portada → quitar-mando → no queda ninguna referencia → comprobar-codigo → verificar.mjs
// (puerto 9044 y sin la medida de rendimiento). verificar abre un navegador: una receta detrás de otra, nunca a la vez.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const recetas = process.argv[2] ? [[process.argv[2], process.argv[3] || 'horizonte']]
  : [['a', 'horizonte'], ['b', 'horizonte'], ['a', 'sobria'], ['b', 'sobria']];
const FUERA = new Set(['ref', '.git', 'node_modules']);
let mal = 0;

for (const [portada, version] of recetas) {
  const copia = fs.mkdtempSync(path.join(os.tmpdir(), `nayala-quitar-${portada}-${version}-`));
  fs.cpSync(RAIZ, copia, { recursive: true, filter: f => !FUERA.has(path.relative(RAIZ, f).split(path.sep)[0]) });
  console.log(`\n=== Receta: portada ${portada.toUpperCase()} + versión ${version} ===`);
  const corre = (...a) => execFileSync(process.execPath, a, { cwd: copia, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  try {
    process.stdout.write(corre('scripts/quitar-portada.mjs', portada));
    process.stdout.write(corre('scripts/quitar-mando.mjs', `--version=${version}`));
  } catch (e) { console.log('✘ la receta falla:', e.stderr || e.message); mal++; fs.rmSync(copia, { recursive: true, force: true }); continue; }

  const otra = portada === 'a' ? 'b' : 'a';
  const ficheros = ['index.html', 'js/main.js', 'css/estilo.css', `js/portada-${portada}.js`, `css/portada-${portada}.css`, 'js/portada-comun.js', 'js/reserva.js', 'js/ruta.js'];
  const prohibidas = ['MANDO DE', '?revision', "'revision'", 'id="mando"', `data-portada="${otra}"`, 'data-densidad', 'cambiarPortada', 'marcarMando', 'ponerEnUrl',
    'solo-mando', 'solo-portada', 'VERSION SOBRIA', `portada-${otra}`, 'PORTADA A -->', 'PORTADA B', 'PIE A', 'PIE B', `pie-${otra}`, 'provisional'];
  if (version === 'horizonte') prohibidas.push('.sobria');
  const quedan = [];
  for (const f of ficheros) {
    const s = fs.readFileSync(path.join(copia, f), 'utf8');
    for (const p of prohibidas) if (s.includes(p)) quedan.push(`${f}: «${p}»`);
  }
  for (const f of [`js/portada-${otra}.js`, `css/portada-${otra}.css`]) if (fs.existsSync(path.join(copia, f))) quedan.push(`sigue el fichero ${f}`);
  if (portada === 'a' && fs.existsSync(path.join(copia, 'data/foces.json'))) quedan.push('sigue data/foces.json (solo lo usaba la B)');
  const html = fs.readFileSync(path.join(copia, 'index.html'), 'utf8');
  if (version === 'sobria' && !/<html[^>]*class="[^"]*\bsobria\b/.test(html)) quedan.push('index.html: falta la clase sobria fija');
  if (!html.includes(`css/portada-${portada}.css`)) quedan.push(`index.html: no carga css/portada-${portada}.css`);
  if (!html.includes(`h.dataset.portada = '${portada}'`)) quedan.push(`index.html: la cabecera no pone data-portada="${portada}"`);
  if (!html.includes(`class="portada-${portada}`)) quedan.push(`index.html: no está el marcado de la portada ${portada.toUpperCase()}`);
  if (!html.includes(`pie-objeto pie-${portada}`)) quedan.push(`index.html: no está el pie de la portada ${portada.toUpperCase()}`);
  if (quedan.length) { mal++; console.log('✘ quedan referencias o faltan cosas:\n  ' + quedan.join('\n  ')); }
  else console.log('✔ no queda ninguna referencia al mando ni a la otra portada');

  const comprobador = path.resolve(RAIZ, '..', 'plantillas-negocios-web', 'scripts', 'comprobar-codigo.mjs');
  if (fs.existsSync(comprobador)) {
    try { execFileSync(process.execPath, [comprobador, copia], { encoding: 'utf8', stdio: 'pipe' }); console.log('✔ comprobar-codigo: nada prohibido'); }
    catch (e) { mal++; console.log('✘ comprobar-codigo:\n' + (e.stdout || e.message)); }
  }

  if (!process.env.SIN_VERIFICAR) {
    try {
      const salida = execFileSync(process.execPath, ['verificar.mjs'], { cwd: copia, encoding: 'utf8', env: { ...process.env, PUERTO: '9044', SIN_RENDIMIENTO: '1', RECETA: `${portada}-${version}` }, stdio: ['ignore', 'pipe', 'pipe'], timeout: 600000 });
      console.log('✔ verificar.mjs en la copia: ' + salida.trim().split('\n').pop());
    } catch (e) { mal++; console.log('✘ verificar.mjs en la copia:\n' + (e.stdout || '').split('\n').filter(l => l.startsWith('✘')).join('\n') + '\n' + (e.stdout || e.message).trim().split('\n').pop()); }
  }
  fs.rmSync(copia, { recursive: true, force: true });
}
console.log(mal ? `\n${mal} problemas en las recetas` : '\nLas recetas funcionan');
process.exit(mal ? 1 : 0);
