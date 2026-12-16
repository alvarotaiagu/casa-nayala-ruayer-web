// Pruebas de «Lo que ve la ventana» SIN pintar WebGL (agente Valle). Sale con código 1 si algo falla.
//   node scripts/valle-prueba.mjs            datos + cámara casada con la foto (por software) + plan B en el navegador
//   node scripts/valle-prueba.mjs datos      solo lo de Node, sin navegador
// El navegador se abre UNA vez, sin WebGL (--disable-webgl) o con ?sin-3d: nunca pinta la escena 3D.
// Sirve la web en el puerto 9042 (o el siguiente libre) y lo cierra al acabar.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const R = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const jsonDe = p => JSON.parse(fs.readFileSync(path.join(R, p), 'utf8'));
const mod = p => import(pathToFileURL(path.join(R, p)).href);
let fallos = 0, bien = 0;
const ok = (c, msg) => { if (c) { bien++; console.log('  ok   ' + msg); } else { fallos++; console.log('  MAL  ' + msg); } };

const D = await mod('js/valle/datos.js');
const meta = jsonDe('data/valle.json'), hz = jsonDe('data/valle-horizonte.json'), ruta = jsonDe('data/ruta.json'), dist = jsonDe('data/distancias.json');

console.log('Datos');
for (const k of ['g', 'd']) for (const v of ['e', 'm']) {
  const c = meta.cajas[k][v], b = fs.statSync(path.join(R, 'img/valle3d', c.bin)).size;
  ok(b === c.nx * c.nz * 2, `alturas ${k}-${v}: ${c.nx}×${c.nz} = ${b} bytes`);
  ok(fs.existsSync(path.join(R, 'img/valle3d', c.orto)), `ortofoto ${c.orto}`);
}
const ab = f => { const b = fs.readFileSync(path.join(R, 'img/valle3d', f)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
const G = D.rejilla(meta.cajas.g.caja, meta.cajas.g.e, ab(meta.cajas.g.e.bin)), Dd = D.rejilla(meta.cajas.d.caja, meta.cajas.d.e, ab(meta.cajas.d.e.bin));
const { alturaEn } = D.funcionAltura(G, Dd);
ok(Math.abs(alturaEn(0, 0) - meta.casa.suelo) < 2, `suelo de la casa en el relieve ${alturaEn(0, 0).toFixed(1)} m (MDT05 ${meta.casa.suelo})`);
const enc = ['Pico Peñas del Faro', 'Picu Xexia', 'La Fitona', 'Pico Llastres', 'Picu Barreru', 'Peña Melera', 'Picu Raibona'];
for (const n of enc) {
  const p = meta.picos.find(q => q.nombre === n);
  ok(p && Math.abs(p.ele - p.y) < 25 && Math.abs(alturaEn(p.x, p.z) - p.y) < 15, `${n}: ${p ? `${p.ele} m (OSM) y ${p.y} m (MDT05)` : 'no está'}`);
}
ok(meta.picos.filter(p => p.desdeVentana).map(p => p.nombre).includes('Picu Barreru'), 'el Picu Barreru se ve desde la ventana (cierra la V de la foto 08)');
ok(meta.ruta.xz.length / 2 > 2000 && meta.ruta.casa > 0, `PR-AS 31 en el 3D: ${meta.ruta.xz.length / 2} puntos cada ${meta.ruta.paso} m`);
ok(hz.capas.length === 3 && hz.capas.every(c => c.length === 360 / hz.paso), `horizonte por capas: 3 × ${hz.capas[0].length}`);

console.log('ruta.json (para Web)');
const { ancho, alto } = ruta.mapa;
const dentroMapa = l => l.every((v, i) => (i % 2 ? v >= -5 && v <= alto + 5 : v >= -5 && v <= ancho + 5));
ok(dentroMapa(ruta.trazado) && ruta.trazado.length > 200, `trazado: ${ruta.trazado.length / 2} puntos dentro del mapa ${ancho}×${alto} m`);
ok(dentroMapa(ruta.variante.trazado) && Math.abs(ruta.variante.km - 3.1) < .15, `variante corta: ${ruta.variante.km} km, ${ruta.variante.trazado.length / 2} puntos`);
ok(ruta.perfil.km.length === ruta.perfil.cota.length && ruta.perfil.km.length > 170, `perfil: ${ruta.perfil.km.length} muestras`);
ok(Math.abs(ruta.casa.km - 14.74) < .05 && ruta.casa.x > 0 && ruta.casa.y > 0, `la casa en el km ${ruta.casa.km}`);
ok(ruta.curvas.length > 20 && ruta.curvas.every(c => c.cota % 50 === 0 && c.lineas.every(dentroMapa)), `curvas: ${ruta.curvas.length} niveles cada 50 m`);
ok(ruta.oficial.km === 17.9 && ruta.oficial.desnivel === 935, 'cifras oficiales: 17,9 km, +935 m');

console.log('distancias.json (para Web)');
const tipos = new Set(['pueblo', 'esqui', 'ciudad', 'aeropuerto']);
ok(dist.sitios.length === 8, `${dist.sitios.length} sitios`);
for (const s of dist.sitios) {
  const v = s.km / (s.minutos / 60);
  ok(tipos.has(s.tipo) && v > 25 && v < 95, `${s.nombre}: ${s.km} km, ${s.minutos} min (${v.toFixed(0)} km/h)`);
}

console.log('La cámara de la ventana contra la foto 08 (vista previa por software, 400×300)');
const prev = path.join(R, 'ref/valle-prueba/prueba-ventana.png');
execFileSync(process.execPath, [path.join(R, 'scripts/valle-previa.mjs'), prev, 'formato=400x300', 'hora=12:00', 'fecha=2026-04-20'], { stdio: ['ignore', 'ignore', 'ignore'] });
const pj = JSON.parse(fs.readFileSync(prev.replace(/\.png$/, '.json'), 'utf8'));
const H08 = jsonDe('data/horizonte-08.json'), s8 = 400 / 3000;
const xs = H08.y.map((_, i) => Math.min(i * H08.paso, 2999) * s8), ys = H08.y.map(y => y * s8);
const yFoto = x => { let i = 0; while (i < xs.length - 2 && xs[i + 1] < x) i++; const t = (x - xs[i]) / (xs[i + 1] - xs[i]); return ys[i] + (ys[i + 1] - ys[i]) * t; };
const vf = D.fovVertical(meta.camara.hfov, 4 / 3), K = 150 / Math.tan(vf * D.RAD / 2);
const dif = pj.cielo.map((c, i) => (c < 0 ? null : Math.atan(Math.abs(c - yFoto(i + .5)) / K) / D.RAD)).filter(v => v != null).sort((a, b) => a - b);
const med = dif[dif.length >> 1], p90 = dif[Math.floor(dif.length * .9)];
ok(dif.length > 390 && med < .6 && p90 < 1.2, `silueta del 3D y de la foto: mediana ${med.toFixed(2)}°, p90 ${p90.toFixed(2)}° (${dif.length} columnas)`);
fs.rmSync(prev); fs.rmSync(prev.replace(/\.png$/, '.json'));

if (process.argv[2] !== 'datos') await navegador();
console.log(`\n${bien} bien, ${fallos} mal`);
process.exit(fallos ? 1 : 0);

async function navegador() {
  console.log('Navegador (sin WebGL; plan B)');
  let chromium;
  for (const desde of [path.join(R, 'x.js'), path.join(process.env.USERPROFILE || '', 'x.js')]) {
    try { ({ chromium } = createRequire(desde)('playwright')); break; } catch { /* siguiente */ }
  }
  if (!chromium) { ok(false, 'playwright no está'); return; }
  const tipos = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.bin': 'application/octet-stream', '.jpg': 'image/jpeg', '.png': 'image/png', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };
  const pedidos = [];
  const srv = http.createServer((q, r) => {
    const u = decodeURIComponent(new URL(q.url, 'http://x').pathname); pedidos.push(u);
    const f = path.join(R, u.endsWith('/') ? u + 'index.html' : u);
    if (!f.startsWith(R) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; }
    r.writeHead(200, { 'content-type': tipos[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
  });
  let puerto = 9042;
  for (;;) { try { await new Promise((ok1, mal) => { srv.once('error', mal); srv.listen(puerto, '127.0.0.1', ok1); }); break; } catch { puerto++; } }
  const navegador = await chromium.launch({ args: ['--disable-webgl', '--disable-webgl2', '--disable-gpu'] });
  try {
    for (const [nombre, vp, url] of [['escritorio, sin WebGL', { width: 1280, height: 800 }, '/index.html'], ['móvil, ?sin-3d', { width: 390, height: 844 }, '/index.html?sin-3d']]) {
      const ctx = await navegador.newContext({ viewport: vp, deviceScaleFactor: 1, reducedMotion: 'reduce' });
      await ctx.addInitScript(() => { try { localStorage.setItem('nayala-cookies-vistas', '1'); } catch (e) { /* */ } });
      const p = await ctx.newPage();
      const errores = [];
      p.on('pageerror', e => errores.push(e.message));
      p.on('console', m => { if (m.type() === 'error') errores.push(m.text()); });
      pedidos.length = 0;
      await p.goto(`http://127.0.0.1:${puerto}${url}`, { waitUntil: 'load' });
      await p.evaluate(() => document.getElementById('valle3d')?.scrollIntoView({ block: 'center' }));
      const est = await p.waitForFunction(() => { const e = document.getElementById('valle3d')?.dataset.estado; return e === 'plan-b' || e === '3d' ? e : false; }, null, { timeout: 15000 }).then(h => h.jsonValue()).catch(() => null);
      ok(est === 'plan-b', `${nombre}: la figura queda en plan B (${est})`);
      const r = await p.evaluate(() => {
        const f = document.getElementById('valle3d'), c = f.querySelector('canvas.vv-planb');
        if (!c) return null;
        const x = c.getContext('2d'), d = x.getImageData(0, 0, c.width, c.height).data;
        const colores = new Set(); for (let i = 0; i < d.length; i += 4 * 997) colores.add(d[i] >> 4 << 8 | d[i + 1] >> 4 << 4 | d[i + 2] >> 4);
        const caja = c.getBoundingClientRect(), barra = f.querySelector('.vv-barra').getBoundingClientRect();
        return { w: caja.width, h: caja.height, colores: colores.size, oculta: f.hidden, motivo: f.dataset.motivo,
          modos: getComputedStyle(f.querySelector('.vv-modos')).display, desc: f.querySelector('.vv-desc').textContent,
          estado: f.querySelector('.vv-estado').textContent, barraDentro: barra.right <= innerWidth + 1 && barra.left >= -1,
          respaldo: getComputedStyle(document.querySelector('.valle-respaldo')).display };
      });
      ok(r && !r.oculta && r.w > 200 && r.h > 200, `${nombre}: lienzo del plan B ${r && Math.round(r.w)}×${r && Math.round(r.h)}`);
      ok(r && r.colores > 12, `${nombre}: el plan B está pintado (${r && r.colores} colores)`);
      ok(r && r.modos === 'none', `${nombre}: sin el botón «Desde arriba» en el plan B`);
      ok(r && /Picu Barreru/.test(r.desc), `${nombre}: el texto dice lo que se ve («${r && r.desc.slice(0, 70)}…»)`);
      ok(r && /\d\d:\d\d/.test(r.estado), `${nombre}: la hora de ahora («${r && r.estado.trim()}»)`);
      ok(r && r.barraDentro, `${nombre}: la barra cabe a lo ancho`);
      ok(r && r.respaldo === 'none', `${nombre}: la foto de respaldo se esconde`);
      ok(!pedidos.some(u => /three\.module|escena\.js|valle3d\//.test(u)), `${nombre}: no se descarga Three.js ni el relieve 3D`);
      // el gesto: arrastrar a los lados cambia lo que se ve
      const antes = await p.evaluate(() => document.querySelector('canvas.vv-planb').toDataURL().length);
      const b = await p.locator('canvas.vv-planb').boundingBox();
      await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await p.mouse.down(); await p.mouse.move(b.x + b.width / 2 - 160, b.y + b.height / 2, { steps: 4 }); await p.mouse.up();
      await p.waitForTimeout(100);
      const despues = await p.evaluate(() => document.querySelector('canvas.vv-planb').toDataURL().length);
      ok(antes !== despues, `${nombre}: arrastrar gira el horizonte`);
      // la hora: mover el control cambia el rótulo
      await p.evaluate(() => { const i = document.querySelector('.vv-hora input'); i.value = '1320'; i.dispatchEvent(new Event('input', { bubbles: true })); });
      const noche = await p.evaluate(() => document.querySelector('.vv-estado').textContent);
      ok(/22:00/.test(noche) && /noche/.test(noche), `${nombre}: a las 22:00 es de noche («${noche.trim()}»)`);
      const propios = errores.filter(e => /valle|planb|arranque/i.test(e));
      ok(!propios.length, `${nombre}: sin errores de Valle en la consola${propios.length ? ': ' + propios.join(' | ') : ''}`);
      await ctx.close();
    }
  } finally {
    await navegador.close();
    srv.close();
  }
}
