// La escena 3D de «Lo que ve la ventana» en Node con un renderer FALSO (agente Valle): ejecuta js/valle/escena.js de
// verdad (mallas, cinta del PR-AS 31, cielo, luces, rótulos, gesto, paso a «Desde arriba», hora, nieve, desmontar)
// sin WebGL ni navegador. Cambia solo WebGLRenderer y TextureLoader de Three.js por unos de mentira (gancho de
// módulos de Node) y pone un DOM mínimo. Caza errores de ejecución y comprueba la lógica; NO dice cómo se ve.
// Uso: node scripts/valle-escena-falsa.mjs        (sale con código 1 si algo falla)
import fs from 'node:fs';
import path from 'node:path';
import { register } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const R = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tresURL = pathToFileURL(path.join(R, 'js/vendor/three.module.min.js')).href;
let fallos = 0, bien = 0;
const ok = (c, msg) => { if (c) { bien++; console.log('  ok   ' + msg); } else { fallos++; console.log('  MAL  ' + msg); } };

// ---- Three.js con renderer y cargador de texturas falsos (solo para los módulos de js/valle/)
const falso = `export * from '${tresURL}';
import * as T from '${tresURL}';
export const pintados = { n: 0, sombras: 0 };
export class WebGLRenderer {
  constructor() { this.domElement = globalThis.document.createElement('canvas'); this.shadowMap = { enabled: false, autoUpdate: true, needsUpdate: false };
    this.capabilities = { getMaxAnisotropy: () => 8 }; this.toneMappingExposure = 1; this.pr = 1; this.tam = [0, 0]; }
  setPixelRatio(p) { this.pr = p; } setSize(w, h) { this.tam = [w, h]; }
  render(e, c) { pintados.n++; if (this.shadowMap.needsUpdate) { pintados.sombras++; this.shadowMap.needsUpdate = false; } e.updateMatrixWorld(); c.updateMatrixWorld(); globalThis.__ultimaCamara = c; globalThis.__escena = e; }
  async compileAsync() {} initTexture() {} dispose() { this.muerto = true; }
}
export class TextureLoader { load(url, ok) { const t = new T.Texture(); t.userData.url = url; setTimeout(() => ok(t), 0); return t; } }`;
register('data:text/javascript,' + encodeURIComponent(`
export async function resolve(esp, ctx, sig) {
  if (esp.endsWith('three.module.min.js') && ctx.parentURL && ctx.parentURL.includes('/js/valle/')) return { url: 'data:text/javascript,' + encodeURIComponent(${JSON.stringify(falso)}), shortCircuit: true };
  return sig(esp, ctx);
}`));

// ---- un DOM mínimo
class Lista { constructor() { this.s = new Set(); } add(...c) { c.forEach(x => this.s.add(x)); } remove(...c) { c.forEach(x => this.s.delete(x)); } contains(c) { return this.s.has(c); } toggle(c, f) { const v = f ?? !this.s.has(c); v ? this.s.add(c) : this.s.delete(c); return v; } }
class El {
  constructor(tag) { this.tagName = tag.toUpperCase(); this.children = []; this.classList = new Lista(); this.style = { setProperty(k, v) { this[k] = v; }, removeProperty(k) { delete this[k]; } }; this.dataset = {}; this.attrs = {}; this.oy = {}; this.parent = null; this.clientWidth = 1200; this.clientHeight = 675; this.offsetWidth = tag === 'b' ? 84 : 0; this._t = ''; this.width = 300; this.height = 150; }
  set className(c) { this.classList = new Lista(); c.split(/\s+/).filter(Boolean).forEach(x => this.classList.add(x)); } get className() { return [...this.classList.s].join(' '); }
  setAttribute(k, v) { this.attrs[k] = String(v); } getAttribute(k) { return this.attrs[k]; }
  append(...n) { n.forEach(x => { x.parent = this; this.children.push(x); }); } prepend(...n) { n.forEach(x => { x.parent = this; this.children.unshift(x); }); }
  remove() { if (this.parent) this.parent.children = this.parent.children.filter(x => x !== this); }
  get firstChild() { return this.children[0] || null; }
  querySelector(sel) { const t = sel.toUpperCase(); const busca = n => { for (const c of n.children) { if (c.tagName === t) return c; const r = busca(c); if (r) return r; } return null; }; return busca(this); }
  set innerHTML(h) { this.children = []; for (const m of h.matchAll(/<(b|small)><\/\1>/g)) this.append(new El(m[1])); }
  set textContent(t) { this._t = t; if (t === '') this.children = []; } get textContent() { return this._t; }
  addEventListener(tipo, f) { (this.oy[tipo] ||= []).push(f); } removeEventListener() {}
  disparar(tipo, ev) { (this.oy[tipo] || []).forEach(f => f({ preventDefault() {}, button: 0, pointerType: 'mouse', ...ev })); }
  setPointerCapture() {} releasePointerCapture() {}
  getContext() { return new Proxy({}, { get: (o, k) => (k in o ? o[k] : (k === 'createRadialGradient' ? () => ({ addColorStop() {} }) : () => {})), set: (o, k, v) => { o[k] = v; return true; } }); }
}
let colaRaf = [], tRaf = 0;
Object.assign(globalThis, {
  window: globalThis, devicePixelRatio: 1, location: { search: '' },
  document: { createElement: t => new El(t), createElementNS: (_, t) => new El(t), hidden: false, addEventListener() {}, removeEventListener() {} },
  requestAnimationFrame: f => { colaRaf.push(f); return colaRaf.length; }, cancelAnimationFrame() {},
  ResizeObserver: class { constructor(f) { this.f = f; } observe() { this.f([]); } disconnect() {} },
  IntersectionObserver: class { constructor(f) { this.f = f; } observe() { this.f([{ isIntersecting: true }]); } disconnect() {} },
  fetch: async u => { const f = fileURLToPath(u.split('?')[0]); const b = fs.readFileSync(f); return { ok: true, status: 200, json: async () => JSON.parse(b), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) }; },
});
const correr = (n = 1, dt = 16.7) => { for (let i = 0; i < n; i++) { const q = colaRaf; colaRaf = []; tRaf += dt; q.forEach(f => f(tRaf)); if (!colaRaf.length) return i + 1; } return n; };

const D = await import(pathToFileURL(path.join(R, 'js/valle/datos.js')).href);
const { crearEscena } = await import(pathToFileURL(path.join(R, 'js/valle/escena.js')).href);
const tres = await import(tresURL);
const meta = JSON.parse(fs.readFileSync(path.join(R, 'data/valle.json'), 'utf8'));

for (const movil of [false, true]) {
  console.log(movil ? 'Móvil (mallas y texturas chicas)' : 'Escritorio');
  const lienzo = new El('div'), rot = new El('div');
  const vistas = [];
  let gestos = 0;
  const t0 = Date.now();
  const api = await crearEscena({ lienzo, rotulosEl: rot, meta, base: pathToFileURL(path.join(R, 'img/valle3d')).href + '/', version: '1', movil, ligera: false, reducido: false, sobria: false,
    dia: { y: 2026, m: 12, d: 16 }, minuto: 12 * 60, on: { cambio: e => vistas.push({ pos: e.pose.pos.slice(), rumbo: e.pose.rumbo, modo: e.modo }), gesto: () => gestos++ } });
  ok(!!api && lienzo.children.some(c => c.tagName === 'CANVAS'), `monta el lienzo (${Date.now() - t0} ms)`);
  const esc = globalThis.__escena, cam = globalThis.__ultimaCamara;
  const mallas = []; esc.traverse(o => { if (o.isMesh) mallas.push(o); });
  const verts = mallas.reduce((s, m) => s + m.geometry.attributes.position.count, 0);
  ok(mallas.length >= 4 && verts < (movil ? 260e3 : 800e3), `${mallas.length} mallas, ${Math.round(verts / 1000)} mil vértices`);
  // la cámara empieza en la ventana con el encuadre de la foto
  const pv = D.poseVentana(meta, api.alturaEn), dir = new tres.Vector3(); cam.getWorldDirection(dir);
  const rumbo = (Math.atan2(dir.x, -dir.z) / D.RAD + 360) % 360, elev = Math.asin(dir.y) / D.RAD;
  ok(Math.abs(rumbo - meta.camara.rumbo) < .2 && Math.abs(elev - meta.camara.cabeceo) < .2 && cam.position.distanceTo(new tres.Vector3(...pv.pos)) < .01,
    `cámara en la ventana: rumbo ${rumbo.toFixed(1)}°, cabeceo ${elev.toFixed(1)}°, a ${(pv.pos[1] - api.alturaEn(0, 0)).toFixed(1)} m del suelo`);
  ok(Math.abs(cam.fov - D.fovVertical(meta.camara.hfov, 1200 / 675)) < .01, `campo vertical ${cam.fov.toFixed(1)}° (69° a lo ancho)`);
  // rótulos de la ventana: Barreru y Raibona, y ninguno tapado
  correr(3);
  const vis = () => rot.children.filter(c => c.classList.contains('vv-visible')).map(c => c.querySelector('b').textContent);
  const v0 = vis();
  ok(v0.includes('Picu Barreru'), `rótulos desde la ventana: ${v0.join(', ') || '(ninguno)'}`);
  ok(!v0.includes('Pico Peñas del Faro') && !v0.includes('Casa Nayala'), 'no rotula lo que la ventana no ve');
  // la luz de las 12:00 de hoy: con sombra; a las 22:00 de noche, sin sombra del sol (luna o nada)
  const sol = esc.children.find(o => o.isDirectionalLight);
  ok(sol.castShadow && sol.position.y > sol.target.position.y, `12:00: luz del sol con sombra (${(Math.asin(sol.position.clone().sub(sol.target.position).normalize().y) / D.RAD).toFixed(1)}° de altura)`);
  api.hora(22 * 60); correr(2);
  ok(!sol.castShadow || sol.intensity < .6, `22:00: sin sombra del sol (intensidad ${sol.intensity.toFixed(2)})`);
  api.hora(12 * 60); correr(2);
  // el gesto: arrastrar 200 px a la izquierda mira a la derecha
  const canvas = api.canvas, r0 = vistas.at(-1).rumbo;
  canvas.disparar('pointerdown', { clientX: 600, clientY: 300, pointerId: 1 });
  for (let i = 1; i <= 5; i++) canvas.disparar('pointermove', { clientX: 600 - i * 40, clientY: 300, pointerId: 1 });
  canvas.disparar('pointerup', { pointerId: 1 });
  const nInercia = correr(400);
  const r1 = vistas.at(-1).rumbo, giro = ((r1 - r0 + 540) % 360) - 180;
  ok(giro > 8 && giro < 40 && gestos > 0, `arrastrar 200 px gira ${giro.toFixed(1)}° a la derecha (con inercia; para en ${nInercia} cuadros)`);
  ok(vistas.at(-1).pos.every((v, i) => Math.abs(v - pv.pos[i]) < .01), 'girar desde la ventana no mueve el ojo');
  // «Desde arriba»: sube sin atravesar el monte y acaba en la órbita
  vistas.length = 0;
  api.modo('arriba'); const nA = correr(400);
  const bajo = vistas.filter(v => v.pos[1] < api.alturaEn(v.pos[0], v.pos[2]) + 1);
  const fin = vistas.at(-1), pa = D.poseArriba(fin.rumbo, api.alturaEn, { dist: movil ? 4000 : 3600 });
  ok(nA < 400 && !bajo.length, `sube a «Desde arriba» en ${nA} cuadros sin meterse en el monte (${bajo.length} cuadros bajo el suelo)`);
  ok(Math.hypot(fin.pos[0] - pa.pos[0], fin.pos[2] - pa.pos[2]) < 1 && Math.abs(fin.pos[1] - pa.pos[1]) < 1, `acaba a ${(fin.pos[1] - api.alturaEn(0, 0)).toFixed(0)} m sobre la casa y a ${Math.hypot(fin.pos[0], fin.pos[2]).toFixed(0)} m`);
  const vA = vis();
  ok(vA.includes('Casa Nayala') && vA.length >= 4, `rótulos desde arriba: ${vA.join(', ')}`);
  // orbitar desde arriba: el ojo da la vuelta a la casa
  canvas.disparar('pointerdown', { clientX: 600, clientY: 300, pointerId: 2 });
  for (let i = 1; i <= 10; i++) canvas.disparar('pointermove', { clientX: 600 + i * 60, clientY: 300, pointerId: 2, pointerType: 'touch' });
  canvas.disparar('pointerup', { pointerId: 2 }); correr(400);
  const fin2 = vistas.at(-1), dAz = ((Math.atan2(fin2.pos[0], -fin2.pos[2]) - Math.atan2(fin.pos[0], -fin.pos[2])) / D.RAD + 540) % 360 - 180;
  ok(Math.abs(dAz) > 20, `orbitar: el ojo gira ${dAz.toFixed(0)}° alrededor de la casa`);
  ok(!vistas.some(v => v.pos[1] < api.alturaEn(v.pos[0], v.pos[2]) + 50), 'orbitando, siempre por encima del monte');
  // volver a la ventana: el encuadre de la foto otra vez
  vistas.length = 0; api.volverAlEncuadre(); correr(400);
  const fv = vistas.at(-1);
  ok(fv.modo === 'ventana' && Math.abs(fv.rumbo - meta.camara.rumbo) < .01 && fv.pos.every((v, i) => Math.abs(v - pv.pos[i]) < .01), 'vuelve a la ventana con el encuadre de la foto 08');
  ok(!vistas.some(v => v.pos[1] < api.alturaEn(v.pos[0], v.pos[2]) + 1), 'al bajar tampoco atraviesa el monte');
  // nieve y densidad: no rompen
  api.nieve(true); const nN = correr(200); api.densidad('sobria'); correr(5);
  ok(nN < 200 && rot.classList.contains('vv-sobria'), `nieve (fundido en ${nN} cuadros) y versión sobria`);
  // en reposo no pinta
  const antes = colaRaf.length; correr(3);
  ok(colaRaf.length === 0 && antes === 0, 'en reposo no pide más cuadros');
  api.desmontar();
  ok(!lienzo.children.some(c => c.tagName === 'CANVAS') && rot.children.length === 0, 'desmontar quita el lienzo y los rótulos');
}
console.log(`\n${bien} bien, ${fallos} mal`);
process.exit(fallos ? 1 : 0);
