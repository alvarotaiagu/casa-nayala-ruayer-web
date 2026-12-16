/* ------------------------------------------------------------------
   Casa Nayala · portada-comun.js
   Lo que comparten las dos portadas (A «Asómate» y B «Al final de las
   Foces»). Copiado del sistema de Cabañas Huma y adaptado:
   - las medidas de la vista (el alto no se rehace con la barra del móvil),
   - cuentas de progreso y curvas,
   - y `recursos()`: cada portada pide sus bucles, oyentes y observadores
     por aquí, y `liberar()` los suelta todos. Así cambiar de portada en
     vivo no deja nada vivo de la anterior (lo mide verificar.mjs).
   ------------------------------------------------------------------ */

export const vista = {
  ancho: innerWidth,
  alto: innerHeight,
};
const avisos = new Set();
addEventListener('resize', () => {
  // la barra del navegador del móvil cambia solo el alto y poco: no se rehace nada
  if (innerWidth === vista.ancho && Math.abs(innerHeight - vista.alto) < 160) return;
  vista.ancho = innerWidth; vista.alto = innerHeight;
  document.documentElement.style.setProperty('--alto', vista.alto + 'px');
  avisos.forEach(f => f(vista));
});

export const quieto = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const suave = (a, b, t) => { t = Math.min(1, Math.max(0, (t - a) / (b - a))); return t * t * (3 - 2 * t); };
export const lineal = (a, b, t) => Math.min(1, Math.max(0, (t - a) / (b - a)));
export const mezcla = (a, b, t) => a + (b - a) * t;

/** progreso 0..1 de una sección alta con escena fija dentro */
export function progreso(seccion) {
  const r = seccion.getBoundingClientRect();
  const recorrido = seccion.offsetHeight - vista.alto;
  return recorrido > 0 ? Math.min(1, Math.max(0, -r.top / recorrido)) : 0;
}

/* ---------- registro de recursos de una portada ---------- */
const vivos = new Set();          // todas las portadas montadas (debería haber una)
export function recursos(nombre) {
  const r = {
    nombre, rafs: new Set(), oyentes: [], observadores: [], cambios: [], temporizadores: new Set(), vivo: true,
    /** pide un fotograma; si la portada ya se desmontó, no hace nada */
    raf(f) {
      if (!r.vivo) return 0;
      const id = requestAnimationFrame(t => { r.rafs.delete(id); if (r.vivo) f(t); });
      r.rafs.add(id); return id;
    },
    on(obj, ev, f, op) { obj.addEventListener(ev, f, op); r.oyentes.push([obj, ev, f, op]); },
    observar(obs) { r.observadores.push(obs); return obs; },
    alCambiar(f) { avisos.add(f); r.cambios.push(f); },
    espera(f, ms) { const id = setTimeout(() => { r.temporizadores.delete(id); if (r.vivo) f(); }, ms); r.temporizadores.add(id); return id; },
    /** pinta con rAF solo mientras `el` se ve (un fotograma por cada scroll o gesto, no en bucle continuo) */
    bucle(el, pinta) {
      let visible = false, pedido = 0;
      const vuelta = () => { pedido = 0; if (visible) pinta(); };
      const pide = () => { if (visible && !pedido) pedido = r.raf(vuelta); };
      r.observar(new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) pide(); })).observe(el);
      r.on(window, 'scroll', pide, { passive: true });
      return pide;
    },
    liberar() {
      r.vivo = false;
      r.rafs.forEach(id => cancelAnimationFrame(id)); r.rafs.clear();
      r.temporizadores.forEach(id => clearTimeout(id)); r.temporizadores.clear();
      r.oyentes.forEach(([o, ev, f, op]) => o.removeEventListener(ev, f, op)); r.oyentes = [];
      r.observadores.forEach(o => o.disconnect()); r.observadores = [];
      r.cambios.forEach(f => avisos.delete(f)); r.cambios = [];
      vivos.delete(r);
    },
    /** lo que sigue vivo (para verificar.mjs) */
    cuenta() { return { rafs: r.rafs.size, oyentes: r.oyentes.length, observadores: r.observadores.length, cambios: r.cambios.length, temporizadores: r.temporizadores.size }; },
  };
  vivos.add(r);
  return r;
}
/** lo que siguen teniendo vivo todas las portadas montadas: { a: {...}, b: {...} } */
export function inventario() {
  const o = {};
  vivos.forEach(r => { o[r.nombre] = r.cuenta(); });
  return o;
}
