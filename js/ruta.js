/* ------------------------------------------------------------------
   Casa Nayala · ruta.js (agente Web)
   «La ruta desde la puerta»: el PR-AS 31 sobre las curvas de nivel del
   MDT05 y su perfil. Los datos los prepara el agente Valle en
   data/ruta.json (formato en VALLE.md): un mapa plano en metros, norte
   arriba, que sirve tal cual de viewBox.
   Dos variantes: «Por las Foces de Ruayer» (de la puerta a La Paraya y
   vuelta, en fucsia) y «La ruta entera» (17,9 km). Cambiar de variante
   acerca o aleja el mapa (viewBox) y rehace el perfil. Los rótulos van en
   HTML encima, para que no escalen con el mapa.
   No se inventan horarios: solo los de la ficha oficial.
   ------------------------------------------------------------------ */
const NS = 'http://www.w3.org/2000/svg';
const reducido = matchMedia('(prefers-reduced-motion: reduce)').matches;
const num = (n, d = 0) => Number(n).toLocaleString('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d });
const esc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const pares = a => a.join(' ');

export async function montar(sec) {
  const r = await fetch('data/ruta.json', { cache: 'no-cache' });
  if (!r.ok) throw new Error('ruta.json ' + r.status);
  const d = await r.json();
  if (!d || !d.mapa || !Array.isArray(d.trazado) || d.trazado.length < 4) throw new Error('ruta.json sin trazado');

  const lienzo = sec.querySelector('#ruta-lienzo');
  const W = +d.mapa.ancho, H = +d.mapa.alto;
  lienzo.style.aspectRatio = `${W} / ${H}`;
  const v = d.variante || null;

  /* ---------- el mapa ---------- */
  let svg = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false">`;
  for (const c of d.curvas || []) for (const l of c.lineas || []) if (l.length >= 4) svg += `<polyline class="rm-curva${c.maestra ? ' maestra' : ''}" points="${pares(l)}"/>`;
  for (const rio of d.rios || []) for (const l of rio.lineas || []) if (l.length >= 4) svg += `<polyline class="rm-rio${rio.tipo === 'river' ? ' grande' : ''}" points="${pares(l)}"/>`;
  svg += `<polyline class="rm-traza" points="${pares(d.trazado)}"/>`;
  if (v && Array.isArray(v.trazado)) svg += `<polyline class="rm-corta" points="${pares(v.trazado)}"/>`;
  svg += '</svg>';

  /* ---------- los rótulos (HTML encima) ---------- */
  const lugares = (d.lugares || []).filter(l => l.tipo !== 'pueblo' || l.nombre !== 'Ruayer');
  let rot = '<div class="rm-rotulos" aria-hidden="true">';
  for (const l of lugares) {
    const extra = l.tipo === 'pico' ? ` <span>${num(l.ele || l.cota)} m</span>` : l.tipo === 'inicio' ? ' <span>inicio</span>' : l.tipo === 'fin' ? ' <span>final</span>' : '';
    rot += `<p class="rm-rotulo t-${esc(l.tipo)}" data-x="${+l.x}" data-y="${+l.y}">${esc(l.nombre)}${extra}</p>`;
  }
  if (d.casa) rot += `<p class="rm-rotulo t-casa" data-x="${+d.casa.x}" data-y="${+d.casa.y}"><i class="rm-casa"></i>Casa Nayala</p>`;
  rot += '</div>';
  lienzo.innerHTML = svg + rot;
  const elSvg = lienzo.querySelector('svg');
  const rotulos = [...lienzo.querySelectorAll('.rm-rotulo')];

  /* ---------- encuadres ---------- */
  const caja = pts => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (let i = 0; i < pts.length; i += 2) { x0 = Math.min(x0, pts[i]); x1 = Math.max(x1, pts[i]); y0 = Math.min(y0, pts[i + 1]); y1 = Math.max(y1, pts[i + 1]); } return [x0, y0, x1, y1]; };
  function encuadre(pts, margen) {      // misma proporción que el mapa, sin salirse de él
    let [x0, y0, x1, y1] = caja(pts);
    let w = (x1 - x0) * (1 + 2 * margen), h = (y1 - y0) * (1 + 2 * margen);
    if (w / h > W / H) h = w * H / W; else w = h * W / H;
    w = Math.min(w, W); h = Math.min(h, H);
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    return [Math.min(Math.max(cx - w / 2, 0), W - w), Math.min(Math.max(cy - h / 2, 0), H - h), w, h];
  }
  const VISTAS = { entera: [0, 0, W, H], corta: v ? encuadre(v.trazado, .22) : [0, 0, W, H] };
  let vb = VISTAS.corta.slice(), anim = 0;
  function ponerVista(b) {
    vb = b;
    elSvg.setAttribute('viewBox', b.map(n => n.toFixed(1)).join(' '));
    for (const el of rotulos) {
      const x = (el.dataset.x - b[0]) / b[2], y = (el.dataset.y - b[1]) / b[3];
      const dentro = x > .02 && x < .98 && y > .03 && y < .99;
      el.hidden = !dentro;
      if (dentro) { el.style.left = (x * 100).toFixed(2) + '%'; el.style.top = (y * 100).toFixed(2) + '%'; el.classList.toggle('a-la-izquierda', x > .72); }
    }
  }
  function irA(dest) {
    cancelAnimationFrame(anim);
    if (reducido) { ponerVista(dest); return; }
    const desde = vb.slice(), t0 = performance.now(), dur = 750;
    const paso = t => {
      const p = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - p, 3);
      ponerVista(desde.map((n, i) => n + (dest[i] - n) * e));
      if (p < 1) anim = requestAnimationFrame(paso);
    };
    anim = requestAnimationFrame(paso);
  }

  /* ---------- el perfil ---------- */
  const perfil = document.createElement('div');
  perfil.className = 'ruta-perfil';
  lienzo.after(perfil);
  const P = d.perfil && Array.isArray(d.perfil.km) ? d.perfil : null;
  function pintaPerfil(modo) {
    if (!P) { perfil.hidden = true; return; }
    const desde = modo === 'corta' && v ? +v.desde : 0, hasta = modo === 'corta' && v ? +v.hasta : P.km[P.km.length - 1];
    const tramo = [];
    for (let i = 0; i < P.km.length; i++) if (P.km[i] >= desde - .051 && P.km[i] <= hasta + .051) tramo.push([P.km[i], P.cota[i]]);
    if (tramo.length < 2) { perfil.hidden = true; return; }
    const cotas = tramo.map(p => p[1]);
    const lo = Math.floor((Math.min(...cotas) - 40) / 50) * 50, hi = Math.ceil((Math.max(...cotas) + 30) / 50) * 50;
    const X = k => ((k - tramo[0][0]) / (tramo[tramo.length - 1][0] - tramo[0][0])) * 1000, Y = c => 300 - ((c - lo) / (hi - lo)) * 300;
    const linea = tramo.map((p, i) => `${i ? 'L' : 'M'}${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join('');
    let resalte = '';
    if (modo === 'entera' && v) {
      const sub = tramo.filter(p => p[0] >= +v.desde - .051);
      if (sub.length > 1) resalte = `<path class="rp-corta" d="${sub.map((p, i) => `${i ? 'L' : 'M'}${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join('')}"/>`;
    }
    const casaK = d.casa ? +d.casa.km : null;
    const casaX = casaK != null && casaK >= tramo[0][0] && casaK <= tramo[tramo.length - 1][0] ? X(casaK) / 10 : null;
    const kmTotal = tramo[tramo.length - 1][0] - tramo[0][0];
    perfil.hidden = false;
    // «La casa» va en su propia fila, debajo de «El Pino / La Paraya»: en el móvil cae encima de «La Paraya»
    perfil.classList.toggle('con-casa', modo === 'entera' && casaX != null);
    perfil.innerHTML = `<svg viewBox="0 0 1000 300" preserveAspectRatio="none" aria-hidden="true" focusable="false">
        <path class="rp-area" d="${linea}L1000,300L0,300Z"/><path class="${modo === 'corta' ? 'rp-corta' : 'rp-linea'}" d="${linea}"/>${resalte}
      </svg>
      <p class="rp-eje rp-alto">${num(hi)} m</p><p class="rp-eje rp-bajo">${num(lo)} m</p>
      <p class="rp-eje rp-ini">${modo === 'corta' ? 'La casa' : 'El Pino'}</p><p class="rp-eje rp-fin">${modo === 'corta' ? 'La Paraya' : 'La Paraya'}</p>
      ${modo === 'entera' && casaX != null ? `<p class="rp-eje rp-casa" style="left:${casaX.toFixed(1)}%">La casa</p>` : ''}
      <p class="vh">Perfil de ${num(kmTotal, 1)} km: entre ${num(Math.min(...cotas))} y ${num(Math.max(...cotas))} metros de altitud.</p>`;
  }

  /* ---------- las variantes ---------- */
  const botones = [...sec.querySelectorAll('[data-variante]')];
  if (v && Number.isFinite(+v.km)) { const k = sec.querySelector('#ruta-km-corta'); if (k) k.textContent = num(+v.km, 1); }
  function elegir(modo, animar) {
    botones.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.variante === modo)));
    sec.querySelectorAll('[data-v]').forEach(el => { el.hidden = el.dataset.v !== modo; });
    sec.dataset.vista = modo;
    if (animar) irA(VISTAS[modo]); else ponerVista(VISTAS[modo]);
    pintaPerfil(modo);
  }
  botones.forEach(b => b.addEventListener('click', () => elegir(b.dataset.variante, true)));
  if (!v) botones.forEach(b => { if (b.dataset.variante === 'corta') b.hidden = true; });
  elegir(v ? 'corta' : 'entera', false);
  sec.classList.add('ruta-lista');
}
