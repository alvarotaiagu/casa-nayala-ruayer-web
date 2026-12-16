/* ------------------------------------------------------------------
   «Lo que ve la ventana» · arranque (agente Valle). Lo único que carga la
   página de esta sección (<script type="module" src="js/valle/arranque.js">).

   Monta su DOM dentro de <figure id="valle3d" hidden> (lo pone Web) y,
   al acercarse la sección (900 px antes):
     1. pinta el plan B 2D (el horizonte real dibujado): es el póster;
     2. si se puede, importa Three.js y la escena, y la funde encima.
   Sin WebGL, con ahorro de datos o ?sin-3d (window.NAYALA.sin3d de
   main.js), se queda el plan B. Si el 3D falla, también.
   Escucha nayala:densidad: en «Sobria» quita estrellas, cotas y el marco
   de la ventana; nunca el contenido.
   ------------------------------------------------------------------ */
import { ahora, rotulo, hhmm, horasDe } from './sol.js';
import { rumboTexto } from './datos.js';

const VERSION = '1';
const fig = document.getElementById('valle3d');
const BASE = new URL('../../', import.meta.url).href;   // la raíz de la web, venga de donde venga
const N = (window.NAYALA = window.NAYALA || {});
const q = new URLSearchParams(location.search);
const reducido = matchMedia('(prefers-reduced-motion: reduce)').matches;
const movil = matchMedia('(pointer: coarse)').matches || innerWidth < 700;
const ligera = q.has('ligera');
const json = url => fetch(BASE + url + '?v=' + VERSION).then(r => { if (!r.ok) throw new Error(url + ' ' + r.status); return r.json(); });

function hayWebGL() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; }
}
function motivoSin3d() {
  if (N.sin3d || document.documentElement.classList.contains('sin-3d') || q.has('sin-3d')) return 'pedido';
  if (navigator.connection && navigator.connection.saveData) return 'ahorro-de-datos';
  if (!hayWebGL()) return 'sin-webgl';
  return null;
}
const densidad = () => (typeof N.densidad === 'function' ? N.densidad() : document.documentElement.classList.contains('sobria') ? 'sobria' : 'horizonte');

if (fig) montar();

function montar() {
  fig.classList.add('vv');
  fig.setAttribute('aria-labelledby', 'vv-desc');
  fig.innerHTML = `
    <div class="vv-lienzo">
      <img class="vv-foto" src="img/valle-1280.webp" srcset="img/valle-800.webp 800w, img/valle-1280.webp 1280w, img/valle-1920.webp 1920w" sizes="(min-width: 1440px) 1400px, 100vw" width="3000" height="2250" alt="" loading="lazy" decoding="async">
      <div class="vv-marco" aria-hidden="true"><i></i></div>
      <div class="vv-rotulos" aria-hidden="true"></div>
      <p class="vv-pista" aria-hidden="true">Arrastra a los lados para mirar alrededor</p>
    </div>
    <div class="vv-barra">
      <div class="vv-modos" role="group" aria-label="Punto de vista">
        <button type="button" data-modo="ventana" aria-pressed="true">Desde la ventana</button>
        <button type="button" data-modo="arriba" aria-pressed="false">Desde arriba</button>
      </div>
      <div class="vv-reloj">
        <label class="vv-hora"><span>Hora</span><input type="range" min="0" max="1430" step="10" value="720" aria-valuetext=""></label>
        <button type="button" class="vv-ahora" aria-pressed="true">Ahora</button>
      </div>
      <button type="button" class="vv-nieve" aria-pressed="false" hidden>Con nieve</button>
      <p class="vv-estado"><span class="vv-dia"></span> · <b class="vv-h"></b> · <span class="vv-cielo"></span></p>
    </div>
    <figcaption class="vv-pie">
      <span id="vv-desc" class="vv-desc"></span>
      <span class="vv-nota-nieve" hidden>Nieve simulada: así queda el valle un día de invierno, no es el tiempo de hoy.</span>
      <span class="vv-creditos">Relieve MDT05 y ortofoto PNOA © IGN (CC BY 4.0) · Picos © OpenStreetMap · PR-AS 31: GPX de Turismo Asturias</span>
    </figcaption>`;
  const $ = s => fig.querySelector(s);
  const foto = $('.vv-foto');
  // la foto 08 encima, con el mismo encuadre que la cámara (casada con su silueta): cuando el valle está listo, la foto
  // se funde y debajo queda el relieve real en el mismo sitio. Al primer gesto se va del todo.
  const fundirFoto = (espera = 700) => setTimeout(() => foto.classList.add('vv-fundida'), reducido ? 0 : espera);
  const lienzo = $('.vv-lienzo'), rotulosEl = $('.vv-rotulos'), pista = $('.vv-pista'), marco = $('.vv-marco');
  const rango = $('.vv-hora input'), bAhora = $('.vv-ahora'), bNieve = $('.vv-nieve'), notaNieve = $('.vv-nota-nieve');
  const modos = [...fig.querySelectorAll('[data-modo]')];
  const est = { dia: $('.vv-dia'), h: $('.vv-h'), cielo: $('.vv-cielo') };

  const A = ahora();
  let minuto = A.minuto, enVivo = !A.fijo, vista = null, planB = null, escena = null, gestoHecho = false;
  rango.value = String(Math.round(minuto / 10) * 10);

  // el horizonte real desde la casa (data/valle-horizonte.json): dice si el sol o la luna están tras el monte
  let hEn = null;
  const tapa = (az, alt) => (hEn ? alt < hEn(az) : false);
  function rotular() {
    const r = rotulo(A.dia, minuto, tapa);
    est.dia.textContent = r.dia; est.h.textContent = r.hora; est.cielo.textContent = r.cielo;
    rango.setAttribute('aria-valuetext', `${r.hora}, ${r.cielo}`);
  }
  function ponerHora(m, vivo) {
    minuto = m; enVivo = vivo;
    bAhora.setAttribute('aria-pressed', String(vivo));
    if (!vivo) rango.value = String(m);
    vista && vista.hora(m);
    rotular();
  }
  rango.addEventListener('input', () => ponerHora(+rango.value, false));
  bAhora.addEventListener('click', () => { const a = ahora(); rango.value = String(Math.round(a.minuto / 10) * 10); ponerHora(a.minuto, true); });
  // en vivo, el reloj avanza cada minuto (solo con la sección en pantalla: lo para el IntersectionObserver de abajo)
  let reloj = 0;
  const tic = () => { if (enVivo && !A.fijo) { const a = ahora(); ponerHora(a.minuto, true); rango.value = String(Math.round(a.minuto / 10) * 10); } };

  function gesto() {
    if (gestoHecho) return;
    gestoHecho = true; pista.classList.add('vv-fuera'); marco.classList.add('vv-fuera'); foto.classList.add('vv-fundida');
  }
  modos.forEach(b => b.addEventListener('click', () => {
    const m = b.dataset.modo;
    modos.forEach(o => o.setAttribute('aria-pressed', String(o === b)));
    if (m === 'ventana') { vista && vista.volverAlEncuadre(); marco.classList.remove('vv-fuera'); gestoHecho = false; }
    else { escena && escena.modo('arriba'); gesto(); }
    fig.dataset.modo = m;
  }));
  let nieve = false;
  bNieve.addEventListener('click', () => {
    nieve = !nieve; bNieve.setAttribute('aria-pressed', String(nieve)); notaNieve.hidden = !nieve;
    escena && escena.nieve(nieve);
  });
  addEventListener('nayala:densidad', e => {
    const d = e.detail && e.detail.densidad;
    fig.classList.toggle('vv-sobria', d === 'sobria');
    vista && vista.densidad(d);
  });
  fig.classList.toggle('vv-sobria', densidad() === 'sobria');

  // el texto para lectores de pantalla (y para quien no ve el lienzo): lo que se ve por la ventana, en palabras
  function describir(meta) {
    const vis = meta.picos.filter(p => p.desdeVentana && Math.abs(((p.rumbo - meta.camara.rumbo + 540) % 360) - 180) < meta.camara.hfov / 2);
    const lista = vis.map(p => `${p.nombre}${p.ele ? ` (${String(p.ele).replace(/\B(?=(\d{3})+(?!\d))/g, '.')} m, a ${String(p.km).replace('.', ',')} km)` : ''}`);
    $('.vv-desc').textContent = `La ventana mira al ${rumboTexto(meta.camara.rumbo)}, valle arriba${lista.length ? ': cierran la vista ' + lista.join(' y ') : ''}. ` +
      'Relieve y foto aérea reales; el sol y la luna, los de la hora elegida.';
  }

  /* ---------- carga al acercarse ---------- */
  let empezado = false;
  const io = new IntersectionObserver(es => {
    const e = es[es.length - 1];
    if (e.isIntersecting && !empezado) { empezado = true; empezar(); }
    clearInterval(reloj); reloj = 0;
    if (e.isIntersecting) reloj = setInterval(tic, 60000);
  }, { rootMargin: '900px 0px' });
  io.observe(fig);
  fig.hidden = false;      // desde aquí, la figura ocupa su hueco (Web esconde la foto de respaldo)
  rotular();

  async function empezar() {
    const motivo = motivoSin3d();
    fig.dataset.estado = 'cargando';
    let meta, hz;
    try {
      [meta, hz] = await Promise.all([json('data/valle.json'), json('data/valle-horizonte.json')]);
    } catch (err) {
      console.warn('Valle: sin datos; se queda la foto.', err);
      fig.hidden = true; return;
    }
    describir(meta);
    hEn = az => { const f = (((az % 360) + 360) % 360) / hz.paso, n = hz.capas[0].length, i = Math.floor(f) % n, j = (i + 1) % n, t = f - Math.floor(f);
      return Math.max(...hz.capas.map(c => c[i] * (1 - t) + c[j] * t)); };
    const { crearPlanB } = await import('./planb.js?v=' + VERSION);
    planB = crearPlanB({ lienzo, horizonte: hz, dia: A.dia, minuto, sobria: densidad() === 'sobria', on: { gesto } });
    vista = planB; rotular();
    planB.canvas.setAttribute('aria-label', 'El horizonte desde la ventana, dibujado: ' + $('.vv-desc').textContent);
    if (motivo) { fig.dataset.estado = 'plan-b'; fig.dataset.motivo = motivo; fundirFoto(1200); return; }

    fig.dataset.estado = 'cargando-3d';
    try {
      const { crearEscena } = await import('./escena.js?v=' + VERSION);
      escena = await crearEscena({
        lienzo, rotulosEl, meta, base: BASE + 'img/valle3d/', version: VERSION, movil, ligera, reducido,
        sobria: densidad() === 'sobria', dia: A.dia, minuto,
        on: { gesto, perdido: () => volverAlPlanB('contexto-perdido') },
      });
      escena.canvas.setAttribute('aria-label', 'El valle en 3D desde la ventana: ' + $('.vv-desc').textContent);
      escena.nieve(nieve);
      vista = escena;
      bNieve.hidden = false;
      fig.dataset.estado = '3d';
      fundirFoto(1400);
      // el plan B se va cuando el 3D ya está pintado (fundido en CSS con [data-estado="3d"])
      setTimeout(() => { if (vista === escena && planB) { planB.desmontar(); planB = null; } }, reducido ? 0 : 900);
      rotular();
    } catch (err) {
      console.warn('Valle: el 3D no ha podido cargar; se queda el plan B.', err);
      volverAlPlanB('error');
      fundirFoto(600);
    }
  }
  function volverAlPlanB(m) {
    if (escena) { try { escena.desmontar(); } catch (e) { /* ya estaba */ } escena = null; }
    lienzo.querySelector('.vv-canvas')?.remove();    // si falló a medias, el lienzo 3D se quedaba
    bNieve.hidden = true; notaNieve.hidden = true;
    fig.dataset.estado = 'plan-b'; fig.dataset.motivo = m;
    if (!planB) json('data/valle-horizonte.json').then(hz => import('./planb.js?v=' + VERSION).then(({ crearPlanB }) => {
      planB = crearPlanB({ lienzo, horizonte: hz, dia: A.dia, minuto, sobria: densidad() === 'sobria', on: { gesto } });
      vista = planB; rotular();
    }));
    else vista = planB;
  }
  // para la prueba (verificar.mjs de Web) y para depurar: el estado a la vista
  N.valle = { estado: () => fig.dataset.estado, horas: () => { const h = horasDe(A.dia); return { sale: hhmm(h.sale), pone: hhmm(h.pone) }; } };
}
