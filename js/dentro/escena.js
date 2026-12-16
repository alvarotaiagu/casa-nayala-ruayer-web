/* ------------------------------------------------------------------
   Casa Nayala · «La casa por dentro» · ESCENA (Three.js r160)
   El gesto, propio de esta casa del valle: la niebla baja por ella. Primero la casa entera, de piedra y teja, con
   la terraza sobre el valle; al bajar por la página la niebla se come el tejado y la buhardilla queda flotando en
   un mar de nubes del mismo color que la página (las paredes cortadas, en pizarra, como en un plano); después baja
   otra planta y salen los dormitorios, la cocina, los baños y la terraza. Tres botones llevan a cada planta.
   Las piezas salen de js/dentro/modelo.js, el mismo que usan scripts/dentro-previa.mjs (vista previa por
   software) y scripts/dentro-prueba.mjs (Node con renderer falso).
   - Se pinta solo cuando algo cambia. La luz va fija respecto a la casa (gira la cámara, no la casa) y la sombra se
     rehace solo en el fotograma en que cambia el corte: no hay parpadeo.
   - DPR ≤ 1,5 (1,25 en el móvil), Lambert, sin transmission ni bloom; ?ligera (sin sombras, DPR 1), ?fps, y baja
     sola la calidad si la máquina no llega.
   - Con movimiento reducido: el estado final (la planta baja), quieto; los botones cambian de planta sin animar.
   - En «Sobria»: sin la pista (botones), una sola capa de niebla y sin sombras; los rótulos se quedan (son contenido).
   ------------------------------------------------------------------ */
import * as THREE_REAL from '../vendor/three.module.min.js';
import { construir, etapa, cajaVista, encuadre, tapasEn, niebla, huellas, CAPAS_NIEBLA, geometria, suave } from './modelo.js';

const R = Math.PI / 180;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
/** de la pista (0…1 del recorrido) a p (0 fuera · 1 bajo el tejado · 2 planta baja), con descansos en cada planta */
export function pDeLaPista(q) {
  if (q <= 0.1) return 0;
  if (q <= 0.4) return (q - 0.1) / 0.3;
  if (q <= 0.6) return 1;
  if (q <= 0.9) return 1 + (q - 0.6) / 0.3;
  return 2;
}
export const PISTA_DE_P = [0.05, 0.5, 0.95];     // dónde se para cada botón en la pista

const TEXTO_NIVEL = [
  'Por fuera: piedra, teja con sus velux y la terraza sobre el valle.',
  'Bajo el tejado: el salón-comedor y el dormitorio de cuatro camas, con los velux.',
  'Planta baja: los dormitorios azul y mostaza, la cocina, los dos baños y la terraza.',
];

export function montar(figura, dom, D, opciones = {}) {
  const THREE = opciones.THREE || THREE_REAL;
  const q = opciones.q || new URLSearchParams(location.search);
  const raiz = document.documentElement;
  const reducidoMQ = matchMedia('(prefers-reduced-motion: reduce)');
  const movil = matchMedia('(max-width: 700px)').matches || matchMedia('(pointer: coarse)').matches;
  const G = geometria(D), MODELO = construir(D), HS = huellas(D);
  const esSobria = () => raiz.classList.contains('sobria') || raiz.dataset.densidad === 'sobria';

  const estado = {
    modo: dom.modo ? dom.modo() : 'quieto',
    sobria: esSobria(),
    reducido: reducidoMQ.matches,
    p: 0, pObj: 0,
    giroExtra: 0,
    ligera: q.has('ligera'),
    visible: true,
    hover: null,
    corte: null, corteTejado: null, mar: null,
  };
  const pQuieto = () => (estado.reducido ? 2 : 1);
  if (estado.modo !== 'pista') estado.p = estado.pObj = pQuieto();

  // ---------- renderer ----------
  const canvas = document.createElement('canvas');
  canvas.className = 'dentro-canvas';
  canvas.setAttribute('aria-hidden', 'true');   // lo que dice el dibujo está en los rótulos (botones) y en el pie
  dom.lienzo.prepend(canvas);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !movil, alpha: true, powerPreference: 'low-power' });
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.localClippingEnabled = true;
  renderer.shadowMap.enabled = !estado.ligera && !estado.sobria;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  let dprMax = estado.ligera ? 1 : movil ? 1.25 : 1.5;
  const ponerDpr = () => renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprMax));
  ponerDpr();
  const alPerderContexto = e => {
    e.preventDefault();
    figura.hidden = true;
    document.dispatchEvent(new CustomEvent('nayala:sin-3d', { bubbles: true, detail: { quien: 'dentro', motivo: 'contexto-perdido' } }));
  };
  canvas.addEventListener('webglcontextlost', alPerderContexto);

  const scene = new THREE.Scene();
  const camara = new THREE.PerspectiveCamera(D.vista.fov, 1, 0.3, 300);

  // ---------- luz: fija respecto a la casa ----------
  const LZ = D.luz;
  scene.add(new THREE.HemisphereLight(LZ.cielo, LZ.suelo, LZ.intensidadCielo));
  const sol = new THREE.DirectionalLight(LZ.sol, LZ.intensidadSol);
  sol.castShadow = renderer.shadowMap.enabled;
  {
    const c = new THREE.Vector3(G.L / 2, 2, (G.zN + D.terraza.rect[3]) / 2), dir = new THREE.Vector3(...LZ.haciaElSol).normalize();
    sol.position.copy(c).addScaledVector(dir, 40);
    sol.target.position.copy(c);
    const rr = Math.hypot(G.L + 2 * G.T, D.terraza.rect[3] - G.zN) / 2 + 1.5;
    sol.shadow.mapSize.set(movil ? 1024 : 2048, movil ? 1024 : 2048);
    Object.assign(sol.shadow.camera, { left: -rr, right: rr, top: rr, bottom: -rr, near: 10, far: 80 });
    sol.shadow.camera.updateProjectionMatrix();
    sol.shadow.bias = -0.0005;
    sol.shadow.normalBias = 0.025;
  }
  scene.add(sol, sol.target);

  // ---------- los cortes: arriba baja la niebla (la casa y, antes, el tejado); abajo, el mar de niebla ----------
  const arriba = new THREE.Plane(new THREE.Vector3(0, -1, 0), 99);
  const arribaTejado = new THREE.Plane(new THREE.Vector3(0, -1, 0), 99);
  const abajo = new THREE.Plane(new THREE.Vector3(0, 1, 0), 1);

  // ---------- texturas pintadas en un lienzo (casi blancas: el color lo pone el material) ----------
  const texturas = {};
  function semilla(s) { return () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const gris = v => `rgb(${v},${v},${v})`;
  // lo que mide (en metros) una baldosa de cada textura
  const TAM = { piedra: [1.8, 1.2], roca: [1.6, 1.6], tablas: [2.4, 0.95], tablasV: [0.7, 1.4], teja: [1.2, 1.6], losas: [2.4, 2.0], baldosa: [0.66, 0.66], rayado: [0.6, 0.6], cuadros: [0.9, 0.9], flores: [0.5, 0.5], floresAzules: [0.5, 0.5], hojas: [0.6, 0.6] };
  function textura(tipo) {
    if (texturas[tipo]) return texturas[tipo];
    const c = document.createElement('canvas'), x = c.getContext('2d'), r = semilla(tipo.length * 977 + 13);
    const W = 256, H = 256; c.width = W; c.height = H;
    if (x) {
      x.fillStyle = gris(238); x.fillRect(0, 0, W, H);
      if (tipo === 'piedra' || tipo === 'roca') {
        // hiladas irregulares de lajas: piedra de esquisto gris y parda (10, 24) o roca encalada (43)
        const roca = tipo === 'roca';
        x.fillStyle = gris(roca ? 170 : 120); x.fillRect(0, 0, W, H);
        let y = 0;
        while (y < H) {
          const h = (roca ? 30 : 16) + r() * (roca ? 34 : 22); let px = -r() * 40;
          while (px < W) {
            const w = (roca ? 40 : 26) + r() * (roca ? 70 : 60), v = (roca ? 200 : 150) + Math.round(r() * (roca ? 45 : 95));
            x.fillStyle = gris(v);
            x.beginPath();
            x.moveTo(px + 2, y + 2 + r() * 3); x.lineTo(px + w - 2, y + 2 + r() * 3); x.lineTo(px + w - 3 - r() * 3, y + h - 2); x.lineTo(px + 3, y + h - 2 - r() * 3);
            x.closePath(); x.fill();
            px += w;
          }
          y += h;
        }
      } else if (tipo === 'tablas' || tipo === 'tablasV') {
        const n = tipo === 'tablas' ? 5 : 5, alto = H / n;
        for (let i = 0; i < n; i++) {
          let px = -r() * 120;
          while (px < W) {
            const largo = tipo === 'tablas' ? 90 + r() * 140 : W + 10, v = 205 + Math.round(r() * 45);
            if (tipo === 'tablas') { x.fillStyle = gris(v); x.fillRect(px, i * alto, largo, alto); x.fillStyle = gris(150); x.fillRect(px, i * alto, 2, alto); }
            else { x.fillStyle = gris(v); x.fillRect(i * alto, 0, alto, H); x.fillStyle = gris(120); x.fillRect(i * alto, 0, 3, H); }
            x.globalAlpha = 0.08;
            for (let k = 0; k < 6; k++) { x.fillStyle = r() > 0.5 ? '#000' : '#fff'; if (tipo === 'tablas') x.fillRect(px, i * alto + r() * alto, largo, 1); else x.fillRect(i * alto + r() * alto, 0, 1, H); }
            x.globalAlpha = 1;
            px += largo;
          }
          x.fillStyle = gris(140);
          if (tipo === 'tablas') x.fillRect(0, i * alto, W, 2);
        }
      } else if (tipo === 'teja') {
        // canales de teja árabe a lo largo de la pendiente, con su solape
        const n = 5, a = W / n;
        for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) {
          const v = 190 + Math.round(r() * 60), g = x.createLinearGradient(i * a, 0, (i + 1) * a, 0);
          g.addColorStop(0, gris(v - 70)); g.addColorStop(0.5, gris(v)); g.addColorStop(1, gris(v - 70));
          x.fillStyle = g; x.fillRect(i * a, j * H / 4, a, H / 4);
          x.fillStyle = gris(v - 95); x.fillRect(i * a, j * H / 4, a, 4);
        }
      } else if (tipo === 'losas') {
        let y = 0;
        while (y < H) {
          const h = 40 + r() * 50; let px = -r() * 50;
          while (px < W) { const w = 50 + r() * 80; x.fillStyle = gris(170 + Math.round(r() * 70)); x.fillRect(px + 2, y + 2, w - 4, h - 4); px += w; }
          y += h;
        }
      } else if (tipo === 'baldosa') {
        x.fillStyle = gris(160); x.fillRect(0, 0, W, 4); x.fillRect(0, 0, 4, H); x.fillRect(0, H / 2, W, 3); x.fillRect(W / 2, 0, 3, H);
      } else if (tipo === 'rayado') {
        // lo que no sale en las fotos: rayado, como en un plano
        x.strokeStyle = gris(150); x.lineWidth = 6;
        for (let k = -H; k < W; k += 32) { x.beginPath(); x.moveTo(k, H); x.lineTo(k + H, 0); x.stroke(); }
      } else if (tipo === 'cuadros') {
        // las colchas de cuadros rosas, verdes y azules del dormitorio de cuatro camas (69-73)
        x.fillStyle = '#f6f2ee'; x.fillRect(0, 0, W, H);
        for (const [col, pos, g] of [['#e79bb7', 40, 26], ['#2f8f5b', 120, 14], ['#3d4f9a', 180, 8], ['#f2c14e', 210, 6]]) {
          x.fillStyle = col; x.globalAlpha = 0.8; x.fillRect(pos, 0, g, H); x.fillRect(0, pos, W, g); x.globalAlpha = 1;
        }
      } else if (tipo === 'flores' || tipo === 'floresAzules') {
        const azul = tipo === 'floresAzules', cols = azul ? ['#3a5b9a', '#7d9cc9', '#c9a447', '#2c3f6e'] : ['#d9466e', '#e88a3c', '#7b9f4a', '#c53f6a', '#f2c14e'];
        x.fillStyle = azul ? '#e9edf3' : '#f6f0ea'; x.fillRect(0, 0, W, H);
        for (let i = 0; i < 60; i++) {
          const cx = r() * W, cy = r() * H, rad = 4 + r() * 7;
          x.fillStyle = cols[Math.floor(r() * cols.length)];
          for (let p = 0; p < 5; p++) { const a = p * 1.2566 + i; x.beginPath(); x.ellipse(cx + Math.cos(a) * rad * 0.6, cy + Math.sin(a) * rad * 0.6, rad * 0.5, rad * 0.3, a, 0, 7); x.fill(); }
        }
      } else if (tipo === 'hojas') {
        x.fillStyle = '#f1f1ee'; x.fillRect(0, 0, W, H);
        x.fillStyle = '#8d918c';
        for (let i = 0; i < 40; i++) { x.beginPath(); x.ellipse(r() * W, r() * H, 9, 4, r() * 3, 0, 7); x.fill(); }
      }
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    return (texturas[tipo] = t);
  }

  // ---------- materiales: uno por (material, tipo de corte) porque el corte va en el material ----------
  const materiales = new Map();
  const fucsia = leerVar('--fucsia', '#C81D5A');
  function mat(clave, corte, est) {
    const k = clave + '|' + corte + '|' + (est || '');
    if (materiales.has(k)) return materiales.get(k);
    const def = D.materiales[clave] || { color: '#999999' };
    const o = { color: def.color };
    if (def.textura) {
      const t = textura(def.textura).clone(), [tu, tv] = TAM[def.textura] || [1, 1];
      t.needsUpdate = true; t.repeat.set(1 / tu, 1 / tv);
      o.map = t;
    }
    if (def.opacidad != null) Object.assign(o, { transparent: true, opacity: def.opacidad, depthWrite: false });
    const planos = corte === 'casa' ? [arriba, abajo] : corte === 'tejado' ? [arribaTejado, abajo] : corte === 'libre' ? [abajo] : null;
    if (planos) Object.assign(o, { clippingPlanes: planos, clipShadows: true });
    if (est) o.emissive = new THREE.Color(fucsia);
    const m = clave === 'corte' ? new THREE.MeshBasicMaterial({ color: def.color, toneMapped: false }) : new THREE.MeshLambertMaterial(o);
    if (est) m.emissiveIntensity = 0;
    m.userData = { vidrio: def.opacidad != null, est: est || null };
    materiales.set(k, m);
    return m;
  }

  // ---------- de las piezas del modelo a mallas ----------
  const CARAS = ['px', 'nx', 'py', 'ny', 'pz', 'nz'];
  const mallas = [];
  const casa = new THREE.Group();
  scene.add(casa);
  for (const p of MODELO.piezas) {
    const corte = p.corte || 'libre';
    const M = clave => mat(clave, corte, p.suelo && p.est && clave === p.m ? p.est : null);
    let geo, mesh;
    if (p.t === 'caja') {
      geo = new THREE.BoxGeometry(...p.s);
      const material = p.caras ? CARAS.map(c => M(p.caras[c] || p.m)) : M(p.m);
      if (p.rx || p.ry) {
        uvEnMetros(THREE, geo);
        mesh = new THREE.Mesh(geo, material);
        mesh.position.set(...p.c);
        mesh.rotation.set(p.rx || 0, p.ry || 0, 0);
      } else {
        geo.translate(...p.c);
        uvEnMetros(THREE, geo);
        mesh = new THREE.Mesh(geo, material);
      }
    } else if (p.t === 'cil') {
      geo = new THREE.CylinderGeometry(p.r1 ?? p.r, p.r, p.y1 - p.y0, 16, 1);
      geo.translate(p.cx, (p.y0 + p.y1) / 2, p.cz);
      mesh = new THREE.Mesh(geo, M(p.m));
    } else if (p.t === 'tubo') {
      geo = new THREE.CylinderGeometry(p.r, p.r, p.x1 - p.x0, 12, 1);
      geo.rotateZ(Math.PI / 2);
      geo.translate((p.x0 + p.x1) / 2, p.cy, p.cz);
      mesh = new THREE.Mesh(geo, M(p.m));
    } else {
      geo = prismaGeo(THREE, p);
      mesh = new THREE.Mesh(geo, [M(p.m), M(p.mc || p.m)]);
    }
    mesh.castShadow = p.sombra !== false;
    mesh.receiveShadow = true;
    mesh.userData = { pieza: p };
    if (D.materiales[p.m] && D.materiales[p.m].opacidad != null) mesh.renderOrder = 2;
    mesh.matrixAutoUpdate = false; mesh.updateMatrix();
    mallas.push(mesh);
    casa.add(mesh);
  }

  // ---------- las tapas del corte: cajas finas en pizarra, en una sola malla instanciada ----------
  const maxTapas = MODELO.piezas.filter(p => p.tapa && p.corte).length * 2 + 8;
  const tapas = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: leerVar('--pizarra', D.materiales.corte.color), toneMapped: false, clippingPlanes: [abajo] }), maxTapas);
  tapas.frustumCulled = false;
  tapas.count = 0;
  scene.add(tapas);
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _e = new THREE.Euler(), _y = new THREE.Vector3(0, 1, 0);
  function ponerTapas() {
    const lista = tapasEn(MODELO.piezas, estado.corte, estado.corteTejado);
    tapas.count = Math.min(lista.length, maxTapas);
    for (let i = 0; i < tapas.count; i++) {
      const t = lista[i];
      _q.setFromAxisAngle(_y, t.ry || 0);
      _m.compose(_p.set(...t.c), _q, _s.set(...t.s));
      tapas.setMatrixAt(i, _m);
    }
    tapas.instanceMatrix.needsUpdate = true;
  }

  // ---------- el mar de niebla: tres capas, con y sin la terraza; niebla clara (--niebla) sobre la sección oscura ----------
  const TAM_NIEBLA = 46, N = 160;          // 29 cm por píxel: la niebla es suave, no hace falta más
  const centro = [G.L / 2, (G.zN + D.terraza.rect[3]) / 2];
  const nieblas = [];
  const colorNiebla = new THREE.Color(leerVar('--niebla', '#EEF0EC'));
  for (const conTerraza of [true, false]) {
    CAPAS_NIEBLA.forEach((C, i) => {
      const datos = new Uint8Array(N * N * 4);
      for (let j = 0; j < N; j++) for (let k = 0; k < N; k++) {
        // la fila j es v = (j + .5) / N; con la capa tumbada (rotateX −90°), v crece hacia el norte
        const x = centro[0] - TAM_NIEBLA / 2 + (k + 0.5) / N * TAM_NIEBLA;
        const z = centro[1] + TAM_NIEBLA / 2 - (j + 0.5) / N * TAM_NIEBLA;
        const a = Math.round(255 * niebla(x, z, i, conTerraza, HS)), o = (j * N + k) * 4;
        datos[o] = datos[o + 1] = datos[o + 2] = a; datos[o + 3] = 255;
      }
      const tex = new THREE.DataTexture(datos, N, N, THREE.RGBAFormat);
      tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
      const m = new THREE.MeshBasicMaterial({ color: colorNiebla, alphaMap: tex, transparent: true, depthWrite: false, toneMapped: false, fog: false });
      const geo = new THREE.PlaneGeometry(TAM_NIEBLA, TAM_NIEBLA);
      geo.rotateX(-Math.PI / 2);
      geo.translate(centro[0], 0, centro[1]);
      const capa = new THREE.Mesh(geo, m);
      capa.renderOrder = 10 + i;
      capa.userData = { niebla: true, i, conTerraza, dy: C.dy };
      nieblas.push(capa);
      scene.add(capa);
    });
  }
  function ponerNiebla() {
    const w = etapa(estado.p, D).vis.fuera;
    for (const c of nieblas) {
      c.position.y = estado.mar + c.userData.dy;
      const peso = c.userData.conTerraza ? w : 1 - w;
      // en «Sobria», sin las capas de adorno: solo la de abajo
      c.visible = peso > 0.002 && !(estado.sobria && c.userData.i > 0);
      c.material.opacity = peso;
    }
  }

  // ---------- rótulos: botones de verdad encima del lienzo ----------
  const rotulos = MODELO.estancias.map(e => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'dentro-rotulo';
    b.innerHTML = `<span class="dentro-rotulo-punto" aria-hidden="true"></span><span class="dentro-rotulo-n" aria-hidden="true"></span><span class="dentro-rotulo-txt">${e.rotulo}</span>`;
    b.setAttribute('aria-label', `${e.nombre}: ver sus fotos`);
    b.dataset.estancia = e.id;
    b.hidden = true;
    const r = { e, b, ancla: new THREE.Vector3(...e.ancla), ver: false, n: 0 };
    b.addEventListener('click', () => abrir(e, b));
    b.addEventListener('pointerenter', () => resaltar(e.id));
    b.addEventListener('pointerleave', () => resaltar(null));
    b.addEventListener('focus', () => resaltar(e.id));
    b.addEventListener('blur', () => resaltar(null));
    dom.rotulos.append(b);
    return r;
  });
  const v3 = new THREE.Vector3();
  /* En un lienzo estrecho (el móvil) la casa mide unos 300 px y siete nombres no caben: cada rótulo es un número
     sobre su estancia y los nombres van en la línea de encima (dom.mira), como botones con el mismo número. */
  let compacto = false, firmaVisibles = '';
  const ANCHO_COMPACTO = 560;
  function ponerCompacto() {
    const c = ancho < ANCHO_COMPACTO;
    if (c === compacto) return;
    compacto = c;
    dom.rotulos.classList.toggle('es-compacto', c);
    for (const r of rotulos) r.caja = null;
    firmaVisibles = '';
  }
  function colocarRotulos(E) {
    const vis = [];
    for (const r of rotulos) {
      v3.copy(r.ancla).project(camara);
      const fuera = v3.z > 1 || Math.abs(v3.x) > 1.02 || Math.abs(v3.y) > 1.02;
      const ver = (E.vis[r.e.planta] ?? 0) >= 0.5 && !fuera;
      if (ver !== r.ver) { r.ver = ver; r.b.hidden = !ver; }
      if (ver) { r.x = (v3.x + 1) / 2 * ancho; r.y = (1 - v3.y) / 2 * alto; vis.push(r); }
    }
    const firma = vis.map(r => r.e.id).join();
    if (firma !== firmaVisibles) { firmaVisibles = firma; vis.forEach((r, i) => { r.n = i + 1; r.b.querySelector('.dentro-rotulo-n').textContent = String(r.n); }); ponerMira(); }
    separar(vis);
    for (const r of vis) r.b.style.transform = `translate(${r.x.toFixed(1)}px, ${r.y.toFixed(1)}px) translate(-50%, -50%)`;
  }
  /** aparta los rótulos que se pisan (unas pocas pasadas, empujando por el eje que menos hay que mover) y los deja
      dentro del lienzo; el tamaño se mide una vez por rótulo y modo */
  function separar(vis) {
    for (const r of vis) if (!r.caja) {
      const w = r.b.offsetWidth, h = r.b.offsetHeight;
      r.caja = w > 0 && h > 0 ? [w, h] : compacto ? [28, 28] : [9 * r.e.rotulo.length + 40, 36];
    }
    const hueco = 4;
    for (let pasada = 0; pasada < 8; pasada++) {
      let movido = false;
      for (let i = 0; i < vis.length; i++) for (let j = i + 1; j < vis.length; j++) {
        const a = vis[i], b = vis[j];
        const sx = (a.caja[0] + b.caja[0]) / 2 + hueco - Math.abs(a.x - b.x), sy = (a.caja[1] + b.caja[1]) / 2 + hueco - Math.abs(a.y - b.y);
        if (sx <= 0 || sy <= 0) continue;
        movido = true;
        if (sx < sy) { const d = (a.x <= b.x ? -1 : 1) * sx / 2; a.x += d; b.x -= d; }
        else { const d = (a.y <= b.y ? -1 : 1) * sy / 2; a.y += d; b.y -= d; }
      }
      for (const r of vis) {
        r.x = Math.min(Math.max(r.x, r.caja[0] / 2 + 2), ancho - r.caja[0] / 2 - 2);
        r.y = Math.min(Math.max(r.y, r.caja[1] / 2 + 2), alto - r.caja[1] / 2 - 2);
      }
      if (!movido) break;
    }
  }
  /** la línea de encima: el texto de la planta o, en el móvil, los nombres numerados como botones */
  function ponerMira() {
    const n = Math.round(estado.pObj);
    const vis = rotulos.filter(r => r.ver);
    if (!compacto || !vis.length) { dom.mira.classList.remove('es-leyenda'); dom.mira.textContent = TEXTO_NIVEL[n]; return; }
    dom.mira.classList.add('es-leyenda');
    dom.mira.replaceChildren(...vis.map(r => {
      const c = document.createElement('button');
      c.type = 'button'; c.className = 'dentro-chip'; c.dataset.estancia = r.e.id;
      c.innerHTML = `<b aria-hidden="true">${r.n}</b>${r.e.rotulo}`;
      c.setAttribute('aria-label', `${r.e.nombre}: ver sus fotos`);
      c.addEventListener('click', () => abrir(r.e, c));
      c.addEventListener('pointerenter', () => resaltar(r.e.id));
      c.addEventListener('pointerleave', () => resaltar(null));
      return c;
    }));
  }
  function abrir(e, boton) {
    const N = window.NAYALA;
    if (N && typeof N.abrirFoto === 'function') N.abrirFoto(e.foto, boton);
  }
  function resaltar(id) {
    if (estado.hover === id) return;
    estado.hover = id;
    for (const m of materiales.values()) if (m.userData.est) m.emissiveIntensity = m.userData.est === id ? 0.32 : 0;
    for (const r of rotulos) r.b.classList.toggle('es-activo', r.e.id === id);
    pedir();
  }

  // ---------- el pie: qué sale de las fotos y qué no ----------
  {
    const ul = dom.pie.querySelector('.dentro-que ul');
    if (ul) for (const d of D.deducciones || []) {
      const li = document.createElement('li');
      li.innerHTML = `<b>${d.inventado ? 'Supuesto' : 'De las fotos'}</b> ${d.que}. <span>${d.razon}</span>`;
      li.className = d.inventado ? 'es-supuesto' : 'es-foto';
      ul.append(li);
    }
  }

  // ---------- niveles (los tres botones) ----------
  let nivelMostrado = -1;
  function pintarNiveles() {
    const n = Math.round(estado.pObj);
    if (n === nivelMostrado) return;
    nivelMostrado = n;
    dom.botones.forEach((b, i) => b.setAttribute('aria-pressed', String(i === n)));
    ponerMira();
  }
  function irA(n) {
    if (estado.modo === 'pista') {
      // en la pista los botones mueven la página y el scroll sigue mandando: la niebla pasa por las plantas de en medio
      const { top, recorrido } = pista();
      window.scrollTo({ top: window.scrollY + top - arribaPx() + PISTA_DE_P[n] * recorrido, behavior: 'smooth' });
      return;
    } else {
      estado.pObj = n;
      if (estado.reducido) estado.p = n;
    }
    pintarNiveles();
    pedir();
  }
  dom.botones.forEach((b, i) => { b.disabled = false; b.addEventListener('click', () => irA(i)); });

  // ---------- cámara ----------
  let ancho = 1, alto = 1;
  function encuadrar() {
    const V = D.vista, aspecto = ancho / alto, E = etapa(estado.p, D);
    const base = aspecto < 0.9 && V.retrato ? V.retrato.giro : V.giro;
    const giro = (base + estado.giroExtra) * R;
    camara.aspect = aspecto;
    // en el móvil la caja llena el lienzo (sus esquinas quedan fuera de la casa: no se corta nada que se vea)
    const C = encuadre(cajaVista(estado.p, D), E.elev * R, giro, V.fov, aspecto, ancho < ANCHO_COMPACTO ? 1 : aspecto < 0.9 ? 0.92 : 0.86);
    camara.position.set(...C.pos);
    camara.lookAt(...C.mira);
    camara.near = Math.max(0.3, C.dist - 30); camara.far = C.dist + 60;
    camara.updateProjectionMatrix();
    return E;
  }

  // ---------- la etapa: cortes, mar, sombras ----------
  function aplicarEtapa() {
    const E = etapa(estado.p, D);
    const cambiaCorte = E.corte !== estado.corte || E.corteTejado !== estado.corteTejado || E.mar !== estado.mar;
    if (cambiaCorte) {
      estado.corte = E.corte; estado.corteTejado = E.corteTejado; estado.mar = E.mar;
      arriba.constant = E.corte; arribaTejado.constant = E.corteTejado; abajo.constant = -E.mar;
      ponerTapas();
      ponerNiebla();
      // la sombra, en el mismo fotograma del corte (la luz no se mueve)
      if (renderer.shadowMap.enabled) renderer.shadowMap.needsUpdate = true;
    }
    return E;
  }

  // ---------- pintar bajo demanda ----------
  let pendiente = false, ultimo = 0, lentos = 0, cuenta = 0;
  const fps = q.has('fps') ? Object.assign(document.createElement('output'), { className: 'dentro-fps' }) : null;
  if (fps) dom.lienzo.append(fps);
  function pedir() { if (!pendiente && estado.visible) { pendiente = true; requestAnimationFrame(fotograma); } }
  function fotograma(ahora) {
    pendiente = false;
    const dt = ultimo ? Math.min(0.1, (ahora - ultimo) / 1000) : 1 / 60;
    let sigue = false;
    const d = estado.pObj - estado.p;
    if (Math.abs(d) > 1e-4) {
      estado.p = estado.reducido ? estado.pObj : estado.p + d * (1 - Math.exp(-dt * 6));
      sigue = Math.abs(estado.pObj - estado.p) > 1e-4;
      if (!sigue) estado.p = estado.pObj;
    }
    aplicarEtapa();
    const E = encuadrar();
    renderer.render(scene, camara);
    colocarRotulos(E);
    pintarNiveles();
    if (sigue && ultimo) {
      lentos = dt > 0.045 ? lentos + 1 : Math.max(0, lentos - 1);
      if (lentos > 24 && dprMax > 1) bajarCalidad();
    }
    cuenta++;
    if (fps) fps.textContent = `${Math.round(1 / dt)} fps · ${cuenta} pintados · DPR ${renderer.getPixelRatio()} · ${renderer.info.render.calls} llamadas`;
    ultimo = sigue ? ahora : 0;
    if (sigue) pedir();
  }
  function bajarCalidad() {
    dprMax = 1; ponerDpr(); renderer.setSize(ancho, alto, false);
    renderer.shadowMap.enabled = false; sol.castShadow = false;
    for (const m of materiales.values()) m.needsUpdate = true;
  }

  // ---------- tamaño ----------
  const ro = new ResizeObserver(() => {
    const r = dom.lienzo.getBoundingClientRect();
    const w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
    if (w === ancho && h === alto) return;
    ancho = w; alto = h;
    ponerCompacto();
    renderer.setSize(ancho, alto, false);
    pedir();
  });

  // ---------- scroll (modo pista) y visibilidad ----------
  // la pista: la figura mide 3,2 pantallas y el escenario se queda pegado a --dentro-arriba mientras se recorre
  const arribaPx = () => parseFloat(figura.style.getPropertyValue('--dentro-arriba')) || 0;
  function pista() {
    const r = figura.getBoundingClientRect(), esc = dom.escenario.getBoundingClientRect();
    return { top: r.top, recorrido: Math.max(1, r.height - esc.height) };
  }
  function alScroll() {
    if (!estado.visible || estado.modo !== 'pista') return;
    const { top, recorrido } = pista();
    const p = pDeLaPista(clamp(arribaPx() - top, 0, recorrido) / recorrido);
    if (p !== estado.pObj) { estado.pObj = p; pedir(); }
  }
  addEventListener('scroll', alScroll, { passive: true });
  const io = new IntersectionObserver(es => {
    estado.visible = es.some(e => e.isIntersecting);
    if (estado.visible) { alScroll(); pedir(); }
  }, { rootMargin: '120px 0px' });
  io.observe(figura);
  const alVisibilidad = () => { if (!document.hidden) pedir(); };
  document.addEventListener('visibilitychange', alVisibilidad);

  // ---------- densidad y movimiento reducido ----------
  function rehacerModo() {
    const m = opciones.elegirModo ? opciones.elegirModo().modo : (estado.reducido || estado.sobria ? 'quieto' : 'pista');
    estado.modo = m;
    if (dom.ponerModo) dom.ponerModo(m);
    figura.classList.toggle('dentro-sobria', estado.sobria);
    const conSombra = !estado.ligera && !estado.sobria && dprMax > 1;
    if (renderer.shadowMap.enabled !== conSombra) { renderer.shadowMap.enabled = conSombra; sol.castShadow = conSombra; renderer.shadowMap.needsUpdate = true; for (const mm of materiales.values()) mm.needsUpdate = true; }
    if (m === 'pista') alScroll(); else { estado.pObj = pQuieto(); if (estado.reducido) estado.p = estado.pObj; }
    estado.mar = null;   // fuerza rehacer cortes y niebla
    pintarNiveles(); pedir();
  }
  const alDensidad = e => {
    const d = e.detail;
    const si = d && typeof d === 'object' ? (d.densidad === 'sobria' || d.sobria === true) : d === 'sobria';
    estado.sobria = !!si || esSobria();
    rehacerModo();
  };
  addEventListener('nayala:densidad', alDensidad);          // Web lo manda a window (js/main.js)
  const alReducido = e => { estado.reducido = e.matches; rehacerModo(); };
  reducidoMQ.addEventListener?.('change', alReducido);
  figura.classList.toggle('dentro-sobria', estado.sobria);

  // ---------- tocar y arrastrar (a los lados gira; en vertical, la página: touch-action pan-y) ----------
  const rayo = new THREE.Raycaster(), puntero = new THREE.Vector2();
  function estanciaEnPantalla(cx, cy) {
    const r = canvas.getBoundingClientRect();
    puntero.set((cx - r.left) / r.width * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    rayo.setFromCamera(puntero, camara);
    const E = etapa(estado.p, D);
    for (const h of rayo.intersectObjects(mallas, false)) {
      const p = h.object.userData.pieza, y = h.point.y;
      if (y < estado.mar - 1e-3) continue;                                  // bajo el mar de niebla
      if (p.corte && y > (p.corte === 'tejado' ? estado.corteTejado : estado.corte) + 1e-3) continue;   // ya cortado
      const m = Array.isArray(h.object.material) ? h.object.material[h.face.materialIndex] : h.object.material;
      if (m.userData && m.userData.vidrio) continue;
      if (!p.est) {
        // un muro o un tabique: si es de una planta que se ve, ahí se para (no se abre nada); si no, se mira detrás
        if ((E.vis[p.planta] ?? 0) >= 0.5) return { e: null, dist: h.distance };
        continue;
      }
      const e = MODELO.estancias.find(s => s.id === p.est);
      if (e && (E.vis[e.planta] ?? 0) >= 0.5) return { e, dist: h.distance };
    }
    return { e: null, dist: Infinity };
  }
  let arrastre = null;
  const alBajar = e => {
    if (!e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return;
    arrastre = { id: e.pointerId, x: e.clientX, y: e.clientY, base: estado.giroExtra, girando: false };
  };
  const alMover = e => {
    if (arrastre && arrastre.id === e.pointerId) {
      const dx = e.clientX - arrastre.x, dy = e.clientY - arrastre.y;
      if (!arrastre.girando && Math.abs(dx) > 6 && Math.abs(dx) > Math.abs(dy)) {
        arrastre.girando = true;
        canvas.setPointerCapture?.(e.pointerId);
        figura.classList.add('girando');
      }
      if (arrastre.girando) {
        const max = D.vista.giroMax;
        estado.giroExtra = clamp(arrastre.base - dx / Math.max(320, ancho) * 140, -max, max);
        pedir();
      }
      return;
    }
    if (e.pointerType === 'mouse') {
      const est = estanciaEnPantalla(e.clientX, e.clientY).e;
      resaltar(est ? est.id : null);
      canvas.style.cursor = est ? 'pointer' : '';
    }
  };
  const alSoltar = e => {
    if (!arrastre || arrastre.id !== e.pointerId) return;
    const girado = arrastre.girando;
    arrastre = null;
    figura.classList.remove('girando');
    if (!girado && e.type === 'pointerup') {
      const est = estanciaEnPantalla(e.clientX, e.clientY).e;
      if (est) abrir(est, (rotulos.find(r => r.e.id === est.id) || {}).b);
    }
  };
  const alSalir = e => { if (e.pointerType === 'mouse' && !arrastre) { resaltar(null); canvas.style.cursor = ''; } };
  canvas.addEventListener('pointerdown', alBajar);
  canvas.addEventListener('pointermove', alMover);
  canvas.addEventListener('pointerup', alSoltar);
  canvas.addEventListener('pointercancel', alSoltar);
  canvas.addEventListener('pointerleave', alSalir);

  // ---------- arranque ----------
  if (estado.modo === 'pista') { alScroll(); estado.p = estado.pObj; }
  aplicarEtapa();
  {
    const r = dom.lienzo.getBoundingClientRect();
    ancho = Math.max(1, Math.round(r.width)); alto = Math.max(1, Math.round(r.height));
    ponerCompacto();
    renderer.setSize(ancho, alto, false);
  }
  ro.observe(dom.lienzo);
  renderer.compile(scene, camara);
  dom.carga.remove();
  figura.classList.add('con-3d');
  pintarNiveles();
  pedir();

  return {
    estado: () => ({ ...estado, ancho, alto, rotulos: rotulos.filter(r => r.ver).map(r => r.e.id), tapas: tapas.count, camara: camara.position.toArray() }),
    irA,
    /** qué abriría un toque en (x, y) de pantalla y a qué distancia de la cámara está lo tocado; para las pruebas */
    tocarEn: (x, y) => { const r = estanciaEnPantalla(x, y); return { id: r.e ? r.e.id : null, dist: r.dist }; },
    pintarAhora() { pendiente = false; fotograma(performance.now()); },
    destruir() {
      removeEventListener('scroll', alScroll);
      document.removeEventListener('visibilitychange', alVisibilidad);
      removeEventListener('nayala:densidad', alDensidad);
      reducidoMQ.removeEventListener?.('change', alReducido);
      io.disconnect(); ro.disconnect();
      scene.traverse(o => { if (o.geometry) o.geometry.dispose(); });
      for (const m of materiales.values()) { m.map?.dispose(); m.dispose(); }
      for (const c of nieblas) { c.material.alphaMap?.dispose(); c.material.dispose(); }
      renderer.dispose();
      canvas.remove();
    },
  };
}

/* ---------- geometría (fuera de montar para poder comprobarla en Node) ---------- */
/** uv en metros según la normal dominante: las texturas tienen el mismo tamaño en todas las piezas */
export function uvEnMetros(THREE, geo) {
  const p = geo.attributes.position, n = geo.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    const [u, v] = ax >= ay && ax >= az ? [z, y] : ay >= az ? [x, z] : [x, y];
    uv[2 * i] = u; uv[2 * i + 1] = v;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}
/** prisma del modelo → ExtrudeGeometry colocada (grupo 0: las dos caras del polígono, material m; grupo 1: los
    lados, material mc). El polígono va en (z, y) y se extruye a lo largo de x, de d0 a d1. */
export function prismaGeo(THREE, p) {
  const forma = new THREE.Shape(p.pol.map(([u, v]) => new THREE.Vector2(u, v)));
  for (const h of p.huecos || []) forma.holes.push(new THREE.Path(h.map(([u, v]) => new THREE.Vector2(u, v))));
  const geo = new THREE.ExtrudeGeometry(forma, { depth: p.d1 - p.d0, bevelEnabled: false, curveSegments: 1 });
  // (u, v, w) = (x, y, z) de la forma → (z, y, x) del mundo: girar −90° en y lleva x→z y z→−x
  geo.rotateY(-Math.PI / 2);
  geo.translate(p.d1, 0, 0);
  uvEnMetros(THREE, geo);
  return geo;
}

function leerVar(nombre, reserva) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(nombre).trim();
  return v || reserva;
}
