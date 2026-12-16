# data/ruta.json para la sección «La ruta desde la puerta» (agente Valle; lo pinta Web). Formato en VALLE.md.
#
# Fuentes: GPX oficial del PR-AS 31 (ref/foces-pino-ruayer.gpx, Turismo Asturias), MDT05 del IGN (CC BY 4.0) para
# las curvas y el perfil, OpenStreetMap (ODbL) para ríos, pueblos y picos (ref/raw/valle-osm-*.json).
# Uso: python -I -X utf8 scripts/valle-ruta.py
import sys; sys.dont_write_bytecode = True  # sin __pycache__ en scripts/
import importlib.util, json, math, pathlib, re
import numpy as np
import cv2
from skimage import measure
from scipy import ndimage as nd
_s = importlib.util.spec_from_file_location('vc', pathlib.Path(__file__).with_name('valle-comun.py'))
vc = importlib.util.module_from_spec(_s); _s.loader.exec_module(vc)
R = vc.R

# ---------- el GPX ----------
t = (R / 'ref' / 'foces-pino-ruayer.gpx').read_text(encoding='utf-8')
P = np.array([(float(a), float(b)) for a, b in re.findall(r'lat="([-0-9.]+)"\s+lon="([-0-9.]+)"', t)])
X, Z = vc.loc(P[:, 0], P[:, 1])                       # marco de la casa: x este, z sur
seg = np.hypot(np.diff(X), np.diff(Z)); cum = np.concatenate([[0], np.cumsum(seg)])
L = cum[-1]
ic = int(np.argmin(np.hypot(X, Z)))
print(f'GPX {len(P)} puntos, {L / 1000:.2f} km; la casa en el punto {ic} (a {math.hypot(X[ic], Z[ic]):.0f} m), km {cum[ic] / 1000:.2f}')

# ---------- la caja del mapa: el trazado + 600 m, redondeada a 100 m ----------
M = 600
x0 = math.floor((X.min() - M) / 100) * 100; x1 = math.ceil((X.max() + M) / 100) * 100
z0 = math.floor((Z.min() - M) / 100) * 100; z1 = math.ceil((Z.max() + M) / 100) * 100
ANCHO, ALTO = x1 - x0, z1 - z0
latN, lonO = vc.geo(x0, z0); latS, lonE = vc.geo(x1, z1)
mapa = lambda x, z: (np.asarray(x) - x0, np.asarray(z) - z0)
print(f'caja {ANCHO} × {ALTO} m')


def plana(xs, ys, tol=0.0):
    pts = np.stack([xs, ys], 1).astype(np.float32)
    if tol > 0 and len(pts) > 2:
        pts = cv2.approxPolyDP(pts.reshape(-1, 1, 2), tol, False).reshape(-1, 2)
    return [int(round(v)) for v in pts.reshape(-1)]


mx, my = mapa(X, Z)
trazado = plana(mx, my, 3)

# ---------- perfil: cota del MDT05 cada 10 m por el GPX, mediana de 50 m, una muestra cada 100 m ----------
d10 = np.arange(0, L, 10.0)
xs = np.interp(d10, cum, X); zs = np.interp(d10, cum, Z)
la, lo = vc.geo(xs, zs)
c10 = nd.median_filter(vc.cota(la, lo), size=5, mode='nearest')
km = np.arange(0, L / 1000 + 1e-9, .1)
cota_p = np.interp(km * 1000, d10, c10)
cota_casa = float(np.interp(cum[ic], d10, c10))

# ---------- la variante corta: de la puerta, Foces de Ruayer abajo, a La Paraya (final del GPX) ----------
vx, vy = mx[ic:], my[ic:]
var_c = c10[d10 >= cum[ic]]
variante = {
    'nombre': 'Foces de Ruayer', 'trazado': plana(vx, vy, 3),
    'km': round((L - cum[ic]) / 1000, 2), 'desde': round(cum[ic] / 1000, 2), 'hasta': round(L / 1000, 2),
    'cotaMax': int(round(var_c.max())), 'cotaMin': int(round(var_c.min())),
    'nota': 'De la puerta a La Paraya por las Foces de Ruayer (el final del PR-AS 31) y vuelta por el mismo camino.',
}

# ---------- curvas de nivel del MDT05 cada 50 m (rejilla de 10 m, suavizada 1 celda), simplificadas a 4 m ----------
PASO = 10.0
xs_g, zs_g, alt = vc.rejilla_local(x0, z0, x1, z1, PASO)
alt = nd.gaussian_filter(alt, 1.0)
curvas = []
for cota in range(int(math.ceil(alt.min() / 50) * 50), int(alt.max()) + 1, 50):
    lineas = []
    for c in measure.find_contours(alt, cota):
        if len(c) < 4: continue
        yy, xx = c[:, 0] * PASO, c[:, 1] * PASO           # fila → z (sur), columna → x (este), desde el borde
        lin = plana(xx, yy, 4)
        if len(lin) >= 4: lineas.append(lin)
    if lineas: curvas.append({'cota': cota, 'maestra': cota % 250 == 0, 'lineas': lineas})
print('curvas', len(curvas), 'niveles,', sum(len(c['lineas']) for c in curvas), 'líneas,', sum(len(l) for c in curvas for l in c['lineas']) // 2, 'puntos')

# ---------- ríos (OSM) ----------
rios = {}
osm = json.loads((vc.RAW / 'valle-osm-rios.json').read_text(encoding='utf-8'))
for e in osm['elements']:
    tg = e.get('tags', {})
    if 'waterway' not in tg or not e.get('geometry'): continue
    g = np.array([(p['lat'], p['lon']) for p in e['geometry']])
    gx, gz = mapa(*vc.loc(g[:, 0], g[:, 1]))
    if gx.max() < 0 or gx.min() > ANCHO or gz.max() < 0 or gz.min() > ALTO: continue
    nombre = tg.get('name') or ''
    rios.setdefault((nombre, tg['waterway']), []).append(plana(gx, gz, 3))
rios = [{'nombre': k[0], 'tipo': k[1], 'lineas': v} for k, v in sorted(rios.items(), key=lambda kv: kv[0][1] != 'river')]

# ---------- lugares: inicio, fin, pueblos y picos con nombre dentro de la caja (OSM; cota del MDT05) ----------
lugares = []
def lugar(nombre, tipo, lat, lon, **extra):
    x, z = vc.loc(lat, lon); a, b = mapa(x, z)
    if 0 <= a <= ANCHO and 0 <= b <= ALTO:
        lugares.append({'nombre': nombre, 'tipo': tipo, 'x': int(round(float(a))), 'y': int(round(float(b))),
                        'cota': int(round(float(vc.cota(lat, lon)))), **extra})
lugar('El Pino', 'inicio', P[0, 0], P[0, 1])
lugar('La Paraya', 'fin', P[-1, 0], P[-1, 1])
osm = json.loads((vc.RAW / 'valle-osm-ruayer.json').read_text(encoding='utf-8'))
for e in osm['elements']:
    tg = e.get('tags', {})
    if e['type'] != 'node' or 'name' not in tg: continue
    if tg.get('place') in ('village', 'hamlet') and tg['name'] not in ('La Paraya',):
        lugar(tg['name'], 'pueblo', e['lat'], e['lon'], osm=e['id'])
    elif tg.get('natural') == 'peak' and tg.get('ele'):
        lugar(tg['name'], 'pico', e['lat'], e['lon'], osm=e['id'], ele=round(float(tg['ele'])))
# el pico más alto de la ruta (km y cota), para el perfil
ialto = int(np.argmax(cota_p))

ruta = {
    'fuente': ('Trazado: GPX oficial del PR-AS 31 «Foces del Pino – Foces de Ruayer» (Turismo Asturias). Curvas y perfil: '
               'MDT05 © Instituto Geográfico Nacional (CC BY 4.0). Ríos, pueblos y picos: © colaboradores de OpenStreetMap (ODbL).'),
    'fecha': '2026-12-16',
    'mapa': {'ancho': ANCHO, 'alto': ALTO, 'unidad': 'm', 'norte': 'arriba',
             'caja': {'norte': round(float(latN), 6), 'sur': round(float(latS), 6), 'oeste': round(float(lonO), 6), 'este': round(float(lonE), 6)},
             'nota': 'x = metros al este del borde oeste; y = metros al sur del borde norte (viewBox = 0 0 ancho alto)'},
    'oficial': {'km': 17.9, 'desnivel': 935, 'dificultad': 'muy difícil', 'fuente': 'Ficha oficial del PR-AS 31 (Turismo Asturias), según ref/DATOS-NAYALA.md'},
    'medido': {'km': round(L / 1000, 2), 'cotaMin': int(round(cota_p.min())), 'cotaMax': int(round(cota_p.max())),
               'kmCotaMax': round(float(km[ialto]), 1), 'nota': 'Medido sobre el GPX y el MDT05; para textos, mandan las cifras oficiales.'},
    'trazado': trazado,
    'casa': {'x': int(round(float(mx[ic]))), 'y': int(round(float(my[ic]))), 'km': round(cum[ic] / 1000, 2), 'cota': int(round(cota_casa)),
             'nota': 'Punto del GPX más cercano a la puerta (a 9 m del pin de Booking).'},
    'variante': variante,
    'perfil': {'paso': .1, 'km': [round(float(k), 1) for k in km], 'cota': [int(round(float(c))) for c in cota_p]},
    'curvas': curvas,
    'rios': rios,
    'lugares': lugares,
}
vc.escribe_json(R / 'data' / 'ruta.json', ruta)
print('variante', variante['km'], 'km', variante['cotaMin'], '–', variante['cotaMax'], 'm; lugares', len(lugares))
