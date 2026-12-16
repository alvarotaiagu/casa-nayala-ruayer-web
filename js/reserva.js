/* ------------------------------------------------------------------
   Casa Nayala · reserva.js (agente Web)
   Motor de reservas SIMULADO, para enseñar cómo sería uno propio en su
   web. Hoy se reserva en Booking o por teléfono; aquí no se lee nada de
   Booking (decisión de Álvaro: solo simulador).
   Una casa entera. Las noches ocupadas son de ejemplo y deterministas por
   año (fines de semana, Semana Santa, verano, puente de diciembre y fin de
   año). No hay servidor: no se envía ni se guarda nada, ni se piden datos
   personales.
   El botón final lleva a SU ficha de Booking (sin aid ni label) con las
   fechas y las personas: checkin, checkout, group_adults, group_children
   y no_rooms (los nombres que se comprobaron en Booking para C'Ambrosio el
   2026-12-09 y se usan en Cabañas Huma).
   Supuestos (dichos en la página, de config.js → simulacion): 140 €/noche,
   mínimo de 2 noches, hasta 8 personas; el suplemento del perro no se suma
   mientras no se confirme.
   ------------------------------------------------------------------ */
const raiz = document.getElementById('motor');
if (raiz) iniciar();

function iniciar() {
  const C = window.NAYALA_CONFIG || {};
  const S = C.simulacion || {};
  const PRECIO = S.precioNoche || 140, MIN = S.minNoches || 2, MAXP = S.maxPersonas || 8, MESES = 12;
  const BOOKING = C.booking || 'https://www.booking.com/hotel/es/casa-nayala.es.html';
  const SUPLEMENTO = C.mascota && Number.isFinite(C.mascota.suplemento) ? C.mascota.suplemento : null;

  /* ---------- fechas como claves 'aaaa-mm-dd' ---------- */
  const dos = n => String(n).padStart(2, '0');
  const clave = d => `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
  const fecha = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
  const suma = (k, n) => { const d = fecha(k); d.setDate(d.getDate() + n); return clave(d); };
  const noches = (a, b) => Math.round((fecha(b) - fecha(a)) / 864e5);
  const HOY = clave(new Date());
  const fLarga = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
  const fCorta = new Intl.DateTimeFormat('es-ES', { weekday: 'short', day: 'numeric', month: 'short' });
  const fMes = new Intl.DateTimeFormat('es-ES', { month: 'long', year: 'numeric' });
  const eur = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ' €';

  function pascua(y) {   // domingo de Pascua (algoritmo de Meeus)
    const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
    const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
    const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
    return clave(new Date(y, Math.floor((h + l - 7 * m + 114) / 31) - 1, ((h + l - 7 * m + 114) % 31) + 1));
  }

  /* ---------- noches ocupadas DE EJEMPLO (deterministas por año) ---------- */
  function azar(s) { return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const ocupadas = new Set();
  {
    const y0 = +HOY.slice(0, 4);
    for (const y of [y0, y0 + 1]) {
      const r = azar(y * 2654435761 + 31);
      const tomar = (k, c) => { for (let i = 0; i < c; i++) ocupadas.add(suma(k, i)); };
      for (let k = `${y}-01-01`; k <= `${y}-12-31`; k = suma(k, 1)) {
        const dia = fecha(k).getDay(), mes = +k.slice(5, 7);
        const invierno = mes <= 3 || mes === 12;              // temporada de esquí: más fines de semana
        if (dia === 5 && r() < (invierno ? .55 : .4)) tomar(k, 2);
        if (dia === 1 && r() < .06) tomar(k, 2 + Math.floor(r() * 3));
      }
      tomar(suma(pascua(y), -3), 4);                               // Semana Santa
      let k = `${y}-07-04`;                                         // verano casi lleno
      while (k < `${y}-09-03`) { const c = 3 + Math.floor(r() * 5); tomar(k, c); k = suma(k, c + (r() < .3 ? 1 + Math.floor(r() * 2) : 0)); }
      tomar(`${y}-12-05`, 4);                                       // puente de diciembre
      tomar(`${y}-12-30`, 3);                                       // fin de año
    }
  }
  const libre = k => !ocupadas.has(k);
  const tramoLibre = (a, b) => { for (let k = a; k < b; k = suma(k, 1)) if (!libre(k)) return false; return true; };

  /* ---------- personas: hasta MAXP entre adultos y niños (supuesto) ---------- */
  const adultos = document.getElementById('motor-adultos'), ninos = document.getElementById('motor-ninos');
  const opciones = (sel, desde, hasta, elegido) => { sel.innerHTML = ''; for (let i = desde; i <= hasta; i++) sel.add(new Option(String(i), String(i), false, i === elegido)); };
  function topes() {
    const a = +adultos.value || 2, n = +ninos.value || 0;
    opciones(adultos, 1, MAXP - n, Math.min(a, MAXP - n));
    opciones(ninos, 0, MAXP - +adultos.value, Math.min(n, MAXP - +adultos.value));
  }
  opciones(adultos, 1, MAXP, 2); opciones(ninos, 0, MAXP - 2, 0);

  /* ---------- estado ---------- */
  let mes = new Date(); mes.setDate(1);
  const mes0 = new Date(mes), mesTope = new Date(mes); mesTope.setMonth(mesTope.getMonth() + MESES - 1);
  let entrada = null, salida = null, foco = null;
  const cal = document.getElementById('motor-cal'), resumen = document.getElementById('motor-resumen');
  const booking = document.getElementById('motor-booking');
  const perro = document.getElementById('motor-perro'), avisoPerro = document.getElementById('motor-aviso-perro');
  const verDos = () => cal.clientWidth >= 620;

  function pintar() {
    const nMeses = verDos() ? 2 : 1;
    const bloques = [];
    for (let m = 0; m < nMeses; m++) {
      const d = new Date(mes); d.setMonth(d.getMonth() + m);
      bloques.push(mesHTML(d, m === 0, m === nMeses - 1));
    }
    cal.innerHTML = `<div class="cal-meses" style="grid-template-columns:repeat(${nMeses},minmax(0,1fr))">${bloques.join('')}</div>
      <p class="cal-leyenda"><span>Tachado: ocupado (ejemplo)</span><span>Mínimo ${MIN} noches (supuesto)</span></p>`;
    cal.querySelector('[data-mes="-1"]')?.addEventListener('click', () => mover(-1));
    cal.querySelector('[data-mes="1"]')?.addEventListener('click', () => mover(1));
    const enfocable = cal.querySelector(`[data-k="${foco}"]:not(:disabled)`) || cal.querySelector('.cal-dia.es-entrada') || cal.querySelector('.cal-dia:not(:disabled)');
    if (enfocable) enfocable.tabIndex = 0;
  }
  function mesHTML(d, primero, ultimo) {
    const y = d.getFullYear(), m = d.getMonth();
    const hueco = (new Date(y, m, 1).getDay() + 6) % 7, dias = new Date(y, m + 1, 0).getDate();
    let h = `<div class="cal-mes"><div class="cal-cabeza">
      ${primero ? `<button class="cal-nav" type="button" data-mes="-1" aria-label="Mes anterior" ${mes <= mes0 ? 'disabled' : ''}><svg class="ico" aria-hidden="true" focusable="false"><use href="#i-caret-left"/></svg></button>` : '<span></span>'}
      <p>${fMes.format(d)}</p>
      ${ultimo ? `<button class="cal-nav" type="button" data-mes="1" aria-label="Mes siguiente" ${d >= mesTope ? 'disabled' : ''}><svg class="ico" aria-hidden="true" focusable="false"><use href="#i-caret-right"/></svg></button>` : '<span></span>'}
    </div><div class="cal-rejilla" role="group" aria-label="${fMes.format(d)}">`;
    for (const s of ['lu', 'ma', 'mi', 'ju', 'vi', 'sá', 'do']) h += `<span class="cal-sem" aria-hidden="true">${s}</span>`;
    for (let i = 0; i < hueco; i++) h += '<span class="cal-vacio"></span>';
    for (let di = 1; di <= dias; di++) {
      const k = `${y}-${dos(m + 1)}-${dos(di)}`;
      const pasado = k < HOY, lib = libre(k);
      // como salida vale un día ocupado (esa noche ya no es vuestra)
      const vale = !pasado && (lib || (entrada && !salida && k > entrada && tramoLibre(entrada, k)));
      const cls = ['cal-dia'];
      if (pasado) cls.push('es-pasado'); else if (!lib) cls.push('es-ocupado');
      if (k === entrada) cls.push('es-entrada');
      if (k === salida) cls.push('es-salida');
      if (entrada && salida && k > entrada && k < salida) cls.push('es-tramo');
      const estado = pasado ? ', pasado' : !lib ? ', ocupado' : ', libre';
      const etiqueta = `${fLarga.format(fecha(k))}${estado}${k === entrada ? ', llegada' : ''}${k === salida ? ', salida' : ''}`;
      h += `<button type="button" class="${cls.join(' ')}" data-k="${k}" tabindex="-1" aria-label="${etiqueta}" aria-pressed="${k === entrada || k === salida}" ${vale ? '' : 'disabled'}>${di}</button>`;
    }
    return h + '</div></div>';
  }
  function mover(n) {
    const d = new Date(mes); d.setMonth(d.getMonth() + n);
    if (d < mes0 || d > mesTope) return;
    mes = d; pintar();
  }

  function elegir(k) {
    if (!entrada || salida || k <= entrada) { entrada = libre(k) ? k : null; salida = null; }
    else if (!tramoLibre(entrada, k)) { entrada = libre(k) ? k : null; salida = null; }
    else if (noches(entrada, k) < MIN) { foco = k; pintar(); aviso(`Mínimo ${MIN} noches (supuesto de la simulación). Elige otro día de salida.`); cal.querySelector(`[data-k="${k}"]`)?.focus(); return; }
    else salida = k;
    foco = k;
    pintar(); contar();
    cal.querySelector(`[data-k="${k}"]`)?.focus();
  }
  function aviso(t) { resumen.innerHTML = `<p>${t}</p>`; }
  const personas = () => {
    const a = +adultos.value, n = +ninos.value;
    return `${a} ${a === 1 ? 'adulto' : 'adultos'}${n ? ` y ${n} ${n === 1 ? 'niño' : 'niños'}` : ''}`;
  };
  function enlace() {
    const q = new URLSearchParams();
    if (entrada && salida) { q.set('checkin', entrada); q.set('checkout', salida); }
    q.set('group_adults', adultos.value); q.set('group_children', ninos.value); q.set('no_rooms', '1');
    booking.href = `${BOOKING}?${q}`;
  }
  function contar() {
    avisoPerro.hidden = !perro.checked;
    enlace();
    if (!entrada) { aviso('Elige el día de llegada.'); return; }
    if (!salida) { aviso(`Llegada el ${fLarga.format(fecha(entrada))}. Ahora, el día de salida.`); return; }
    const n = noches(entrada, salida);
    const conPerro = perro.checked && SUPLEMENTO != null;
    const total = n * PRECIO + (conPerro ? n * SUPLEMENTO : 0);
    resumen.innerHTML = `<p>${fCorta.format(fecha(entrada))} → ${fCorta.format(fecha(salida))} · la casa entera</p>
      <p>${n} ${n === 1 ? 'noche' : 'noches'} × ${eur(PRECIO)}, ${personas()}${perro.checked ? ' y el perro' : ''}</p>
      ${conPerro ? `<p>Perro: ${n} × ${eur(SUPLEMENTO)}</p>` : ''}
      <p class="motor-total"><span>Total de ejemplo</span><span class="precio-ejemplo">${eur(total)}</span></p>`;
  }

  adultos.addEventListener('change', () => { topes(); contar(); });
  ninos.addEventListener('change', () => { topes(); contar(); });
  perro.addEventListener('change', contar);
  cal.addEventListener('click', e => { const b = e.target.closest('.cal-dia'); if (b && !b.disabled) elegir(b.dataset.k); });
  cal.addEventListener('keydown', e => {
    const b = e.target.closest('.cal-dia'); if (!b) return;
    const pasos = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (!pasos) return;
    e.preventDefault();
    let k = b.dataset.k;
    for (let i = 0; i < 60; i++) {
      k = suma(k, pasos);
      const otro = cal.querySelector(`[data-k="${k}"]`);
      if (!otro) {   // cambia de mes
        const d = fecha(k);
        if (d < mes0 || d > new Date(mesTope.getFullYear(), mesTope.getMonth() + 1, 0)) return;
        mes = new Date(d.getFullYear(), d.getMonth() - (pasos > 0 && verDos() ? 1 : 0), 1);
        if (mes < mes0) mes = new Date(mes0);
        foco = k; pintar();
        const n = cal.querySelector(`[data-k="${k}"]`);
        if (n && !n.disabled) { n.tabIndex = 0; n.focus(); return; }
        continue;
      }
      if (!otro.disabled) { b.tabIndex = -1; otro.tabIndex = 0; otro.focus(); foco = k; return; }
    }
  });
  let dosAntes = null;
  new ResizeObserver(() => { const v = verDos(); if (v !== dosAntes) { dosAntes = v; pintar(); } }).observe(cal);

  window.NAYALA = window.NAYALA || {};
  window.NAYALA.reserva = { libre, tramoLibre, ocupadas, MIN, PRECIO, MAXP };
  pintar(); contar();
}
