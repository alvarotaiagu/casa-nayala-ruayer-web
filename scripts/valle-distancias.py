# data/distancias.json para «Alrededor» (agente Valle; lo pinta Web): en coche desde la casa, con OSRM.
#
# Los destinos se buscan en Nominatim (OSM) con una pausa de 1,2 s, y la ruta con el servidor público de OSRM
# (router.project-osrm.org, perfil coche). Crudo en ref/raw/valle-nominatim-*.json y ref/raw/valle-osrm-*.json.
# Comprueba cada ruta: velocidad media entre 25 y 95 km/h y que la distancia por carretera no pase de 2,6 veces la
# recta (aquí las carreteras bajan al valle del Aller y vuelven a subir); si no, lo dice y no la escribe.
# Uso: python -I -X utf8 scripts/valle-distancias.py
import sys; sys.dont_write_bytecode = True  # sin __pycache__ en scripts/
import importlib.util, json, math, pathlib, time, urllib.parse
_s = importlib.util.spec_from_file_location('vc', pathlib.Path(__file__).with_name('valle-comun.py'))
vc = importlib.util.module_from_spec(_s); _s.loader.exec_module(vc)

DESDE = {'nombre': 'Casa Nayala (Ruayer)', 'lat': vc.LAT0, 'lon': vc.LON0}
# nombre en la web, tipo, búsqueda en Nominatim (o coordenadas fijas con su fuente)
SITIOS = [
    ('Cabañaquinta', 'pueblo', 'Cabañaquinta, Aller, Asturias'),
    ('Felechosa', 'pueblo', 'Felechosa, Aller, Asturias'),
    ('Pola de Lena', 'pueblo', 'La Pola, Lena, Asturias'),
    ('Oviedo', 'ciudad', 'Oviedo, Asturias'),
    ('Gijón', 'ciudad', 'Gijón, Asturias'),
    ('Estación de Fuentes de Invierno', 'esqui', 'Fuentes de Invierno, Aller'),
    # Al punto de Nominatim de la estación (sector Cebolledo) OSRM llega por las pistas del PR-AS 31 (17 km en 2 h) o,
    # forzado por Felechosa, dando la vuelta por León (111 km). Se mide al Puerto de San Isidro, que es donde está la
    # estación al subir desde Aller por la AS-112 (las pistas salen del puerto).
    ('Estación de San Isidro', 'esqui', 'Puerto de San Isidro, León'),
    ('Aeropuerto de Asturias', 'aeropuerto', 'Aeropuerto de Asturias'),
]


def nominatim(q, clave):
    url = 'https://nominatim.openstreetmap.org/search?' + urllib.parse.urlencode({'q': q, 'format': 'jsonv2', 'limit': 3, 'countrycodes': 'es'})
    p = vc.RAW / f'valle-nominatim-{clave}.json'
    nuevo = not p.exists()
    d = json.loads(vc.baja(url, p, minimo=10))
    if nuevo: time.sleep(1.2)
    return d


def osrm(lat, lon, clave, via=None):
    pasos = f'{DESDE["lon"]},{DESDE["lat"]};' + (f'{via[1]},{via[0]};' if via else '') + f'{lon},{lat}'
    url = f'https://router.project-osrm.org/route/v1/driving/{pasos}?overview=false&alternatives=false'
    return json.loads(vc.baja(url, vc.RAW / f'valle-osrm-{clave}.json', minimo=50))


def recta(lat, lon):
    x, z = vc.loc(lat, lon)
    return math.hypot(float(x), float(z)) / 1000


sitios, avisos = [], []
for nombre, tipo, q, *via in SITIOS:
    clave = ''.join(c for c in q.lower().split(',')[0] if c.isalnum())[:24]
    r = nominatim(q, clave)
    if not r: avisos.append(f'{nombre}: Nominatim no lo encuentra'); continue
    n = r[0]
    lat, lon = float(n['lat']), float(n['lon'])
    pv = None
    if via:
        rv = nominatim(via[0], 'via-' + ''.join(c for c in via[0].lower().split(',')[0] if c.isalnum()))
        pv = (float(rv[0]['lat']), float(rv[0]['lon']))
    o = osrm(lat, lon, clave + ('-via' if via else ''), pv)
    if o.get('code') != 'Ok': avisos.append(f'{nombre}: OSRM {o.get("code")}'); continue
    km = o['routes'][0]['distance'] / 1000; mi = o['routes'][0]['duration'] / 60
    v = km / (mi / 60); rc = recta(lat, lon); k = km / rc
    print(f'{nombre:34s} {km:6.1f} km {mi:5.0f} min  {v:4.0f} km/h  recta {rc:5.1f} km ×{k:.2f}  ← {n["display_name"][:70]}')
    if not (25 <= v <= 95) or k > 2.6:
        avisos.append(f'{nombre}: ruta rara ({v:.0f} km/h, ×{k:.2f}); no se escribe'); continue
    sitios.append({'nombre': nombre, 'tipo': tipo, 'km': round(km, 1), 'minutos': int(round(mi)), 'lat': round(lat, 6), 'lon': round(lon, 6),
                   'osm': f'{n.get("osm_type")}/{n.get("osm_id")}'})
sitios.sort(key=lambda s: s['km'])
vc.escribe_json(vc.R / 'data' / 'distancias.json', {
    'desde': DESDE, 'fecha': '2026-12-16',
    'fuente': 'Rutas en coche de OSRM sobre OpenStreetMap (© colaboradores de OSM, ODbL); destinos de Nominatim. Tiempos sin tráfico: orientativos.',
    'sitios': sitios,
}, compacto=False)
for a in avisos: print('AVISO', a)
