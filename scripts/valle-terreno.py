# Los datos de «Lo que ve la ventana» en 3D (agente Valle): relieve, ortofoto, picos, ruta y horizonte.
#
# Salen:
#   img/valle3d/alturas-{g,d}-{e,m}.bin   cotas en decímetros (Uint16, fila 0 = norte) de la caja grande (g) y del
#                                         detalle de la vista (d), en escritorio (e) y en móvil o ?ligera (m)
#   img/valle3d/orto-{g,d}-{e,m}.webp     ortofoto PNOA de cada caja (norte arriba)
#   data/valle.json                       la casa, la cámara de la foto 08, las cajas, picos y rótulos, el PR-AS 31
#   data/valle-horizonte.json             el horizonte desde la ventana por capas de distancia (plan B 2D)
#
# Marco: el de scripts/valle-comun.py (origen en la casa, x este, z sur, y = cota real en metros, sin exagerar).
# La caja grande abarca los picos de alrededor y el PR-AS 31 entero; la de detalle, lo que se ve por la ventana
# (rumbo 192° ± 40°, hasta la cresta del Picu Barreru) con la ortofoto más fina.
#
# Fuentes: MDT05 y ortofoto PNOA máxima actualidad © Instituto Geográfico Nacional (CC BY 4.0); picos y pueblos
# © colaboradores de OpenStreetMap (ODbL), con la cota comprobada contra el MDT05; GPX oficial del PR-AS 31.
# Uso: python -I -X utf8 scripts/valle-terreno.py
import sys; sys.dont_write_bytecode = True  # sin __pycache__ en scripts/
import importlib.util, json, math, pathlib, re, io
import numpy as np
from PIL import Image, ImageEnhance
from scipy import ndimage as nd
Image.MAX_IMAGE_PIXELS = None
_s = importlib.util.spec_from_file_location('vh', pathlib.Path(__file__).with_name('valle-horizonte.py'))
vh = importlib.util.module_from_spec(_s); _s.loader.exec_module(vh)
vc = vh.vc
R = vc.R
OUT = R / 'img' / 'valle3d'; OUT.mkdir(parents=True, exist_ok=True)

# ---------- la cámara de la foto 08 (scripts/valle-casar.py en el pin, ojo a 6 m; ver VALLE.md) ----------
OJO = 6.0
CAMARA = {'rumbo': 192.4, 'cabeceo': 10.0, 'alabeo': -0.5, 'hfov': 69.0}

# ---------- las cajas (x0, z0, x1, z1) en metros desde la casa; paso de la malla en escritorio y en móvil ----------
CAJAS = {
    'g': {'caja': (-6000, -7000, 7000, 6000), 'paso': (20, 40), 'orto': (2048, 1024)},
    'd': {'caja': (-2400, -1000, 1600, 4200), 'paso': (8, 16), 'orto': ((2048, 2662), (1024, 1331))},
}


def cotas(caja, paso):
    x0, z0, x1, z1 = caja
    xs, zs, alt = vc.rejilla_local(x0, z0, x1, z1, paso)
    assert np.isfinite(alt).all(), 'hay huecos en el MDT'
    return alt


def orto(clave, caja, tam):
    """PNOA por WMS en EPSG:4326 con la caja exacta (el marco local es lineal en lat/lon: la imagen casa sin deformar)."""
    x0, z0, x1, z1 = caja
    latN, lonO = vc.geo(x0, z0); latS, lonE = vc.geo(x1, z1)
    W, H = tam
    url = ('https://www.ign.es/wms-inspire/pnoa-ma?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=OI.OrthoimageCoverage&STYLES='
           f'&CRS=EPSG:4326&BBOX={float(latS):.6f},{float(lonO):.6f},{float(latN):.6f},{float(lonE):.6f}&WIDTH={W}&HEIGHT={H}&FORMAT=image/jpeg')
    d = vc.baja(url, vc.FUENTE / f'pnoa-{clave}-{W}x{H}.jpg', minimo=50_000, timeout=300)
    return Image.open(io.BytesIO(d)).convert('RGB')


meta = {'fecha': '2026-12-16', 'cajas': {}}
for k, c in CAJAS.items():
    x0, z0, x1, z1 = c['caja']
    ent = {'caja': list(c['caja'])}
    for i, sufijo in enumerate(('e', 'm')):
        paso = c['paso'][i]
        alt = cotas(c['caja'], paso)
        nz, nx = alt.shape
        (OUT / f'alturas-{k}-{sufijo}.bin').write_bytes(np.round(alt * 10).astype('<u2').tobytes())
        ent[sufijo] = {'nx': int(nx), 'nz': int(nz), 'paso': paso, 'bin': f'alturas-{k}-{sufijo}.bin', 'orto': f'orto-{k}-{sufijo}.webp'}
        print(k, sufijo, nx, 'x', nz, 'cotas', round(float(alt.min())), '–', round(float(alt.max())))
    # la ortofoto: se pide grande una vez y se reduce
    tam = c['orto'][0] if isinstance(c['orto'][0], tuple) else (c['orto'][0], c['orto'][0])
    tam_m = c['orto'][1] if isinstance(c['orto'][1], tuple) else (c['orto'][1], c['orto'][1])
    im = orto(k, c['caja'], tam)
    # la PNOA viene algo apagada y verdosa-amarilla: un punto de contraste y de color (igual en las dos)
    im = ImageEnhance.Contrast(im).enhance(1.06)
    im = ImageEnhance.Color(im).enhance(1.05)
    im.save(OUT / f'orto-{k}-e.webp', quality=78, method=6)
    im.resize(tam_m, Image.LANCZOS).save(OUT / f'orto-{k}-m.webp', quality=80, method=6)
    meta['cajas'][k] = ent

# ---------- la casa ----------
suelo = float(vc.cota(np.array([vc.LAT0]), np.array([vc.LON0]))[0])
meta['casa'] = {'lat': vc.LAT0, 'lon': vc.LON0, 'suelo': round(suelo, 1), 'ojo': OJO,
                'nota': 'Pin de Booking; parcela sin comprobar (Catastro caído el 2026-12-16). Ver VALLE.md.'}
meta['camara'] = {**CAMARA, 'nota': 'Casada con la silueta del cielo de la foto 08 (scripts/valle-casar.py).'}

# ---------- picos y rótulos ----------
osm = json.loads((vc.RAW / 'valle-osm-ruayer.json').read_text(encoding='utf-8'))
nodos = {e['id']: e for e in osm['elements'] if e['type'] == 'node'}
# los de ENCARGO (nombres de OSM) y los que se ven por la ventana; prioridad 1 = siempre, 2 = si cabe
QUIERO = {'Pico Peñas del Faro': 1, 'Picu Xexia': 1, 'La Fitona': 1, 'Pico Llastres': 1, 'Picu Barreru': 1,
          'Peña Melera': 1, 'Picu Raibona': 1, 'Pico Huevo': 2, 'Pico Nogales': 2, 'Bustrael': 2, 'Pico Morala': 2,
          'Pico Cueto': 2, 'Brañacaballo': 2}
az, el, dist, _, (dd, EL) = vh.horizonte(vc.LAT0, vc.LON0, OJO, paso_az=.1, max_km=30)
oj = suelo + OJO
picos, vistos = [], set()
gx0, gz0, gx1, gz1 = CAJAS['g']['caja']
for e in osm['elements']:
    t = e.get('tags', {})
    if e['type'] != 'node' or t.get('natural') != 'peak' or t.get('name') not in QUIERO: continue
    x, z = (float(v) for v in vc.loc(e['lat'], e['lon']))
    if not (gx0 + 200 < x < gx1 - 200 and gz0 + 200 < z < gz1 - 200): continue
    if t['name'] == 'Peña Melera' and not t.get('ele'): continue          # hay dos con ese nombre: el de la cota
    if t['name'] == 'Pico Cueto' and not t.get('ele'): continue
    h = float(vc.cota(e['lat'], e['lon']))
    d = math.hypot(x, z); a = math.degrees(math.atan2(x, -z)) % 360
    ang = math.degrees(math.atan2(h - oj - d * d / (2 * vh.R_EF), d)); hz = float(np.interp(a, az, el, period=360))
    ele = round(float(t['ele'])) if t.get('ele') else round(h)
    if abs(ele - h) > 25: print('  ojo: cota OSM y MDT no casan', t['name'], ele, round(h))
    if t['name'] in vistos: continue
    vistos.add(t['name'])
    picos.append({'nombre': t['name'], 'ele': ele, 'x': round(x), 'z': round(z), 'y': round(h, 1), 'osm': e['id'],
                  'prioridad': QUIERO[t['name']], 'rumbo': round(a, 1), 'km': round(d / 1000, 2),
                  'desdeVentana': bool(ang >= hz - .15)})
# y los demás picos con nombre que se ven desde la ventana (para rotular el horizonte; cota de OSM o, si no la trae,
# ninguna: no se rotula una cota que no esté publicada)
for e in osm['elements']:
    t = e.get('tags', {})
    if e['type'] != 'node' or t.get('natural') != 'peak' or not t.get('name') or t['name'] in vistos: continue
    x, z = (float(v) for v in vc.loc(e['lat'], e['lon']))
    d = math.hypot(x, z)
    if d > 25000: continue
    h = float(vc.cota(e['lat'], e['lon'])); a = math.degrees(math.atan2(x, -z)) % 360
    ang = math.degrees(math.atan2(h - oj - d * d / (2 * vh.R_EF), d)); hz = float(np.interp(a, az, el, period=360))
    if ang < hz - .15: continue
    vistos.add(t['name'])
    dentro_caja = gx0 + 200 < x < gx1 - 200 and gz0 + 200 < z < gz1 - 200
    picos.append({'nombre': t['name'], 'ele': round(float(t['ele'])) if t.get('ele') else None, 'x': round(x), 'z': round(z), 'y': round(h, 1),
                  'osm': e['id'], 'prioridad': 2, 'rumbo': round(a, 1), 'km': round(d / 1000, 2), 'desdeVentana': True,
                  'enCaja': dentro_caja})
picos.sort(key=lambda p: -(p['ele'] or p['y']))
for p in picos: print(f"  {p['nombre']:22s} {p['ele']} m (MDT {p['y']:.0f})  rumbo {p['rumbo']:5.1f}  {p['km']} km  {'se ve' if p['desdeVentana'] else 'tapado'}")
faltan = set(QUIERO) - vistos
if faltan: print('  sin encontrar en la caja:', faltan)

# ---------- el PR-AS 31 (GPX) en el marco, cada ~8 m, y los rótulos de lugares ----------
t = (R / 'ref' / 'foces-pino-ruayer.gpx').read_text(encoding='utf-8')
P = np.array([(float(a), float(b)) for a, b in re.findall(r'lat="([-0-9.]+)"\s+lon="([-0-9.]+)"', t)])
X, Z = vc.loc(P[:, 0], P[:, 1])
cum = np.concatenate([[0], np.cumsum(np.hypot(np.diff(X), np.diff(Z)))])
s = np.arange(0, cum[-1], 8.0)
rx, rz = np.interp(s, cum, X), np.interp(s, cum, Z)
ic = int(np.argmin(np.hypot(X, Z)))
def en_km(k):
    i = int(np.searchsorted(s, k * 1000)); i = min(i, len(s) - 1)
    return round(float(rx[i])), round(float(rz[i]))
lugares = []
for nombre, tipo in (('Ruayer', 'pueblo'), ('Casomera', 'pueblo'), ('La Paraya', 'pueblo'), ('Yananzanes', 'pueblo')):
    n = next((e for e in osm['elements'] if e['type'] == 'node' and e.get('tags', {}).get('name') == nombre and e['tags'].get('place')), None)
    if n:
        x, z = (float(v) for v in vc.loc(n['lat'], n['lon']))
        if nombre == 'La Paraya': x, z = float(X[-1]), float(Z[-1])         # el final del GPX (a 30 m del nodo)
        lugares.append({'nombre': nombre, 'tipo': tipo, 'x': round(x), 'z': round(z)})
lugares.append({'nombre': 'El Pino', 'tipo': 'pueblo', 'x': round(float(X[0])), 'z': round(float(Z[0])), 'nota': 'Inicio del GPX'})
# las foces: a media garganta por el trazado (deducido del nombre de la ruta y del relieve; ver VALLE.md)
kc = cum[ic] / 1000
lugares.append({'nombre': 'Foces de Ruayer', 'tipo': 'foces', 'x': en_km((kc + cum[-1] / 1000) / 2)[0], 'z': en_km((kc + cum[-1] / 1000) / 2)[1]})
lugares.append({'nombre': 'Foces del Pino', 'tipo': 'foces', 'x': en_km(2.4)[0], 'z': en_km(2.4)[1]})

meta['picos'] = picos
meta['lugares'] = lugares
meta['ruta'] = {'nombre': 'PR-AS 31', 'paso': 8, 'casa': int(np.searchsorted(s, cum[ic])),
                'xz': [int(round(float(v))) for p in zip(rx, rz) for v in p]}
meta['creditos'] = 'Relieve MDT05 y ortofoto PNOA © Instituto Geográfico Nacional (CC BY 4.0) · Picos y pueblos © colaboradores de OpenStreetMap · PR-AS 31: GPX oficial (Turismo Asturias)'
vc.escribe_json(R / 'data' / 'valle.json', meta)

# ---------- el horizonte desde la ventana por capas (plan B): el máximo de cada banda de distancia ----------
BANDAS = [(25, 900), (900, 2800), (2800, 30000)]
capas = []
for b0, b1 in BANDAS:
    m = (dd >= b0) & (dd < b1)
    capas.append([round(float(v), 2) for v in EL[:, m].max(1)[::2]])     # cada 0,2°
vc.escribe_json(R / 'data' / 'valle-horizonte.json', {
    'paso': .2, 'ojo': OJO, 'suelo': round(suelo, 1), 'bandas': BANDAS,
    'capas': capas, 'camara': CAMARA,
    'picos': [{k: p[k] for k in ('nombre', 'ele', 'rumbo', 'km', 'desdeVentana')} | {
        'elev': round(math.degrees(math.atan2(p['y'] - oj - (p['km'] * 1000) ** 2 / (2 * vh.R_EF), p['km'] * 1000)), 2)} for p in picos],
    'fuente': 'MDT05 y MDT25 © IGN (CC BY 4.0), curvatura y refracción normal; picos de OpenStreetMap',
})
for f in sorted(OUT.iterdir()): print(f'  {f.name:22s} {f.stat().st_size // 1024:6d} KB')
