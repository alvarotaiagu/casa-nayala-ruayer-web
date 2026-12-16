/* ------------------------------------------------------------------
   Casa Nayala · «La casa por dentro» · MODELO (puro: sin DOM ni Three.js)
   De data/dentro.json a una lista de piezas sencillas, en metros, con x de oeste a este (a lo largo de la
   cumbrera), z de norte (la calle) a sur (el valle) e y hacia arriba (0 = suelo de la planta baja):
     caja   { t:'caja', c:[x,y,z], s:[ancho,alto,fondo], rx?, ry?, m, caras? }   (rx: inclinación de los faldones,
            ry: giro de los muebles; nunca las dos. caras: material por cara en ejes LOCALES px nx py ny pz nz)
     prisma { t:'prisma', d0, d1, pol:[[z,y]…], huecos?, m, mc? }   (extruido a lo largo de x, de x=d0 a x=d1)
     cil    { t:'cil', cx, cz, y0, y1, r, r1? }      (vertical)
     tubo   { t:'tubo', x0, x1, cy, cz, r }             (horizontal, a lo largo de x: la cumbrera, el tubo de 06)
   Cada pieza dice si la corta la niebla (`corte`: 'casa' | 'tejado' | null), si al cortarla sale su tapa oscura
   (`tapa`), en qué planta está (`planta`: 'baja' | 'alta' | 'tejado' | 'fuera') y de qué estancia es (`est`).
   Lo usan js/dentro/escena.js (Three) y scripts/dentro-previa.mjs y dentro-prueba.mjs (Node, sin WebGL): así las
   comprobaciones miran exactamente la misma casa que se pinta.
   ------------------------------------------------------------------ */

const R = Math.PI / 180;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const suave = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** medidas derivadas: la sección del tejado (dos faldones con la cumbrera más cerca del norte) */
export function geometria(D) {
  const M = D.medidas, L = M.largo, F = M.fondo, T = M.muro, Y1 = D.plantas.alta.y;
  const zR = M.zCumbrera, H = M.cumbrera, kN = M.rodilleraNorte, kS = M.rodilleraSur;
  const pendN = (H - kN) / zR, pendS = (H - kS) / (F - zR);
  // cara de abajo del tejado (el techo de la buhardilla) en z; fuera de los muros sigue la misma recta
  const techo = z => Y1 + (z <= zR ? kN + pendN * z : H - pendS * (z - zR));
  const zN = -T - M.vuelo, zS = F + T + M.vuelo;                     // los aleros
  const topeTejado = Y1 + H + M.tejado / Math.cos(Math.atan(Math.max(pendN, pendS))) + 0.1;
  return { M, L, F, T, Y1, zR, H, kN, kS, pendN, pendS, techo, zN, zS, topeTejado };
}

/** tramos macizos de una pared de a a b con huecos [{desde, hasta, y0, y1}] (y de 0 a alto) */
export function tramos(a, b, alto, huecos) {
  const out = []; let u = a;
  for (const h of [...huecos].sort((p, q) => p.desde - q.desde)) {
    if (h.desde > u) out.push([u, h.desde, 0, alto]);
    if (h.y0 > 0) out.push([Math.max(u, h.desde), h.hasta, 0, h.y0]);
    if (h.y1 < alto) out.push([Math.max(u, h.desde), h.hasta, h.y1, alto]);
    u = Math.max(u, h.hasta);
  }
  if (b > u) out.push([u, b, 0, alto]);
  return out.filter(([u0, u1, y0, y1]) => u1 - u0 > 1e-3 && y1 - y0 > 1e-3);
}

/* ================================================================== */
export function construir(D) {
  const G = geometria(D), { M, L, F, T, Y1, zR, H, kN, kS, techo } = G;
  const TB = M.tabique, AB = M.altoBaja;
  const piezas = [];
  const pon = p => { piezas.push(p); return p; };
  const base = { corte: 'casa', tapa: true, planta: 'baja' };
  /** caja por sus límites (sin giro) */
  const caja = (m, x0, x1, y0, y1, z0, z1, o = {}) => {
    const a = Math.min(x0, x1), b = Math.max(x0, x1), c = Math.min(y0, y1), d = Math.max(y0, y1), e = Math.min(z0, z1), f = Math.max(z0, z1);
    if (b - a < 1e-3 || d - c < 1e-3 || f - e < 1e-3) return null;
    return pon({ t: 'caja', c: [(a + b) / 2, (c + d) / 2, (e + f) / 2], s: [b - a, d - c, f - e], m, ...base, ...o });
  };
  const prisma = (m, d0, d1, pol, o = {}) => pon({ t: 'prisma', m, d0, d1, pol, ...base, ...o });
  const cil = (m, cx, cz, y0, y1, r, o = {}) => pon({ t: 'cil', m, cx, cz, y0, y1, r, ...base, tapa: false, ...o });
  /** el polígono (z, y) de la buhardilla entre z0 y z1, del suelo (y0) al techo inclinado (menos `bajo`) */
  const polBuhardilla = (z0, z1, y0 = Y1, bajo = 0) => {
    const p = [[z0, y0], [z1, y0], [z1, techo(z1) - bajo]];
    if (z0 < zR && z1 > zR) p.push([zR, Y1 + H - bajo]);
    p.push([z0, techo(z0) - bajo]);
    return p;
  };

  const peld = D.pasillo && D.pasillo.peldanos;
  const nivelEn = x => (peld && x >= peld.hasta - 1e-6 ? peld.sube : 0);   // el lado este del pasillo, más alto

  /* ---------- suelos (uno por estancia: se resaltan y se tocan) ---------- */
  const suelo = (est, m, planta, x0, z0, x1, z1, y, o = {}) => {
    caja(m, x0, x1, y - 0.04, y, z0, z1, { planta, est, suelo: true, tapa: false, sombra: false, ...o });
    if (planta === 'baja' && y > 0.05) caja('forjado', x0, x1, 0, y - 0.04, z0, z1, { planta, est, tapa: false, sombra: false });
  };
  for (const e of D.estancias) {
    if (e.planta === 'fuera') continue;
    const y = e.planta === 'alta' ? Y1 : (e.nivel || 0);
    for (const r of [e.rect, ...(e.rects || [])]) {
      const [x0, z0, x1, z1] = r;
      if (e.planta === 'alta' && e.id === 'salon-comedor') {
        // el suelo del salón rodea el hueco de la escalera
        const E = D.escalera, hx = E.x1 + 0.05;
        suelo(e.id, e.suelo, 'alta', hx, z0, x1, z1, y);
        suelo(e.id, e.suelo, 'alta', x0, z0, hx, E.zCabeza, y);
        suelo(e.id, e.suelo, 'alta', x0, E.zPie, hx, z1, y);
        continue;
      }
      if (e.planta === 'baja' && peld && x0 < peld.desde && x1 > peld.hasta) {
        // el pasillo: oeste a ras, los peldaños y el tramo este más alto
        suelo(e.id, e.suelo, 'baja', x0, z0, peld.desde, z1, 0);
        suelo(e.id, e.suelo, 'baja', peld.hasta, z0, x1, z1, peld.sube);
        const paso = (peld.hasta - peld.desde) / peld.n, sube = peld.sube / peld.n;
        for (let i = 0; i < peld.n; i++) {
          caja('maderaPino', peld.desde + i * paso, peld.desde + (i + 1) * paso + (i < peld.n - 1 ? 0.02 : 0), 0, sube * (i + 1), z0, z1, { est: e.id, suelo: true, tapa: false });
        }
        continue;
      }
      const Es = D.escalera;
      if (e.planta === 'baja' && x1 <= Es.x1 + 0.1 && z0 >= Es.zCabeza - 0.1 && z1 <= Es.zPie + 0.1) continue;   // bajo la escalera: la pinta ella
      suelo(e.id, e.suelo, e.planta, x0, z0, x1, z1, y);
    }
  }
  for (const s of D.sinFotos || []) {
    const [x0, z0, x1, z1] = s.rect;
    suelo(null, 'rayado', s.planta, x0, z0, x1, z1, s.nivel || 0, { sinFotos: true });
  }
  // la losa de abajo (la tapa la niebla) y el forjado de la buhardilla, con el hueco de la escalera
  caja('forjado', -T, L + T, -0.35, -0.04, -T, F + T, { corte: null, tapa: false, planta: 'baja', sombra: false });
  {
    const E = D.escalera, hx = E.x1 + 0.05, y0 = Y1 - M.forjado, y1 = Y1 - 0.04;
    // sin tapa: cuando la niebla pasa por el forjado, la planta de abajo aparece por el hueco que deja
    caja('forjado', hx, L, y0, y1, 0, F, { planta: 'alta', tapa: false });
    caja('forjado', 0, hx, y0, y1, 0, E.zCabeza, { planta: 'alta', tapa: false });
    caja('forjado', 0, hx, y0, y1, E.zPie, F, { planta: 'alta', tapa: false });
  }

  /* ---------- muros de fuera ---------- */
  // dentro de la planta baja: qué hay contra cada muro (la piedra de la cocina, la roca del baño, la de la escalera)
  const caraBaja = { norte: x => (x < 1.15 ? 'piedraDentro' : x < 4.45 ? 'piedraDentro' : x < 5.95 ? 'roca' : 'yeso'), sur: () => 'yeso' };
  const huecosDe = (lado, planta) => (D.huecos[lado] || []).filter(h => h.planta === planta).map(h => ({ ...h }));
  function muroLargo(lado) {
    const norte = lado === 'norte', [w0, w1] = norte ? [-T, 0] : [F, F + T];
    const fuera = norte ? 'nz' : 'pz', dentro = norte ? 'pz' : 'nz';
    const altoTotal = Y1 + (norte ? kN : kS);
    // abajo: por tramos de x (para la cara de dentro de cada estancia), con sus huecos; arriba: un tramo
    const cortesX = norte ? [0, 1.15, 4.45, 5.95, L] : [0, L];
    const hb = huecosDe(lado, 'baja');
    for (let i = 0; i < cortesX.length - 1; i++) {
      const a = cortesX[i], b = cortesX[i + 1], mDentro = caraBaja[lado]((a + b) / 2);
      const hs = hb.filter(h => h.hasta > a && h.desde < b).map(h => ({ ...h, desde: Math.max(a, h.desde), hasta: Math.min(b, h.hasta) }));
      for (const [u0, u1, y0, y1] of tramos(a, b, Y1, hs)) caja('piedra', u0, u1, y0, y1, w0, w1, { caras: { [fuera]: 'piedra', [dentro]: mDentro } });
    }
    const ha = huecosDe(lado, 'alta').map(h => ({ ...h }));
    for (const [u0, u1, y0, y1] of tramos(0, L, altoTotal - Y1, ha)) caja('piedra', u0, u1, Y1 + y0, Y1 + y1, w0, w1, { planta: 'alta', caras: { [fuera]: 'piedra', [dentro]: 'yeso' } });
    // carpinterías (marco, vidrio, puerta, dintel de madera)
    const medio = (w0 + w1) / 2;
    for (const h of [...hb.map(h => ({ ...h, y: 0, pl: 'baja' })), ...ha.map(h => ({ ...h, y: Y1, pl: 'alta' }))]) {
      const y0 = h.y + h.y0, y1 = h.y + h.y1, fr = 0.06, m0 = medio - 0.04, m1 = medio + 0.04, o = { planta: h.pl };
      if (h.tipo === 'puerta') {
        caja('maderaPuerta', h.desde, h.hasta, y0, y1, m0, m1, o);
        caja('marco', h.desde - 0.05, h.hasta + 0.05, y1, y1 + 0.08, w0 - 0.01, w1 + 0.01, o);
      } else {
        caja('marco', h.desde, h.hasta, y1 - fr, y1, m0, m1, o);
        caja('marco', h.desde, h.hasta, y0, y0 + fr, m0, m1, o);
        caja('marco', h.desde, h.desde + fr, y0, y1, m0, m1, o);
        caja('marco', h.hasta - fr, h.hasta, y0, y1, m0, m1, o);
        caja('marco', (h.desde + h.hasta) / 2 - 0.025, (h.desde + h.hasta) / 2 + 0.025, y0, y1, m0, m1, o);
        caja('vidrio', h.desde + fr, h.hasta - fr, y0 + fr, y1 - fr, medio - 0.006, medio + 0.006, { ...o, sombra: false, tapa: false });
        // alféizar de piedra por fuera
        const zf = norte ? w0 - 0.06 : w1 + 0.06;
        caja('piedraCanto', h.desde - 0.08, h.hasta + 0.08, y0 - 0.06, y0, norte ? zf : w1 - 0.02, norte ? w0 + 0.02 : zf, o);
      }
      if (h.dintel) caja('maderaPuerta', h.desde - 0.18, h.hasta + 0.18, y1, y1 + 0.16, norte ? w0 - 0.03 : medio, norte ? medio : w1 + 0.03, o);
      if (h.tejadillo) {
        const zf = w1 + 0.62;
        caja('madera', h.desde - 0.3, h.hasta + 0.3, y1 + 0.2, y1 + 0.27, w1, zf, { ...o, corte: null, planta: 'fuera' });
        caja('pizarraTejadillo', h.desde - 0.34, h.hasta + 0.34, y1 + 0.27, y1 + 0.31, w1, zf + 0.04, { ...o, corte: null, planta: 'fuera' });
        for (const x of [h.desde - 0.26, h.hasta + 0.2]) caja('madera', x, x + 0.06, y1 + 0.05, y1 + 0.2, w1, zf - 0.05, { ...o, corte: null, planta: 'fuera' });
      }
    }
  }
  muroLargo('norte');
  muroLargo('sur');

  // hastiales (medianeras de piedra), con su forro por dentro donde se ve otra cosa
  const polHastial = [[-T, 0], [F + T, 0], [F + T, techo(F + T)], [zR, Y1 + H], [-T, techo(-T)]];
  prisma('piedra', -T, 0, polHastial, { mc: 'piedra' });
  prisma('piedra', L, L + T, polHastial, { mc: 'piedra' });
  const forro = 0.015;
  // oeste (x = 0): abajo, piedra junto a la escalera (44) y yeso en lo demás; arriba, piedra junto a la escalera (51, 66)
  caja('piedraDentro', 0, forro, 0, AB, 0.4, 4.35, { tapa: false });
  caja('yeso', 0, forro, 0, AB, 4.35, F, { tapa: false });
  prisma('piedraDentro', 0, forro, polBuhardilla(0, 4.4), { planta: 'alta', mc: 'piedraDentro', tapa: false });
  prisma('yeso', 0, forro, polBuhardilla(4.4, F), { planta: 'alta', mc: 'yeso', tapa: false });
  // este (x = L): abajo, yeso; arriba, el dormitorio de cuatro camas con su piedra (73)
  caja('yeso', L - forro, L, 0, AB, 0, F, { tapa: false });
  prisma('piedraDentro', L - forro, L, polBuhardilla(0, F), { planta: 'alta', mc: 'piedraDentro', tapa: false });

  /* ---------- tejado: dos faldones de teja con sus velux, la cumbrera y la chimenea ---------- */
  const t = M.tejado, faldones = {};
  for (const lado of ['norte', 'sur']) {
    const [za, zb] = lado === 'norte' ? [G.zN, zR] : [zR, G.zS];
    const ya = techo(za), yb = techo(zb), dz = zb - za, dy = yb - ya, largo = Math.hypot(dz, dy);
    const rx = -Math.atan2(dy, dz);                                   // gira el eje z local hasta la pendiente
    const n = [0, Math.cos(rx), Math.sin(rx)];                        // normal hacia arriba (y, z del eje y local)
    const c = [L / 2, (ya + yb) / 2 + n[1] * t / 2, (za + zb) / 2 + n[2] * t / 2];
    pon({ t: 'caja', c, s: [L + 2 * T, t, largo], rx, m: 'teja', caras: { py: 'teja', ny: 'techo', px: 'tejaCanto', nx: 'tejaCanto', pz: 'tejaCanto', nz: 'tejaCanto' }, corte: 'tejado', tapa: true, planta: 'tejado' });
    faldones[lado] = { za, ya, dz: dz / largo, dy: dy / largo, largo, rx, n };
  }
  // la cumbrera (caballete de teja)
  {
    const yt = Y1 + H + t / Math.cos(Math.atan(G.pendN));
    pon({ t: 'tubo', x0: -T, x1: L + T, cy: yt + 0.02, cz: zR, r: 0.11, m: 'tejaCanto', corte: 'tejado', tapa: false, planta: 'tejado' });
  }
  // velux: sobre el faldón, a media pendiente
  for (const lado of ['norte', 'sur']) {
    const f = faldones[lado], V = D.velux;
    for (const x of V[lado]) {
      const s = f.largo * (lado === 'norte' ? 0.52 : 0.4), sobre = t + 0.035;
      const c = [x, f.ya + f.dy * s + f.n[1] * sobre, f.za + f.dz * s + f.n[2] * sobre];
      pon({ t: 'caja', c, s: [V.ancho, 0.07, V.largo], rx: f.rx, m: 'velux', caras: { py: 'velux', ny: 'marco', px: 'marco', nx: 'marco', pz: 'marco', nz: 'marco' }, corte: 'tejado', tapa: true, planta: 'tejado', sombra: false });
    }
  }
  // chimenea (en la medianera del este, sobre el faldón norte)
  {
    const C = D.chimenea, yb = Y1 + kN - 0.1, yt = techo(C.z1) + t + C.sobre;
    caja('piedra', C.x0, C.x1, yb, yt, C.z0, C.z1, { corte: 'tejado', planta: 'tejado' });
    caja('pizarraTejadillo', C.x0 - 0.06, C.x1 + 0.06, yt, yt + 0.06, C.z0 - 0.06, C.z1 + 0.06, { corte: 'tejado', planta: 'tejado' });
  }

  /* ---------- tabiques ---------- */
  for (const tq of D.tabiques) {
    const pl = tq.planta;
    if (tq.perfil) {
      // de lado a lado de la buhardilla, con la forma del tejado y su puerta
      const huecos = (tq.huecos || []).map(([a, b]) => [[a, Y1], [b, Y1], [b, Y1 + 2.0], [a, Y1 + 2.0]]);
      prisma('yeso', tq.en - TB / 2, tq.en + TB / 2, polBuhardilla(0, F, Y1, 0.002), { planta: pl, mc: 'yeso', huecos });
      for (const [a, b] of tq.huecos || []) {
        caja('marco', tq.en - TB / 2 - 0.01, tq.en + TB / 2 + 0.01, Y1, Y1 + 2.0, a, a + 0.05, { planta: pl });
        caja('marco', tq.en - TB / 2 - 0.01, tq.en + TB / 2 + 0.01, Y1, Y1 + 2.0, b - 0.05, b, { planta: pl });
      }
      continue;
    }
    const huecos = (tq.huecos || []).map(([a, b]) => { const y0 = tq.eje === 'z' ? nivelEn((a + b) / 2) : 0; return { desde: a, hasta: b, y0: 0, y1: y0 + 2.05 }; });
    const pared = (u0, u1, y0, y1, m, grueso = TB, desp = 0, o = {}) => (tq.eje === 'z'
      ? caja(m, u0, u1, y0, y1, tq.en - grueso / 2 + desp, tq.en + grueso / 2 + desp, { planta: pl, ...o })
      : caja(m, tq.en - grueso / 2 + desp, tq.en + grueso / 2 + desp, y0, y1, u0, u1, { planta: pl, ...o }));
    for (const [u0, u1, y0, y1] of tramos(tq.desde, tq.hasta, AB, huecos)) pared(u0, u1, y0, y1, 'yeso');
    // las puertas, marcos de madera
    for (const h of huecos) { pared(h.desde - 0.05, h.desde, 0, h.y1, 'marco', TB + 0.02); pared(h.hasta, h.hasta + 0.05, 0, h.y1, 'marco', TB + 0.02); pared(h.desde - 0.05, h.hasta + 0.05, h.y1, h.y1 + 0.06, 'marco', TB + 0.02); }
    // la pared de piedra de la cabecera del dormitorio mostaza (06), en su cara
    if (tq.piedra) {
      const p = tq.piedra, g = 0.03, desp = p.cara * (TB / 2 + g / 2);
      for (const [u0, u1, y0, y1] of tramos(p.desde, p.hasta, AB, huecos.filter(h => h.hasta > p.desde && h.desde < p.hasta))) pared(u0, u1, y0, y1, 'piedraDentro', g, desp, { tapa: false });
      // el tubo que corre por encima de la piedra (06, 41, 58)
      const zt = tq.en + p.cara * (TB / 2 + 0.09);
      pon({ t: 'tubo', x0: p.desde + 0.05, x1: p.hasta - 0.05, cy: AB - 0.22, cz: zt, r: 0.06, m: 'metal', corte: 'casa', tapa: false, planta: pl, est: 'dormitorio-mostaza' });
    }
  }
  // el zócalo de tablas del pasillo (40, 44, 55, 79): en las dos caras del pasillo, hasta 1,1 m
  {
    const zocalo = (tqEn, cara, desde, hasta, huecosT) => {
      const z = tqEn + cara * (TB / 2 + 0.008);
      for (const [u0, u1] of tramos(desde, hasta, 1, huecosT.map(([a, b]) => ({ desde: a, hasta: b, y0: 0, y1: 1 })))) {
        const y0 = 0;
        caja('zocaloTablas', u0, u1, y0, 1.1 + (u0 >= (peld ? peld.hasta : 99) ? peld.sube : 0), z - 0.008, z + 0.008, { tapa: false, est: 'escaleras' });
      }
    };
    const tz = D.tabiques.filter(q => q.planta === 'baja' && q.eje === 'z');
    const norte = tz.find(q => Math.abs(q.en - 4.35) < 0.01), sur = tz.find(q => Math.abs(q.en - 5.45) < 0.01);
    if (norte) zocalo(norte.en, 1, norte.desde, norte.hasta, norte.huecos || []);
    if (sur) zocalo(sur.en, -1, sur.desde, sur.hasta, sur.huecos || []);
  }

  /* ---------- la escalera de madera (44, 55) y la barandilla de balaustres arriba (51, 66) ---------- */
  {
    const E = D.escalera, n = E.peldanos, paso = (E.zPie - E.zCabeza) / n, sube = Y1 / n, o = { est: 'escaleras', planta: 'baja' };
    for (let i = 0; i < n; i++) {
      const z1 = E.zPie - paso * i, z0 = z1 - paso, y = sube * (i + 1);
      caja('maderaPino', E.x0, E.x1, y - 0.045, y, z0, z1 + 0.025, o);
      caja('madera', E.x0 + 0.02, E.x1 - 0.02, y - sube, y - 0.045, z1 - 0.02, z1, { ...o, tapa: false });
    }
    // zanca (lado del hueco) y pasamanos con balaustres
    const xz = E.x1 - 0.03;
    // rx > 0 lleva el eje z local de (sur, abajo) a (norte, arriba): la pendiente de la escalera
    pon({ t: 'caja', c: [xz, Y1 / 2 - 0.1, (E.zPie + E.zCabeza) / 2], s: [0.05, 0.25, Math.hypot(E.zPie - E.zCabeza, Y1)], rx: Math.atan2(Y1, E.zPie - E.zCabeza), m: 'madera', ...base, ...o });
    for (let i = 1; i < n; i += 1) {
      const z = E.zPie - paso * (i - 0.5), y = sube * i;
      cil('maderaPino', xz, z, y, y + 0.9, 0.018, o);
    }
    cil('maderaPino', xz, E.zPie - 0.1, 0, 1.15, 0.05, o);                   // el poste de arranque (44)
    // arriba: barandilla alrededor del hueco (lado este y lado sur)
    const hx = E.x1 + 0.05, oa = { est: 'salon-comedor', planta: 'alta' };
    const ya = Y1 + 0.95;
    caja('maderaPino', hx - 0.03, hx + 0.03, ya, ya + 0.06, E.zCabeza + 0.4, E.zPie + 0.03, oa);
    caja('maderaPino', 0, hx + 0.03, ya, ya + 0.06, E.zPie - 0.03, E.zPie + 0.03, oa);
    for (let z = E.zCabeza + 0.45; z < E.zPie; z += 0.13) cil('maderaPino', hx, z, Y1, ya, 0.02, oa);
    for (let x = 0.1; x < hx; x += 0.13) cil('maderaPino', x, E.zPie, Y1, ya, 0.02, oa);
    cil('maderaPino', hx, E.zPie, Y1, ya + 0.15, 0.05, oa);                  // el poste de la esquina (51)
  }

  /* ---------- los muebles ---------- */
  const enGiro = (o, planta, est, y) => {
    const g = (o.giro || 0) * R, cx = o.en[0], cz = o.en[1], c = Math.cos(g), s = Math.sin(g);
    const at = (lx, lz) => [cx + lx * c + lz * s, cz - lx * s + lz * c];
    const comun = { ...base, planta, est, corte: planta === 'fuera' ? null : 'casa' };
    return {
      caja(m, lx, ly, lz, w, h, d, extra = {}) { const [x, z] = at(lx, lz); return pon({ t: 'caja', c: [x, y + ly, z], s: [w, h, d], ry: g || undefined, m, ...comun, ...extra }); },
      cil(m, lx, lz, y0, y1, r, extra = {}) { const [x, z] = at(lx, lz); return pon({ t: 'cil', cx: x, cz: z, y0: y + y0, y1: y + y1, r, m, ...comun, tapa: false, ...extra }); },
    };
  };
  const estDe = (planta, x, z) => {
    const e = D.estancias.find(s => s.planta === planta && [s.rect, ...(s.rects || [])].some(r => x >= r[0] - 0.05 && x <= r[2] + 0.05 && z >= r[1] - 0.05 && z <= r[3] + 0.05));
    return e ? e.id : null;
  };
  const MUEBLE = {
    mesaLarga(P, o) {
      const A = o.ancho, Lg = o.largo;
      P.caja('madera', 0, 0.74, 0, A, 0.04, Lg);
      P.caja('mantelFlores', 0, 0.765, 0, A + 0.1, 0.012, Lg + 0.1);
      for (const lx of [-A / 2 + 0.06, A / 2 - 0.06]) for (const lz of [-Lg / 2 + 0.06, Lg / 2 - 0.06]) P.caja('madera', lx, 0.37, lz, 0.06, 0.72, 0.06);
      for (const lz of [-Lg / 4, Lg / 4]) P.cil('negro', A / 4 - 0.25, lz, 0.772, 0.778, 0.17);    // los salvamanteles (62)
    },
    silla(P) {
      P.caja('maderaPino', 0, 0.45, 0, 0.42, 0.04, 0.42);
      P.caja('cojinVerde', 0, 0.48, 0.02, 0.38, 0.03, 0.36);
      for (const lx of [-0.18, 0.18]) { P.caja('maderaPino', lx, 0.22, 0.18, 0.035, 0.44, 0.035); P.caja('maderaPino', lx, 0.5, -0.19, 0.04, 1.0, 0.04); }
      for (const ly of [0.72, 0.86]) P.caja('maderaPino', 0, ly, -0.19, 0.4, 0.05, 0.025);
    },
    aparador(P, o) {
      P.caja('madera', 0, 0.42, 0, o.largo, 0.8, 0.45);
      P.caja('maderaPuerta', 0, 0.83, 0, o.largo + 0.04, 0.03, 0.48);
      for (let lx = -o.largo / 2 + 0.25; lx < o.largo / 2; lx += o.largo / 4) P.caja('maderaPuerta', lx, 0.62, 0.226, o.largo / 4 - 0.04, 0.16, 0.01);
      P.cil('marco', 0, -0.19, 1.25, 1.27, 0.3, { tapa: false });             // el espejo redondo de mimbre (62, 65)
      P.cil('azulejo', -0.6, 0.05, 0.85, 1.15, 0.05);                           // el jarrón con flores
      P.cil('fucsia', -0.6, 0.05, 1.15, 1.25, 0.07);
    },
    sofa(P, o) {
      const Lg = o.largo;
      P.caja('sofa', 0, 0.22, 0.03, Lg, 0.3, 0.82);
      P.caja('sofa', 0, 0.58, -0.32, Lg, 0.46, 0.2);
      P.caja('sofa', -Lg / 2 + 0.09, 0.45, 0.03, 0.18, 0.24, 0.82);
      P.caja('sofa', Lg / 2 - 0.09, 0.45, 0.03, 0.18, 0.24, 0.82);
      P.caja('cojinVerde', -Lg / 2 + 0.42, 0.6, -0.15, 0.4, 0.32, 0.12);
      P.caja('cojinVerde', Lg / 2 - 0.42, 0.6, -0.15, 0.4, 0.32, 0.12);
    },
    mesaBaja(P) {
      P.caja('madera', 0, 0.42, 0, 1.0, 0.05, 0.6);
      P.caja('blanco', 0, 0.448, 0, 0.8, 0.008, 0.42);
      P.caja('madera', 0, 0.12, 0, 0.94, 0.03, 0.54);
      for (const lx of [-0.45, 0.45]) for (const lz of [-0.26, 0.26]) P.caja('madera', lx, 0.21, lz, 0.06, 0.42, 0.06);
    },
    butaca(P) {
      P.caja('maderaPino', 0, 0.3, 0, 0.62, 0.05, 0.7);
      P.caja('blanco', 0, 0.36, 0.03, 0.54, 0.08, 0.62);
      P.caja('blanco', 0, 0.7, -0.3, 0.54, 0.6, 0.1);
      for (const lx of [-0.3, 0.3]) P.caja('maderaPino', lx, 0.25, 0, 0.04, 0.5, 0.7);
    },
    lamparaPie(P) {
      P.cil('metal', 0, 0, 0, 0.03, 0.15);
      P.cil('metal', 0, 0, 0, 1.4, 0.012);
      P.cil('pantalla', 0, 0, 1.3, 1.62, 0.2, { r1: 0.15 });
    },
    camaSola(P) {
      P.caja('madera', 0, 0.2, 0, 0.94, 0.16, 1.98);
      P.caja('colchaCuadros', 0, 0.38, 0.02, 0.94, 0.2, 1.94);
      P.caja('sabana', 0, 0.53, -0.75, 0.66, 0.12, 0.34);
      P.caja('madera', 0, 0.42, -1.0, 0.98, 0.84, 0.05);                 // el cabecero de madera (70, 73)
      P.caja('madera', 0, 0.28, 0.98, 0.98, 0.56, 0.05);
      P.caja('cojinGris', 0.1, 0.52, 0.45, 0.4, 0.1, 0.3);                // la toalla enrollada
    },
    mueblito(P) { P.caja('blanco', 0, 0.45, 0, 0.6, 0.9, 0.4); P.caja('floresAzules', 0, 0.45, 0.201, 0.54, 0.8, 0.005); },
    perchero(P) {
      for (const lx of [-0.4, 0.4]) P.cil('metal', lx, 0, 0, 1.55, 0.015);
      P.caja('metal', 0, 1.55, 0, 0.82, 0.025, 0.025);
      for (const lx of [-0.4, 0.4]) P.caja('metal', lx, 0.03, 0, 0.04, 0.03, 0.5);
    },
    encimera(P, o) {
      P.caja('blanco', 0, 0.43, 0, o.largo, 0.8, 0.6);
      P.caja('madera', 0, 0.86, 0.01, o.largo, 0.04, 0.62);
      P.caja('blanco', 0, 1.85, -0.12, o.largo, 0.7, 0.36);              // los altos (48, 60)
      if (o.horno != null) { P.caja('negro', o.horno, 0.45, 0.301, 0.56, 0.42, 0.01); P.caja('blanco', o.horno, 0.885, 0, 0.6, 0.012, 0.58); P.caja('metal', o.horno, 1.38, -0.1, 0.6, 0.12, 0.4); }
      if (o.fregadero != null) { P.caja('metal', o.fregadero, 0.885, 0.03, 0.5, 0.008, 0.4); P.cil('metal', o.fregadero, -0.22, 0.88, 1.12, 0.012); }
      for (let lx = -o.largo / 2 + 0.3; lx < o.largo / 2; lx += 0.6) P.caja('marco', lx, 0.7, 0.302, 0.14, 0.012, 0.008);
    },
    nevera(P) { P.caja('blanco', 0, 0.82, 0, 0.6, 1.64, 0.62); P.caja('metal', 0, 1.18, 0.312, 0.56, 0.008, 0.006); P.caja('metal', -0.24, 1.0, 0.315, 0.02, 0.35, 0.02); },
    lavadora(P) { P.caja('blanco', 0, 0.43, 0, 0.45, 0.86, 0.6); P.caja('metal', 0, 0.865, 0.1, 0.34, 0.01, 0.3); },
    mesita(P) {
      P.caja('blanco', 0, 0.9, 0, 0.9, 0.04, 0.45);
      for (const lx of [-0.4, 0.4]) P.caja('metal', lx, 0.45, 0, 0.03, 0.9, 0.4);
      P.cil('blanco', -0.2, 0.05, 0.92, 1.0, 0.045); P.cil('blanco', 0.15, -0.05, 0.92, 1.0, 0.045);   // las tazas (79)
    },
    taburete(P) { P.cil('metal', 0, 0, 0, 0.6, 0.02); P.cil('cojinGris', 0, 0, 0.6, 0.68, 0.19); },
    inodoro(P) { P.cil('blanco', 0, 0.12, 0, 0.42, 0.18); P.caja('blanco', 0, 0.6, -0.2, 0.38, 0.34, 0.16); },
    lavaboMueble(P) { P.caja('blanco', 0, 0.42, 0, 0.6, 0.84, 0.42); P.caja('blanco', 0, 0.86, 0.01, 0.62, 0.04, 0.44); P.caja('vidrio', 0, 1.5, -0.2, 0.55, 0.7, 0.01, { sombra: false, tapa: false }); P.caja('madera', 0, 1.1, -0.15, 0.6, 0.03, 0.12); },
    lavaboPie(P) { P.cil('blanco', 0, 0, 0, 0.8, 0.09); P.caja('blanco', 0, 0.83, 0.03, 0.52, 0.12, 0.42); P.caja('madera', 0, 1.45, -0.18, 0.7, 0.6, 0.12); P.caja('vidrio', 0, 1.45, -0.115, 0.46, 0.5, 0.01, { sombra: false, tapa: false }); },
    ducha(P, o) {
      const l = o.lado;
      P.caja('blanco', 0, 0.03, 0, l, 0.06, l);
      P.caja('vidrio', 0, 1.0, l / 2, l, 1.9, 0.012, { sombra: false });
      P.caja('hojas', 0, 1.0, -l / 2 + 0.006, l, 1.9, 0.012);                // los azulejos de hojas (45)
    },
    duchaEsquina(P, o) {
      const l = o.lado;
      P.caja('blanco', 0, 0.03, 0, l, 0.06, l);
      P.caja('vidrio', 0, 1.0, l / 2, l, 1.9, 0.012, { sombra: false });
      P.caja('vidrio', -l / 2, 1.0, 0, 0.012, 1.9, l, { sombra: false });
      P.caja('metal', 0, 1.95, l / 2, l, 0.03, 0.03); P.caja('metal', -l / 2, 1.95, 0, 0.03, 0.03, l);
    },
    cama(P, o) {
      const tela = o.colcha === 'azul' ? 'colchaAzul' : 'colchaMostaza';
      P.caja('blanco', 0, 0.22, 0.02, 1.5, 0.2, 1.98);
      P.caja('sabana', 0, 0.42, 0.02, 1.52, 0.2, 1.96);
      P.caja(tela, 0, 0.53, 0.45, 1.6, 0.03, 0.75);
      for (const lx of [-0.36, 0.36]) P.caja('sabana', lx, 0.6, -0.74, 0.62, 0.14, 0.34);
      for (const lx of [-0.3, 0.3]) P.caja(o.colcha === 'azul' ? 'colchaAzul' : 'colchaMostaza', lx, 0.66, -0.56, 0.42, 0.3, 0.1);
      if (o.colcha === 'azul') P.caja('cabeceroFlores', 0, 1.3, -1.02, 1.4, 1.1, 0.03);   // el panel de flores azules (05, 77)
      else P.caja('sabana', 0, 0.72, -1.0, 1.6, 0.5, 0.12);                            // el cabecero acolchado (41)
    },
    mesilla(P) { P.caja('blanco', 0, 0.28, 0, 0.42, 0.56, 0.36); P.cil('pantalla', 0, 0, 0.56, 0.78, 0.09, { r1: 0.07 }); },
    armario(P) { P.caja('maderaPuerta', 0, 1.05, 0, 1.6, 2.1, 0.6); P.caja('marco', 0, 1.05, 0.301, 0.02, 2.0, 0.01); },
    felpudo(P) { P.caja('negro', 0, 0.006, 0, 0.9, 0.012, 0.6, { suelo: false, tapa: false }); },
  };
  for (const o of D.muebles) {
    const f = MUEBLE[o.tipo];
    if (!f) continue;
    const planta = o.planta, est = o.est || estDe(planta, o.en[0], o.en[1]), e = D.estancias.find(s => s.id === est);
    const y = planta === 'alta' ? Y1 : planta === 'fuera' ? 0 : est === 'escaleras' ? nivelEn(o.en[0]) : (e && e.nivel) || 0;
    f(enGiro(o, planta, est, y), o);
  }

  /* ---------- la terraza sobre el valle (53, 78) ---------- */
  {
    const P = D.terraza, [x0, z0, x1, z1] = P.rect, o = { planta: 'fuera', est: 'balcon', corte: null };
    caja('losas', x0, x1, -0.22, 0, F + T, z1, { ...o, suelo: true, tapa: false });
    caja('piedra', x0 + 0.1, x1 - 0.1, -1.6, -0.22, F + T, z1 - 0.1, { ...o, tapa: false, est: null, sombra: false });
    const hB = P.barandilla, mB = 'maderaBarandilla';
    const lado = (ax, az, bx, bz) => {
      const largo = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(largo / 0.13));
      for (let i = 0; i <= n; i++) {
        const x = ax + (bx - ax) * i / n, z = az + (bz - az) * i / n, poste = i === 0 || i === n || i % 8 === 0;
        caja(mB, x - (poste ? 0.05 : 0.04), x + (poste ? 0.05 : 0.04), 0, hB - 0.06 + (poste ? 0.08 : 0), z - (poste ? 0.05 : 0.012), z + (poste ? 0.05 : 0.012), { ...o, tapa: false });
      }
      caja(mB, Math.min(ax, bx) - 0.05, Math.max(ax, bx) + 0.05, hB - 0.06, hB, Math.min(az, bz) - 0.05, Math.max(az, bz) + 0.05, { ...o, tapa: false });
    };
    lado(x0 + 0.05, z1 - 0.05, x1 - 0.05, z1 - 0.05);
    // los lados: tablas a lo largo de z (giradas), como lado() pero en z
    for (const x of [x0 + 0.05, x1 - 0.05]) {
      const largo = z1 - 0.05 - (F + T), n = Math.round(largo / 0.13);
      for (let i = 0; i < n; i++) { const z = F + T + 0.1 + i * largo / n; caja(mB, x - 0.012, x + 0.012, 0, hB - 0.06, z - 0.04, z + 0.04, { ...o, tapa: false }); }
      caja(mB, x - 0.05, x + 0.05, hB - 0.06, hB, F + T, z1, { ...o, tapa: false });
    }
    // el banco de piedra con los cojines fucsia (53)
    const B = P.banco, zb = F + T;
    caja('piedra', B.desde, B.hasta, 0, B.alto, zb, zb + B.fondo, { ...o, tapa: false });
    caja('fucsia', B.desde + 0.05, B.hasta - 0.05, B.alto, B.alto + 0.1, zb + 0.04, zb + B.fondo - 0.02, { ...o, tapa: false });
    const mitad = (B.desde + B.hasta) / 2;
    for (const [a, b] of [[B.desde + 0.06, mitad - 0.02], [mitad + 0.02, B.hasta - 0.06]]) {
      pon({ t: 'caja', c: [(a + b) / 2, B.alto + 0.4, zb + 0.1], s: [b - a, 0.6, 0.09], rx: -0.22, m: 'fucsia', ...o, tapa: false });
    }
    // la mesa con el mantel de flores y el banco blanco (78)
    const Me = P.mesa, [mx, mz] = Me.en;
    caja('mantelFlores', mx - Me.ancho / 2 - 0.08, mx + Me.ancho / 2 + 0.08, 0.6, 0.76, mz - Me.fondo / 2 - 0.08, mz + Me.fondo / 2 + 0.08, { ...o, tapa: false });
    for (const dx of [-Me.ancho / 2 + 0.1, Me.ancho / 2 - 0.1]) caja('metal', mx + dx - 0.02, mx + dx + 0.02, 0, 0.6, mz - 0.02, mz + 0.02, { ...o, tapa: false });
    caja('blanco', mx - 0.9, mx + 0.9, 0.42, 0.46, mz - Me.fondo / 2 - 0.5, mz - Me.fondo / 2 - 0.2, { ...o, tapa: false });
    for (const dx of [-0.8, 0.8]) caja('metal', mx + dx - 0.015, mx + dx + 0.015, 0, 0.42, mz - Me.fondo / 2 - 0.45, mz - Me.fondo / 2 - 0.25, { ...o, tapa: false });
  }

  const estancias = D.estancias.map(e => {
    const y = e.planta === 'alta' ? Y1 : e.planta === 'fuera' ? 0 : (e.nivel || 0);
    return { ...e, ancla: [e.rotuloEn[0], y + (e.planta === 'alta' ? 1.0 : e.planta === 'fuera' ? 1.1 : 1.05), e.rotuloEn[1]] };
  });
  return { piezas, estancias, G };
}

/* ================================================================== */
/** la coreografía: p de 0 (por fuera) a 1 (bajo el tejado) a 2 (planta baja) */
export function etapa(p, D) {
  const G = geometria(D), { Y1, kS, topeTejado } = G, M = D.medidas;
  const q = clamp(p, 0, 2), e1 = suave(0, 1, Math.min(1, q)), e2 = suave(0, 1, Math.max(0, q - 1));
  const alto = topeTejado + 0.8, cA = Y1 + M.corte, cB = M.corte;
  const corte = q <= 1 ? lerp(alto, cA, e1) : lerp(cA, cB, e2);
  // el tejado se va antes que lo demás: a p = 0,8 ya no queda nada de él (ni la chimenea)
  const corteTejado = q <= 1 ? lerp(alto, Y1 + kS - 0.6, suave(0, 0.8, q)) : Y1 + kS - 0.6;
  // el mar de niebla sube con la buhardilla y baja con la planta baja
  const marAlto = Y1 - 0.32;
  // al bajar, el mar se va antes que el corte: cuando la buhardilla se corta, debajo ya están los suelos de la planta baja
  const mar = q <= 1 ? lerp(-0.02, marAlto, e1) : lerp(marAlto, -0.02, suave(0, 0.42, q - 1));
  const V = D.vista.etapas;
  const elev = q <= 1 ? lerp(V[0].elev, V[1].elev, e1) : lerp(V[1].elev, V[2].elev, e2);
  // qué se ve (de 0 a 1) de cada planta: para los rótulos, los toques y el encuadre
  const vis = {
    tejado: 1 - suave(0.45, 0.8, q),
    alta: q <= 1 ? suave(0.6, 0.95, q) : 1 - suave(1.05, 1.4, q),
    baja: suave(1.6, 1.95, q),
    fuera: q <= 1 ? 1 - suave(0.25, 0.6, q) : suave(1.4, 1.75, q),
  };
  return { p: q, corte, corteTejado, mar, elev, vis };
}

/** la caja que hay que encuadrar con la casa en p (sigue al corte y a la terraza) */
export function cajaVista(p, D) {
  const G = geometria(D), E = etapa(p, D), { T, L, F } = G, P = D.terraza.rect;
  const zMax = lerp(G.zS + 0.1, P[3] + 0.15, E.vis.fuera);
  const y1 = Math.min(E.corte, G.topeTejado + D.chimenea.sobre + 0.2);
  return { x0: -T - 0.1, x1: L + T + 0.1, y0: E.mar, y1: Math.max(E.mar + 1, y1), z0: G.zN - 0.1, z1: zMax };
}

/* ---------- tapas del corte ---------- */
/** intervalos de u donde la recta v = h corta el polígono (menos sus huecos) */
export function cortarPoligono(pol, huecos, h) {
  const cruces = poly => {
    const xs = [];
    for (let i = 0; i < poly.length; i++) {
      const [u0, v0] = poly[i], [u1, v1] = poly[(i + 1) % poly.length];
      if ((v0 <= h && v1 > h) || (v1 <= h && v0 > h)) xs.push(u0 + (h - v0) / (v1 - v0) * (u1 - u0));
    }
    xs.sort((a, b) => a - b);
    const iv = []; for (let i = 0; i + 1 < xs.length; i += 2) iv.push([xs[i], xs[i + 1]]);
    return iv;
  };
  let iv = cruces(pol);
  for (const hu of huecos || []) for (const [a, b] of cruces(hu)) iv = iv.flatMap(([c, d]) => (b <= c || a >= d ? [[c, d]] : [[c, a], [b, d]].filter(([p, q]) => q - p > 1e-3)));
  return iv;
}
/** la sección (z, y) de una caja inclinada (rx) */
function seccionRx(p) {
  const [, cy, cz] = p.c, [, hy, hz] = [0, p.s[1] / 2, p.s[2] / 2], c = Math.cos(p.rx), s = Math.sin(p.rx);
  // punto local (ly, lz) → (z, y): y = ly·cos − lz·sin ; z = ly·sin + lz·cos (rotación sobre x)
  return [[-hy, -hz], [-hy, hz], [hy, hz], [hy, -hz]].map(([ly, lz]) => [cz + ly * s + lz * c, cy + ly * c - lz * s]);
}
/** las tapas oscuras donde la niebla corta: [{c, s, ry}] (cajas finas a la altura del corte) */
export function tapasEn(piezas, corte, corteTejado) {
  const out = [], g = 0.014;
  for (const p of piezas) {
    if (!p.tapa || !p.corte || p.m === 'vidrio') continue;
    const h = p.corte === 'tejado' ? corteTejado : corte;
    if (p.t === 'caja') {
      if (p.rx) {
        for (const [a, b] of cortarPoligono(seccionRx(p), [], h)) out.push({ c: [p.c[0], h - g / 2 + 0.002, (a + b) / 2], s: [p.s[0], g, b - a] });
      } else if (p.c[1] - p.s[1] / 2 < h && p.c[1] + p.s[1] / 2 > h + 1e-3) {
        out.push({ c: [p.c[0], h - g / 2 + 0.002, p.c[2]], s: [p.s[0], g, p.s[2]], ry: p.ry || 0 });
      }
    } else if (p.t === 'prisma') {
      for (const [a, b] of cortarPoligono(p.pol, p.huecos || [], h)) out.push({ c: [(p.d0 + p.d1) / 2, h - g / 2 + 0.002, (a + b) / 2], s: [p.d1 - p.d0, g, b - a] });
    }
  }
  return out;
}
/** ¿esta pieza queda cortada (invisible) en este punto? (lo usan la previa y los toques). Por arriba corta la
    niebla que baja (solo a lo que tiene `corte`); por abajo, el mar de niebla (a todo: la planta que se mira flota) */
export function cortado(p, y, corte, corteTejado, mar = -1) {
  if (y < mar) return true;
  if (!p.corte) return false;
  return y > (p.corte === 'tejado' ? corteTejado : corte);
}

/* ---------- el mar de niebla ---------- */
/** huellas que la niebla deja libres: la casa con sus aleros, y la terraza */
export function huellas(D) {
  const G = geometria(D), P = D.terraza.rect;
  return { casa: [-G.T - 0.05, G.zN, G.L + G.T + 0.05, G.zS], terraza: [P[0] - 0.1, G.F + G.T - 0.2, P[2] + 0.1, P[3] + 0.12] };
}
function distRect(x, z, [x0, z0, x1, z1]) {
  const dx = Math.max(x0 - x, 0, x - x1), dz = Math.max(z0 - z, 0, z - z1);
  if (dx > 0 || dz > 0) return Math.hypot(dx, dz);
  return -Math.min(x - x0, x1 - x, z - z0, z1 - z);
}
function ruido(x, z, sem) {
  // ruido de valores, dos octavas, siempre igual (la niebla no cambia en cada visita)
  const h = (i, j) => { let n = (i * 374761393 + j * 668265263 + sem * 2147483647) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
  const v = (x, z) => { const i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j, sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
    return lerp(lerp(h(i, j), h(i + 1, j), sx), lerp(h(i, j + 1), h(i + 1, j + 1), sx), sz); };
  return v(x / 2.6, z / 2.6) * 0.65 + v(x / 1.1 + 7, z / 1.1 + 3) * 0.35;
}
/** las tres capas de niebla (de abajo arriba): altura sobre el mar, radio libre, borde, ruido y opacidad */
export const CAPAS_NIEBLA = [
  { dy: 0, r: 0.05, w: 0.9, k: 0.5, op: 1 },
  { dy: 0.32, r: 0.55, w: 1.7, k: 0.9, op: 0.72 },
  { dy: 0.7, r: 1.3, w: 2.8, k: 1.1, op: 0.46 },
];
/** opacidad (0…1) de la capa i en (x, z): libre sobre la casa (y la terraza si conTerraza), espesa alrededor y,
    más lejos, se deshace: la sección es oscura y la niebla clara es una isla de nubes con la casa dentro */
export const ISLA = { desde: 4.2, hasta: 10.5, k: 2.2 };
export function niebla(x, z, i, conTerraza, hs) {
  const C = CAPAS_NIEBLA[i];
  let d = distRect(x, z, hs.casa);
  if (conTerraza) d = Math.min(d, distRect(x, z, hs.terraza));
  const a = clamp((d - C.r) / C.w + (ruido(x, z, i + 1) - 0.5) * C.k, 0, 1);
  // el borde de la isla: se mide desde la casa, no desde la terraza (que no cambie al irse la terraza)
  const dc = distRect(x, z, hs.casa) + (ruido(x * 0.6 + 11, z * 0.6 - 5, i + 7) - 0.5) * ISLA.k + i * 0.5;
  const isla = 1 - suave(ISLA.desde, ISLA.hasta, dc);
  return C.op * (d > C.r + C.w * 3 ? 1 : a) * isla;
}

/* ---------- la cámara ---------- */
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cruz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
/** encuadre: la cámara mira al centro de la caja desde (elev, giro) y se aleja hasta que todo cabe con margen.
    giro 0 = desde el sur (el valle), mirando al norte; positivo = desde el este. */
export function encuadre(B, elev, giro, fov, aspecto, margen = 0.88) {
  const c = [(B.x0 + B.x1) / 2, (B.y0 + B.y1) / 2, (B.z0 + B.z1) / 2];
  const atras = [Math.cos(elev) * Math.sin(giro), Math.sin(elev), Math.cos(elev) * Math.cos(giro)];
  const frente = atras.map(v => -v);
  const derecha = unit(cruz(frente, [0, 1, 0])), arriba = cruz(derecha, frente);
  const tv = Math.tan(fov * Math.PI / 360) * margen, th = tv * aspecto;
  let dist = 0;
  for (const x of [B.x0, B.x1]) for (const y of [B.y0, B.y1]) for (const z of [B.z0, B.z1]) {
    const rel = sub([x, y, z], c), f = dot(rel, frente);
    dist = Math.max(dist, Math.abs(dot(rel, derecha)) / th - f, Math.abs(dot(rel, arriba)) / tv - f);
  }
  return { pos: c.map((v, i) => v + atras[i] * dist), mira: c, dist };
}

/** la estancia que hay en (x, z) de esa planta (o null) */
export function estanciaEn(D, planta, x, z) {
  const e = D.estancias.find(s => s.planta === planta && [s.rect, ...(s.rects || [])].some(r => x >= r[0] - 0.06 && x <= r[2] + 0.06 && z >= r[1] - 0.06 && z <= r[3] + 0.06));
  return e ? e.id : null;
}
