/* ------------------------------------------------------------------
   Casa Nayala · portada B · «Al final de las Foces»
   Portada del boceto ref/bocetos/js/b.js, llevada a módulo.
   Cada 40 m del PR-AS 31, de La Paraya a Ruayer, un corte del relieve real
   (MDT05 del IGN) perpendicular al camino (±1,5 km): data/foces.json, de
   ref/bocetos/scripts/foces.py. Se proyectan en perspectiva como si el
   camino fuera recto («desenrollado») con la cámara a 250 m, y la cámara
   avanza con el scroll. La línea fucsia es el camino; al final, la casa y
   queda la foto del valle (08).
   Gesto (§5 bis): arrastrar de lado mira a los lados de la garganta (gira
   la cámara); al soltar vuelve al frente con su inercia. touch-action: pan-y.
   Exporta HTML (su marcado) y montar(seccion) → desmontar().
   ------------------------------------------------------------------ */
import { vista, quieto, suave, lineal, mezcla, progreso, recursos } from './portada-comun.js';

/* El marcado de la portada B (lo pone montar; scripts/quitar-portada.mjs b lo copia a index.html). */
export const HTML = `<div class="portada-b">
  <div class="pb-escena">
    <img class="pb-fondo" src="img/valle-1920.webp" srcset="img/valle-800.webp 800w, img/valle-1280.webp 1280w, img/valle-1920.webp 1920w, img/valle-2400.webp 2400w" sizes="(max-aspect-ratio: 4/3) 152vh, 114vw" width="3000" height="2250" alt="El valle desde la casa: el tejado de pizarra de la casina de delante, con su remate de piedra, prados, bosque y montes bajo el cielo azul" fetchpriority="high">
    <canvas class="pb-foces" aria-hidden="true"></canvas>
    <p class="pb-pin" aria-hidden="true">Casa Nayala</p>
    <div class="pb-velo" aria-hidden="true"></div>
    <div class="pb-texto">
      <p class="pb-antetitulo">PR-AS 31, Foces de Ruayer</p>
      <h1>Casa Nayala</h1>
      <p class="pb-entrada">El camino sube por las foces del Aller. Al salir, en Ruayer, a 840 metros, está la casa.</p>
      <div class="botones">
        <a class="boton" href="#reservar">Ver fechas</a>
        <a class="boton linea" href="#casa">La casa</a>
      </div>
    </div>
    <p class="pb-contador" aria-hidden="true"><b class="pb-km">km 0,0</b> de 3,1 km por las Foces de Ruayer <span class="pb-alt">654 m de altitud</span></p>
    <div class="pb-llegada" aria-hidden="true">
      <p>Aquí acaban las Foces <span>Casa de piedra entera en Ruayer: tres dormitorios, chimenea y un balcón sobre el valle.</span></p>
      <a class="boton" href="#reservar" tabindex="-1">Ver fechas</a>
    </div>
  </div>
</div>`;

const VISTA = 1500;      // metros que se ven por delante
const ALTURA = 250;      // la cámara vuela a 250 m sobre el camino: paredes abajo, valle arriba
const GIRO = 28 * Math.PI / 180;   // lo más que se mira a un lado con el dedo
const cerca = [0x1A, 0x18, 0x1F], lejos = [0x5A, 0x56, 0x63];   // pizarra; lo lejano, algo más claro por la bruma
let datos = null;

export function montar(seccion) {
  const r = recursos('b');
  if (!seccion.querySelector('.portada-b')) seccion.innerHTML = HTML;
  const raiz = seccion.querySelector('.portada-b');
  if (quieto()) { raiz.classList.add('lista'); return () => { r.liberar(); raiz.classList.remove('lista'); }; }

  const escena = raiz.querySelector('.pb-escena');
  const lienzo = raiz.querySelector('.pb-foces');
  const ctx = lienzo.getContext('2d');
  const fondo = raiz.querySelector('.pb-fondo');
  const texto = raiz.querySelector('.pb-texto');
  const contador = raiz.querySelector('.pb-contador');
  const km = raiz.querySelector('.pb-km');
  const alt = raiz.querySelector('.pb-alt');
  const pin = raiz.querySelector('.pb-pin');
  const velo = raiz.querySelector('.pb-velo');
  const llegada = raiz.querySelector('.pb-llegada');
  const kmF = n => n.toLocaleString('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

  let W = 0, Hh = 0, dpr = 1, foco = 0, hy = 0, ultimo = -1, movil = false;
  let giro = 0, velGiro = 0, arrastre = null, tAnt = 0;
  const pide = r.bucle(escena, pinta);

  function zEn(C, t) {
    const i = Math.max(0, Math.min(C.length - 2, Math.floor(t / 40))), f = Math.min(1, Math.max(0, (t - C[i].t) / 40));
    return C[i].z + (C[i + 1].z - C[i].z) * f;
  }
  function medir() {
    W = vista.ancho; Hh = vista.alto; dpr = Math.min(devicePixelRatio || 1, 1.5);
    movil = W < 760;
    lienzo.width = Math.round(W * dpr); lienzo.height = Math.round(Hh * dpr);
    foco = Math.max(W, Hh) * 0.78; hy = Hh * (movil ? 0.42 : 0.5);
    ultimo = -1; pinta();
  }

  function pinta() {
    if (!datos) return;
    const p = progreso(seccion);
    const mueve = arrastre || Math.abs(giro) > 1e-4 || Math.abs(velGiro) > 1e-4;
    if (mueve) pasoGiro();
    if (p === ultimo && !mueve) return;
    ultimo = p;
    const { lat: LAT, cortes: C, largo: LARGO } = datos;
    // avance: arranca suave, va constante y frena al llegar
    const a = suave(0.0, 0.84, p);
    const cam = a * (LARGO - 10);
    const camZ = zEn(C, cam) + ALTURA;
    const cg = Math.cos(giro), sg = Math.sin(giro);
    // girar la cámara: un punto (lado, delante) se ve en x = foco · (lado·cos − d·sen) / (d·cos + lado·sen)
    const px = (l, d) => { const dd = d * cg + l * sg; return dd > 1 ? W / 2 + foco * (l * cg - d * sg) / dd : null; };
    const prof = (l, d) => d * cg + l * sg;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, Hh);
    const camino = [];
    for (let i = C.length - 1; i >= 0; i--) {
      const c = C[i], d = c.t - cam;
      if (d <= 22 || d > VISTA) continue;
      const lejania = d / VISTA;
      const op = lineal(22, 90, d) * (1 - lineal(0.86, 1, lejania));
      if (op <= 0) continue;
      const col = cerca.map((v, k) => Math.round(v + (lejos[k] - v) * Math.pow(lejania, 0.8)));
      ctx.beginPath();
      let primero = true, xI = 0, xF = 0;
      for (let j = 0; j < LAT.length; j++) {
        const x = px(LAT[j], d); if (x == null) continue;
        const y = hy - (foco * (c.z + c.p[j] - camZ)) / prof(LAT[j], d);
        if (primero) { ctx.moveTo(x, y); xI = x; primero = false; } else ctx.lineTo(x, y);
        xF = x;
      }
      if (primero) continue;
      ctx.lineTo(xF, Hh + 10);
      ctx.lineTo(xI, Hh + 10);
      ctx.closePath();
      ctx.globalAlpha = op;
      ctx.fillStyle = `rgb(${col[0]},${col[1]},${col[2]})`;
      ctx.fill();
      ctx.strokeStyle = `rgba(238,240,236,${(0.08 + 0.26 * (1 - lejania)).toFixed(3)})`;
      ctx.lineWidth = 1;
      ctx.stroke();
      const x0 = px(0, d);
      if (x0 != null) camino.push([x0, hy - (foco * (c.z - camZ)) / prof(0, d), d]);
    }
    // el camino, de lejos a cerca, en fucsia
    ctx.globalAlpha = 1;
    ctx.lineCap = 'round';
    const tope = movil ? Hh * 0.56 : Hh * 1.1;   // en el móvil el texto va abajo: la línea no lo cruza
    for (let i = 1; i < camino.length; i++) {
      const [x0, y0] = camino[i - 1], [x1, y1, d] = camino[i];
      if (y1 > tope) break;
      ctx.strokeStyle = '#E94E8A';
      ctx.lineWidth = 1 + 5 * (1 - d / VISTA);
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    }
    // la casa, al final del camino
    const dc = LARGO - cam, xc = px(0, dc);
    if (dc > 40 && dc < VISTA && xc != null) {
      const y = hy - (foco * (C[C.length - 1].z - camZ)) / prof(0, dc);
      pin.style.transform = `translate(${xc.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -140%)`;
      pin.style.opacity = (lineal(VISTA, VISTA * 0.7, dc) * lineal(40, 160, dc)).toFixed(3);
      ctx.fillStyle = '#C81D5A';
      ctx.beginPath(); ctx.arc(xc, y, 3 + 9 * (1 - dc / VISTA), 0, Math.PI * 2); ctx.fill();
    } else pin.style.opacity = '0';

    // al llegar, las paredes se van y queda la foto
    lienzo.style.opacity = (1 - lineal(0.8, 0.9, p)).toFixed(3);
    fondo.style.transform = `translateX(${(-giro * 60).toFixed(1)}px) scale(${mezcla(1.14, 1, suave(0.3, 0.92, p)).toFixed(4)})`;

    const t = lineal(0, 0.1, p);
    texto.style.opacity = (1 - t).toFixed(3);
    texto.style.visibility = t >= 1 ? 'hidden' : 'visible';
    texto.style.transform = `translateY(${(-50 * suave(0, 0.14, p)).toFixed(1)}px)`;
    contador.style.opacity = (lineal(0.1, 0.16, p) * (1 - lineal(0.64, 0.72, p))).toFixed(3);
    km.textContent = 'km ' + kmF(cam / 1000);
    alt.textContent = Math.round(zEn(C, cam)) + ' m de altitud';

    const v = lineal(0.86, 0.96, p);
    velo.style.opacity = v.toFixed(3);
    llegada.style.opacity = v.toFixed(3);
    llegada.style.visibility = v > 0 ? 'visible' : 'hidden';
    llegada.style.transform = `translateY(${(24 * (1 - v)).toFixed(1)}px)`;
    llegada.querySelector('a')?.setAttribute('tabindex', v > 0.5 ? '0' : '-1');
  }

  /* ---------- mirar a los lados: el dedo gira la cámara; al soltar, muelle al frente ---------- */
  function pasoGiro() {
    const ahora = performance.now(), dt = Math.min(0.05, (ahora - (tAnt || ahora)) / 1000) || 1 / 60; tAnt = ahora;
    if (arrastre) {
      const objetivo = Math.max(-GIRO, Math.min(GIRO, arrastre.g0 - (arrastre.dx / W) * 1.6));
      velGiro = (objetivo - giro) / dt * 0.5; giro = objetivo;
    } else {
      const a = -70 * giro - 12 * velGiro;
      velGiro += a * dt; giro += velGiro * dt;
      if (Math.abs(giro) < 2e-4 && Math.abs(velGiro) < 2e-3) { giro = 0; velGiro = 0; }
    }
    if (arrastre || giro || velGiro) pide(); else tAnt = 0;
  }
  r.on(escena, 'pointerdown', e => {
    if (e.button > 0 || e.target.closest('a, button') || progreso(seccion) > 0.82) return;
    arrastre = { id: e.pointerId, x: e.clientX, dx: 0, g0: giro };
  });
  r.on(window, 'pointermove', e => { if (arrastre && e.pointerId === arrastre.id) { arrastre.dx = e.clientX - arrastre.x; pide(); } });
  const suelta = e => { if (arrastre && e.pointerId === arrastre.id) { arrastre = null; pide(); } };
  r.on(window, 'pointerup', suelta); r.on(window, 'pointercancel', suelta);

  const listo = () => {
    if (!r.vivo || !datos) return;
    const total = raiz.querySelector('.pb-contador');
    total.childNodes[1].textContent = ` de ${kmF(datos.largo / 1000)} km por las Foces de Ruayer `;
    medir();
    r.alCambiar(medir);
    raiz.classList.add('lista');
  };
  if (datos) listo();
  else fetch('data/foces.json').then(x => { if (!x.ok) throw new Error('foces.json ' + x.status); return x.json(); })
    .then(j => { datos = j; listo(); })
    .catch(() => { if (r.vivo) raiz.classList.add('lista', 'pb-sin-datos'); });   // sin datos: queda la foto con el texto

  return function desmontar() {
    r.liberar();
    raiz.classList.remove('lista', 'pb-sin-datos');
    [lienzo, fondo, texto, contador, velo, llegada, pin].forEach(el => el.removeAttribute('style'));
  };
}

/* ---------- el pie (§5 bis): el mismo camino, entero y de lado, llegando a la casa ---------- */
export function pie(svg) {
  if (!svg || svg.dataset.listo) return;
  svg.dataset.listo = '1';
  const dibuja = d => {
    const C = d.cortes, L = d.largo, zs = C.map(c => c.z);
    const z0 = Math.min(...zs) - 40, z1 = Math.max(...zs) + 20;
    const X = t => (t / L) * 1000, Y = z => 300 - ((z - z0) / (z1 - z0)) * 280;
    const pts = C.map(c => `${X(c.t).toFixed(1)},${Y(c.z).toFixed(1)}`);
    const ult = C[C.length - 1];
    svg.innerHTML = `<path class="pp-area" d="M0,300 L${pts.join(' L')} L1000,${Y(ult.z).toFixed(1)} L1000,300Z"/>
      <path class="pp-linea" d="M${pts.join(' L')} L1000,${Y(ult.z).toFixed(1)}"/>
      <path class="pp-casa" d="M1000,${Y(ult.z).toFixed(1)} V${(Y(ult.z) - 60).toFixed(1)}"/>`;
  };
  if (datos) dibuja(datos);
  else fetch('data/foces.json').then(x => (x.ok ? x.json() : Promise.reject())).then(j => { datos = j; dibuja(j); }).catch(() => {});
}
