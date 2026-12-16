/* ------------------------------------------------------------------
   Casa Nayala · portada A · «Asómate»
   Portada del boceto ref/bocetos/js/a.js, llevada a módulo.
   1) La pared y la ventana, en vector y en coordenadas de pantalla, con las
      proporciones de su ventana real (foto 03): jambas de yeso con su sombra,
      marco oscuro con sus bisagras, las dos hojas de madera abiertas hacia
      dentro, el alféizar de mármol con su canto y la luz que entra.
   2) Detrás, la foto 08 (la misma vista desde fuera) en una «lámina» con las
      proporciones de la foto: foto, nombre y otra vez la foto recortada a la
      tierra (clip-path en CSS), así «NAYALA» queda detrás de los montes.
   3) Al bajar, la ventana crece hasta salirse, el texto se va con la pared
      (pintado en ella: ya no queda pared vacía en el móvil) y el nombre sube
      por detrás de los montes.
   Gesto (§5 bis): arrastrar de lado sobre la ventana cierra las hojas; al
   soltar vuelven a abrirse con su inercia. touch-action: pan-y.
   Exporta montar(seccion) → desmontar(). Con movimiento reducido: el valle
   con el nombre ya arriba y el texto sobre un velo (CSS).
   ------------------------------------------------------------------ */
import { vista, quieto, suave, lineal, mezcla, progreso, recursos } from './portada-comun.js';

// altura del horizonte de la foto 08 (3000x2250) cada 25 px: copia de data/horizonte-08.json (sale de ref/bocetos/scripts)
const HORIZONTE = [324,327,333,350,367,373,390,397,407,418,425,442,456,461,479,497,507,526,540,553,564,578,587,592,612,618,640,648,655,677,695,698,718,730,742,752,766,785,794,812,826,841,853,864,881,897,894,894,894,902,912,917,922,926,926,926,934,936,937,938,944,936,940,944,950,950,928,934,920,912,906];
function horizonte(h, x) {
  const i = Math.max(0, Math.min(h.length - 1.001, x / 25)), i0 = Math.floor(i), f = i - i0;
  return h[i0] * (1 - f) + h[i0 + 1] * f;
}

// punto de la foto que se ve en el centro del hueco al empezar: el valle en V con el tejado y su remate
const FOCO = { x: 1440, y: 1240 };
const S0 = 1.3;              // la foto empieza un 30 % más cerca: al salir por la ventana se aleja
const ABRE = 100 * Math.PI / 180;   // ángulo de las hojas abiertas (contra la pared, hacia dentro)

export function montar(seccion) {
  const r = recursos('a');
  const raiz = seccion.querySelector('.portada-a');
  const html = document.documentElement;
  if (!raiz) return () => r.liberar();
  const escena = raiz.querySelector('.pa-escena');
  const lamina = raiz.querySelector('.pa-lamina');
  const ventana = raiz.querySelector('.pa-ventana');
  const nombre = raiz.querySelector('.pa-nombre text');
  const grupo = raiz.querySelector('.pa-grupo');
  const texto = raiz.querySelector('.pa-texto');
  const pie = raiz.querySelector('.pa-pie');
  const velo = raiz.querySelector('.pa-velo');
  const H = HORIZONTE;

  let L = null, ultimo = -1, abre = 1, velAbre = 0, arrastre = null, intro = 0;
  const pideMov = quieto() ? () => {} : r.bucle(escena, pinta);

  function medir() {
    const W = vista.ancho, Hh = vista.alto, apaisado = W / Hh > 1.05;
    const sc = Math.max(W / 3000, Hh / 2250);
    let hw, hh, cx, cy;
    if (apaisado) {
      hh = Math.min(Hh * 0.7, (W * 0.5) / 0.92); hw = hh * 0.92;
      cx = Math.min(W * 0.66, W - hw / 2 - W * 0.07); cy = Hh * 0.54;
    } else {
      const m = Math.max(18, W * 0.05);
      const hh0 = Hh * (Hh < 740 ? 0.4 : 0.5);
      hw = Math.min(W - 2 * m, hh0 / 1.1); hh = Math.min(hh0, hw * 1.18);
      cx = W / 2; cy = 74 + hh / 2;
    }
    L = { W, H: Hh, sc, hw, hh, cx, cy, apaisado };
    // la lámina (la foto a pantalla completa, como object-fit: cover) y dónde cae el FOCO en pantalla
    L.lx = (W - 3000 * sc) / 2; L.ly = (Hh - 2250 * sc) / 2;
    L.bx = W / 2 + (FOCO.x - 1500) * sc; L.by = Hh / 2 + (FOCO.y - 1125) * sc;
    L.kMax = Math.max(W / hw, Hh / hh) * 2.2;
    const izq = parseFloat(getComputedStyle(texto).left) || 24;
    if (apaisado) html.style.setProperty('--pa-ancho-texto', Math.max(260, cx - hw / 2 - hw * 0.16 - izq - 28) + 'px');
    else html.style.removeProperty('--pa-ancho-texto');
    html.style.setProperty('--pa-texto-arriba', (cy + hh / 2 + hw * 0.075 * 0.9 + hw * 0.05 + 18) + 'px');
    dibujaVentana();
    colocaNombre();
    // el punto del texto pegado a la pared que más cerca queda de la ventana (para llevarlo con ella)
    texto.style.transform = '';
    const t = texto.getBoundingClientRect();
    L.ax = apaisado ? t.right : cx; L.ay = apaisado ? t.top + t.height / 2 : t.top;
    ultimo = -1; pinta();
  }

  /* ---------- la ventana ---------- */
  const f = n => n.toFixed(1);
  function dibujaVentana() {
    const { W, H: Hh, hw, hh, cx, cy } = L;
    const x0 = cx - hw / 2, x1 = cx + hw / 2, y0 = cy - hh / 2, y1 = cy + hh / 2;
    const r = hw * 0.075;            // fondo de la jamba de yeso
    const ix0 = x0 + r, ix1 = x1 - r, iy0 = y0 + r, iy1 = y1 - r * 0.55;
    const mb = r * 0.34, mi = r * 0.3; // marco oscuro arriba y abajo
    const sx0 = x0 - r * 0.5, sx1 = x1 + r * 0.5, sy = y1 + r * 0.9, canto = Math.max(3, r * 0.2);
    const bis = (x, y, w, h) => `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="${f(h * 0.18)}" fill="url(#pa-metal)" stroke="#5E5A57" stroke-width=".8"/>`;
    const bw = hw * 0.07, bh = mb * 0.62;
    ventana.setAttribute('viewBox', `0 0 ${W} ${Hh}`);
    ventana.style.transformOrigin = `${cx}px ${cy}px`;
    ventana.innerHTML = `
      <defs>
        <radialGradient id="pa-luz" cx="${f(cx)}" cy="${f(cy + hh * 0.1)}" r="${f(Math.max(W, Hh) * 0.85)}" gradientUnits="userSpaceOnUse">
          <stop offset="0" stop-color="#F6F4F0"/><stop offset=".3" stop-color="#E7E4DF"/><stop offset="1" stop-color="#BDB9B3"/>
        </radialGradient>
        <linearGradient id="pa-charco" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stop-color="#FFFDF8" stop-opacity=".55"/><stop offset="1" stop-color="#FFFDF8" stop-opacity="0"/>
        </linearGradient>
        <linearGradient id="pa-jamba-s" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stop-color="#9C9892"/><stop offset="1" stop-color="#7E7A75"/>
        </linearGradient>
        <linearGradient id="pa-jamba-i" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stop-color="#CBC7C1"/><stop offset="1" stop-color="#B3AFA9"/>
        </linearGradient>
        <linearGradient id="pa-jamba-d" x1="1" x2="0" y1="0" y2="0">
          <stop offset="0" stop-color="#D9D5CF"/><stop offset="1" stop-color="#C2BEB8"/>
        </linearGradient>
        <linearGradient id="pa-sombra" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stop-color="#1E1C22" stop-opacity=".32"/><stop offset="1" stop-color="#1E1C22" stop-opacity="0"/>
        </linearGradient>
        <linearGradient id="pa-marmol" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stop-color="#D3C4BD"/><stop offset=".6" stop-color="#C2B1AA"/><stop offset="1" stop-color="#B4A39C"/>
        </linearGradient>
        <linearGradient id="pa-canto" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stop-color="#E6DAD4"/><stop offset=".25" stop-color="#A99891"/><stop offset="1" stop-color="#8C7C76"/>
        </linearGradient>
        <linearGradient id="pa-metal" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stop-color="#F2F1EE"/><stop offset=".5" stop-color="#BDBAB5"/><stop offset="1" stop-color="#8F8B86"/>
        </linearGradient>
        <linearGradient id="pa-madera" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stop-color="#6E3818"/><stop offset=".55" stop-color="#A65E2D"/><stop offset="1" stop-color="#83461F"/>
        </linearGradient>
        <linearGradient id="pa-vidrio" x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stop-color="#FFFFFF" stop-opacity=".34"/><stop offset=".45" stop-color="#FFFFFF" stop-opacity=".06"/><stop offset="1" stop-color="#DDE8F5" stop-opacity=".22"/>
        </linearGradient>
        <clipPath id="pa-repisa"><polygon points="${f(sx0)},${f(sy)} ${f(sx1)},${f(sy)} ${f(ix1)},${f(iy1)} ${f(ix0)},${f(iy1)}"/></clipPath>
      </defs>
      <path fill="url(#pa-luz)" fill-rule="evenodd" d="M-2 -2H${W + 2}V${Hh + 2}H-2Z M${f(x0)} ${f(y0)}V${f(y1)}H${f(x1)}V${f(y0)}Z"/>
      <polygon fill="url(#pa-charco)" points="${f(sx0 + r)},${f(sy + canto)} ${f(sx1 - r)},${f(sy + canto)} ${f(sx1 + hw * 0.35)},${f(Math.min(Hh + 2, sy + canto + hh * 0.9))} ${f(sx0 - hw * 0.35)},${f(Math.min(Hh + 2, sy + canto + hh * 0.9))}"/>
      <polygon fill="url(#pa-jamba-s)" points="${f(x0)},${f(y0)} ${f(x1)},${f(y0)} ${f(ix1)},${f(iy0)} ${f(ix0)},${f(iy0)}"/>
      <polygon fill="url(#pa-jamba-i)" points="${f(x0)},${f(y0)} ${f(ix0)},${f(iy0)} ${f(ix0)},${f(iy1)} ${f(x0)},${f(y1)}"/>
      <polygon fill="url(#pa-jamba-d)" points="${f(x1)},${f(y0)} ${f(ix1)},${f(iy0)} ${f(ix1)},${f(iy1)} ${f(x1)},${f(y1)}"/>
      <polygon fill="#1E1C22" fill-opacity=".14" points="${f(x0)},${f(y0)} ${f(x0 + r * 0.55)},${f(y0)} ${f(ix0)},${f(iy0 + r * 0.9)} ${f(ix0)},${f(iy0)}"/>
      <rect x="${f(ix0)}" y="${f(iy0 + mb)}" width="${f(ix1 - ix0)}" height="${f(r * 1.1)}" fill="url(#pa-sombra)"/>
      <rect x="${f(ix0)}" y="${f(iy0)}" width="${f(ix1 - ix0)}" height="${f(mb)}" fill="#25201D"/>
      <rect x="${f(ix0)}" y="${f(iy1 - mi)}" width="${f(ix1 - ix0)}" height="${f(mi)}" fill="#25201D"/>
      <rect x="${f(ix0)}" y="${f(iy0)}" width="${f(ix1 - ix0)}" height="${f(iy1 - iy0)}" fill="none" stroke="#25201D" stroke-width="${f(Math.max(2, hw * 0.012))}"/>
      ${bis(cx - hw * 0.07 - bw / 2, iy0 + (mb - bh) / 2, bw, bh)}${bis(cx + hw * 0.1 - bw / 2, iy0 + (mb - bh) / 2, bw, bh)}
      ${bis(cx - hw * 0.07 - bw / 2, iy1 - mi + (mi - bh * 0.9) / 2, bw, bh * 0.9)}${bis(cx + hw * 0.1 - bw / 2, iy1 - mi + (mi - bh * 0.9) / 2, bw, bh * 0.9)}
      <polygon fill="url(#pa-marmol)" points="${f(sx0)},${f(sy)} ${f(sx1)},${f(sy)} ${f(ix1)},${f(iy1)} ${f(ix0)},${f(iy1)}"/>
      <g clip-path="url(#pa-repisa)" fill="none" stroke="#7E6A64" stroke-opacity=".28" stroke-width="${f(Math.max(0.8, hw * 0.0025))}">
        <path d="M${f(sx0 + hw * 0.12)} ${f(sy)} C${f(cx - hw * 0.2)} ${f(iy1 + r * 0.5)} ${f(cx - hw * 0.05)} ${f(sy - r * 0.2)} ${f(cx + hw * 0.08)} ${f(iy1)}"/>
        <path d="M${f(cx + hw * 0.18)} ${f(sy)} C${f(cx + hw * 0.24)} ${f(iy1 + r * 0.6)} ${f(cx + hw * 0.36)} ${f(iy1 + r * 0.4)} ${f(x1)} ${f(iy1 + r * 0.2)}"/>
        <path d="M${f(x0 - r * 0.2)} ${f(iy1 + r * 0.7)} C${f(x0 + hw * 0.1)} ${f(sy - r * 0.1)} ${f(cx - hw * 0.25)} ${f(iy1 + r * 0.45)} ${f(cx - hw * 0.12)} ${f(sy)}"/>
      </g>
      <rect x="${f(sx0)}" y="${f(sy)}" width="${f(sx1 - sx0)}" height="${f(canto)}" fill="url(#pa-canto)"/>
      <rect x="${f(sx0)}" y="${f(sy + canto)}" width="${f(sx1 - sx0)}" height="${f(canto * 1.6)}" fill="url(#pa-sombra)"/>
      <g class="pa-hojas"></g>`;
    L.hojas = ventana.querySelector('.pa-hojas');
    Object.assign(L, { x0, x1, y0, y1, r });
    dibujaHojas();
  }

  // un punto de la hoja (u a lo ancho desde la bisagra, v a lo alto), proyectado: la hoja gira hacia dentro
  function dibujaHojas() {
    const { hw, cx, cy, x0, x1, y0, y1 } = L;
    const phi = ABRE * abre, D = hw * 4, ancho = hw / 2, alto = y1 - y0;
    const hoja = (lado) => {
      const bis = lado < 0 ? x0 : x1;
      const P = (u, v) => {
        const X = bis - lado * u * ancho * Math.cos(phi), Z = u * ancho * Math.sin(phi), Y = y0 + v * alto;
        const s = D / (D - Z);
        return [cx + (X - cx) * s, cy + (Y - cy) * s];
      };
      const q = (u0, v0, u1, v1) => [P(u0, v0), P(u1, v0), P(u1, v1), P(u0, v1)].map(p => p.map(f).join(',')).join(' ');
      const m = 0.14, mv = 0.08;
      const herr = [0.12, 0.84].map(v => `<polygon points="${q(0.005, v, 0.06, v + 0.05)}" fill="url(#pa-metal)" stroke="#5E5A57" stroke-width=".6"/>`).join('');
      return `<path fill="url(#pa-madera)" fill-rule="evenodd" d="M${q(0, 0, 1, 1).replace(/ /g, ' L')}Z M${q(m, mv, 1 - m * 0.7, 1 - mv).replace(/ /g, ' L')}Z"/>
        <polygon fill="url(#pa-vidrio)" points="${q(m, mv, 1 - m * 0.7, 1 - mv)}"/>
        <polygon fill="none" stroke="#C47A44" stroke-opacity=".5" stroke-width="1" points="${q(0.03, 0.02, 0.97, 0.98)}"/>${herr}`;
    };
    // la que se dibuja después tapa: con las hojas casi cerradas, la derecha queda delante
    L.hojas.innerHTML = hoja(-1) + hoja(1);
  }

  /* ---------- el nombre: tan ancho como cabe, con los pies de las letras de los extremos detrás de los montes ---------- */
  let capRel = 0.72;
  function colocaNombre() {
    const { W, H: Hh, sc, apaisado } = L;
    const visW = W / sc, visH = Hh / sc, vy0 = 1125 - visH / 2;
    nombre.setAttribute('font-size', 1000);
    const a1000 = nombre.getComputedTextLength() || 2300;
    const OC = apaisado ? 0.38 : 0.26;
    let ancho = Math.min(2900, visW * (apaisado ? 0.56 : 0.9));
    let F = (1000 * ancho) / a1000, cap = capRel * F;
    const borde = () => Math.min(horizonte(H, 1500 - ancho / 2 + ancho * 0.04), horizonte(H, 1500 + ancho / 2 - ancho * 0.04));
    const techo = vy0 + (apaisado ? 92 : 88) / sc;   // que no se meta debajo de la cabecera
    for (let i = 0; i < 8; i++) {
      const hb = borde();
      if (hb - (1 - OC) * cap >= techo) break;
      cap = Math.max(60, (hb - techo) / (1 - OC)); F = cap / capRel; ancho = (a1000 * F) / 1000;
    }
    const base = borde() + OC * cap;
    nombre.setAttribute('font-size', F.toFixed(1));
    nombre.setAttribute('y', base.toFixed(1));
    let hmax = 0;
    for (let x = 1500 - ancho / 2; x <= 1500 + ancho / 2; x += 20) hmax = Math.max(hmax, horizonte(H, x));
    L.bajada = hmax + 40 - (base - cap);  // con esto bajado, todo el nombre queda detrás de la tierra
  }

  /* ---------- cada fotograma ---------- */
  function pinta() {
    if (!L) return;
    const p = quieto() ? 1 : progreso(seccion);
    const mueve = arrastre || Math.abs(velAbre) > 1e-4 || Math.abs(1 - abre) > 1e-4 || intro;
    if (mueve) pasoHojas();
    if (p === ultimo && !mueve) return;
    ultimo = p;
    const e = suave(0, 0.5, p);
    // la ventana crece (exponencial: se siente como acercarse a velocidad constante)
    const k = Math.pow(L.kMax, e);
    ventana.style.transform = `scale(${k.toFixed(4)})`;
    ventana.style.visibility = e > 0.995 ? 'hidden' : 'visible';
    // la foto pasa de estar cerca y centrada en el hueco a verse entera
    const s = mezcla(S0, 1, e);
    lamina.style.transformOrigin = `${(L.bx - L.lx).toFixed(1)}px ${(L.by - L.ly).toFixed(1)}px`;
    lamina.style.transform = `translate(${((L.cx - L.bx) * (1 - e)).toFixed(1)}px, ${((L.cy - L.by) * (1 - e)).toFixed(1)}px) scale(${s.toFixed(4)})`;
    // el texto está pintado en la pared: se va con ella (sin dejar un tramo de pared vacía en el móvil)
    const dx = (k - 1) * (L.ax - L.cx), dy = (k - 1) * (L.ay - L.cy);
    texto.style.transform = L.apaisado ? `translate(${dx.toFixed(1)}px, calc(-46% + ${dy.toFixed(1)}px))` : `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
    const fuera = lineal(0.06, 0.2, e);
    texto.style.opacity = (1 - fuera).toFixed(3);
    texto.style.visibility = fuera >= 1 ? 'hidden' : 'visible';
    // el nombre sube desde detrás de los montes
    const sub = suave(0.4, 0.82, p);
    grupo.setAttribute('transform', `translate(0 ${(L.bajada * (1 - sub)).toFixed(1)})`);
    // pie con la llamada
    const v = lineal(0.76, 0.94, p);
    velo.style.opacity = v.toFixed(3);
    pie.style.opacity = v.toFixed(3);
    pie.style.visibility = v > 0 ? 'visible' : 'hidden';
    pie.style.transform = `translateY(${(24 * (1 - v)).toFixed(1)}px)`;
    pie.querySelector('a')?.setAttribute('tabindex', v > 0.5 ? '0' : '-1');
  }

  /* ---------- las hojas: muelle hacia abiertas; el dedo las cierra ---------- */
  let tAnt = 0;
  function pasoHojas() {
    const ahora = performance.now(), dt = Math.min(0.05, (ahora - (tAnt || ahora)) / 1000) || 1 / 60; tAnt = ahora;
    if (intro) {   // al llegar: las hojas se acaban de abrir (enseña que se mueven)
      const t = Math.min(1, (ahora - intro) / 1500);
      abre = 0.42 + 0.58 * (1 - Math.pow(1 - t, 3));
      if (t >= 1) { intro = 0; abre = 1; }
    } else if (arrastre) {
      const objetivo = Math.max(0, Math.min(1, 1 - arrastre.cierra / (L.hw * 0.45)));
      velAbre = (objetivo - abre) / dt * 0.5; abre = objetivo;
    } else {
      // muelle amortiguado hacia 1 (abiertas), con la inercia que traía el dedo
      const a = 90 * (1 - abre) - 13 * velAbre;
      velAbre += a * dt; abre += velAbre * dt;
      if (abre > 1.06) { abre = 1.06; velAbre = -Math.abs(velAbre) * 0.3; }
      if (Math.abs(1 - abre) < 1e-3 && Math.abs(velAbre) < 1e-2) { abre = 1; velAbre = 0; }
    }
    dibujaHojas();
    if (intro || arrastre || abre !== 1 || velAbre) pideMov();
    else tAnt = 0;
  }
  function gestos() {
    r.on(escena, 'pointerdown', e => {
      if (!L || progreso(seccion) > 0.12 || e.button > 0) return;
      const { x0, x1, y0, y1 } = L;
      if (e.clientY < y0 - 20 || e.clientY > y1 + 40 || e.clientX < x0 - L.hw * 0.3 || e.clientX > x1 + L.hw * 0.3) return;
      if (e.target.closest('a, button')) return;
      intro = 0;
      arrastre = { id: e.pointerId, x: e.clientX, lado: e.clientX < L.cx ? 1 : -1, cierra: (1 - abre) * L.hw * 0.45 };
      arrastre.base = arrastre.cierra;
    });
    r.on(window, 'pointermove', e => {
      if (!arrastre || e.pointerId !== arrastre.id) return;
      arrastre.cierra = Math.max(0, arrastre.base + (e.clientX - arrastre.x) * arrastre.lado);
      pideMov();
    });
    const suelta = e => { if (arrastre && e.pointerId === arrastre.id) { arrastre = null; pideMov(); } };
    r.on(window, 'pointerup', suelta); r.on(window, 'pointercancel', suelta);
  }

  function arranca() {
    if (!r.vivo) return;
    const c = document.createElement('canvas').getContext('2d');
    c.font = '900 100px "Smooch Sans"';
    const m = c.measureText('NAYALA');
    if (m.actualBoundingBoxAscent) capRel = m.actualBoundingBoxAscent / 100;
    medir();
    r.alCambiar(medir);
    if (!quieto()) {
      gestos();
      intro = performance.now(); pideMov();
    }
    raiz.classList.add('lista');
  }
  const carga = document.fonts ? document.fonts.load('900 100px "Smooch Sans"') : Promise.resolve();
  Promise.race([carga, new Promise(ok => setTimeout(ok, 1500))]).then(arranca, arranca);

  return function desmontar() {
    r.liberar();
    raiz.classList.remove('lista');
    [ventana, lamina, texto, pie, velo].forEach(el => el.removeAttribute('style'));
    grupo.removeAttribute('transform');
    ventana.innerHTML = '';
    html.style.removeProperty('--pa-ancho-texto'); html.style.removeProperty('--pa-texto-arriba');
  };
}
