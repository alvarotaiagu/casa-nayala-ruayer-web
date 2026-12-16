// Casa Nayala · verificar.mjs (agente Web)
// Comprueba la web en Chromium sin 3D (--disable-3d-apis: el 3D lo mira Álvaro en su Chrome).
// Uso: node verificar.mjs            (servidor propio en el puerto 9041; PUERTO=9044 node verificar.mjs para otro)
//      SIN_RENDIMIENTO=1 node verificar.mjs   (se salta la medida de LCP e interacción; la usa probar-quitar)
// Un solo navegador, que se cierra siempre. Escala 1. Movimiento reducido salvo en las pruebas de movimiento.
// Se adapta a lo que haya: sin mando (tras quitar-mando) o con una sola portada (tras quitar-portada).
// ✔ pasa · ✘ falla · ⧗ depende de Valle o Dentro (se informa, no hace fallar).
// Que todo salga ✔ no quiere decir que «se vea bien»: el pintado lo mira comprobar-pintado.mjs y una persona.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const RAIZ = path.dirname(fileURLToPath(import.meta.url));
const PUERTO = +(process.env.PUERTO || 9041);
const BASE = `http://127.0.0.1:${PUERTO}/`;
let chromium;
for (const desde of [RAIZ + '/', path.resolve(RAIZ, '..', 'alvarotaiagu.github.io') + '/', 'C:/Users/alvar/Desktop/WEBS NEGOCIOS/alvarotaiagu.github.io/']) {
  try { ({ chromium } = createRequire(desde)('playwright')); break; } catch { /* siguiente */ }
}
if (!chromium) { console.error('No encuentro playwright.'); process.exit(2); }

const lee = f => fs.readFileSync(path.join(RAIZ, f), 'utf8');
const existe = f => fs.existsSync(path.join(RAIZ, f));
const INDEX = lee('index.html');
const CON_MANDO = INDEX.includes('id="mando"');
const PORTADAS = ['a', 'b'].filter(p => existe(`js/portada-${p}.js`));
const PRIMERA = (INDEX.match(/h\.dataset\.portada = '([ab])'/) || [])[1] || PORTADAS[0];
const CON_DENSIDAD = INDEX.includes('data-densidad');
const SOBRIA_FIJA = /<html[^>]*class="[^"]*\bsobria\b/.test(INDEX);
const LEGALES = ['aviso-legal.html', 'privacidad.html', 'cookies.html', 'accesibilidad.html'];
const CLAVE = 'nayala-cookies-vistas';
// lo que es de Valle o de Dentro (sus ficheros pueden no estar aún, o fallar sin WebGL): se informa con ⧗
const ES_DE_OTROS = u => /\/js\/(valle|dentro)\/|\/css\/(valle|dentro)\.css|\/img\/(valle3d|dentro)\/|\/data\/(valle[\w-]*|dentro)\.json|\/vendor\//.test(u);

let fallos = 0, pasan = 0;
const ok = (nombre, cond, extra = '') => { if (cond) pasan++; else fallos++; console.log(`${cond ? '✔' : '✘'} ${nombre}${extra ? '  ' + extra : ''}`); };
const depende = (nombre, extra = '') => console.log(`⧗ ${nombre}${extra ? '  ' + extra : ''}`);
const nota = t => console.log(`  · ${t}`);

/* ---------------- 1. sin navegador ---------------- */
console.log(`\nCasa Nayala · portadas: ${PORTADAS.join('+').toUpperCase()} (sale la ${PRIMERA.toUpperCase()}) · mando: ${CON_MANDO ? 'sí' : 'no'}${SOBRIA_FIJA ? ' · versión Sobria fija' : ''}\n`);
const PAGINAS = ['index.html', ...LEGALES, '404.html'];
for (const p of PAGINAS) ok(`${p}: noindex, nofollow`, /<meta name="robots" content="noindex, nofollow">/.test(lee(p)));
const MIOS = [...PAGINAS, 'css/estilo.css', ...PORTADAS.map(p => `css/portada-${p}.css`), ...PORTADAS.map(p => `js/portada-${p}.js`), 'js/portada-comun.js', 'js/main.js', 'js/reserva.js', 'js/ruta.js', 'js/config.js'];
const conRaya = MIOS.filter(f => /[\u2014\u2013]/.test(lee(f)));
ok('sin rayas largas ni medias (— –)', !conRaya.length, conRaya.join(', '));
const conTodo = MIOS.filter(f => /\bTODO\b|\bFIXME\b|[Ll]orem ipsum/.test(lee(f)));
ok('sin TODO ni lorem', !conTodo.length, conTodo.join(', '));
const visible = INDEX.replace(/<script[\s\S]*?<\/script>|<!--[\s\S]*?-->|<svg[\s\S]*?<\/svg>/g, ' ').replace(/<[^>]*\balt="([^"]*)"[^>]*>/g, ' $1 ').replace(/<[^>]+>/g, ' ');
ok('sin recuentos de opiniones (nunca «N reseñas») ni textos de reseñas', !/\d[\d.]*\s*(reseñas|opiniones|valoraciones|comentarios)|reseña/i.test(visible));
ok('las notas son las de las fichas: Google 5,0 y Booking 9,5', /notas\.google">5,0</.test(INDEX) && /notas\.booking">9,5</.test(INDEX));
ok('no dice «tejado de pizarra» de la casa (es de teja: fotos 10 y 24; la pizarra es de la casina de delante)', !/tejado de pizarra(?! de la casina)|tejado es de pizarra/i.test(visible + (existe('js/portada-b.js') ? lee('js/portada-b.js') : '')));
ok('sin WhatsApp (no verificado)', !/wa\.me|whatsapp:\/\//i.test(INDEX));
ok('sin horarios de la ruta inventados (solo «menos de 4 h» de la ficha)', !/\b\d+\s*h\s*\d+|\b\d+:\d{2}\s*h|\b[1-9]\d?\s*horas\b/i.test(visible) && /menos de 4 h/.test(visible));
const cfg = lee('js/config.js');
ok('Booking sin aid ni label', /booking\.com\/hotel\/es\/casa-nayala\.es\.html'/.test(cfg) && !/[?&](aid|label)=/.test(cfg + INDEX + lee('js/reserva.js')));
ok('la simulación está marcada en el HTML', /Simulación:<\/b> días y precios de ejemplo/.test(INDEX));
// referencias locales que existen
const faltan = [], faltanOtros = [];
for (const p of PAGINAS) {
  const s = lee(p);
  for (const m of s.matchAll(/(?<![\w-])(?:src|href|data-grande)="([^"#:?]+)(?:[?#][^"]*)?"/g)) {
    const r = m[1]; if (!r || r.startsWith('//') || r === './') continue;
    if (!existe(r)) (ES_DE_OTROS('/' + r) ? faltanOtros : faltan).push(`${p} → ${r}`);
  }
  for (const m of s.matchAll(/(?:srcset|imagesrcset)="([^"]+)"/g)) for (const c of m[1].split(',')) {
    const r = c.trim().split(/\s+/)[0]; if (!existe(r)) (ES_DE_OTROS('/' + r) ? faltanOtros : faltan).push(`${p} → ${r}`);
  }
}
ok('todas las rutas locales existen', !faltan.length, faltan.slice(0, 6).join(' | '));
if (faltanOtros.length) depende('aún no existen ficheros de Valle o Dentro', faltanOtros.join(' | '));
const man = JSON.parse(lee('manifest.json'));
ok('manifest.json con icono que existe', man.icons?.every(i => existe(i.src)) && man.lang === 'es');
function tamJpg(f) {
  const b = fs.readFileSync(path.join(RAIZ, f)); let i = 2;
  while (i < b.length) { const m = b[i + 1], l = b.readUInt16BE(i + 2); if (m >= 0xC0 && m <= 0xC3) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)]; i += 2 + l; }
  return [0, 0];
}
ok('og:image de 1200×630', INDEX.includes('img/og.jpg') && tamJpg('img/og.jpg').join('×') === '1200×630', tamJpg('img/og.jpg').join('×'));

/* ---------------- 2. servidor ---------------- */
const TIPOS = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.woff2': 'font/woff2', '.glb': 'model/gltf-binary', '.bin': 'application/octet-stream', '.ktx2': 'image/ktx2', '.txt': 'text/plain' };
const servidor = http.createServer((q, r) => {
  let f = decodeURIComponent(new URL(q.url, BASE).pathname).replace(/^\/+/, '') || 'index.html';
  if (f.endsWith('/')) f += 'index.html';
  const ruta = path.join(RAIZ, f);
  if (!ruta.startsWith(RAIZ) || !fs.existsSync(ruta) || fs.statSync(ruta).isDirectory()) {
    r.writeHead(404, { 'content-type': TIPOS['.html'] }); return r.end(fs.readFileSync(path.join(RAIZ, '404.html')));
  }
  r.writeHead(200, { 'content-type': TIPOS[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' });
  fs.createReadStream(ruta).pipe(r);
});
await new Promise(ok2 => servidor.listen(PUERTO, '127.0.0.1', ok2));

const browser = await chromium.launch({ args: ['--disable-3d-apis', '--disable-gpu'] });
try {
  async function abre(url, { ancho = 1280, alto = 800, movil = false, mov = false, cookiesVistas = true, sin = [] } = {}) {
    const ctx = await browser.newContext({ viewport: { width: ancho, height: alto }, deviceScaleFactor: 1, hasTouch: movil, isMobile: movil, reducedMotion: mov ? 'no-preference' : 'reduce', locale: 'es-ES' });
    await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
    for (const s of sin) await ctx.route(`**/${s}`, r => r.fulfill({ status: 404, body: '' }));
    if (cookiesVistas) await ctx.addInitScript(k => { try { localStorage.setItem(k, '1'); } catch { /* */ } }, CLAVE);
    const page = await ctx.newPage();
    const pedidas = [], errores = [], erroresOtros = [];
    page.on('request', q => pedidas.push(q.url()));
    page.on('pageerror', e => (ES_DE_OTROS(e.stack || '') ? erroresOtros : errores).push(String(e.message).slice(0, 160)));
    page.on('console', m => { if (m.type() !== 'error') return; const u = m.location()?.url || ''; const t = m.text();
      if (/ERR_FAILED|ERR_ABORTED|net::/.test(t) && !u.startsWith(BASE)) return;
      if (/Failed to load resource/.test(t)) return;   // los 4xx se cuentan abajo, con su URL
      (ES_DE_OTROS(u) || ES_DE_OTROS(t) ? erroresOtros : errores).push(t.slice(0, 160)); });
    page.on('response', r => { if (r.status() >= 400 && r.url().startsWith(BASE) && !sin.some(s => r.url().endsWith(s))) (ES_DE_OTROS(r.url()) ? erroresOtros : errores).push(`${r.status()} ${r.url().replace(BASE, '')}`); });
    await page.goto(BASE + url, { waitUntil: 'load' });
    return { ctx, page, pedidas, errores, erroresOtros };
  }
  const desborda = page => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  const listaPortada = (page, p) => page.waitForFunction(p => document.documentElement.dataset.portada === p && document.querySelector(`.portada-${p}.lista`), p, { timeout: 10000 }).then(() => true, () => false);
  const dosFotogramas = page => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r)))));

  /* ---- 3. la web limpia: sin ?revision ---- */
  {
    const { ctx, page, pedidas, errores, erroresOtros } = await abre('', { mov: true });
    ok(`sin ?revision sale la portada ${PRIMERA.toUpperCase()} montada`, await listaPortada(page, PRIMERA));
    ok('sin ?revision el mando no se ve', await page.evaluate(() => { const m = document.getElementById('mando'); return !m || (m.hidden && getComputedStyle(m).display === 'none'); }));
    ok('sin ?revision no sale la nota «fotos provisionales»', await page.evaluate(() => { const p = document.querySelector('.provisional'); return !p || getComputedStyle(p).display === 'none'; }));
    for (const otra of ['a', 'b'].filter(p => p !== PRIMERA))
      ok(`sin ?revision la portada ${otra.toUpperCase()} ni se descarga`, !pedidas.some(u => new RegExp(`portada-${otra}\\.${otra === 'b' ? '|foces\\.json' : ''}`).test(u)), pedidas.filter(u => /portada-|foces/.test(u)).map(u => u.replace(BASE, '')).join(' '));
    ok(`el pie es el de la portada ${PRIMERA.toUpperCase()}`, await page.evaluate(p => getComputedStyle(document.querySelector(`.pie-${p}`)).display !== 'none' && [...document.querySelectorAll('.pie-objeto')].filter(e => getComputedStyle(e).display !== 'none').length === 1, PRIMERA));
    await page.waitForTimeout(400);
    ok('sin errores en consola (de la web)', !errores.length, errores.slice(0, 4).join(' | '));
    if (erroresOtros.length) depende('errores de Valle o Dentro', erroresOtros.slice(0, 4).join(' | '));
    ok('nada se guarda salvo el aviso de cookies', await page.evaluate(k => Object.keys(localStorage).every(x => x === k) && !document.cookie, CLAVE), await page.evaluate(() => Object.keys(localStorage).join(',')));
    ok('el mando de la reunión nunca guarda nada (no hay localStorage de portada ni versión)', !/localStorage\.setItem\([^)]*(portada|version|densidad)/.test(lee('js/main.js')));
    // la portada A recorre su scroll sin romperse (el pie de la portada aparece al final)
    if (PRIMERA === 'a') {
      const fin = await page.evaluate(async () => {
        const s = document.getElementById('portada'); const total = s.offsetHeight - innerHeight;
        scrollTo(0, total * 0.95); await new Promise(r => setTimeout(r, 250));
        const t = document.querySelector('.pa-pie'), v = document.querySelector('.pa-velo');
        return { pie: +getComputedStyle(t).opacity, velo: +getComputedStyle(v).opacity };
      });
      ok('A: al final del scroll de la portada sale el pie (velo y texto)', fin.velo > 0.5 && fin.pie > 0.5, JSON.stringify(fin));
    }
    await ctx.close();
  }

  /* ---- 4. densidades ---- */
  {
    const { ctx, page } = await abre(CON_MANDO ? '?revision' : '');
    const estado = () => page.evaluate(() => ({
      sobria: document.documentElement.classList.contains('sobria'),
      perfil: (s => s.display === 'none' ? 'ninguno' : s.clipPath.slice(0, 7))(getComputedStyle(document.querySelector('.con-perfil'), '::before')),
      iconos: getComputedStyle(document.querySelector('.grupo .ico')).display,
      km: getComputedStyle(document.querySelector('.minutos .km')).display,
    }));
    if (CON_DENSIDAD) {
      const e0 = await estado();
      ok('«Horizonte»: cortes con la silueta de los montes, iconos; Alrededor en línea de minutos', !e0.sobria && e0.perfil === 'polygon' && e0.iconos !== 'none', JSON.stringify(e0));
      await page.evaluate(() => { window.__dens = []; addEventListener('nayala:densidad', e => window.__dens.push(e.detail)); });
      await page.click('#mando [data-densidad="sobria"]');
      const e1 = await estado();
      ok('«Sobria»: sin siluetas ni iconos; Alrededor en tabla con km', e1.sobria && e1.perfil !== 'polygon' && e1.iconos === 'none' && e1.km !== 'none', JSON.stringify(e1));
      ok('«Sobria»: va a la URL y avisa (nayala:densidad)', page.url().includes('version=sobria') && (await page.evaluate(() => window.__dens))[0]?.densidad === 'sobria');
      ok('el mando marca lo elegido (aria-pressed)', await page.getAttribute('#mando [data-densidad="sobria"]', 'aria-pressed') === 'true');
      await page.click('#mando [data-densidad="horizonte"]');
      ok('vuelta a «Horizonte» (y fuera de la URL)', !(await estado()).sobria && !page.url().includes('version'));
      await page.goto(BASE + '?revision&version=sobria');
      ok('?revision&version=sobria se aplica antes de pintar', await page.evaluate(() => document.documentElement.classList.contains('sobria')));
      await page.goto(BASE + '?version=sobria');
      ok('sin ?revision, version=sobria no hace nada', await page.evaluate(() => !document.documentElement.classList.contains('sobria')));
      await page.goto(BASE + '?revision');
      const m = await page.evaluate(() => { const r = document.getElementById('mando').getBoundingClientRect(); return { l: Math.round(r.left), b: Math.round(innerHeight - r.bottom), t: document.getElementById('mando').textContent.replace(/\s+/g, ' ').trim() }; });
      ok('el mando va abajo a la izquierda, con «La ventana · Las Foces» y «Horizonte · Sobria»', m.l < 40 && m.b < 40 && /La ventana/.test(m.t) === (PORTADAS.length === 2) && /Horizonte/.test(m.t) && /Sobria/.test(m.t), JSON.stringify(m));
      ok('con ?revision sale la nota «fotos provisionales»', await page.evaluate(() => getComputedStyle(document.querySelector('.provisional')).display !== 'none'));
    } else {
      const e = await estado();
      ok(`versión fija ${SOBRIA_FIJA ? 'Sobria' : 'Horizonte'}`, SOBRIA_FIJA ? (e.sobria && e.iconos === 'none') : (!e.sobria && e.perfil === 'polygon'), JSON.stringify(e));
    }
    await ctx.close();
  }

  /* ---- 5. mando de portada: B → A → B → A, sin fugas, y los gestos táctiles ---- */
  const toque = async (ctx, page) => { const cdp = await ctx.newCDPSession(page); return async (tipo, x, y) => cdp.send('Input.dispatchTouchEvent', { type: tipo, touchPoints: tipo === 'touchEnd' ? [] : [{ x, y }] }); };
  const huellaB = page => page.evaluate(() => { const c = document.querySelector('.pb-foces'); if (!c || !c.width) return 0; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let h = 0; for (let i = 0; i < d.length; i += 89) h = (h * 31 + d[i]) | 0; return h; });
  const huellaA = page => page.evaluate(() => document.querySelector('.pa-hojas')?.innerHTML.length + ':' + (document.querySelector('.pa-hojas')?.innerHTML || '').slice(0, 400));
  const quieta = async (page, f) => { let h0 = await f(page); for (let i = 0; i < 40; i++) { await page.waitForTimeout(100); const h = await f(page); if (h === h0) return h; h0 = h; } return h0; };
  async function gestoA(ctx, page) {
    const toca = await toque(ctx, page);
    await page.evaluate(() => scrollTo(0, 0));
    const h0 = await quieta(page, huellaA);
    const r = await page.evaluate(() => { const b = document.querySelector('.pa-hojas').getBoundingClientRect(); return { x: b.left + b.width * 0.2, y: b.top + b.height * 0.5 }; });
    await toca('touchStart', r.x, r.y); for (let i = 1; i <= 6; i++) await toca('touchMove', r.x + i * 14, r.y);
    await dosFotogramas(page);
    const h1 = await huellaA(page); await toca('touchEnd');
    const vuelve = await quieta(page, huellaA);
    return { mueve: h1 !== h0, vuelve: vuelve === h0, y: Math.round(r.y) };
  }
  async function gestoB(ctx, page) {
    const toca = await toque(ctx, page);
    await page.evaluate(() => scrollTo(0, 0));
    const h0 = await quieta(page, huellaB);
    const [tx, ty] = await page.evaluate(() => [innerWidth / 2, innerHeight * 0.6]);
    await toca('touchStart', tx - 60, ty); for (let i = 1; i <= 8; i++) await toca('touchMove', tx - 60 + i * 15, ty);
    await dosFotogramas(page);
    const h1 = await huellaB(page); await toca('touchEnd');
    const vuelve = await quieta(page, huellaB);
    return { mueve: h1 !== h0, vuelve: vuelve === h0 };
  }
  if (CON_MANDO && PORTADAS.length === 2) {
    const { ctx, page, errores } = await abre('?revision&portada=b', { ancho: 390, alto: 844, movil: true, mov: true, cookiesVistas: false });
    ok('?revision&portada=b monta la B (con su hoja, no la de la A)', await listaPortada(page, 'b') && (await page.getAttribute('#css-portada', 'href')) === 'css/portada-b.css');
    ok('el mando no se ve mientras está el aviso de cookies', await page.evaluate(() => getComputedStyle(document.getElementById('mando')).display === 'none'));
    await page.click('#cookies-ok');
    ok('al aceptar las cookies sale el mando', await page.evaluate(() => getComputedStyle(document.getElementById('mando')).display !== 'none'));
    ok('con la B, el pie es el perfil de las Foces', await page.evaluate(() => getComputedStyle(document.querySelector('.pie-b')).display !== 'none' && getComputedStyle(document.querySelector('.pie-a')).display === 'none' && document.querySelectorAll('.pie-b .pp-linea').length === 1));
    const gB = await gestoB(ctx, page);
    ok('B: el dedo de lado gira la mirada por la garganta y vuelve al frente', gB.mueve && gB.vuelve, JSON.stringify(gB));
    const inv = () => page.evaluate(() => NAYALA.portadas.inventario());
    const invB = await inv();
    await page.click('#mando [data-portada="a"]');
    ok('mando → A: monta la A', await listaPortada(page, 'a'));
    const invA1 = await inv();
    ok('al cambiar, de la B no queda nada (bucles, oyentes, observadores)', !invA1.b || Object.values(invA1.b).every(v => v === 0), JSON.stringify(invA1));
    ok('la URL ya no dice portada=b', !page.url().includes('portada=b'));
    const gA = await gestoA(ctx, page);
    ok('A: el dedo cierra las hojas de la ventana y, al soltar, se vuelven a abrir', gA.mueve && gA.vuelve, JSON.stringify(gA));
    await page.click('#mando [data-portada="b"]'); await listaPortada(page, 'b');
    await page.click('#mando [data-portada="a"]'); await listaPortada(page, 'a');
    const invA2 = await inv();
    const sinRaf = o => JSON.stringify({ ...o, rafs: undefined });   // el rAF pendiente depende de si se está moviendo
    ok('A → B → A: los mismos oyentes y observadores que la primera vez (no se acumulan)', sinRaf(invA2.a) === sinRaf(invA1.a) && invA2.a.rafs <= 1, `${JSON.stringify(invA1.a)} / ${JSON.stringify(invA2.a)}`);
    nota(`inventario B al montar: ${JSON.stringify(invB.b)}`);
    ok('sin errores al cambiar de portada', !errores.length, errores.slice(0, 3).join(' | '));
    await ctx.close();
  } else if (PORTADAS.length === 1) {
    const p = PORTADAS[0];
    const { ctx, page } = await abre('', { ancho: 390, alto: 844, movil: true, mov: true });
    ok(`queda solo la portada ${p.toUpperCase()} y se monta`, await listaPortada(page, p));
    ok('no hay botones de portada', !(await page.$('[data-portada]:not(html)')));
    const g = p === 'a' ? await gestoA(ctx, page) : await gestoB(ctx, page);
    ok(`${p.toUpperCase()}: el gesto táctil mueve y vuelve`, g.mueve && g.vuelve, JSON.stringify(g));
    await ctx.close();
  }

  /* ---- 5 bis. la B en móviles pequeños: lo que se lee no se monta ---- */
  if (PORTADAS.includes('b')) {
    for (const [w, h] of [[390, 844], [375, 667]]) {
      const { ctx, page } = await abre(CON_MANDO && PRIMERA !== 'b' ? '?revision&portada=b' : '', { ancho: w, alto: h, movil: true, mov: true });
      await listaPortada(page, 'b');
      const choques = [];
      for (const f of [0, 0.25, 0.5, 0.75, 0.98]) {
        const c = await page.evaluate(async f => {
          const s = document.getElementById('portada'); scrollTo(0, (s.offsetHeight - innerHeight) * f);
          await new Promise(r => setTimeout(r, 180));
          const vis = el => { if (!el) return null; let o = 1; for (let e = el; e && e !== document.body; e = e.parentElement) o *= +getComputedStyle(e).opacity; const r = el.getBoundingClientRect(); return o > 0.15 && r.width && r.bottom > 0 && r.top < innerHeight ? r : null; };
          const piezas = { titulo: '.pb-texto h1', entrada: '.pb-entrada', botones: '.pb-texto .botones', contador: '.pb-contador', pin: '.pb-pin', llegada: '.pb-llegada', antetitulo: '.pb-antetitulo' };
          const rs = Object.entries(piezas).map(([n, s]) => [n, vis(document.querySelector(s))]).filter(x => x[1]);
          const out = [];
          for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) {
            const [a, A] = rs[i], [b, B] = rs[j];
            if (A.left < B.right - 2 && B.left < A.right - 2 && A.top < B.bottom - 2 && B.top < A.bottom - 2) out.push(`${a}/${b}`);
          }
          const fuera = rs.filter(([, r]) => r.left < -1 || r.right > innerWidth + 1).map(x => x[0] + ' se sale');
          return [...out, ...fuera];
        }, f);
        if (c.length) choques.push(`${Math.round(f * 100)}%: ${c.join(', ')}`);
      }
      ok(`B a ${w}×${h}: título, entradilla, botones, contador y pin no se montan en ningún punto del scroll`, !choques.length, choques.join(' | '));
      await ctx.close();
    }
  }

  /* ---- 6. cookies: cuatro pasos ---- */
  {
    const { ctx, page } = await abre('', { cookiesVistas: false });
    ok('cookies 1: primera visita, sale el aviso', await page.isVisible('#cookies'));
    await page.click('#cookies-ok');
    ok('cookies 2: «Entendido» lo cierra', !(await page.isVisible('#cookies')));
    ok(`cookies 3: se guarda solo ${CLAVE}`, await page.evaluate(k => localStorage.getItem(k) === '1' && Object.keys(localStorage).length === 1, CLAVE));
    await page.reload();
    ok('cookies 4: al volver no sale', !(await page.isVisible('#cookies')));
    await ctx.close();
  }

  /* ---- 7. móvil: menú, mapa, simulador ---- */
  {
    const { ctx, page } = await abre('', { ancho: 390, alto: 844, movil: true });
    ok('menú móvil: cerrado al llegar', await page.getAttribute('#menu-boton', 'aria-expanded') === 'false');
    await page.click('#menu-boton');
    ok('menú móvil: se abre (aria-expanded y visible)', await page.getAttribute('#menu-boton', 'aria-expanded') === 'true' && await page.isVisible('#menu a[href="#casa"]'));
    await page.keyboard.press('Escape');
    ok('menú móvil: Escape lo cierra', await page.getAttribute('#menu-boton', 'aria-expanded') === 'false');
    ok('mapa: no hay iframe antes de pulsar', !(await page.$('#mapa iframe')));
    await page.click('#mapa-boton');
    ok('mapa: al pulsar se carga Google Maps', /google\.com\/maps/.test(await page.getAttribute('#mapa iframe', 'src') || ''));
    // simulador
    ok('simulador: marcado como simulación', /Simulación/.test(await page.textContent('.sello-demo')));
    const R = await page.evaluate(() => ({ min: NAYALA.reserva.MIN, precio: NAYALA.reserva.PRECIO, maxp: NAYALA.reserva.MAXP }));
    const libres = await page.$$eval('#motor-cal .cal-dia:not([disabled])', b => b.map(x => x.dataset.k));
    let ent = null, sal = null;
    for (const k of libres) {
      const s = await page.evaluate(([k, n]) => { const d = new Date(k); d.setDate(d.getDate() + n); const c = d.toISOString().slice(0, 10); return NAYALA.reserva.tramoLibre(k, c) ? c : null; }, [k, R.min + 1]);
      if (s && libres.includes(s)) { ent = k; sal = s; break; }
    }
    ok('simulador: hay fechas libres en el mes que se ve', !!(ent && sal), `${ent} → ${sal}`);
    if (ent && sal) {
      // una noche sola: no llega al mínimo
      const una = await page.evaluate(k => { const d = new Date(k); d.setDate(d.getDate() + 1); return d.toISOString().slice(0, 10); }, ent);
      await page.click(`#motor-cal [data-k="${ent}"]`);
      if (await page.$(`#motor-cal [data-k="${una}"]:not([disabled])`)) {
        await page.click(`#motor-cal [data-k="${una}"]`);
        ok(`simulador: una noche avisa del mínimo (${R.min}, supuesto)`, /Mínimo/.test(await page.textContent('#motor-resumen')));
      }
      await page.click(`#motor-cal [data-k="${sal}"]`);
      const noches = Math.round((new Date(sal) - new Date(ent)) / 864e5);
      const total = await page.textContent('#motor-resumen .precio-ejemplo');
      ok(`simulador: «Total de ejemplo» = noches × ${R.precio} €`, /Total de ejemplo/.test(await page.textContent('#motor-resumen')) && total.replace(/\D/g, '') === String(noches * R.precio), `${noches} noches → ${total}`);
      await page.selectOption('#motor-adultos', '6');
      const maxNinos = await page.$$eval('#motor-ninos option', o => Math.max(...o.map(x => +x.value)));
      ok(`simulador: adultos + niños no pasan de ${R.maxp} (supuesto)`, maxNinos === R.maxp - 6, `con 6 adultos, hasta ${maxNinos} niños`);
      await page.selectOption('#motor-adultos', '2'); await page.selectOption('#motor-ninos', '1');
      const u = new URL(await page.getAttribute('#motor-booking', 'href'));
      ok('Booking: checkin, checkout, group_adults, group_children, no_rooms=1 (sin aid/label)', u.pathname === '/hotel/es/casa-nayala.es.html' && u.searchParams.get('checkin') === ent && u.searchParams.get('checkout') === sal && u.searchParams.get('group_adults') === '2' && u.searchParams.get('group_children') === '1' && u.searchParams.get('no_rooms') === '1' && !u.searchParams.has('aid') && !u.searchParams.has('label'), u.search);
      await page.check('#motor-perro');
      ok('perro: aviso del suplemento «por confirmar» y el total no cambia', await page.isVisible('#motor-aviso-perro') && (await page.textContent('#motor-resumen .precio-ejemplo')) === total);
    }
    ok('simulador: el teléfono está junto al botón', /686 75 13 79/.test(await page.textContent('#motor')));
    const primero = await page.$('#motor-cal .cal-dia:not([disabled])[tabindex="0"]') || await page.$('#motor-cal .cal-dia:not([disabled])');
    await primero.focus(); const k0 = await page.evaluate(() => document.activeElement.dataset.k);
    await page.keyboard.press('ArrowRight');
    ok('calendario: las flechas mueven el foco', await page.evaluate(k => document.activeElement.classList.contains('cal-dia') && document.activeElement.dataset.k !== k, k0));
    await ctx.close();
  }

  /* ---- 8. galería y visor por nombre ---- */
  {
    const { ctx, page } = await abre('', { ancho: 1440, alto: 900 });
    const nombres = await page.$$eval('[data-foto]', b => b.map(x => x.dataset.foto));
    let bien = 0; const mal = [];
    for (const n of nombres) {
      await page.click(`[data-foto="${n}"]`);
      const abierto = await page.evaluate(() => document.getElementById('visor').open);
      const vista = await page.getAttribute('#visor-img', 'data-nombre');
      await page.keyboard.press('Escape');
      const vuelve = await page.evaluate(n => document.activeElement?.dataset?.foto === n, n);
      if (abierto && vista === n && vuelve) bien++; else mal.push(n);
    }
    ok(`visor: cada miniatura abre SU foto y el foco vuelve (${bien}/${nombres.length})`, nombres.length >= 40 && !mal.length, mal.join(' '));
    const ESTANCIAS = ['buhardilla', 'cocina', 'dormitorio-azul', 'dormitorio-mostaza', 'dormitorio-cuatro', 'banos', 'escaleras', 'balcon'];
    const r = await page.evaluate(async ([E]) => {
      const o = {}; const boton = document.querySelector('[data-abre]');
      for (const n of [...E, 'baño', 'Salón', 'Escalera', 'cocina-2', 'no-existe']) {
        o[n] = NAYALA.abrirFoto(n, boton) ? document.getElementById('visor-img').dataset.nombre : false;
        document.getElementById('visor').close(); await new Promise(z => setTimeout(z, 20));
      }
      o.foco = document.activeElement === boton; return o;
    }, [ESTANCIAS]);
    ok('NAYALA.abrirFoto con los nombres de Dentro (buhardilla, cocina, dormitorio-azul…) abre la primera de cada estancia y el foco vuelve al botón',
      ESTANCIAS.every(e => r[e] === `${e}-1`) && r['baño'] === 'banos-1' && r['Salón'] === 'buhardilla-1' && r.Escalera === 'escaleras-1' && r['cocina-2'] === 'cocina-2' && r['no-existe'] === false && r.foco, JSON.stringify(r));
    await page.click('[data-foto]'); await page.click('#visor-sig');
    ok('visor: «siguiente» pasa a la segunda', await page.getAttribute('#visor-img', 'data-nombre') === nombres[1]);
    await page.keyboard.press('Escape');
    // fotos pequeñas: nunca más grandes que su tamaño
    const ampliadas = await page.evaluate(async () => {
      const out = [];
      for (const b of document.querySelectorAll('[data-foto]')) {
        const i = b.querySelector('img'); if (!i.complete) await new Promise(r => { i.onload = i.onerror = r; setTimeout(r, 1500); }); if (!i.naturalWidth) continue;
        const k = i.getBoundingClientRect().width / i.naturalWidth; if (k > 1.02 && !i.srcset) out.push(`${b.dataset.foto} ×${k.toFixed(2)}`);
      }
      return out;
    });
    ok('galería: ninguna miniatura se amplía por encima de su tamaño', !ampliadas.length, ampliadas.slice(0, 6).join(' '));
    const pequena = await page.$$eval('[data-foto]', b => (b.find(x => +x.dataset.gw <= 500 || (!x.dataset.gw && +x.querySelector('img').getAttribute('width') <= 500)) || {}).dataset?.foto);
    if (pequena) {
      await page.click(`[data-foto="${pequena}"]`);
      await page.waitForFunction(() => document.getElementById('visor-img').complete);
      const v = await page.evaluate(() => { const i = document.getElementById('visor-img'); return { w: Math.round(i.getBoundingClientRect().width), n: i.naturalWidth }; });
      ok(`visor a 1440: una foto de ${v.n} px se ve a ${v.w} px (no se amplía)`, v.w <= v.n + 1, JSON.stringify(v));
      await page.keyboard.press('Escape');
    }
    const indice = await page.$$eval('.estancias-indice [data-estancia]', a => a.map(x => x.dataset.estancia));
    ok('galería: índice fijo con las estancias, y cada una existe', indice.length >= 8 && await page.evaluate(ids => ids.every(id => document.getElementById(id)), indice), indice.join(' '));
    // foco con forma de ventana (hueco y alféizar)
    await page.focus('.cab-boton'); await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Tab');
    ok('foco: contorno y alféizar debajo', await page.evaluate(() => { const s = getComputedStyle(document.activeElement); return s.outlineStyle !== 'none' && s.boxShadow !== 'none'; }));
    // huecos de Valle y Dentro
    for (const [id, respaldo] of [['valle3d', '.valle-respaldo'], ['dentro', '.dentro-respaldo']]) {
      const h = await page.evaluate(([id, rs]) => { const f = document.getElementById(id); if (!f) return null; const r = document.querySelector(rs); return { oculto: f.hidden, ratio: getComputedStyle(f).aspectRatio, tituloFuera: !f.querySelector('h2'), respaldo: !!r && getComputedStyle(r).display !== 'none' }; }, [id, respaldo]);
      ok(`hueco #${id}: existe, con el título fuera`, h && h.tituloFuera, JSON.stringify(h));
      if (h && h.oculto) ok(`#${id} oculto (sin 3D o sin su módulo): sitio reservado (aspect-ratio) y se ve el respaldo`, h.ratio !== 'auto' && h.respaldo, JSON.stringify(h));
      else depende(`#${id} lo ha abierto su módulo`, 'su aspecto lo mira Álvaro');
    }
    ok('ningún antepasado de #dentro con overflow hidden/auto/scroll (rompería su sticky)', await page.evaluate(() => { for (let e = document.getElementById('dentro').parentElement; e; e = e.parentElement) { const s = getComputedStyle(e); if (/hidden|auto|scroll/.test(s.overflowX + s.overflowY)) return false; } return true; }));
    await ctx.close();
  }

  /* ---- 9. alrededor y ruta: con los datos de Valle y sin ellos ---- */
  {
    const { ctx, page } = await abre('', { sin: ['data/distancias.json', 'data/ruta.json'] });
    const filas = await page.$$eval('#minutos li', l => l.map(x => x.textContent));
    ok('alrededor sin distancias.json: lo de DATOS, con minutos y km', filas.length >= 5 && filas.every(t => /min/.test(t) && /km/.test(t)), `${filas.length} filas`);
    await page.locator('#ruta').scrollIntoViewIfNeeded();
    ok('ruta sin ruta.json: aviso en el hueco del mapa y los datos de la ficha siguen', await page.waitForFunction(() => document.getElementById('ruta').classList.contains('ruta-sin-datos'), null, { timeout: 5000 }).then(() => true, () => false) && /17,9 km/.test(await page.textContent('#ruta-datos')));
    await ctx.close();
  }
  {
    const { ctx, page, errores } = await abre('', { ancho: 390, alto: 844, movil: true });
    if (existe('data/distancias.json')) {
      await page.waitForFunction(() => document.documentElement.classList.contains('distancias-medidas'), null, { timeout: 5000 }).catch(() => {});
      const d = JSON.parse(lee('data/distancias.json'));
      const f2 = await page.$$eval('#minutos li', l => l.map(x => x.textContent));
      ok('alrededor con distancias.json (OSRM): un sitio por fila, ordenados por minutos', f2.length === d.sitios.filter(s => s.tipo !== 'aeropuerto').length && await page.evaluate(() => { const m = [...document.querySelectorAll('#minutos li')].map(l => parseFloat(l.style.getPropertyValue('--min'))); return m.every((v, i) => !i || v >= m[i - 1]); }), `${f2.length} filas`);
      ok('alrededor: el aeropuerto va en la nota, no en la línea', /Aeropuerto/.test(await page.textContent('#minutos-nota')));
    } else depende('data/distancias.json aún no existe (Valle)');
    if (existe('data/ruta.json')) {
      await page.locator('#ruta').scrollIntoViewIfNeeded();
      const lista = await page.waitForFunction(() => document.getElementById('ruta').classList.contains('ruta-lista'), null, { timeout: 8000 }).then(() => true, () => false);
      const m = await page.evaluate(() => ({ curvas: document.querySelectorAll('#ruta .rm-curva').length, traza: !!document.querySelector('#ruta .rm-traza'), corta: !!document.querySelector('#ruta .rm-corta'), casa: !!document.querySelector('#ruta .t-casa:not([hidden])'), perfil: !!document.querySelector('#ruta .ruta-perfil svg .rp-corta'), vb: document.querySelector('#ruta-lienzo svg').getAttribute('viewBox') }));
      ok('ruta: mapa con curvas del MDT05, el PR-AS 31, la variante en fucsia, la casa y el perfil', lista && m.curvas > 20 && m.traza && m.corta && m.casa && m.perfil, JSON.stringify({ ...m, vb: undefined }));
      await page.click('button[data-variante="entera"]');
      await page.waitForTimeout(900);
      const m2 = await page.evaluate(() => ({ vb: document.querySelector('#ruta-lienzo svg').getAttribute('viewBox'), datos: [...document.querySelectorAll('#ruta-datos [data-v]')].filter(e => !e.hidden).map(e => e.textContent.replace(/\s+/g, ' ').trim()), pulsado: document.querySelector('button[data-variante="entera"]').getAttribute('aria-pressed') }));
      ok('ruta: «La ruta entera» aleja el mapa y enseña 17,9 km, +935 m, muy difícil', m2.vb !== m.vb && m2.pulsado === 'true' && m2.datos.join(' ').includes('17,9 km') && m2.datos.join(' ').includes('+935 m') && m2.datos.join(' ').includes('muy difícil'), JSON.stringify(m2));
      ok('ruta: sin errores', !errores.length, errores.slice(0, 3).join(' | '));
    } else depende('data/ruta.json aún no existe (Valle)');
    await ctx.close();
  }

  /* ---- 9 bis. el perfil de la ruta: sus rótulos no se pisan (2026-12-16, Álvaro en el móvil: «La casa» encima de
     «La Paraya» con «La ruta entera»; comprobar-pintado no lo ve porque hace falta pulsar la variante) ---- */
  if (existe('data/ruta.json')) for (const [w, h] of [[390, 844], [320, 640], [1280, 800]]) {
    const { ctx, page } = await abre('', { ancho: w, alto: h, movil: w < 500 });
    await page.locator('#ruta').scrollIntoViewIfNeeded();
    await page.waitForFunction(() => document.getElementById('ruta').classList.contains('ruta-lista'), null, { timeout: 8000 }).catch(() => {});
    for (const variante of ['corta', 'entera']) {
      const b = page.locator(`button[data-variante="${variante}"]`);
      if (await b.count()) await b.click();
      await page.waitForTimeout(50);
      const pisan = await page.evaluate(() => {
        const r = [...document.querySelectorAll('#ruta .ruta-perfil .rp-eje')].filter(e => e.offsetParent).map(e => ({ t: e.textContent.trim(), b: e.getBoundingClientRect() }));
        const mal = [];
        for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++) {
          const a = r[i].b, c = r[j].b;
          if (a.left < c.right - 1 && c.left < a.right - 1 && a.top < c.bottom - 1 && c.top < a.bottom - 1) mal.push(`${r[i].t} / ${r[j].t}`);
        }
        return { n: r.length, mal };
      });
      ok(`ruta ${w}: rótulos del perfil sin pisarse («${variante === 'corta' ? 'Por las Foces' : 'La ruta entera'}»)`, pisan.n >= 4 && !pisan.mal.length, JSON.stringify(pisan));
    }
    await ctx.close();
  }

  /* ---- 10. anchos: nada desborda ---- */
  for (const [w, h] of [[390, 844], [320, 640], [1440, 900], [1280, 800]]) {
    const { ctx, page } = await abre('', { ancho: w, alto: h, movil: w < 500 });
    await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += innerHeight) { scrollTo(0, y); await new Promise(r => setTimeout(r, 30)); } });
    const d = await desborda(page);
    const botonesPartidos = await page.$$eval('.boton', bs => bs.filter(b => b.offsetParent && b.getClientRects().length && b.getBoundingClientRect().height > parseFloat(getComputedStyle(b).fontSize) * 3.2).map(b => b.textContent.trim().slice(0, 30)));
    ok(`${w}×${h}: sin desbordar y sin botones partidos`, d <= 0 && !botonesPartidos.length, `${d > 0 ? `+${d}px ` : ''}${botonesPartidos.join(' | ')}`);
    await ctx.close();
  }

  /* ---- 11. legales y 404 ---- */
  for (const p of LEGALES) {
    const { ctx, page, errores } = await abre(p, { ancho: 320, alto: 640, movil: true });
    ok(`${p}: carga, con título, sin errores y sin desbordar a 320`, (await page.$('h1')) && !errores.length && (await desborda(page)) <= 0, errores.join(' | '));
    await ctx.close();
  }
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    const r = await page.goto(BASE + 'no-existe.html');
    ok('404: responde 404 con su página', r.status() === 404 && /no se llega a Ruayer/.test(await page.textContent('h1')));
    await ctx.close();
  }

  /* ---- 12. presupuesto de rendimiento (móvil, CPU ×4, sin 3D) ----
     Dos pasadas: «la web» (sin los módulos de Valle y Dentro: lo que es de Web, con tope) y
     «con Valle y Dentro» (sus módulos cargando sin WebGL: se informa, ⧗). */
  async function mide(sinOtros) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, reducedMotion: 'no-preference' });
    await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
    if (sinOtros) await ctx.route(u => ES_DE_OTROS(u.pathname), r => r.fulfill({ status: 404, body: '' }));
    await ctx.addInitScript(k => {
      localStorage.setItem(k, '1');
      window.__lcp = 0; window.__lt = []; window.__ev = 0;
      new PerformanceObserver(l => { for (const e of l.getEntries()) window.__lcp = e.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true });
      new PerformanceObserver(l => { for (const e of l.getEntries()) window.__lt.push(Math.round(e.duration)); }).observe({ type: 'longtask', buffered: true });
      new PerformanceObserver(l => { for (const e of l.getEntries()) window.__ev = Math.max(window.__ev, e.duration); }).observe({ type: 'event', buffered: true, durationThreshold: 16 });
    }, CLAVE);
    const page = await ctx.newPage();
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await page.goto(BASE, { waitUntil: 'load' });
    await page.waitForTimeout(1200);
    const lcp = await page.evaluate(() => window.__lcp);
    const ltCarga = await page.evaluate(() => window.__lt.slice());
    await page.evaluate(() => { window.__lt = []; });
    for (let i = 0; i < 24; i++) { await page.mouse.wheel(0, 260); await page.waitForTimeout(60); }   // rueda, no scrollTo
    const ltScroll = await page.evaluate(() => window.__lt.slice());
    await page.locator('#motor-cal').scrollIntoViewIfNeeded();
    await page.click('#motor-cal .cal-dia:not([disabled])');
    await page.waitForTimeout(300);
    const inp = await page.evaluate(() => window.__ev);
    await ctx.close();
    return { lcp: Math.round(lcp), inp: Math.round(inp), ltScroll, maxScroll: ltScroll.length ? Math.max(...ltScroll) : 0, ltCarga };
  }
  if (!process.env.SIN_RENDIMIENTO) {
    const pasadas = [];
    for (let i = 0; i < 3; i++) {
      const x = await mide(true); pasadas.push(x);
      if (x.lcp <= 2500 && x.inp <= 200 && x.maxScroll <= 150) break;
    }
    const m = pasadas.reduce((a, b) => (Math.max(b.inp / 200, b.maxScroll / 150, b.lcp / 2500) < Math.max(a.inp / 200, a.maxScroll / 150, a.lcp / 2500) ? b : a));
    if (pasadas.length > 1) nota(`pasadas: ${pasadas.map(x => `LCP ${x.lcp} · INP ${x.inp} · tarea ${x.maxScroll}`).join(' | ')}`);
    ok(`LCP en móvil con CPU ×4: ${m.lcp} ms (tope 2500)`, m.lcp > 0 && m.lcp <= 2500);
    ok(`interacción más lenta (clic en el calendario, CPU ×4): ${m.inp} ms (tope 200)`, m.inp <= 200);
    ok(`tareas largas al bajar por la portada (CPU ×4): ${m.ltScroll.length}, la mayor ${m.maxScroll} ms (tope 150)`, m.maxScroll <= 150);
    nota(`tareas largas en la carga: ${m.ltCarga.length ? m.ltCarga.join(', ') + ' ms' : 'ninguna'}`);
    if (existe('js/valle/arranque.js') || existe('js/dentro/arranque.js')) {
      const o = await mide(false);
      depende(`con Valle y Dentro (sin WebGL): LCP ${o.lcp} ms · interacción ${o.inp} ms · al bajar ${o.ltScroll.length} tareas largas, la mayor ${o.maxScroll} ms`, `carga: ${o.ltCarga.join(', ') || 'ninguna'} ms`);
    }
  }
} finally {
  await browser.close();
  servidor.close();
}
console.log(`\n${pasan} pasan · ${fallos} fallan${fallos ? '' : ' · (los ⧗ dependen de Valle o Dentro)'}`);
process.exit(fallos ? 1 : 0);
