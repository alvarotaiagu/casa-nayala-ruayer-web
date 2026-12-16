// «La casa por dentro» en Node, SIN navegador ni WebGL (agente Dentro). Ejecuta de verdad js/dentro/arranque.js y
// js/dentro/escena.js (con Three.js de verdad: geometrías, cámara, rayos) cambiando solo WebGLRenderer por uno de
// mentira (gancho de módulos de Node) y poniendo un DOM mínimo. Comprueba:
//   1. el modelo (data/dentro.json): cada estancia con su razón, dentro de la casa, sin pisarse, con el nombre que
//      abre Web; los muebles dentro de su estancia;
//   2. que CADA estancia responde al toque en su planta (en tres tamaños) y abre sus fotos con NAYALA.abrirFoto;
//      que los rótulos (botones) también; que tocar lo rayado (sin fotos) no abre nada;
//   3. que arrastrar a los lados gira y no abre; los tres botones de planta; la pista (scroll → planta);
//   4. Sobria, movimiento reducido, ?sin-3d, sin WebGL; y que nada da NaN.
// NO dice cómo se ve: eso, la vista previa por software (scripts/dentro-previa.mjs) y el Chrome de Álvaro.
// Uso: node scripts/dentro-prueba.mjs        (sale con código 1 si algo falla)
import fs from 'node:fs';
import path from 'node:path';
import { register } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const R = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tresURL = pathToFileURL(path.join(R, 'js/vendor/three.module.min.js')).href;
const D = JSON.parse(fs.readFileSync(path.join(R, 'data/dentro.json'), 'utf8'));
let fallos = 0, bien = 0;
const ok = (c, msg) => { if (c) { bien++; if (process.argv.includes('--todo')) console.log('  ok   ' + msg); } else { fallos++; console.log('  MAL  ' + msg); } return c; };
const titulo = t => console.log('\n· ' + t);

// ---- Three.js con un WebGLRenderer de mentira (solo para js/dentro/)
const falso = `export * from '${tresURL}';
export const pintados = { n: 0, sombras: 0 };
export class WebGLRenderer {
  constructor(o) { this.domElement = o.canvas; this.shadowMap = { enabled: false, autoUpdate: true, needsUpdate: false, type: 0 };
    this.capabilities = { getMaxAnisotropy: () => 8 }; this.info = { render: { calls: 0 } }; this.pr = 1; this.tam = [0, 0]; globalThis.__renderer = this; }
  setClearColor() {} setPixelRatio(p) { this.pr = p; } getPixelRatio() { return this.pr; } setSize(w, h) { this.tam = [w, h]; }
  compile(e, c) { e.updateMatrixWorld(); c.updateMatrixWorld(); }
  render(e, c) { pintados.n++; if (this.shadowMap.needsUpdate) { pintados.sombras++; this.shadowMap.needsUpdate = false; }
    e.updateMatrixWorld(); c.updateMatrixWorld(); globalThis.__camara = c; globalThis.__escena = e; globalThis.__pintados = pintados; }
  dispose() { this.muerto = true; }
}`;
register('data:text/javascript,' + encodeURIComponent(`
export async function resolve(esp, ctx, sig) {
  if (esp.endsWith('three.module.min.js') && ctx.parentURL && ctx.parentURL.includes('/js/dentro/')) return { url: 'data:text/javascript,' + encodeURIComponent(${JSON.stringify(falso)}), shortCircuit: true };
  return sig(esp, ctx);
}`));
const THREE = await import(tresURL);

/* ================================================================== */
titulo('1 · el modelo (data/dentro.json)');
const { construir, etapa, geometria } = await import(pathToFileURL(path.join(R, 'js/dentro/modelo.js')).href);
const G = geometria(D), MODELO = construir(D);
const html = fs.readFileSync(path.join(R, 'index.html'), 'utf8');
const abreWeb = new Set([...html.matchAll(/data-abre="([^"]+)"/g)].map(m => m[1]));
for (const e of D.estancias) {
  ok((e.deducido === true || e.inventado === true) && typeof e.razon === 'string' && e.razon.length > 20, `${e.id}: marcada como deducida o inventada, con su razón`);
  ok(abreWeb.has(e.foto), `${e.id}: abre «${e.foto}», que es un data-abre de Web`);
  if (e.planta !== 'fuera') for (const r of [e.rect, ...(e.rects || [])]) ok(r[0] >= -1e-6 && r[1] >= -1e-6 && r[2] <= G.L + 1e-6 && r[3] <= G.F + 1e-6 && r[2] > r[0] && r[3] > r[1], `${e.id}: ${JSON.stringify(r)} dentro de la casa (${G.L} × ${G.F} m)`);
}
for (const d of D.deducciones) ok((d.deducido || d.inventado) && d.razon, `deducción «${d.que.slice(0, 40)}…» con su razón`);
for (const k of Object.keys(D.medidas)) if (k !== 'razones') ok(D.medidas.razones && D.medidas.razones[k] || ['tabique', 'tejado', 'vuelo', 'forjado', 'corte'].includes(k), `medida ${k}: con su razón`);
{
  // sin pisarse: los rectángulos de una misma planta (y de su nivel) no se solapan
  const rs = [];
  for (const e of D.estancias) if (e.planta !== 'fuera') for (const r of [e.rect, ...(e.rects || [])]) rs.push({ id: e.id, planta: e.planta, r });
  for (const s of D.sinFotos || []) rs.push({ id: 'sin-fotos', planta: s.planta, r: s.rect });
  let pisan = [];
  for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) {
    const a = rs[i], b = rs[j];
    if (a.planta !== b.planta || a.id === b.id) continue;
    const w = Math.min(a.r[2], b.r[2]) - Math.max(a.r[0], b.r[0]), h = Math.min(a.r[3], b.r[3]) - Math.max(a.r[1], b.r[1]);
    if (w > 0.02 && h > 0.02) pisan.push(`${a.id}/${b.id}`);
  }
  ok(pisan.length === 0, 'las estancias no se pisan' + (pisan.length ? ': ' + pisan.join(', ') : ''));
}
{
  const dentroDe = (e, x, z) => [e.rect, ...(e.rects || [])].some(r => x >= r[0] - 0.06 && x <= r[2] + 0.06 && z >= r[1] - 0.06 && z <= r[3] + 0.06);
  const fuera = [];
  for (const o of D.muebles) {
    const e = o.est ? D.estancias.find(s => s.id === o.est) : D.estancias.find(s => s.planta === o.planta && dentroDe(s, o.en[0], o.en[1]));
    if (!e || e.planta !== o.planta || !dentroDe(e, o.en[0], o.en[1])) fuera.push(`${o.tipo} en ${o.en}`);
  }
  ok(fuera.length === 0, `los ${D.muebles.length} muebles caen dentro de una estancia de su planta` + (fuera.length ? ': ' + fuera.join('; ') : ''));
}
{
  let nan = 0;
  for (const p of MODELO.piezas) for (const v of [...(p.c || []), ...(p.s || []), p.cx, p.cz, p.y0, p.y1, p.r, p.x0, p.x1, p.cy, p.rx, p.ry, p.d0, p.d1, ...(p.pol || []).flat()]) if (v !== undefined && !Number.isFinite(v)) nan++;
  ok(nan === 0, `${MODELO.piezas.length} piezas sin NaN`);
  for (const p of [0, 0.5, 1, 1.5, 2]) { const E = etapa(p, D); ok([E.corte, E.corteTejado, E.mar, E.elev].every(Number.isFinite) && E.mar < E.corte, `etapa ${p}: corte ${E.corte.toFixed(2)}, mar ${E.mar.toFixed(2)}`); }
}

/* ================================================================== */
// ---- un DOM mínimo
class Lista { constructor(el) { this.s = new Set(); this.el = el; } add(...c) { c.forEach(x => this.s.add(x)); } remove(...c) { c.forEach(x => this.s.delete(x)); } contains(c) { return this.s.has(c); } toggle(c, f) { const v = f ?? !this.s.has(c); v ? this.s.add(c) : this.s.delete(c); return v; } }
class Estilo { constructor() { this.v = {}; } setProperty(k, v) { this.v[k] = v; } getPropertyValue(k) { return this.v[k] || ''; } }
class Emisor {
  constructor() { this.oy = {}; }
  addEventListener(t, f) { (this.oy[t] ||= []).push(f); } removeEventListener(t, f) { this.oy[t] = (this.oy[t] || []).filter(g => g !== f); }
  dispatchEvent(e) { for (const f of [...(this.oy[e.type] || [])]) f.call(this, e); return true; }
  emitir(t, e = {}) { this.dispatchEvent({ type: t, ...e }); }
}
let ENT;   // el entorno del caso en marcha
class El extends Emisor {
  constructor(tag) { super(); this.tagName = tag.toUpperCase(); this.children = []; this.classList = new Lista(this); this.style = new Estilo(); this.dataset = {}; this.attrs = {}; this.parentElement = null; this.nodeType = 1; this._html = ''; this.hidden = false; this.disabled = false; this.textContent = ''; this.consultas = {}; }
  set className(c) { this.classList = new Lista(this); c.split(/\s+/).filter(Boolean).forEach(x => this.classList.add(x)); } get className() { return [...this.classList.s].join(' '); }
  set innerHTML(h) { this._html = h; } get innerHTML() { return this._html; }
  setAttribute(k, v) { this.attrs[k] = String(v); } getAttribute(k) { return this.attrs[k] ?? null; }
  append(...n) { n.forEach(x => { x.parentElement = this; this.children.push(x); }); } prepend(...n) { n.forEach(x => { x.parentElement = this; this.children.unshift(x); }); }
  replaceChildren(...n) { this.children = []; this.append(...n); }
  remove() { if (this.parentElement) this.parentElement.children = this.parentElement.children.filter(c => c !== this); this.parentElement = null; this.quitado = true; }
  querySelector(sel) { if (sel === 'canvas') return this.todos().find(e => e.tagName === 'CANVAS') || null; return (this.consultas[sel] ||= new El(sel.split(' ').pop().replace('.', '') || 'div')); }
  todos() { return this.children.flatMap(c => [c, ...c.todos()]); }
  getContext(t) { if (t === '2d') return ctx2d(); return ENT.webgl ? { getExtension: () => ({ loseContext() {} }) } : null; }
  getBoundingClientRect() { return ENT.caja(this); }
  setPointerCapture() {} click() { this.emitir('click'); }
}
function ctx2d() {
  const nada = () => {};
  return new Proxy({ createLinearGradient: () => ({ addColorStop: nada }) }, { get: (o, k) => (k in o ? o[k] : nada), set: () => true });
}

/** monta un caso: tamaño de ventana, flags, ?query, y carga arranque.js como módulo nuevo */
let nCaso = 0;
async function montarCaso({ ancho = 1440, alto = 900, movil = false, reducido = false, sobria = false, search = '', webgl = true, overflow = 'visible' } = {}) {
  const abiertas = [], avisos = [];
  const raiz = new El('html'), body = new El('body'), seccion = new El('section'), figura = new El('figure'), cab = new El('header');
  raiz.append(body); body.append(cab, seccion); seccion.append(figura);
  figura.id = 'dentro'; figura.hidden = true;
  if (sobria) raiz.classList.add('sobria');
  const flags = { '(prefers-reduced-motion: reduce)': reducido, '(max-width: 700px)': movil, '(pointer: coarse)': movil, '(prefers-color-scheme: dark)': false };
  const mqs = {};
  const raf = [];
  const ventana = new Emisor();
  ENT = {
    webgl, raf, figura, ancho, alto, scrollY: 0,
    // la maqueta: la figura empieza a 1000 px; la cabecera mide 68
    caja(el) {
      const W = this.ancho, H = this.alto, figTop = 1000 - this.scrollY;
      const pista = figura.classList.contains('dentro-pista');
      const arriba = 68 + 12, altoEsc = Math.max(420, H - arriba - 12);
      const ancho = Math.min(W - 2 * Math.min(W * 0.03, 48), 1400), left = (W - ancho) / 2;
      const figH = pista ? parseFloat(figura.style.height) || altoEsc * 3.2 : 0;
      const escTop = pista ? Math.min(Math.max(arriba, figTop), figTop + figH - altoEsc) : figTop;
      const cabeza = movil ? 96 : 56, pie = movil ? 64 : 44;
      const lienzoH = pista ? altoEsc - cabeza - pie - 2 * 14 : ancho * (movil ? 5 / 4 : 10 / 16);
      const lienzo = { left, top: escTop + cabeza + 14, width: ancho, height: lienzoH };
      if (el === cab) return { left: 0, top: 0, width: W, height: 68 };
      if (el === figura) return { left, top: figTop, width: ancho, height: pista ? figH : cabeza + lienzoH + pie + 28 };
      if (el.classList.contains('dentro-escenario')) return { left, top: escTop, width: ancho, height: pista ? altoEsc : cabeza + lienzoH + pie + 28 };
      if (el.classList.contains('dentro-lienzo') || el.tagName === 'CANVAS') return { ...lienzo, right: left + ancho, bottom: lienzo.top + lienzoH };
      return { left: 0, top: 0, width: 0, height: 0 };
    },
  };
  const doc = new Emisor();
  Object.assign(doc, {
    documentElement: raiz, body, hidden: false,
    createElement: t => new El(t),
    getElementById: id => (id === 'dentro' ? figura : id === 'cab' ? cab : null),
  });
  const css = { '--pizarra': '#26232A', '--niebla': '#EEF0EC', '--fucsia': '#C81D5A' };
  Object.assign(globalThis, {
    document: doc,
    window: globalThis,
    location: { search },
    innerWidth: ancho, innerHeight: alto, devicePixelRatio: 2,
    getComputedStyle: el => ({ overflowX: el === seccion ? overflow : 'visible', overflowY: el === seccion ? overflow : 'visible', backgroundColor: 'rgba(0, 0, 0, 0)', getPropertyValue: k => (el === raiz ? css[k] || '' : el.style.getPropertyValue(k)) }),
    matchMedia: q => (mqs[q] ||= Object.assign(new Emisor(), { matches: !!flags[q], media: q })),
    requestAnimationFrame: f => { raf.push(f); return raf.length; },
    ResizeObserver: class { constructor(f) { this.f = f; } observe() {} disconnect() {} },
    IntersectionObserver: class { constructor(f) { this.f = f; } observe(el) { queueMicrotask(() => this.f([{ isIntersecting: true, target: el }])); } disconnect() {} },
    fetch: async () => ({ ok: true, json: async () => JSON.parse(JSON.stringify(D)) }),
    scrollTo: o => { ENT.scrollY = o.top; globalThis.scrollY = o.top; ventana.emitir('scroll'); },
    scrollY: 0,
    addEventListener: (t, f) => ventana.addEventListener(t, f), removeEventListener: (t, f) => ventana.removeEventListener(t, f),
    NAYALA: { abrirFoto: (nombre, boton) => abiertas.push({ nombre, boton }) },
  });
  Object.defineProperty(globalThis, 'navigator', { value: { connection: { saveData: false } }, configurable: true, writable: true });
  doc.addEventListener('nayala:sin-3d', e => avisos.push(e.detail));
  await import(pathToFileURL(path.join(R, 'js/dentro/arranque.js')).href + '?caso=' + (++nCaso));
  // esperar a que monte (o a que avise)
  for (let i = 0; i < 200 && !figura.__dentro && !avisos.length; i++) await new Promise(r => setTimeout(r, 5));
  const C = {
    figura, abiertas, avisos, raiz, mqs, ventana, api: figura.__dentro,
    canvas: () => figura.todos().find(e => e.tagName === 'CANVAS'),
    rotulos: () => figura.todos().filter(e => e.classList.contains('dentro-rotulo')),
    botones: () => figura.todos().filter(e => e.classList.contains('dentro-nivel')),
    /** pinta los fotogramas pendientes (16 ms cada uno) hasta que no queden */
    fotogramas(max = 900) { let t = 1000 + Math.random(), n = 0; while (raf.length && n < max) { const f = raf.shift(); t += 16; f(t); n++; } return n; },
    scroll(y) { globalThis.scrollTo({ top: y }); },
    proyectar(p) { const v = new THREE.Vector3(...p).project(globalThis.__camara), c = ENT.caja(C.canvas()); return { x: c.left + (v.x + 1) / 2 * c.width, y: c.top + (1 - v.y) / 2 * c.height, dentro: Math.abs(v.x) < 0.98 && Math.abs(v.y) < 0.98 && v.z < 1 }; },
    tocar(x, y, tipo = 'touch') { const cv = C.canvas(), e = { isPrimary: true, pointerType: tipo, button: 0, pointerId: 7, clientX: x, clientY: y }; cv.emitir('pointerdown', e); cv.emitir('pointerup', e); },
    arrastrar(x, y, dx) { const cv = C.canvas(), e = { isPrimary: true, pointerType: 'touch', button: 0, pointerId: 8 }; cv.emitir('pointerdown', { ...e, clientX: x, clientY: y }); for (let k = 1; k <= 6; k++) cv.emitir('pointermove', { ...e, clientX: x + dx * k / 6, clientY: y + 2 }); cv.emitir('pointerup', { ...e, clientX: x + dx, clientY: y + 2 }); },
  };
  return C;
}

const PLANTA_P = { fuera: 0, alta: 1, baja: 2 };
const sinNaN = C => {
  const cam = globalThis.__camara.position.toArray();
  const malos = C.rotulos().filter(b => !b.hidden && /NaN|Infinity/.test(b.style.transform || ''));
  return cam.every(Number.isFinite) && malos.length === 0;
};

/* ================================================================== */
for (const [nombre, tam] of [['1440 × 900, ratón', { ancho: 1440, alto: 900 }], ['1280 × 800', { ancho: 1280, alto: 800 }], ['390 × 844, móvil', { ancho: 390, alto: 844, movil: true }]]) {
  titulo(`2 · toques, ${nombre} (modo pista)`);
  const C = await montarCaso(tam);
  if (!ok(C.api && C.figura.classList.contains('con-3d') && !C.figura.hidden, 'monta: figura visible, con-3d, sin avisos ' + JSON.stringify(C.avisos))) continue;
  ok(C.figura.classList.contains('dentro-pista') && parseFloat(C.figura.style.height) > 1000, `pista: la figura se alarga (${C.figura.style.height})`);
  ok(C.canvas() && C.figura.todos().every(e => !e.classList.contains('dentro-carga') || e.quitado), 'quita el «Montando la casa…»');
  ok(C.botones().every(b => !b.disabled), 'los tres botones de planta, activos');
  C.fotogramas();
  ok(sinNaN(C), 'cámara y rótulos sin NaN');
  const ul = C.figura.todos().find(e => e.classList.contains('dentro-pie'))?.consultas['.dentro-que ul'];
  ok(ul && ul.children.length === D.deducciones.length, `el pie lista las ${D.deducciones.length} deducciones`);

  for (const n of [0, 1, 2]) {
    C.botones()[n].click();
    C.fotogramas();
    const st = C.api.estado();
    ok(Math.abs(st.p - n) < 1e-3, `botón ${n} (pista): la página baja y p = ${st.p.toFixed(3)}`);
    ok(C.botones()[n].getAttribute('aria-pressed') === 'true' && C.botones().filter(b => b.getAttribute('aria-pressed') === 'true').length === 1, `botón ${n}: aria-pressed`);
    ok(sinNaN(C), `etapa ${n}: sin NaN`);
    // en la planta baja también se ve la terraza (la niebla ya ha bajado del todo)
    const deEsta = MODELO.estancias.filter(e => PLANTA_P[e.planta] === n || (n === 2 && e.planta === 'fuera'));
    const visibles = st.rotulos;
    ok(deEsta.every(e => visibles.includes(e.id)) && visibles.every(id => deEsta.some(e => e.id === id)), `etapa ${n}: rótulos visibles = ${visibles.join(', ') || '(ninguno)'}`);
    // (2026-12-16, Álvaro en el móvil: «apenas se ve la casa y cada parte») los rótulos no se pisan ni se salen;
    // en un lienzo estrecho son números y los nombres van en la leyenda de encima, un botón por número
    {
      const lz = ENT.caja(C.canvas()), compacto = lz.width < 560;
      const cajas = C.rotulos().filter(b => !b.hidden).map(b => {
        const m = /translate\(([-\d.]+)px, ([-\d.]+)px\)/.exec(b.style.transform || ''), id = b.dataset.estancia;
        const e = MODELO.estancias.find(x => x.id === id), [w, h] = compacto ? [28, 28] : [9 * e.rotulo.length + 40, 36];
        return { id, x: m ? +m[1] : NaN, y: m ? +m[2] : NaN, w, h };
      });
      const pisan = [];
      for (let i = 0; i < cajas.length; i++) for (let j = i + 1; j < cajas.length; j++) {
        const a = cajas[i], b = cajas[j];
        if (Math.abs(a.x - b.x) < (a.w + b.w) / 2 && Math.abs(a.y - b.y) < (a.h + b.h) / 2) pisan.push(`${a.id}/${b.id}`);
      }
      const fuera = cajas.filter(c => !(c.x - c.w / 2 >= 0 && c.x + c.w / 2 <= lz.width && c.y - c.h / 2 >= 0 && c.y + c.h / 2 <= lz.height)).map(c => c.id);
      ok(pisan.length === 0 && fuera.length === 0, `etapa ${n}: ${cajas.length} rótulos${compacto ? ' (números)' : ''} sin pisarse y dentro del lienzo` + (pisan.length ? '; se pisan ' + pisan.join(' ') : '') + (fuera.length ? '; fuera ' + fuera.join(' ') : ''));
      const mira = C.figura.todos().find(e => e.classList.contains('dentro-mira'));
      const chips = mira ? mira.children.filter(c => c.classList.contains('dentro-chip')) : [];
      if (compacto) ok(mira.classList.contains('es-leyenda') && chips.length === cajas.length && chips.every(c => cajas.some(k => k.id === c.dataset.estancia)), `etapa ${n}: leyenda con ${chips.length} nombres numerados`);
      else ok(!chips.length, `etapa ${n}: en ancho, la línea de encima es texto (sin leyenda)`);
      if (compacto && chips[0]) { C.abiertas.length = 0; chips[0].click(); ok(C.abiertas.length === 1, `  la leyenda abre las fotos (${chips[0].dataset.estancia})`); }
    }
    for (const e of deEsta) {
      // el toque en el suelo de la estancia, donde va su rótulo
      const y = e.planta === 'alta' ? G.Y1 : e.planta === 'fuera' ? 0 : (e.nivel || 0);
      const P = C.proyectar([e.rotuloEn[0], y + 0.02, e.rotuloEn[1]]);
      C.abiertas.length = 0;
      C.tocar(P.x, P.y);
      ok(P.dentro && C.abiertas.length === 1 && C.abiertas[0].nombre === e.foto, `toque en ${e.id} → abrirFoto('${e.foto}')` + (C.abiertas.length ? '' : ` (nada; en pantalla ${P.x.toFixed(0)},${P.y.toFixed(0)})`) + (C.abiertas[0] && C.abiertas[0].nombre !== e.foto ? ` (abrió ${C.abiertas[0].nombre})` : ''));
      ok(C.abiertas[0]?.boton?.dataset?.estancia === e.id, `  … y le pasa su rótulo como botón de vuelta`);
      // una rejilla dentro de la estancia: cuánto responde y, si abre otra cosa, que sea porque esa otra cosa está
      // DELANTE (un mueble o un tabique de otra estancia que tapa ese trozo de suelo), no por un error del rayo
      let suyos = 0, otros = [], malos = [], total = 0;
      const camPos = globalThis.__camara.position;
      for (const r of [e.rect, ...(e.rects || [])]) for (let i = 1; i < 5; i++) for (let j = 1; j < 5; j++) {
        const x = r[0] + (r[2] - r[0]) * i / 5, z = r[1] + (r[3] - r[1]) * j / 5, Q = C.proyectar([x, y + 0.02, z]);
        if (!Q.dentro) continue;
        total++; C.abiertas.length = 0; C.tocar(Q.x, Q.y);
        if (C.abiertas.length && C.abiertas[0].nombre === e.foto) suyos++;
        else if (C.abiertas.length) {
          otros.push(C.abiertas[0].nombre);
          const t = C.api.tocarEn(Q.x, Q.y), dSuelo = camPos.distanceTo(new THREE.Vector3(x, y + 0.02, z));
          if (!(t.dist < dSuelo - 0.03)) malos.push(`${x.toFixed(1)},${z.toFixed(1)}→${t.id}`);
        }
      }
      ok(total > 0 && suyos / total >= 0.5, `  rejilla de ${e.id}: ${suyos}/${total} abren sus fotos` + (otros.length ? `; ${otros.length} caen en otra que está delante (${[...new Set(otros)].join(', ')})` : ''));
      ok(malos.length === 0, `  rejilla de ${e.id}: nunca abre otra estancia que no esté delante` + (malos.length ? ': ' + malos.join(' ') : ''));
      // el rótulo, como botón
      const b = C.rotulos().find(r => r.dataset.estancia === e.id);
      C.abiertas.length = 0; b.click();
      ok(C.abiertas[0]?.nombre === e.foto, `  rótulo «${e.rotulo}» → abrirFoto('${e.foto}')`);
    }
    if (n === 2) for (const s of D.sinFotos) {
      const [x0, z0, x1, z1] = s.rect, P = C.proyectar([(x0 + x1) / 2, (s.nivel || 0) + 0.02, (z0 + z1) / 2]);
      C.abiertas.length = 0; C.tocar(P.x, P.y);
      ok(C.abiertas.length === 0, `toque en lo rayado (${s.rect}) no abre nada`);
    }
    if (n === 1) {
      // en la buhardilla, la planta baja está bajo la niebla: tocar donde caería la cocina no la abre
      const coc = D.estancias.find(e => e.id === 'cocina'), P = C.proyectar([(coc.rect[0] + coc.rect[2]) / 2, 0.02, (coc.rect[1] + coc.rect[3]) / 2]);
      C.abiertas.length = 0; C.tocar(P.x, P.y);
      ok(!C.abiertas.some(a => a.nombre === 'cocina'), 'en la etapa 1 la cocina (bajo la niebla) no responde');
    }
  }
  // arrastrar gira y no abre
  {
    const cv = ENT.caja(C.canvas()), g0 = C.api.estado().giroExtra;
    C.abiertas.length = 0;
    C.arrastrar(cv.left + cv.width / 2, cv.top + cv.height / 2, 120);
    C.fotogramas();
    const g1 = C.api.estado().giroExtra;
    ok(Math.abs(g1 - g0) > 5 && C.abiertas.length === 0, `arrastrar 120 px gira ${(g1 - g0).toFixed(1)}° y no abre nada`);
    C.arrastrar(cv.left + 10, cv.top + 10, 5000);
    ok(Math.abs(C.api.estado().giroExtra) <= D.vista.giroMax + 1e-6, `el giro se para en ±${D.vista.giroMax}°`);
  }
  // la pista: el scroll manda
  {
    const fig = ENT.caja(C.figura), esc = ENT.caja(C.figura.children[0]);
    const recorrido = fig.height - esc.height, inicio = 1000 - 80;
    for (const [q, pEsp] of [[0, 0], [0.25, 0.5], [0.5, 1], [0.75, 1.5], [1, 2]]) {
      C.scroll(inicio + q * recorrido); C.fotogramas();
      ok(Math.abs(C.api.estado().p - pEsp) < 0.02, `pista ${Math.round(q * 100)} % → p = ${C.api.estado().p.toFixed(3)} (espera ${pEsp})`);
    }
  }
  // las sombras se rehacen solo cuando cambia el corte
  {
    const P = globalThis.__pintados, s0 = P.sombras, r = globalThis.__renderer;
    if (r.shadowMap.enabled) {
      C.arrastrar(500, 500, 60); C.fotogramas();
      ok(P.sombras === s0, 'girar no rehace la sombra (la luz va con la casa)');
    }
  }
  C.api.destruir();
  ok(globalThis.__renderer.muerto, 'destruir() suelta el renderer');
}

/* ================================================================== */
titulo('3 · Sobria, movimiento reducido, sin 3D');
{
  const C = await montarCaso({ sobria: true });
  ok(C.api && C.figura.classList.contains('dentro-quieto') && !C.figura.style.height, 'Sobria: modo quieto (sin pista)');
  C.fotogramas();
  ok(Math.abs(C.api.estado().p - 1) < 1e-3, 'Sobria: empieza bajo el tejado');
  ok(C.rotulos().filter(b => !b.hidden).length === 2, 'Sobria: los rótulos se quedan (son contenido)');
  const capas = [];
  globalThis.__escena.traverse(o => { if (o.userData && o.userData.niebla) capas.push(o); });
  ok(capas.filter(c => c.visible && c.userData.i > 0).length === 0 && capas.some(c => c.visible), 'Sobria: una sola capa de niebla');
  C.botones()[2].click(); C.fotogramas();
  ok(Math.abs(C.api.estado().p - 2) < 1e-3, 'Sobria: el botón 2 baja a la planta baja');
  C.raiz.classList.remove('sobria');
  C.ventana.emitir('nayala:densidad', { detail: { densidad: 'horizonte' } });   // Web lo manda a window
  C.fotogramas();
  ok(C.figura.classList.contains('dentro-pista'), 'nayala:densidad → Horizonte vuelve a la pista');
  C.raiz.classList.add('sobria');
  C.ventana.emitir('nayala:densidad', { detail: { densidad: 'sobria' } });
  ok(C.figura.classList.contains('dentro-quieto'), 'nayala:densidad → Sobria vuelve a quieto');
  C.api.destruir();
}
{
  const C = await montarCaso({ reducido: true });
  ok(C.api && C.figura.classList.contains('dentro-quieto'), 'movimiento reducido: quieto');
  ok(Math.abs(C.api.estado().p - 2) < 1e-6, 'movimiento reducido: el estado final (planta baja) desde el principio, sin animar');
  C.fotogramas();
  C.botones()[1].click();
  ok(Math.abs(C.api.estado().p - 1) < 1e-6, 'movimiento reducido: el botón cambia de planta al momento');
  C.api.destruir();
}
{
  const C = await montarCaso({ overflow: 'hidden' });
  ok(C.api && C.figura.classList.contains('dentro-quieto'), 'un antepasado con overflow hidden: quieto (no hay sticky)');
  C.api.destruir();
}
{
  const C = await montarCaso({ search: '?sin-3d' });
  ok(C.figura.hidden && C.avisos[0]?.motivo === 'parametro' && C.avisos[0]?.quien === 'dentro', '?sin-3d: figura escondida y aviso nayala:sin-3d');
}
{
  const C = await montarCaso({ webgl: false });
  ok(C.figura.hidden && C.avisos[0]?.motivo === 'sin-webgl', 'sin WebGL: figura escondida y aviso');
}

console.log(`\n${bien} bien, ${fallos} mal`);
process.exit(fallos ? 1 : 0);
