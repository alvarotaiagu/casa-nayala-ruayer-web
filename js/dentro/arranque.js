/* ------------------------------------------------------------------
   Casa Nayala · «La casa por dentro» · ARRANQUE (ligero: no importa Three.js)
   El gesto: la niebla del valle baja por la casa. Arriba corta el tejado y deja la buhardilla flotando en un mar de
   nubes del color de la página; luego baja a la planta de abajo y a la terraza. Planta a planta, como se baja por la
   página (modo «pista»: la figura se alarga y el escenario se queda pegado), o con los tres botones (modo «quieto»:
   en «Sobria», con movimiento reducido o si algún antepasado no deja usar sticky).
   - Sin WebGL, con ?sin-3d o con ahorro de datos: la figura sigue escondida (queda el respaldo de Web) y se avisa
     con nayala:sin-3d. Sin JS tampoco sale (la figura viene con `hidden`).
   - Three.js + data/dentro.json + js/dentro/escena.js se importan cuando la figura está a 600 px de entrar. Si en
     20 s no ha llegado, la figura se va y queda el respaldo.
   ESQUEMA ORIENTATIVO, sin plano: todo lo que es reparto y medidas vive en data/dentro.json con su razón.
   ------------------------------------------------------------------ */
const figura = document.getElementById('dentro');
if (figura) iniciar();

function hayWebGL() {
  try {
    const c = document.createElement('canvas'), gl = c.getContext('webgl2') || c.getContext('webgl');
    if (gl) gl.getExtension('WEBGL_lose_context')?.loseContext();
    return !!gl;
  } catch (e) { return false; }
}

function avisar(motivo) {
  figura.hidden = true;
  figura.classList.remove('con-3d', 'dentro-pista');
  figura.style.height = '';
  document.dispatchEvent(new CustomEvent('nayala:sin-3d', { bubbles: true, detail: { quien: 'dentro', motivo } }));
}

/** ¿algún antepasado corta el sticky? (overflow hidden/auto/scroll; `clip` sí vale) */
function stickyPosible() {
  for (let el = figura.parentElement; el && el !== document.documentElement; el = el.parentElement) {
    const s = getComputedStyle(el);
    if (/(hidden|auto|scroll)/.test(s.overflowY + ' ' + s.overflowX)) return false;
  }
  return true;
}

export function elegirModo() {
  const reducido = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const raiz = document.documentElement;
  const sobria = raiz.classList.contains('sobria') || raiz.dataset.densidad === 'sobria';
  return { modo: !reducido && !sobria && stickyPosible() ? 'pista' : 'quieto', reducido, sobria };
}

function iniciar() {
  const q = new URLSearchParams(location.search);
  if (q.has('sin-3d')) return avisar('parametro');
  if (navigator.connection && navigator.connection.saveData) return avisar('ahorro-de-datos');
  if (!hayWebGL()) return avisar('sin-webgl');

  const dom = montarDom();
  figura.hidden = false;
  dom.ponerModo(elegirModo().modo);
  const io = new IntersectionObserver(es => {
    if (!es.some(e => e.isIntersecting)) return;
    io.disconnect();
    const plazo = setTimeout(() => { if (!figura.classList.contains('con-3d')) avisar('plazo'); }, 20000);
    Promise.all([
      import('./escena.js'),
      fetch('data/dentro.json?v=1').then(r => { if (!r.ok) throw new Error('data/dentro.json ' + r.status); return r.json(); }),
    ]).then(([m, D]) => { if (!figura.hidden) figura.__dentro = m.montar(figura, dom, D, { q, elegirModo }); })   // si venció el plazo, ya no
      .catch(err => { console.error('La casa por dentro no ha podido montarse; queda el respaldo.', err); dom.lienzo.querySelector('canvas')?.remove(); avisar('error'); })
      .finally(() => clearTimeout(plazo));
  }, { rootMargin: '600px 0px' });
  io.observe(figura);
}

/** lo que va dentro de la figura: los tres niveles, el lienzo con sus rótulos y el pie (los textos con datos los
    completa escena.js con data/dentro.json) */
function montarDom() {
  const el = (tag, clase, html) => { const e = document.createElement(tag); if (clase) e.className = clase; if (html != null) e.innerHTML = html; return e; };
  const escenario = el('div', 'dentro-escenario');
  const cabeza = el('div', 'dentro-cabeza');
  const niveles = el('div', 'dentro-niveles');
  niveles.setAttribute('role', 'group');
  niveles.setAttribute('aria-label', 'Qué planta ver');
  const botones = ['Por fuera', 'Bajo el tejado', 'Planta baja'].map((t, i) => {
    const b = el('button', 'dentro-nivel', `<span class="dentro-nivel-n" aria-hidden="true">${['0', '1', '2'][i]}</span>${t}`);
    b.type = 'button'; b.dataset.nivel = String(i); b.setAttribute('aria-pressed', 'false');
    b.disabled = true;                                   // hasta que llegue el 3D
    niveles.append(b);
    return b;
  });
  const mira = el('p', 'dentro-mira');
  mira.setAttribute('aria-live', 'polite');
  cabeza.append(niveles, mira);

  const lienzo = el('div', 'dentro-lienzo');
  const rotulos = el('div', 'dentro-rotulos');
  const carga = el('p', 'dentro-carga', '<span class="dentro-carga-niebla" aria-hidden="true"></span>Montando la casa…');
  carga.setAttribute('role', 'status');
  lienzo.append(rotulos, carga);

  // (un div y no figcaption: figcaption tiene que ser hijo directo de la figura, y el pie va dentro del escenario pegado)
  const pie = el('div', 'dentro-pie',
    '<p class="dentro-aviso"><strong>Esquema orientativo, hecho con sus fotos y sin plano.</strong> El reparto y las medidas están por confirmar.</p>' +
    '<p class="dentro-gesto">Toca una estancia para ver sus fotos. Arrastra a los lados para girar la casa.</p>' +
    '<details class="dentro-que"><summary>Qué sale de las fotos y qué no</summary><ul></ul></details>');
  escenario.append(cabeza, lienzo, pie);
  figura.replaceChildren(escenario);
  figura.setAttribute('aria-label', 'La casa por dentro, en 3D (esquema orientativo)');

  // alto de la pantalla: se mide al empezar y solo se rehace si cambia el ancho (la barra del móvil no cuenta)
  let altoPantalla = innerHeight, anchoPantalla = innerWidth, modo = null;
  const cabecera = () => { const c = document.getElementById('cab'); return c ? Math.round(c.getBoundingClientRect().height) : 0; };
  function medidas() {
    const arriba = cabecera() + 12;
    const alto = Math.max(420, altoPantalla - arriba - 12);
    figura.style.setProperty('--dentro-arriba', arriba + 'px');
    figura.style.setProperty('--dentro-alto', alto + 'px');
    if (modo === 'pista') figura.style.height = Math.round(alto * 3.2) + 'px';
    else figura.style.height = '';
  }
  function ponerModo(m) {
    modo = m;
    figura.classList.toggle('dentro-pista', m === 'pista');
    figura.classList.toggle('dentro-quieto', m !== 'pista');
    medidas();
  }
  addEventListener('resize', () => {
    if (innerWidth === anchoPantalla) return;
    anchoPantalla = innerWidth; altoPantalla = innerHeight;
    medidas();
  }, { passive: true });
  return { escenario, cabeza, botones, mira, lienzo, rotulos, carga, pie, ponerModo, modo: () => modo };
}
