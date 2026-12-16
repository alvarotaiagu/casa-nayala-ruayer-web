// Vista previa POR SOFTWARE de «Lo que ve la ventana» (agente Valle): marcha de rayos en Node sobre el mismo relieve
// (img/valle3d/alturas-*.bin) y con la misma cámara que la escena (js/valle/datos.js: poseVentana, poseArriba,
// proyector, fovVertical) y la misma luz (sol.js + luz.js). Sin WebGL ni navegador (regla de WEBS NEGOCIOS/CLAUDE.md).
// NO es el aspecto final: sin ortofoto (Node no lee WebP), sin rótulos ni cinta; el terreno va en un verde plano con
// Lambert, sombras arrojadas y curvas de nivel cada 50 m para leer el relieve.
//
// Uso (desde la carpeta de la web):
//   node scripts/valle-previa.mjs salida.png [vista=ventana|arriba] [rumbo=192.4] [formato=800x600] [movil] [hora=HH:MM] [fecha=AAAA-MM-DD]
// Escribe además salida.json con la silueta del cielo por columna (y de la primera fila de tierra), para superponerla a
// la foto 08 con scripts/valle-superpone.py.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';

const R = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const imp = f => import(pathToFileURL(path.join(R, f)).href);
const D = await imp('js/valle/datos.js');
const S = await imp('js/valle/sol.js');
const { luz } = await imp('js/valle/luz.js');

const args = Object.fromEntries(process.argv.slice(3).map(a => { const i = a.indexOf('='); return i < 0 ? [a, true] : [a.slice(0, i), a.slice(i + 1)]; }));
const salida = process.argv[2];
if (!salida) { console.error('Uso: node scripts/valle-previa.mjs salida.png [vista=ventana|arriba] [rumbo=…] [formato=800x600] [movil] [hora=HH:MM] [fecha=AAAA-MM-DD]'); process.exit(2); }
const [W, H] = String(args.formato || '800x600').split('x').map(Number);
const meta = JSON.parse(fs.readFileSync(path.join(R, 'data/valle.json'), 'utf8'));
const k = args.movil ? 'm' : 'e';
const ab = f => { const b = fs.readFileSync(path.join(R, 'img/valle3d', f)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
const G = D.rejilla(meta.cajas.g.caja, meta.cajas.g[k], ab(meta.cajas.g[k].bin));
const Dd = D.rejilla(meta.cajas.d.caja, meta.cajas.d[k], ab(meta.cajas.d[k].bin));
const { alturaEn, dentro } = D.funcionAltura(G, Dd);

let pose = args.vista === 'arriba' ? D.poseArriba(+(args.rumbo ?? meta.camara.rumbo), alturaEn, { dist: args.movil ? 4000 : 3600 }) : D.poseVentana(meta, alturaEn);
if (args.vista !== 'arriba' && args.rumbo) pose = { ...pose, rumbo: +args.rumbo };
const q = new URLSearchParams(); if (args.hora) q.set('hora', args.hora); if (args.fecha) q.set('fecha', args.fecha);
const A = S.ahora(q), t = S.instante(A.dia, A.minuto), so = S.sol(t), L = luz(so.alt);
const lin = v => v.map(x => (x <= .04045 ? x / 12.92 : Math.pow((x + .055) / 1.055, 2.4)));
const dirL = D.direccion(so.az, so.alt), I = so.alt > 0 ? L.i : 0, colL = lin(L.sol), hc = lin(L.hc), hs = lin(L.hs), hemi = L.hi * 1.8;
const ALB = lin([.42, .5, .3]), CIELO_A = lin(L.cen), CIELO_B = lin(L.hor);

const { f, r, u } = D.ejes(pose), vf = D.fovVertical(pose.hfov, W / H), K = (H / 2) / Math.tan(vf * D.RAD / 2);
const e = pose.pos, RE = 6371000 / (1 - .13);
const altC = (x, z, tt) => alturaEn(x, z) - tt * tt / (2 * RE);     // con la curvatura vista desde el ojo
const enSombra = (x, y, z) => { if (dirL[1] < .07) return false; for (let s = 6; s < 14000; s *= 1.06) { const px = x + dirL[0] * s, pz = z + dirL[2] * s; if (!dentro(px, pz)) return false; if (alturaEn(px, pz) > y + dirL[1] * s + 1) return true; } return false; };
const px = Buffer.alloc(W * H * 3), cieloCol = new Int16Array(W).fill(-1);
const srgb = v => { v = Math.max(0, Math.min(1, v)); return Math.round(255 * (v <= .0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - .055)); };
let nCielo = 0;
for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
  const a = (i + .5 - W / 2) / K, b = -(j + .5 - H / 2) / K;
  let d = [f[0] + r[0] * a + u[0] * b, f[1] + r[1] * a + u[1] * b, f[2] + r[2] * a + u[2] * b]; const ld = Math.hypot(...d); d = d.map(v => v / ld);
  let hit = null, tA = 2;
  for (let tt = 2; tt < 40000; tt += Math.max(tt < 400 ? 1 : 3, tt * .006)) {
    const x = e[0] + d[0] * tt, y = e[1] + d[1] * tt, z = e[2] + d[2] * tt;
    if (!dentro(x, z)) break;
    if (d[1] > 0 && y > 2300) break;
    if (y <= altC(x, z, tt)) {
      let p = tA, qq = tt;
      for (let n = 0; n < 14; n++) { const m = (p + qq) / 2; if (e[1] + d[1] * m <= altC(e[0] + d[0] * m, e[2] + d[2] * m, m)) qq = m; else p = m; }
      hit = [e[0] + d[0] * qq, e[1] + d[1] * qq, e[2] + d[2] * qq, qq]; break;
    }
    tA = tt;
  }
  let col;
  if (!hit) { nCielo++; const g = Math.min(1, Math.max(0, .5 + b * 1.2)); col = [0, 1, 2].map(c => CIELO_B[c] + (CIELO_A[c] - CIELO_B[c]) * g); }
  else {
    if (cieloCol[i] < 0) cieloCol[i] = j;
    const [x, y, z, tt] = hit, h = Math.max(2.5, tt * .004);
    const n0 = [-(alturaEn(x + h, z) - alturaEn(x - h, z)) / (2 * h), 1, -(alturaEn(x, z + h) - alturaEn(x, z - h)) / (2 * h)], ln = Math.hypot(...n0), n = n0.map(v => v / ln);
    const nl = Math.max(0, n[0] * dirL[0] + n[1] * dirL[1] + n[2] * dirL[2]);
    const som = I > 0 && nl > 0 && enSombra(x, y + .5, z) ? 0 : 1, w = .5 * n[1] + .5;
    const cota = alturaEn(x, z), frc = Math.abs((((cota / 50) % 1) + 1.5) % 1 - .5) * 50;
    const curva = frc < Math.max(.6, tt * .0016) ? .72 : 1;
    col = [0, 1, 2].map(c => ALB[c] * curva * ((hs[c] * (1 - w) + hc[c] * w) * hemi + colL[c] * I * nl * som) / Math.PI);
    const g = 1 - Math.exp(-tt * 5.5e-5);                                 // la niebla de la escena (FogExp2 aproximada)
    col = col.map((v, c) => v + (CIELO_B[c] * .9 - v) * g * g);
  }
  const o = (j * W + i) * 3; px[o] = srgb(col[0] * L.exp / .8); px[o + 1] = srgb(col[1] * L.exp / .8); px[o + 2] = srgb(col[2] * L.exp / .8);
}
// los picos con su rótulo: un aspa blanca si se ven desde ahí (la misma cuenta que los rótulos de la escena)
const pr = D.proyector(pose, W, H), marcas = [];
for (const p of meta.picos.filter(p => p.enCaja !== false)) {
  const q2 = pr(p.x, p.y + 6, p.z); if (!q2 || q2[0] < 0 || q2[0] >= W || q2[1] < 0 || q2[1] >= H) continue;
  const ve = D.seVe(pose.pos, p.x, p.y + 6, p.z, alturaEn, args.vista === 'arriba' ? 10 : 2);
  marcas.push({ nombre: p.nombre, x: Math.round(q2[0]), y: Math.round(q2[1]), seVe: ve });
  if (!ve) continue;
  for (let dd = -4; dd <= 4; dd++) for (const [ix, iy] of [[q2[0] + dd, q2[1] + dd], [q2[0] + dd, q2[1] - dd]]) {
    const xx = Math.round(ix), yy = Math.round(iy); if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
    const o = (yy * W + xx) * 3; px[o] = 255; px[o + 1] = 40; px[o + 2] = 120;
  }
}
console.log(JSON.stringify({ vista: args.vista || 'ventana', pose: { pos: pose.pos.map(v => +v.toFixed(1)), rumbo: +pose.rumbo.toFixed(1), elev: +pose.elev.toFixed(1), hfov: pose.hfov, vfov: +vf.toFixed(1) },
  sol: { az: +so.az.toFixed(1), alt: +so.alt.toFixed(1) }, hora: S.hhmm(A.minuto), cieloPct: +(100 * nCielo / (W * H)).toFixed(1), picos: marcas }));
fs.writeFileSync(salida.replace(/\.png$/, '.json'), JSON.stringify({ W, H, cielo: [...cieloCol], pose, marcas }));
// PNG sin dependencias
const crcT = new Int32Array(256).map((_, n) => { let c = n; for (let i = 0; i < 8; i++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
const crc = b => { let c = -1; for (const v of b) c = crcT[(c ^ v) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
const trozo = (t2, d) => { const b = Buffer.alloc(12 + d.length); b.writeUInt32BE(d.length, 0); b.write(t2, 4); d.copy(b, 8); b.writeUInt32BE(crc(b.subarray(4, 8 + d.length)), 8 + d.length); return b; };
const ih = Buffer.alloc(13); ih.writeUInt32BE(W, 0); ih.writeUInt32BE(H, 4); ih[8] = 8; ih[9] = 2;
const raw = Buffer.alloc((W * 3 + 1) * H); for (let j = 0; j < H; j++) px.copy(raw, j * (W * 3 + 1) + 1, j * W * 3, (j + 1) * W * 3);
fs.writeFileSync(salida, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), trozo('IHDR', ih), trozo('IDAT', zlib.deflateSync(raw)), trozo('IEND', Buffer.alloc(0))]));
