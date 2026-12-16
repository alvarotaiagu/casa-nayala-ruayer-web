# Lo común de los scripts del valle (agente Valle): el marco local, el relieve y las descargas.
#
# Marco del mundo: origen en la casa (ORIGEN, abajo), x = este, z = sur, y = cota (m). Es un plano tangente
# (equirrectangular con los radios de la casa): en ±12 km se separa del elipsoide menos de 1 m, y el norte
# verdadero es −z en todas partes (sin convergencia de cuadrícula, que en UTM 30 aquí serían 1,7°).
# La curvatura de la Tierra no va en el marco: la aplica quien mide horizontes (bajada = d² / 2R · (1 − k)).
#
# Fuentes (se bajan una vez a ref/valle-prueba/fuente/, que no se publica; User-Agent genérico):
#   MDT05 y MDT25 del IGN por WCS (Elevacion4258_5 y _25), © Instituto Geográfico Nacional, CC BY 4.0.
import json, math, pathlib, sys, time, urllib.error, urllib.request
import numpy as np
import tifffile

try: sys.stdout.reconfigure(encoding='utf-8')
except Exception: pass

R = pathlib.Path(__file__).resolve().parent.parent
FUENTE = R / 'ref' / 'valle-prueba' / 'fuente'
PRUEBA = R / 'ref' / 'valle-prueba'
RAW = R / 'ref' / 'raw'
for d in (FUENTE, PRUEBA, RAW): d.mkdir(parents=True, exist_ok=True)
UA = {'User-Agent': 'mapa-relieve-script/1.0 (uso puntual)'}

# ---------- el origen: la casa (lo fija valle-casa.py; ver VALLE.md) ----------
_casa = R / 'data' / 'valle-casa.json'
if _casa.exists():
    _c = json.loads(_casa.read_text(encoding='utf-8'))
    LAT0, LON0 = _c['casa']['lat'], _c['casa']['lon']
else:
    LAT0, LON0 = 43.054654, -5.549834          # Booking, mientras no se sabe más

_a, _f = 6378137.0, 1 / 298.257223563
_e2 = _f * (2 - _f)
_s = math.sin(math.radians(LAT0))
RM = _a * (1 - _e2) / (1 - _e2 * _s * _s) ** 1.5           # radio meridiano
RN = _a / math.sqrt(1 - _e2 * _s * _s)                      # radio del primer vertical
KX = math.radians(1) * RN * math.cos(math.radians(LAT0))   # metros por grado de longitud
KZ = math.radians(1) * RM                                   # metros por grado de latitud
R_TIERRA = 6371000.0
K_REFR = 0.13                                               # refracción normal


def loc(lat, lon):
    """lat/lon → (x este, z sur) en metros desde la casa"""
    return (np.asarray(lon, np.float64) - LON0) * KX, -(np.asarray(lat, np.float64) - LAT0) * KZ


def geo(x, z):
    """(x, z) → (lat, lon)"""
    return LAT0 - np.asarray(z, np.float64) / KZ, LON0 + np.asarray(x, np.float64) / KX


def baja(url, destino, minimo=2000, datos=None, timeout=240, cabeceras=None):
    p = pathlib.Path(destino)
    if p.exists() and p.stat().st_size > minimo: return p.read_bytes()
    print('pido', p.name, flush=True)
    for intento in range(5):
        try:
            req = urllib.request.Request(url, headers={**UA, **(cabeceras or {})}, data=datos)
            d = urllib.request.urlopen(req, timeout=timeout).read()
            if len(d) < minimo or (d.lstrip()[:1] == b'<' and b'Exception' in d[:800]): raise IOError(d[:200])
            break
        except (urllib.error.HTTPError, urllib.error.URLError, TimeoutError, IOError) as e:
            print('  falla', str(e)[:140], flush=True)
            if intento == 4: raise
            time.sleep(6 + 10 * intento)
    p.write_bytes(d); print('  ', p.name, len(d) // 1024, 'KB', flush=True); time.sleep(1)
    return d


class Raster:
    """Un GeoTIFF en lat/lon (EPSG:4258/4326) del IGN."""
    def __init__(self, f):
        t = tifffile.TiffFile(f); p = t.pages[0]
        self.a = p.asarray().astype(np.float32)
        sx, sy = p.tags['ModelPixelScaleTag'].value[:2]; tp = p.tags['ModelTiepointTag'].value
        self.O, self.N, self.sx, self.sy = tp[3], tp[4], sx, sy
        self.E = self.O + sx * self.a.shape[1]; self.S = self.N - sy * self.a.shape[0]
        t.close()

    def contiene(self, lat, lon, m=2):
        return (lon > self.O + m * self.sx) & (lon < self.E - m * self.sx) & (lat < self.N - m * self.sy) & (lat > self.S + m * self.sy)

    def muestra(self, lat, lon):
        """bilineal (centro de píxel en el medio)"""
        fx = (np.asarray(lon) - self.O) / self.sx - .5; fy = (self.N - np.asarray(lat)) / self.sy - .5
        h, w = self.a.shape
        fx = np.clip(fx, 0, w - 1.001); fy = np.clip(fy, 0, h - 1.001)
        i = np.floor(fx).astype(int); j = np.floor(fy).astype(int); a = fx - i; b = fy - j
        A = self.a
        return (A[j, i] * (1 - a) + A[j, i + 1] * a) * (1 - b) + (A[j + 1, i] * (1 - a) + A[j + 1, i + 1] * a) * b


_mdt5 = None
_mdt25 = None


def mdt5():
    """Las teselas de 5 m (42,99–43,13 N, 5,66–5,43 O) y el recorte de partida ref/mdt05.tif."""
    global _mdt5
    if _mdt5 is None:
        _mdt5 = [Raster(f) for f in sorted(FUENTE.glob('mdt5-*.tif'))] + [Raster(R / 'ref' / 'mdt05.tif')]
    return _mdt5


def mdt25():
    global _mdt25
    if _mdt25 is None: _mdt25 = Raster(FUENTE / 'mdt25-grande.tif')
    return _mdt25


def cota(lat, lon):
    """Cota del MDT05 donde lo hay; si no, del MDT25."""
    lat = np.asarray(lat, np.float64); lon = np.asarray(lon, np.float64)
    out = np.full(np.broadcast(lat, lon).shape, np.nan)
    lat_b, lon_b = np.broadcast_arrays(lat, lon)
    for r in mdt5():
        m = np.isnan(out) & r.contiene(lat_b, lon_b)
        if m.any(): out[m] = r.muestra(lat_b[m], lon_b[m])
    m = np.isnan(out)
    if m.any(): out[m] = mdt25().muestra(lat_b[m], lon_b[m])
    return out


def rejilla_local(x0, z0, x1, z1, paso):
    """Rejilla de cotas en el marco local: filas de norte (z0) a sur (z1), columnas de oeste (x0) a este (x1)."""
    xs = np.arange(x0, x1 + paso / 2, paso); zs = np.arange(z0, z1 + paso / 2, paso)
    X, Z = np.meshgrid(xs, zs)
    lat, lon = geo(X, Z)
    return xs, zs, cota(lat, lon).astype(np.float32)


def escribe_json(p, obj, compacto=True):
    p = pathlib.Path(p)
    p.write_text(json.dumps(obj, ensure_ascii=False, separators=(',', ':') if compacto else None,
                            indent=None if compacto else 1), encoding='utf-8')
    print('escrito', p.relative_to(R), p.stat().st_size // 1024, 'KB')
