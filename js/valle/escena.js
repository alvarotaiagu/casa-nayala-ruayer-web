/* ------------------------------------------------------------------
   «Lo que ve la ventana» · la escena 3D (agente Valle).

   El valle real alrededor de Ruayer: MDT05 y ortofoto PNOA del IGN en dos
   cajas (la grande, 13 × 13 km con los picos y el PR-AS 31 entero; la de
   detalle, lo que cae por la ventana), sin exagerar. La cámara empieza en
   la ventana con el encuadre de la foto 08 (casado en scripts/valle-casar.py)
   y se gira arrastrando; «Desde arriba» sube y orbita la casa.
   El sol y la luna son los de ahora en Ruayer (sol.js); la luz cambia solo
   cuando cambia la hora, y la sombra se rehace en ese mismo fotograma.
   Se pinta solo cuando algo cambia; se para fuera de pantalla.
   Relieve MDT05 y ortofoto PNOA © IGN (CC BY 4.0).
   ------------------------------------------------------------------ */
import * as THREE from '../vendor/three.module.min.js';
import { luz } from './luz.js';
import { sol, luna, instante } from './sol.js';
import * as D from './datos.js';

const pedir = (url, tipo) => fetch(url, { priority: 'low' }).then(r => { if (!r.ok) throw new Error(url + ' ' + r.status); return tipo === 'json' ? r.json() : r.arrayBuffer(); });

/* ---------- el cielo: cúpula con degradado, halo y disco del sol, estrellas ---------- */
const VERT_CIELO = `varying vec3 vDir;
void main() { vDir = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`;
const FRAG_CIELO = `uniform vec3 uCen; uniform vec3 uHor; uniform vec3 uBrillo; uniform vec3 uSol; uniform float uNoche; uniform float uSolVis; uniform float uEstrellas;
varying vec3 vDir;
float hash(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
void main() {
  vec3 d = normalize(vDir); float h = d.y;
  vec3 col = mix(uHor, uCen, pow(smoothstep(-.02, .55, h), .62));
  float sd = max(dot(d, uSol), 0.0);
  col += uBrillo * (pow(sd, 5.0) * .32 + pow(sd, 48.0) * .5) * uSolVis;
  col += vec3(1.0, .93, .82) * smoothstep(.99955, .99975, sd) * 3.0 * step(-.01, uSol.y);
  if (uNoche * uEstrellas > .01) {
    vec3 q = d * 260.0, id = floor(q), f = fract(q) - .5;
    float est = step(.9972, hash(id)) * smoothstep(.22, .0, length(f)) * smoothstep(.0, .18, h);
    col += vec3(.85, .9, 1.0) * est * uNoche * uEstrellas * (.45 + .9 * hash(id + 7.0));
  }
  col = mix(col, uHor * .82, smoothstep(.0, -.12, h));
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

/* la nieve (si se elige): desde ~1.050 m, llena por encima de 1.350, menos en las pendientes fuertes y en el bosque
   cerrado, que asoman. Es una simulación de un día de invierno, no el tiempo de hoy (lo dice el rótulo). */
const GLSL_NIEVE = `
  float lumN = dot(diffuseColor.rgb, vec3(.299, .587, .114));
  float pendN = smoothstep(.6, .86, vNormalMundo.y);
  float bosqueN = smoothstep(.17, .08, lumN) * .6;
  float nieve = uNieve * smoothstep(1050.0, 1350.0, vMundoY) * pendN * (1.0 - bosqueN);
  nieve *= .84 + .16 * fract(sin(dot(floor(vMundoXZ * .3), vec2(12.99, 78.23))) * 43758.5);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.92, .94, .97), clamp(nieve, 0.0, 1.0));
`;

function texturaLuna(fase) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'), r = 50;
  const halo = x.createRadialGradient(64, 64, r * .9, 64, 64, 64);
  halo.addColorStop(0, 'rgba(210,220,255,.28)'); halo.addColorStop(1, 'rgba(210,220,255,0)');
  x.fillStyle = halo; x.fillRect(0, 0, 128, 128);
  x.fillStyle = 'rgba(70,78,98,.55)'; x.beginPath(); x.arc(64, 64, r, 0, Math.PI * 2); x.fill();
  const creciente = fase < .5, k = Math.cos(fase * 2 * Math.PI);
  x.fillStyle = '#eef0ea';
  x.beginPath();
  x.arc(64, 64, r, -Math.PI / 2, Math.PI / 2, !creciente);
  x.ellipse(64, 64, Math.abs(k) * r, r, 0, Math.PI / 2, -Math.PI / 2, (k > 0) === creciente);
  x.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Malla de una rejilla de cotas; `hundir(x, z)` → metros que se hunde ese vértice (para que no se pelee con el detalle). */
function malla(G, hundir) {
  const g = new THREE.PlaneGeometry(G.x1 - G.x0, G.z1 - G.z0, G.nx - 1, G.nz - 1);
  g.rotateX(-Math.PI / 2);
  g.translate((G.x0 + G.x1) / 2, 0, (G.z0 + G.z1) / 2);
  const p = g.attributes.position;
  for (let k = 0; k < p.count; k++) {
    const i = k % G.nx, j = (k / G.nx) | 0;
    let y = G.h[k] / 10 - hundir(p.getX(k), p.getZ(k), i, j);
    p.setY(k, y);
  }
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

function materialValle(map, comun, clave) {
  const m = new THREE.MeshLambertMaterial({ map });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, comun);
    sh.vertexShader = 'varying vec2 vMundoXZ;\nvarying float vMundoY;\nvarying vec3 vNormalMundo;\n' + sh.vertexShader
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n  vec4 wpM = modelMatrix * vec4(transformed, 1.0);\n  vMundoXZ = wpM.xz; vMundoY = wpM.y;\n  vNormalMundo = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = 'uniform float uNieve;\nvarying vec2 vMundoXZ;\nvarying float vMundoY;\nvarying vec3 vNormalMundo;\n' + sh.fragmentShader
      .replace('#include <map_fragment>', '#include <map_fragment>\n' + GLSL_NIEVE);
  };
  m.customProgramCacheKey = () => 'valle-' + clave;
  return m;
}

/**
 * Monta la escena en `lienzo` (un div). Devuelve la API: { modo(m), girar(grados), hora(min), nieve(on), densidad(d), desmontar() }.
 * Avisa con on.cambio({ pose, modo }) y on.rotulos(lista) para el DOM de arranque.js.
 */
export async function crearEscena({ lienzo, rotulosEl, meta, base, version, movil, ligera, reducido, sobria, dia, minuto, on = {} }) {
  const v = version ? '?v=' + version : '';
  const chico = movil || ligera;
  const kk = chico ? 'm' : 'e';
  const Cg = meta.cajas.g, Cd = meta.cajas.d;
  const cargador = new THREE.TextureLoader();
  const tex = url => new Promise((ok, mal) => cargador.load(url, ok, undefined, mal));
  const [bg, bd, og, od] = await Promise.all([
    pedir(base + Cg[kk].bin + v), pedir(base + Cd[kk].bin + v), tex(base + Cg[kk].orto + v), tex(base + Cd[kk].orto + v),
  ]);
  const G = D.rejilla(Cg.caja, Cg[kk], bg), Dd = D.rejilla(Cd.caja, Cd[kk], bd);
  const { alturaEn, enD } = D.funcionAltura(G, Dd);

  /* ---------- renderer ---------- */
  const renderer = new THREE.WebGLRenderer({ antialias: !chico, powerPreference: 'high-performance', alpha: false });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = !ligera;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  const canvas = renderer.domElement;
  canvas.className = 'vv-canvas';
  lienzo.prepend(canvas);
  let dprMax = Math.min(devicePixelRatio || 1, ligera ? 1 : chico ? 1.5 : 1.5), dpr = dprMax;
  renderer.setPixelRatio(dpr);

  for (const t of [og, od]) {
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = Math.min(chico ? 4 : 8, renderer.capabilities.getMaxAnisotropy());
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  }

  // el estado del bucle y del gesto (arriba del todo: los observadores pueden llamar a pedir1 en cuanto se crean)
  let raf = 0, enPantalla = true, visible = !document.hidden, vivo = true, tAnt = 0, lentos = 0, cuadros = 0;
  let arrastrando = false, px0 = 0, py0 = 0, idP = null;
  const escena = new THREE.Scene();
  const camara = new THREE.PerspectiveCamera(55, 1, 4, 45000);

  /* ---------- el terreno ---------- */
  const comun = { uNieve: { value: 0 } };
  const M = 30;   // la grande se hunde 40 m dentro del detalle (con margen), y el detalle baja sus bordes 3 m
  const gGeo = malla(G, (x, z) => (x > Dd.x0 + M && x < Dd.x1 - M && z > Dd.z0 + M && z < Dd.z1 - M ? 40 : 0));
  const dGeo = malla(Dd, (x, z, i, j) => (i === 0 || j === 0 || i === Dd.nx - 1 || j === Dd.nz - 1 ? 3 : 0));
  const mG = materialValle(og, comun, 'g'), mD = materialValle(od, comun, 'd');
  mD.polygonOffset = true; mD.polygonOffsetFactor = -1; mD.polygonOffsetUnits = -1;
  const terrenoG = new THREE.Mesh(gGeo, mG), terrenoD = new THREE.Mesh(dGeo, mD);
  for (const t of [terrenoG, terrenoD]) { t.receiveShadow = true; t.castShadow = true; t.matrixAutoUpdate = false; escena.add(t); }

  /* ---------- el PR-AS 31: una cinta sobre el terreno (se desvanece cerca de la cámara) ---------- */
  const R = meta.ruta.xz, n = R.length / 2, ANCHO_CINTA = chico ? 16 : 12;
  const pos = new Float32Array(n * 2 * 3), idx = [];
  for (let k = 0; k < n; k++) {
    const a = Math.max(0, k - 1), b = Math.min(n - 1, k + 1);
    let tx = R[b * 2] - R[a * 2], tz = R[b * 2 + 1] - R[a * 2 + 1]; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
    const x = R[k * 2], z = R[k * 2 + 1];
    for (let s = 0; s < 2; s++) {
      const sg = s ? 1 : -1, px = x - tz * sg * ANCHO_CINTA / 2, pz = z + tx * sg * ANCHO_CINTA / 2;
      pos.set([px, alturaEn(px, pz) + 3, pz], (k * 2 + s) * 3);
    }
    if (k < n - 1) { const o = k * 2; idx.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); }
  }
  const cGeo = new THREE.BufferGeometry();
  cGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); cGeo.setIndex(idx);
  const cMat = new THREE.MeshBasicMaterial({ color: '#E0306C', transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  cMat.onBeforeCompile = sh => {
    sh.vertexShader = 'varying float vDistC;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  vDistC = -mvPosition.z;');
    sh.fragmentShader = 'varying float vDistC;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\n  gl_FragColor.a *= smoothstep(60.0, 220.0, vDistC);');
  };
  const cinta = new THREE.Mesh(cGeo, cMat);
  cinta.renderOrder = 2; cinta.frustumCulled = false;
  escena.add(cinta);

  /* ---------- cielo, luces y niebla ---------- */
  const u = {
    uCen: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uBrillo: { value: new THREE.Color() },
    uSol: { value: new THREE.Vector3(0, 1, 0) }, uNoche: { value: 0 }, uSolVis: { value: 1 }, uEstrellas: { value: sobria ? 0 : 1 },
  };
  const cupula = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24),
    new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT_CIELO, fragmentShader: FRAG_CIELO, side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false }));
  cupula.scale.setScalar(30000); cupula.frustumCulled = false; cupula.renderOrder = -1;
  escena.add(cupula);
  const lunaMat = new THREE.SpriteMaterial({ transparent: true, depthWrite: false, fog: false, toneMapped: false });
  const lunaS = new THREE.Sprite(lunaMat); lunaS.scale.setScalar(900); escena.add(lunaS);
  let faseHecha = -1;

  const luzSol = new THREE.DirectionalLight(0xffffff, 2);
  luzSol.castShadow = renderer.shadowMap.enabled;
  const tam = chico ? 2048 : 4096;
  luzSol.shadow.mapSize.set(tam, tam);
  Object.assign(luzSol.shadow.camera, { left: -9500, right: 9500, top: 9500, bottom: -9500, near: 2000, far: 45000 });
  luzSol.shadow.camera.updateProjectionMatrix();
  luzSol.shadow.bias = -.0002; luzSol.shadow.normalBias = chico ? 14 : 8;
  const centro = new THREE.Vector3((G.x0 + G.x1) / 2, 1200, (G.z0 + G.z1) / 2);
  luzSol.target.position.copy(centro);
  escena.add(luzSol, luzSol.target);
  const hemi = new THREE.HemisphereLight(0xbfd2e8, 0x4a4030, 1);
  escena.add(hemi);
  escena.fog = new THREE.FogExp2(0xcfdde8, 6e-5);
  const srgb = (c, rgb) => c.setRGB(rgb[0], rgb[1], rgb[2], THREE.SRGBColorSpace);
  const dirV = (az, alt) => new THREE.Vector3(...D.direccion(az, alt));

  const dirLuna = new THREE.Vector3(0, -1, 0);
  let horaMin = minuto, nieveOn = false, nieveT = 0, luzPendiente = true, ultimoCielo = null;
  /** Pone el cielo de la hora; la dirección de la luz y la sombra, SOLO aquí y en el mismo fotograma. */
  function ponerCielo() {
    const t = instante(dia, horaMin), so = sol(t), lu = luna(t), L = luz(so.alt);
    const dSol = dirV(so.az, so.alt), dLuna = dirV(lu.az, lu.alt);
    srgb(u.uCen.value, L.cen); srgb(u.uHor.value, L.hor); srgb(u.uBrillo.value, L.brillo);
    u.uSol.value.copy(dSol); u.uNoche.value = L.noche;
    u.uSolVis.value = Math.min(1, Math.max(0, (so.alt + 8) / 8));
    escena.fog.color.copy(u.uHor.value).multiplyScalar(.9);
    escena.fog.density = 5.5e-5 * (1 + .6 * L.noche);
    renderer.toneMappingExposure = L.exp;
    const deLuna = so.alt < -4 && lu.alt > 2;
    const dLuz = deLuna ? dLuna : (so.alt > -2 ? dSol : dLuna);
    srgb(luzSol.color, deLuna ? [.66, .74, .92] : L.sol);
    luzSol.intensity = deLuna ? .12 + .38 * lu.fraccion : L.i;
    luzSol.position.copy(dLuz).multiplyScalar(22000).add(centro);
    // sin sombra con la luz a menos de ~4° (se estira kilómetros y barre el valle)
    luzSol.castShadow = renderer.shadowMap.enabled && luzSol.intensity > .08 && dLuz.y > .07;
    renderer.shadowMap.needsUpdate = true;
    srgb(hemi.color, L.hc); srgb(hemi.groundColor, L.hs);
    hemi.intensity = L.hi * (1.8 + .8 * L.noche);
    lunaS.visible = lu.alt > -2 && L.noche > .05;
    dirLuna.copy(dLuna);
    lunaMat.opacity = Math.min(1, L.noche * 1.4);
    const f = Math.round(lu.fase * 40) / 40;
    if (f !== faseHecha) { lunaMat.map?.dispose(); lunaMat.map = texturaLuna(f); lunaMat.needsUpdate = true; faseHecha = f; }
    ultimoCielo = { so, lu };
  }

  /* ---------- la cámara: pose actual, destino y el gesto ---------- */
  const poseV = D.poseVentana(meta, alturaEn);
  let modo = 'ventana';
  let pose = { ...poseV }, desde = null, hacia = null, tAnim = 0, durAnim = 1;
  let giroV = 0;   // inercia
  const arriba = { rumbo: poseV.rumbo };
  function aplicarPose(p) {
    camara.position.set(...p.pos);
    const { f, u: up } = D.ejes(p);
    camara.up.set(...up);
    camara.lookAt(p.pos[0] + f[0], p.pos[1] + f[1], p.pos[2] + f[2]);
    const asp = (lienzo.clientWidth || 1) / (lienzo.clientHeight || 1);
    camara.aspect = asp;
    camara.fov = D.fovVertical(p.hfov, asp);
    camara.near = modo === 'ventana' ? 4 : 40;
    camara.updateProjectionMatrix();
    lunaS.position.copy(dirLuna).multiplyScalar(26000).add(camara.position);
  }
  const suave = t => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  function irA(p, dur = 1.6) {
    if (reducido || dur === 0) { pose = p; desde = hacia = null; pedir1(); return; }
    desde = { ...pose, pos: pose.pos.slice() }; hacia = p; tAnim = 0; durAnim = dur; pedir1();
  }
  function poseModo() { return modo === 'ventana' ? { ...poseV, rumbo: pose.rumbo, elev: pose.elev } : D.poseArriba(arriba.rumbo, alturaEn, { dist: chico ? 4000 : 3600 }); }

  /* ---------- rótulos (DOM): picos, lugares y la casa ---------- */
  const rot = [];
  const hazRotulo = (o, clase, texto, sub) => {
    const el = document.createElement('span');
    el.className = 'vv-rotulo ' + clase;
    el.innerHTML = `<b></b>${sub ? '<small></small>' : ''}`;
    el.querySelector('b').textContent = texto;
    if (sub) el.querySelector('small').textContent = sub;
    rotulosEl.append(el);
    rot.push({ el, x: o.x, y: o.y, z: o.z, clase, prioridad: o.prioridad || 1, visto: false, px: null });
  };
  for (const p of meta.picos) if (p.enCaja !== false) hazRotulo({ x: p.x, z: p.z, y: p.y + 6, prioridad: p.prioridad }, 'pico', p.nombre, p.ele ? D.fmtCota(p.ele) : null);
  // las foces, a 90 m sobre el cauce: el fondo de la garganta no se ve desde casi ningún sitio
  for (const l of meta.lugares) hazRotulo({ x: l.x, z: l.z, y: alturaEn(l.x, l.z) + (l.tipo === 'foces' ? 90 : 8), prioridad: l.tipo === 'foces' ? 1 : 2 }, l.tipo, l.nombre);
  hazRotulo({ x: 0, z: 0, y: alturaEn(0, 0) + 10, prioridad: 1 }, 'casa', 'Casa Nayala');
  let sobriaOn = !!sobria;
  rotulosEl.classList.toggle('vv-sobria', sobriaOn);

  let ultVis = 0;
  function colocarRotulos(forzarVis) {
    const W = lienzo.clientWidth, H = lienzo.clientHeight;
    const pr = D.proyector({ ...pose, pos: pose.pos }, W, H);
    const ahoraT = performance.now(), toca = forzarVis || ahoraT - ultVis > 220;
    if (toca) ultVis = ahoraT;
    const ojo = pose.pos;
    const usados = [];
    const orden = rot.slice().sort((a, b) => a.prioridad - b.prioridad);
    for (const r of orden) {
      const p = pr(r.x, r.y, r.z);
      let ver = !!p && p[0] > -40 && p[0] < W + 40 && p[1] > 8 && p[1] < H + 10;
      if (r.clase === 'casa' && modo === 'ventana') ver = false;
      if (r.clase === 'pueblo' && modo === 'ventana') ver = false;
      if (ver && r.prioridad > 1 && modo === 'ventana') ver = r.visto;
      if (ver && toca) r.visto = D.seVe(ojo, r.x, r.y, r.z, alturaEn, modo === 'ventana' ? 2 : 10);
      if (ver) ver = r.visto;
      // sin choques: el de más prioridad gana; los otros esperan
      if (ver) {
        r.w = r.w || (r.el.firstChild.offsetWidth || 90) + 8;
        // la caja no se sale por los lados ni se mete bajo el marco de la ventana; el trazo sigue en el sitio
        const m = modo === 'ventana' ? Math.min(46, Math.max(20, W * .032)) + 4 : 8;
        const w = r.w, h = r.clase === 'pico' && !sobriaOn ? 42 : 28;
        const cx = Math.min(Math.max(p[0], m + w / 2), W - m - w / 2), x0 = cx - w / 2, y0 = p[1] - h - 14;
        if (usados.some(c => x0 < c[2] && x0 + w > c[0] && y0 < c[3] && y0 + h > c[1])) ver = false;
        else { usados.push([x0, y0, x0 + w, y0 + h]); r.dx = cx - p[0]; }
      }
      r.el.classList.toggle('vv-visible', ver);
      if (ver) { r.el.style.transform = `translate3d(${p[0].toFixed(1)}px, ${p[1].toFixed(1)}px, 0)`; r.el.style.setProperty('--dx', `${(r.dx || 0).toFixed(1)}px`); }
    }
  }

  /* ---------- tamaño y calidad ---------- */
  let W0 = 0, H0 = 0;
  function medir() {
    const W = lienzo.clientWidth, H = lienzo.clientHeight;
    if (!W || !H || (W === W0 && H === H0)) return;
    W0 = W; H0 = H;
    renderer.setSize(W, H, false);
    pedir1();
  }
  const ro = new ResizeObserver(medir); ro.observe(lienzo);

  const Q = new URLSearchParams(location.search), verFps = Q.has('fps');
  let fpsEl = null, marcas = [];
  if (verFps) { fpsEl = document.createElement('output'); fpsEl.className = 'vv-fps'; lienzo.append(fpsEl); }

  /* ---------- el bucle: solo cuando algo cambia ---------- */
  function pedir1() { if (!raf && vivo && enPantalla && visible) raf = requestAnimationFrame(cuadro); }
  function cuadro(t) {
    raf = 0;
    const dt = tAnt ? Math.min(.1, (t - tAnt) / 1000) : 1 / 60; tAnt = t;
    let sigue = false;
    if (hacia) {
      tAnim = Math.min(1, tAnim + dt / durAnim);
      pose = D.mezclaPose(desde, hacia, suave(tAnim));
      // al subir, la altura va por delante (y al bajar, por detrás): la cámara no atraviesa la ladera de detrás
      const sube = hacia.pos[1] > desde.pos[1], ty = sube ? 1 - Math.pow(1 - tAnim, 3) : Math.pow(tAnim, 3);
      pose.pos[1] = desde.pos[1] + (hacia.pos[1] - desde.pos[1]) * ty;
      if (tAnim < 1) pose.pos[1] = Math.max(pose.pos[1], alturaEn(pose.pos[0], pose.pos[2]) + (tAnim > .92 && !sube ? 2 : 25));
      if (tAnim >= 1) { pose = hacia; hacia = desde = null; } else sigue = true;
    }
    if (Math.abs(giroV) > .01 && !arrastrando) {
      girarYa(giroV * dt * 60); giroV *= Math.pow(.86, dt * 60); sigue = true;
    } else if (!arrastrando) giroV = 0;
    if (nieveT !== (nieveOn ? 1 : 0)) {
      nieveT = reducido ? (nieveOn ? 1 : 0) : Math.min(1, Math.max(0, nieveT + (nieveOn ? 1 : -1) * dt / .9));
      comun.uNieve.value = nieveT; sigue = true;
    }
    if (luzPendiente) { ponerCielo(); luzPendiente = false; }
    aplicarPose(pose);
    renderer.render(escena, camara);
    colocarRotulos(!sigue);
    on.cambio && on.cambio({ pose, modo });
    // calidad automática: si van muchos cuadros lentos seguidos en movimiento, baja la resolución
    if (sigue || arrastrando) {
      cuadros++;
      if (dt > 1 / 34) lentos++;
      if (cuadros >= 40) {
        if (lentos > 24 && dpr > .75) { dpr = Math.max(.75, dpr - .35); renderer.setPixelRatio(dpr); W0 = 0; medir(); }
        cuadros = lentos = 0;
      }
    }
    if (verFps) {
      marcas.push(t); while (marcas.length && t - marcas[0] > 1000) marcas.shift();
      fpsEl.textContent = `${marcas.length} fps · dpr ${dpr.toFixed(2)}`;
      sigue = true;
    }
    if (sigue || arrastrando) pedir1(); else tAnt = 0;
  }

  /* ---------- el gesto: arrastrar a los lados gira (touch-action: pan-y deja bajar la página) ---------- */
  function girarYa(grados, delev = 0) {
    if (hacia) { pose = hacia; hacia = desde = null; }
    if (modo === 'ventana') {
      pose = { ...pose, rumbo: (pose.rumbo + grados + 360) % 360, elev: Math.max(-25, Math.min(40, pose.elev + delev)) };
    } else {
      arriba.rumbo = (arriba.rumbo + grados + 360) % 360;
      pose = D.poseArriba(arriba.rumbo, alturaEn, { dist: chico ? 4000 : 3600 });
    }
    on.gesto && on.gesto();
    pedir1();
  }
  canvas.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    arrastrando = true; idP = e.pointerId; px0 = e.clientX; py0 = e.clientY; giroV = 0;
    canvas.setPointerCapture(e.pointerId);
    lienzo.classList.add('vv-arrastra');
  });
  canvas.addEventListener('pointermove', e => {
    if (!arrastrando || e.pointerId !== idP) return;
    const dx = e.clientX - px0, dy = e.clientY - py0; px0 = e.clientX; py0 = e.clientY;
    const k = (pose.hfov / (lienzo.clientWidth || 800));          // grados por píxel: lo de debajo del dedo se queda debajo
    const g = -dx * k;
    giroV = giroV * .5 + g * .5;
    girarYa(g, e.pointerType === 'mouse' && modo === 'ventana' ? dy * k : 0);
  });
  const soltar = e => {
    if (!arrastrando || (e && e.pointerId !== idP)) return;
    arrastrando = false; lienzo.classList.remove('vv-arrastra');
    if (reducido) giroV = 0;
    pedir1();
  };
  canvas.addEventListener('pointerup', soltar);
  canvas.addEventListener('pointercancel', soltar);
  canvas.addEventListener('lostpointercapture', soltar);
  canvas.tabIndex = 0;
  canvas.setAttribute('role', 'img');
  canvas.addEventListener('keydown', e => {
    const k = { ArrowLeft: -6, ArrowRight: 6 }[e.key];
    if (k == null) return;
    e.preventDefault();
    girarYa(k);
  });

  /* ---------- pausa fuera de pantalla y con la pestaña oculta ---------- */
  const io = new IntersectionObserver(es => { enPantalla = es[es.length - 1].isIntersecting; if (enPantalla) pedir1(); }, { rootMargin: '120px 0px' });
  io.observe(lienzo);
  const visib = () => { visible = !document.hidden; if (visible) pedir1(); };
  document.addEventListener('visibilitychange', visib);
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); on.perdido && on.perdido(); });

  /* ---------- primer cuadro: compilar y subir texturas antes de enseñar ---------- */
  ponerCielo(); luzPendiente = false;
  aplicarPose(pose);
  medir();
  if (renderer.compileAsync) await renderer.compileAsync(escena, camara);
  renderer.initTexture?.(og); renderer.initTexture?.(od);
  renderer.render(escena, camara);
  colocarRotulos(true);

  return {
    canvas,
    modo(m) {
      if (m === modo) return;
      modo = m;
      if (m === 'arriba') arriba.rumbo = pose.rumbo;
      irA(poseModo(), m === 'arriba' ? 2.2 : 1.8);
    },
    volverAlEncuadre() { modo = 'ventana'; irA({ ...poseV }, 1.2); },
    hora(min) { horaMin = min; luzPendiente = true; pedir1(); },
    nieve(on1) { nieveOn = !!on1; pedir1(); },
    densidad(d) { sobriaOn = d === 'sobria'; u.uEstrellas.value = sobriaOn ? 0 : 1; rotulosEl.classList.toggle('vv-sobria', sobriaOn); pedir1(); },
    cielo: () => ultimoCielo,
    alturaEn,
    desmontar() {
      vivo = false; cancelAnimationFrame(raf); ro.disconnect(); io.disconnect();
      document.removeEventListener('visibilitychange', visib);
      escena.traverse(o => { o.geometry?.dispose(); if (o.material) [].concat(o.material).forEach(m => { m.map?.dispose(); m.dispose(); }); });
      renderer.dispose(); canvas.remove(); rotulosEl.textContent = '';
    },
  };
}
