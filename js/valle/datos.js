/* ------------------------------------------------------------------
   «Lo que ve la ventana» · lo puro (agente Valle): sin Three.js ni DOM.
   Lo usan la escena, el plan B y las pruebas por software en Node
   (scripts/valle-previa.mjs), así que la cámara y el relieve que se
   comprueban son los mismos que se pintan.

   Marco (scripts/valle-comun.py): origen en la casa, x = este, z = sur,
   y = cota real en metros, sin exagerar. Norte verdadero = −z.
   ------------------------------------------------------------------ */
export const RAD = Math.PI / 180;

/** Cotas (m) de una rejilla Uint16 en decímetros, fila 0 = norte. */
export function rejilla(caja, info, buf) {
  const [x0, z0, x1, z1] = caja;
  return { x0, z0, x1, z1, nx: info.nx, nz: info.nz, paso: info.paso, h: new Uint16Array(buf) };
}

function bilineal(G, x, z) {
  let fx = (x - G.x0) / G.paso, fz = (z - G.z0) / G.paso;
  fx = Math.min(G.nx - 1.0001, Math.max(0, fx)); fz = Math.min(G.nz - 1.0001, Math.max(0, fz));
  const i = fx | 0, j = fz | 0, a = fx - i, b = fz - j, o = j * G.nx + i, h = G.h;
  const p = h[o] * (1 - a) + h[o + 1] * a, q = h[o + G.nx] * (1 - a) + h[o + G.nx + 1] * a;
  return (p * (1 - b) + q * b) / 10;
}

/** La función de alturas: el detalle donde lo hay (con un margen), si no la caja grande. */
export function funcionAltura(g, d) {
  const M = d.paso * 1.5;
  const enD = (x, z) => x > d.x0 + M && x < d.x1 - M && z > d.z0 + M && z < d.z1 - M;
  return {
    enD,
    alturaEn(x, z) { return enD(x, z) ? bilineal(d, x, z) : bilineal(g, x, z); },
    dentro(x, z) { return x > g.x0 && x < g.x1 && z > g.z0 && z < g.z1; },
  };
}

/** Vector unitario de un rumbo (° desde el norte, horario) y una elevación (°). */
export function direccion(rumbo, elev) {
  const a = rumbo * RAD, e = elev * RAD;
  return [Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)];
}

/** La ventana: dónde está el ojo (con la cota del suelo del propio relieve) y la mirada de la foto 08. */
export function poseVentana(meta, alturaEn) {
  const y = alturaEn(0, 0) + meta.casa.ojo;
  const c = meta.camara;
  return { pos: [0, y, 0], rumbo: c.rumbo, elev: c.cabeceo, alabeo: c.alabeo, hfov: c.hfov };
}

/** Desde arriba: en órbita alrededor de la casa, a `dist` m, mirando a la casa desde el rumbo opuesto a `rumbo`. */
export function poseArriba(rumbo, alturaEn, { dist = 3600, alto = 2000, mira = 1500 } = {}) {
  const d = direccion(rumbo, 0);
  const pos = [-d[0] * dist, 0, -d[2] * dist];
  pos[1] = Math.max(alturaEn(pos[0], pos[2]) + 120, alturaEn(0, 0) + alto);
  // se mira a un punto algo por delante de la casa (en el rumbo), a su cota
  const t = [d[0] * mira, alturaEn(0, 0), d[2] * mira];
  const v = [t[0] - pos[0], t[1] - pos[1], t[2] - pos[2]], h = Math.hypot(v[0], v[2]);
  return { pos, rumbo: (Math.atan2(v[0], -v[2]) / RAD + 360) % 360, elev: Math.atan2(v[1], h) / RAD, alabeo: 0, hfov: 62 };
}

/** Campo vertical (°) para un aspecto: se mantiene el horizontal hasta 4:3; más estrecho, se recortan los lados. */
export function fovVertical(hfov, aspecto) {
  const asp = Math.max(aspecto, 4 / 3);
  return 2 * Math.atan(Math.tan(hfov * RAD / 2) / asp) / RAD;
}

/** Ejes de la cámara (adelante, derecha, arriba) para rumbo, elevación y alabeo. */
export function ejes(p) {
  const f = direccion(p.rumbo, p.elev);
  let r = [-f[2], 0, f[0]]; const lr = Math.hypot(r[0], r[2]) || 1; r = [r[0] / lr, 0, r[2] / lr];
  let u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
  if (p.alabeo) {
    const c = Math.cos(p.alabeo * RAD), s = Math.sin(p.alabeo * RAD);
    const r2 = r.map((v, k) => v * c + u[k] * s), u2 = u.map((v, k) => -r[k] * s + v * c);
    r = r2; u = u2;
  }
  return { f, r, u };
}

/** Proyección a píxeles de un punto del mundo con una pose (la misma cuenta que Three.js con fov vertical). */
export function proyector(p, W, H) {
  const { f, r, u } = ejes(p), vf = fovVertical(p.hfov, W / H), K = (H / 2) / Math.tan(vf * RAD / 2);
  return (x, y, z) => {
    const d = [x - p.pos[0], y - p.pos[1], z - p.pos[2]], zc = d[0] * f[0] + d[1] * f[1] + d[2] * f[2];
    if (zc <= 1) return null;
    return [W / 2 + (d[0] * r[0] + d[1] * r[1] + d[2] * r[2]) / zc * K, H / 2 - (d[0] * u[0] + d[1] * u[1] + d[2] * u[2]) / zc * K, zc];
  };
}

/** ¿Se ve el punto (x, y, z) desde el ojo? Marcha por el relieve (con la curvatura, que a 6 km son 2,5 m). */
export function seVe(ojo, x, y, z, alturaEn, margen = 4) {
  const dx = x - ojo[0], dy = y - ojo[1], dz = z - ojo[2], L = Math.hypot(dx, dy, dz);
  const RE = 6371000 / (1 - 0.13);
  for (let t = 30; t < L - 60; t += Math.max(8, t * 0.015)) {
    const k = t / L, px = ojo[0] + dx * k, pz = ojo[2] + dz * k;
    const caida = (t * t) / (2 * RE);
    if (alturaEn(px, pz) - caida > ojo[1] + dy * k + margen) return false;
  }
  return true;
}

/** Interpola dos poses (rumbo por el camino corto). */
export function mezclaPose(a, b, t) {
  const l = (p, q) => p + (q - p) * t;
  let dr = ((b.rumbo - a.rumbo + 540) % 360) - 180;
  return { pos: a.pos.map((v, i) => l(v, b.pos[i])), rumbo: (a.rumbo + dr * t + 360) % 360, elev: l(a.elev, b.elev), alabeo: l(a.alabeo || 0, b.alabeo || 0), hfov: l(a.hfov, b.hfov) };
}

/** Texto de un rumbo. */
const RUMBOS = ['norte', 'nordeste', 'este', 'sudeste', 'sur', 'suroeste', 'oeste', 'noroeste'];
export const rumboTexto = az => RUMBOS[Math.round(((az % 360) + 360) % 360 / 45) % 8];
export const fmtCota = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ' m';   // 2.112 m, como en la web
