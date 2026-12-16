/* ------------------------------------------------------------------
   «Lo que ve la ventana» · plan B 2D (agente Valle). Sin WebGL, con
   ahorro de datos o con ?sin-3d; y de póster mientras llega el 3D.

   Es el horizonte REAL desde la ventana (data/valle-horizonte.json, del
   MDT05 y el MDT25 con la curvatura), en tres capas de distancia (la
   ladera de enfrente, el valle y las cumbres), con el cielo, el sol y la
   luna de la misma hora y los mismos colores que el 3D (luz.js), y los
   picos con nombre que se ven desde la casa. Empieza con el encuadre de
   la foto 08 y se arrastra a los lados para dar la vuelta entera.
   ------------------------------------------------------------------ */
import { luz } from './luz.js';
import { sol, luna, instante } from './sol.js';
import { RAD, fmtCota } from './datos.js';

const mezcla = (a, b, f) => a.map((v, i) => v + (b[i] - v) * f);
const rgb = (c, a = 1) => `rgba(${c.map(v => Math.round(Math.min(1, Math.max(0, v)) * 255)).join(',')},${a})`;
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
// el color de cada capa a pleno día (la cercana, verde oscuro de bosque; las lejanas, azuladas por la distancia)
const CAPAS = [hex('#2C3A2B'), hex('#4A5B55'), hex('#7A8794')];

export function crearPlanB({ lienzo, horizonte: Hz, dia, minuto, sobria, on = {} }) {
  const c = document.createElement('canvas');
  c.className = 'vv-planb';
  c.setAttribute('role', 'img');
  c.tabIndex = 0;
  lienzo.prepend(c);
  const x = c.getContext('2d');
  const N = Hz.capas[0].length, paso = Hz.paso;
  const cam = Hz.camara;
  let rumbo = cam.rumbo, horaMin = minuto, sobriaOn = !!sobria, raf = 0, W = 0, H = 0, dpr = 1, vivo = true;
  // estrellas fijas (semilla), en acimut y altura
  const est = []; let sem = 7;
  const r = () => (sem = (sem * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 260; i++) est.push([r() * 360, 4 + Math.pow(r(), .7) * 70, .6 + r() * 1.2, r()]);

  const capa = (k, az) => {
    const f = (((az % 360) + 360) % 360) / paso, i = Math.floor(f) % N, j = (i + 1) % N, t = f - Math.floor(f);
    return Hz.capas[k][i] * (1 - t) + Hz.capas[k][j] * t;
  };
  const horizonteEn = az => Math.max(capa(0, az), capa(1, az), capa(2, az));

  function medir() {
    const w = lienzo.clientWidth, h = lienzo.clientHeight;
    if (!w || !h) return;
    dpr = Math.min(2, devicePixelRatio || 1);
    W = w; H = h; c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
    pintar();
  }

  function pintar() {
    raf = 0;
    if (!W || !vivo) return;
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    // escala: el campo de la foto a lo ancho (69°), sin pasar de ~52° a lo alto
    const K = Math.max(W / cam.hfov, H / 52);
    const xAz = az => W / 2 + ((((az - rumbo) % 360) + 540) % 360 - 180) * K;
    const yEl = el => H / 2 - (el - cam.cabeceo) * K;
    const t = instante(dia, horaMin), so = sol(t), lu = luna(t), L = luz(so.alt);
    const exp = L.exp / .8;
    // cielo
    const g = x.createLinearGradient(0, yEl(60), 0, yEl(0));
    g.addColorStop(0, rgb(L.cen)); g.addColorStop(1, rgb(L.hor));
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    // estrellas (no en la versión sobria)
    if (L.noche > .05 && !sobriaOn) {
      x.fillStyle = '#e8eeff';
      for (const [az, el, rr, b] of est) {
        const px = xAz(az), py = yEl(el);
        if (px < -4 || px > W + 4 || py < -4 || py > H) continue;
        x.globalAlpha = L.noche * (.35 + .65 * b); x.beginPath(); x.arc(px, py, rr, 0, 7); x.fill();
      }
      x.globalAlpha = 1;
    }
    // el sol (con su halo) y la luna, si están por encima del monte
    const disco = (az, alt) => [xAz(az), yEl(alt)];
    if (so.alt > -6) {
      const [sx, sy] = disco(so.az, so.alt);
      const hb = x.createRadialGradient(sx, sy, 0, sx, sy, K * 22);
      hb.addColorStop(0, rgb(L.brillo, .55)); hb.addColorStop(1, rgb(L.brillo, 0));
      x.fillStyle = hb; x.fillRect(0, 0, W, H);
      if (so.alt > horizonteEn(so.az) - .3) { x.fillStyle = '#FFF4DC'; x.beginPath(); x.arc(sx, sy, Math.max(5, K * .55), 0, 7); x.fill(); }
    }
    if (lu.alt > -1 && L.noche > .05 && lu.alt > horizonteEn(lu.az) - .3) {
      const [mx, my] = disco(lu.az, lu.alt), rr = Math.max(6, K * .6);
      x.fillStyle = 'rgba(70,78,98,.6)'; x.beginPath(); x.arc(mx, my, rr, 0, 7); x.fill();
      const creciente = lu.fase < .5, k = Math.cos(lu.fase * 2 * Math.PI);
      x.fillStyle = '#EEF0EA'; x.beginPath();
      x.arc(mx, my, rr, -Math.PI / 2, Math.PI / 2, !creciente);
      x.ellipse(mx, my, Math.abs(k) * rr, rr, 0, Math.PI / 2, -Math.PI / 2, (k > 0) === creciente);
      x.fill();
    }
    // las tres capas, de la lejana a la cercana: neblina del cielo de esa hora encima del color de pleno día
    const niebla = L.hor, luzT = Math.min(1, .25 + .75 * Math.max(0, (so.alt + 4) / 20)) * exp;
    for (let k = 2; k >= 0; k--) {
      const base = CAPAS[k].map(v => v * luzT), col = mezcla(base, niebla, [.5, .28, .08][k] * (1 - .6 * L.noche));
      x.fillStyle = rgb(col);
      x.beginPath(); x.moveTo(-2, H + 2);
      const az0 = rumbo - (W / 2) / K - 1, az1 = rumbo + (W / 2) / K + 1;
      for (let az = az0; az <= az1; az += Math.max(paso, .6 / K * 2)) x.lineTo(xAz(az), yEl(capa(k, az)));
      x.lineTo(W + 2, H + 2); x.closePath(); x.fill();
    }
    // los picos con nombre que se ven: un trazo y el nombre (en la versión sobria, sin la cota)
    const usados = [];
    x.font = '600 13px Gantari, system-ui, sans-serif'; x.textAlign = 'center';
    for (const p of Hz.picos) {
      if (!p.desdeVentana) continue;
      const px = xAz(p.rumbo), py = yEl(p.elev);
      if (px < 20 || px > W - 20 || py < 30) continue;
      const txt = p.nombre, sub = !sobriaOn && p.ele ? fmtCota(p.ele) : '';
      const w = Math.max(x.measureText(txt).width, sub ? x.measureText(sub).width : 0) + 16, h = sub ? 36 : 22;
      const y0 = py - 18 - h;
      // la caja no se sale por los lados ni se mete bajo el marco de la ventana (~2,4vw + la hoja); el trazo sigue en el pico
      const m = Math.min(46, Math.max(20, W * .032)) + 4;
      const cx = Math.min(Math.max(px, m + w / 2), W - m - w / 2);
      if (usados.some(u => cx - w / 2 < u[2] && cx + w / 2 > u[0] && y0 < u[3] && y0 + h > u[1])) continue;
      usados.push([cx - w / 2, y0, cx + w / 2, y0 + h]);
      x.strokeStyle = 'rgba(236,237,234,.8)'; x.lineWidth = 1; x.beginPath(); x.moveTo(px, py - 3); x.lineTo(px, y0 + h); x.stroke();
      x.fillStyle = 'rgba(38,35,42,.82)'; x.beginPath(); x.roundRect(cx - w / 2, y0, w, h, 4); x.fill();
      x.fillStyle = '#ECEDEA'; x.fillText(txt, cx, y0 + 15);
      if (sub) { x.fillStyle = '#C9C6CD'; x.font = '400 12px Gantari, system-ui, sans-serif'; x.fillText(sub, cx, y0 + 30); x.font = '600 13px Gantari, system-ui, sans-serif'; }
    }
    on.cambio && on.cambio({ rumbo });
  }
  const pedir1 = () => { if (!raf && vivo) raf = requestAnimationFrame(pintar); };

  // arrastrar a los lados (touch-action: pan-y en el CSS)
  let arr = false, px0 = 0, id = null;
  c.addEventListener('pointerdown', e => { if (e.button !== 0) return; arr = true; id = e.pointerId; px0 = e.clientX; c.setPointerCapture(id); });
  c.addEventListener('pointermove', e => {
    if (!arr || e.pointerId !== id) return;
    const K = Math.max(W / cam.hfov, H / 52);
    rumbo = (rumbo - (e.clientX - px0) / K + 360) % 360; px0 = e.clientX;
    on.gesto && on.gesto(); pedir1();
  });
  const soltar = () => { arr = false; };
  c.addEventListener('pointerup', soltar); c.addEventListener('pointercancel', soltar); c.addEventListener('lostpointercapture', soltar);
  c.addEventListener('keydown', e => {
    const k = { ArrowLeft: -6, ArrowRight: 6 }[e.key];
    if (k == null) return;
    e.preventDefault(); rumbo = (rumbo + k + 360) % 360; on.gesto && on.gesto(); pedir1();
  });
  const ro = new ResizeObserver(medir); ro.observe(lienzo);
  medir();

  return {
    canvas: c,
    hora(m) { horaMin = m; pedir1(); },
    densidad(d) { sobriaOn = d === 'sobria'; pedir1(); },
    volverAlEncuadre() { rumbo = cam.rumbo; pedir1(); },
    horizonteEn,
    desmontar() { vivo = false; cancelAnimationFrame(raf); ro.disconnect(); c.remove(); },
  };
}
