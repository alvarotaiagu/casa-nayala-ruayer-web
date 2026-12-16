/* ------------------------------------------------------------------
   Casa Nayala · main.js (agente Web)
   La página: datos de config.js, cabecera y menú, la portada elegida
   (A o B, cada una con montar(seccion) → desmontar()), cookies,
   galería por estancias y visor por NOMBRE (window.NAYALA.abrirFoto, que
   usa también «La casa por dentro»), distancias (data/distancias.json, del
   agente Valle), la ruta (js/ruta.js, con data/ruta.json de Valle), mapa
   bajo clic y el cierre del pie.
   Mando de la reunión: solo con ?revision (la elección vive en la URL). solo-mando
   Scroll nativo, sin GSAP ni Lenis. Con movimiento reducido se apaga el
   movimiento, no el contenido.
   Contrato con Valle y Dentro: eventos nayala:densidad, nayala:portada y
   nayala:sin-3d; window.NAYALA_CONFIG; window.NAYALA.
   ------------------------------------------------------------------ */
import { inventario } from './portada-comun.js';

const raiz = document.documentElement;
const C = window.NAYALA_CONFIG || {};
const NAYALA = (window.NAYALA = window.NAYALA || {});
const reducido = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const guardar = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* sin almacenamiento */ } };
const leer = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const json = url => fetch(url, { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error(url + ' ' + r.status); return r.json(); });
const num = (n, d = 0) => Number(n).toLocaleString('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d });
const esc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const dato = k => k.split('.').reduce((o, p) => (o == null ? o : o[p]), C);

/* ---------- 1. los datos (config.js manda; null = «por confirmar», se queda lo del HTML) ---------- */
$$('[data-dato]').forEach(el => { const v = dato(el.dataset.dato); if (v != null && typeof v !== 'object') { el.textContent = v; el.classList.remove('por-confirmar'); } });
$$('[data-dato-href]').forEach(el => { const v = dato(el.dataset.datoHref); if (v != null) el.href = (el.dataset.prefijo || '') + v; });
$$('[data-dato-num]').forEach(el => { const v = dato(el.dataset.datoNum); if (Number.isFinite(v)) el.textContent = num(v); });

/* ---------- 2. sin 3D: ?sin-3d, ahorro de datos o un navegador sin WebGL (Valle y Dentro lo leen) ---------- */
{
  const q = new URLSearchParams(location.search);
  const sin = q.has('sin-3d') || !!(navigator.connection && navigator.connection.saveData) || !('WebGLRenderingContext' in window);
  NAYALA.sin3d = sin;
  raiz.classList.toggle('sin-3d', sin);
  if (sin) dispatchEvent(new CustomEvent('nayala:sin-3d', { detail: { motivo: q.has('sin-3d') ? 'url' : 'navegador' } }));
}

/* ---------- 3. cabecera: sólida en cuanto la portada se va ---------- */
const cab = $('#cab');
new IntersectionObserver(es => {
  const e = es[es.length - 1];
  cab.classList.toggle('solida', !e.isIntersecting && e.boundingClientRect.top < cab.offsetHeight);
}, { rootMargin: '-68px 0px 0px 0px' }).observe($('#fin-portada'));

/* ---------- 4. menú móvil ---------- */
const menu = $('#menu'), botonMenu = $('#menu-boton');
function cerrarMenu() { menu.classList.remove('abierto'); botonMenu.setAttribute('aria-expanded', 'false'); raiz.classList.remove('menu-abierto'); }
botonMenu.addEventListener('click', () => {
  const abrir = !menu.classList.contains('abierto');
  menu.classList.toggle('abierto', abrir);
  raiz.classList.toggle('menu-abierto', abrir);
  botonMenu.setAttribute('aria-expanded', String(abrir));
  if (abrir) menu.querySelector('a')?.focus();
});
addEventListener('keydown', e => { if (e.key === 'Escape' && menu.classList.contains('abierto')) { cerrarMenu(); botonMenu.focus(); } });
document.addEventListener('click', e => {
  const a = e.target.closest('a[href^="#"]'); if (!a) return;
  const id = a.getAttribute('href').slice(1), t = id && document.getElementById(id);
  if (!t || a.closest('.estancias-indice')) return;
  e.preventDefault();
  cerrarMenu();
  t.scrollIntoView({ behavior: reducido ? 'auto' : 'smooth' });
  history.replaceState(null, '', location.search + '#' + id);
});

/* ---------- 5. la portada: solo se carga la elegida (su CSS y su JS) ---------- */
const seccion = $('#portada');
const PORTADAS = {
  a: () => import('./portada-a.js'), // solo-portada-a
  b: () => import('./portada-b.js'), // solo-portada-b
};
let desmontarPortada = null;
// la hoja de la portada ya está puesta (y es la que dice el href, no la anterior)
const cssListo = l => new Promise(ok => {
  if (l.sheet && l.sheet.href && l.sheet.href.endsWith(l.getAttribute('href'))) return ok();
  const fin = () => ok();
  l.addEventListener('load', fin, { once: true }); l.addEventListener('error', fin, { once: true }); setTimeout(fin, 4000);
});
async function montarPortada(n) {
  const mod = await PORTADAS[n]();
  const l = $('#css-portada'); if (l) await cssListo(l);
  desmontarPortada = mod.montar(seccion);
  raiz.dataset.portada = n;
  if (mod.pie) mod.pie($('.pie-b .pie-perfil')); // solo-portada-b
  dispatchEvent(new CustomEvent('nayala:portada', { detail: { portada: n } }));
}
NAYALA.portadas = { inventario, actual: () => raiz.dataset.portada };

// MANDO DE PORTADA (no viaja al cliente: lo quita scripts/quitar-portada.mjs)
const htmlA = seccion.querySelector('.portada-a') ? seccion.innerHTML : '';
let turno = 0;
async function cambiarPortada(n) {
  if (n === raiz.dataset.portada || !PORTADAS[n]) return;
  const mio = ++turno;
  if (desmontarPortada) { desmontarPortada(); desmontarPortada = null; }
  const l = $('#css-portada');
  await new Promise(ok => {
    const fin = () => ok();
    l.addEventListener('load', fin, { once: true }); l.addEventListener('error', fin, { once: true }); setTimeout(fin, 4000);
    l.href = `css/portada-${n}.css`;
  });
  if (mio !== turno) return;
  if (n === 'a') seccion.innerHTML = htmlA;
  else seccion.innerHTML = '';
  if (scrollY < seccion.offsetHeight + innerHeight) scrollTo(0, 0);
  await montarPortada(n);
  ponerEnUrl('portada', n === 'b' ? 'b' : null);
  marcarMando();
}
NAYALA.cambiarPortada = cambiarPortada;
$$('#mando [data-portada]').forEach(b => b.addEventListener('click', () => cambiarPortada(b.dataset.portada)));
// /MANDO DE PORTADA
montarPortada(PORTADAS[raiz.dataset.portada] ? raiz.dataset.portada : Object.keys(PORTADAS)[0]);

/* ---------- 6. MANDO DE MAQUETA (no viaja al cliente: lo quita scripts/quitar-mando.mjs) ---------- */
function ponerEnUrl(k, v) {
  const q = new URLSearchParams(location.search);
  if (v) q.set(k, v); else q.delete(k);
  history.replaceState(null, '', '?' + q.toString().replace(/=(?=&|$)/g, '') + location.hash);
}
function marcarMando() {
  $$('#mando [data-portada]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.portada === raiz.dataset.portada)));
  const sobria = raiz.classList.contains('sobria');
  $$('#mando [data-densidad]').forEach(b => b.setAttribute('aria-pressed', String((b.dataset.densidad === 'sobria') === sobria)));
}
if (raiz.classList.contains('revision')) {
  $('#mando').hidden = false;
  $$('#mando [data-densidad]').forEach(b => b.addEventListener('click', () => {
    const sobria = b.dataset.densidad === 'sobria';
    raiz.classList.toggle('sobria', sobria);
    ponerEnUrl('version', sobria ? 'sobria' : null);
    marcarMando();
    dispatchEvent(new CustomEvent('nayala:densidad', { detail: { densidad: sobria ? 'sobria' : 'horizonte' } }));
  }));
  marcarMando();
}
/* /MANDO DE MAQUETA */
NAYALA.densidad = () => (raiz.classList.contains('sobria') ? 'sobria' : 'horizonte');

/* ---------- 7. cookies (la única cosa que se guarda: que has visto el aviso) ---------- */
const avisoC = $('#cookies');
if (!leer('nayala-cookies-vistas')) { avisoC.hidden = false; raiz.classList.add('cookies-abiertas'); }
$('#cookies-ok').addEventListener('click', () => { avisoC.hidden = true; raiz.classList.remove('cookies-abiertas'); guardar('nayala-cookies-vistas', '1'); });

/* ---------- 8. galería: el índice marca la estancia que se ve ---------- */
const enlacesE = $$('[data-estancia]');
const indice = $('.estancias-indice');
const verEst = new IntersectionObserver(es => es.forEach(e => {
  if (!e.isIntersecting) return;
  enlacesE.forEach(a => { const si = a.dataset.estancia === e.target.id; a.classList.toggle('es-actual', si); if (si) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
  const activo = enlacesE.find(a => a.dataset.estancia === e.target.id);
  if (activo && indice && indice.scrollWidth > indice.clientWidth) indice.scrollTo({ left: activo.offsetLeft - 16, behavior: reducido ? 'auto' : 'smooth' });
}), { rootMargin: '-40% 0px -55% 0px' });
$$('.estancia').forEach(a => verEst.observe(a));
enlacesE.forEach(a => a.addEventListener('click', e => {
  e.preventDefault();
  document.getElementById(a.dataset.estancia)?.scrollIntoView({ behavior: reducido ? 'auto' : 'smooth' });
}));
// el índice desborda en el móvil: solo entonces es enfocable (PLIEGO §5)
function indiceEnfocable() {
  if (!indice) return;
  const desborda = indice.scrollWidth > indice.clientWidth + 2;
  if (desborda) { indice.tabIndex = 0; indice.setAttribute('role', 'group'); } else { indice.removeAttribute('tabindex'); indice.removeAttribute('role'); }
}
indiceEnfocable();
if (indice) new ResizeObserver(indiceEnfocable).observe(indice);

/* ---------- 9. visor: abre por NOMBRE; la serie es la de la galería, en el mismo orden ---------- */
const visor = $('#visor'), vImg = $('#visor-img'), vPie = $('#visor-pie'), vCuenta = $('#visor-cuenta');
const serie = $$('[data-foto]').map(b => {
  const img = b.querySelector('img');
  return { nombre: b.dataset.foto, alt: img.alt, peque: img.getAttribute('src'), grande: b.dataset.grande || img.getAttribute('src'), w: +b.dataset.gw || +img.getAttribute('width'), h: +b.dataset.gh || +img.getAttribute('height'), boton: b };
});
let vi = 0, origen = null;
function mostrar(i) {
  vi = (i + serie.length) % serie.length;
  const f = serie[vi];
  // a su tamaño: el width/height de la foto grande; el CSS solo la encoge si no cabe
  vImg.width = f.w; vImg.height = f.h;
  vImg.alt = f.alt; vImg.dataset.nombre = f.nombre;
  // primero la pequeña (ya en caché) y la grande al cargar: en el móvil no se queda la anterior a la vista
  vImg.src = f.peque;
  if (f.grande !== f.peque) { const pre = new Image(); pre.onload = () => { if (vImg.dataset.nombre === f.nombre) vImg.src = pre.src; }; pre.src = f.grande; }
  vPie.textContent = f.alt;
  vCuenta.textContent = `${vi + 1} de ${serie.length}`;
}
const llano = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim().replace(/\s+/g, '-');
const ALIAS = {
  bano: 'banos', banos: 'banos', aseo: 'banos', 'cuarto-de-bano': 'banos',
  comedor: 'buhardilla', salon: 'buhardilla', 'sala': 'buhardilla', bajocubierta: 'buhardilla', desvan: 'buhardilla',
  azul: 'dormitorio-azul', matrimonio: 'dormitorio-azul', 'dormitorio-de-matrimonio': 'dormitorio-azul',
  mostaza: 'dormitorio-mostaza', amarillo: 'dormitorio-mostaza', 'dormitorio-amarillo': 'dormitorio-mostaza',
  cuatro: 'dormitorio-cuatro', 'cuatro-camas': 'dormitorio-cuatro', 'dormitorio-de-cuatro-camas': 'dormitorio-cuatro', literas: 'dormitorio-cuatro', velux: 'dormitorio-cuatro',
  escalera: 'escaleras', pasillo: 'escaleras', pasillos: 'escaleras', entrada: 'escaleras', portal: 'escaleras',
  terraza: 'balcon', exterior: 'fuera', fachada: 'fuera', jardin: 'fuera', patio: 'fuera',
  dormitorio: 'dormitorio-azul', habitacion: 'dormitorio-azul',
};
/** abre el visor en la foto `nombre` ('cocina-2') o en la primera de una estancia ('cocina', 'baño', 'salón'…);
    al cerrar, el foco vuelve a `desde` (o al elemento que lo tenía). Devuelve false si no hay fotos de eso. */
function abrirFoto(nombre, desde) {
  if (desde && !(desde instanceof Element)) desde = desde.boton instanceof Element ? desde.boton : null;
  const n = llano(nombre);
  let i = serie.findIndex(f => f.nombre === n);
  if (i < 0) { const est = ALIAS[n] || n; i = serie.findIndex(f => f.nombre.startsWith(est + '-')); }
  if (i < 0) return false;
  origen = desde || document.activeElement || null;
  mostrar(i);
  if (!visor.open) visor.showModal();
  $('#visor-cerrar').focus();
  return true;
}
NAYALA.abrirFoto = abrirFoto;
NAYALA.estancias = () => [...new Set(serie.map(f => f.nombre.replace(/-\d+$/, '')))];
serie.forEach(f => f.boton.addEventListener('click', () => abrirFoto(f.nombre, f.boton)));
$$('[data-abre]').forEach(b => b.addEventListener('click', () => abrirFoto(b.dataset.abre, b)));
$('#visor-ant').addEventListener('click', () => mostrar(vi - 1));
$('#visor-sig').addEventListener('click', () => mostrar(vi + 1));
$('#visor-cerrar').addEventListener('click', () => visor.close());
visor.addEventListener('close', () => { if (origen && origen.focus) origen.focus(); });
visor.addEventListener('keydown', e => { if (e.key === 'ArrowLeft') mostrar(vi - 1); if (e.key === 'ArrowRight') mostrar(vi + 1); });
visor.addEventListener('click', e => { if (e.target === visor) visor.close(); });
let x0 = null;
visor.addEventListener('pointerdown', e => { x0 = e.clientX; });
visor.addEventListener('pointerup', e => { if (x0 != null && Math.abs(e.clientX - x0) > 60 && e.pointerType !== 'mouse') mostrar(vi + (e.clientX < x0 ? 1 : -1)); x0 = null; });

/* ---------- 10. alrededor: data/distancias.json (OSRM, del agente Valle); si no está, lo del HTML (DATOS) ---------- */
const listaMin = $('#minutos');
json('data/distancias.json').then(d => {
  const sitios = (d && Array.isArray(d.sitios) ? d.sitios : []).filter(s => s && s.nombre && Number.isFinite(+s.minutos));
  if (sitios.length < 3) return;
  const enLinea = sitios.filter(s => s.tipo !== 'aeropuerto').sort((a, b) => a.minutos - b.minutos);
  const aero = sitios.find(s => s.tipo === 'aeropuerto');
  const max = Math.max(...enLinea.map(s => +s.minutos));
  listaMin.style.setProperty('--max', String(Math.ceil((max + 6) / 5) * 5));
  listaMin.style.setProperty('--n', String(enLinea.length));
  listaMin.innerHTML = enLinea.map((s, i) => `<li data-tipo="${esc(s.tipo || 'pueblo')}" style="--min: ${Math.round(+s.minutos)}; --i: ${i}"><b>${esc(s.nombre)}</b><span class="min">${Math.round(+s.minutos)} min</span><span class="km">${num(+s.km, +s.km < 20 ? 1 : 0)} km</span></li>`).join('');
  if (aero) $('#minutos-nota').textContent = `${aero.nombre}: ${Math.round(+aero.minutos)} min, ${num(+aero.km, 0)} km.`;
  raiz.classList.add('distancias-medidas');
}).catch(() => { /* se queda lo medido en DATOS (el HTML) */ });

/* ---------- 11. la ruta: se carga al acercarse (js/ruta.js lee data/ruta.json) ---------- */
{
  const sec = $('#ruta');
  const io = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) return;
    io.disconnect();
    import('./ruta.js').then(m => m.montar(sec)).catch(() => {
      sec.classList.add('ruta-sin-datos');
      $('#ruta-lienzo').innerHTML = '<p>El mapa de la ruta no se ha podido cargar. </p>';
    });
  }, { rootMargin: '600px 0px' });
  io.observe(sec);
}

/* ---------- 12. mapa solo bajo clic (sin cookies de Google hasta que se pide) ---------- */
$('#mapa-boton').addEventListener('click', () => {
  const m = $('#mapa');
  m.innerHTML = `<iframe title="Mapa: Casa Nayala en Ruayer" src="https://www.google.com/maps?q=${encodeURIComponent(C.mapa || 'Casa Nayala, Ruayer, Asturias')}&output=embed" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>`;
  m.classList.add('cargado');
});

/* ---------- 13. el pie: la ventana se enciende al llegar (la A); el camino llega a la casa (la B) ---------- */
{
  const objetos = $$('.pie-objeto');
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) e.target.classList.add('encendida'); }), { threshold: 0.4 });
  objetos.forEach(o => io.observe(o));
}
