# ¿Hacia dónde mira la foto 08? (agente Valle). Casa la silueta del cielo medida en la foto (data/horizonte-08.json,
# foto de 3000 × 2250) con el horizonte del MDT05 desde la casa, buscando rumbo, cabeceo, alabeo y focal.
#
# Modelo: cámara estenopeica sin distorsión, centro óptico en el centro de la foto. Para cada columna u de la silueta,
# el rayo (u − cx, −(v − cy), f) girado por (rumbo, cabeceo, alabeo) da un acimut y una elevación; el residuo es la
# elevación de la foto menos la del MDT en ese acimut. Se minimiza la mediana absoluta (robusta: los árboles de la
# loma cercana suben la silueta de la foto sobre el suelo desnudo del MDT).
#
# Uso: python -I -X utf8 scripts/valle-casar.py [lat lon ojo]   → tabla de candidatos y ref/valle-prueba/casar-*.png
import sys; sys.dont_write_bytecode = True  # sin __pycache__ en scripts/
import importlib.util, json, math, pathlib, sys
import numpy as np
from scipy.optimize import minimize
_s = importlib.util.spec_from_file_location('vh', pathlib.Path(__file__).with_name('valle-horizonte.py'))
vh = importlib.util.module_from_spec(_s); _s.loader.exec_module(vh)
vc = vh.vc

W, H = 3000, 2250
HZ = json.loads((vc.R / 'data' / 'horizonte-08.json').read_text(encoding='utf-8'))
U = np.arange(len(HZ['y'])) * HZ['paso']; V = np.array(HZ['y'], float)
U = np.minimum(U, W - 1)


def rayos(params, u=U, v=V):
    """→ (acimut°, elevación°) de los píxeles (u, v) para la cámara params = (rumbo, cabeceo, alabeo, hfov)"""
    rumbo, cab, alab, hfov = params
    f = (W / 2) / math.tan(math.radians(hfov) / 2)
    x = u - W / 2; y = -(v - H / 2)
    ca, sa = math.cos(math.radians(alab)), math.sin(math.radians(alab))
    xr, yr = x * ca - y * sa, x * sa + y * ca          # alabeo (giro en el plano de la foto)
    # cámara: adelante = (0,0,1), derecha = x, arriba = y; cabeceo alrededor de x, luego rumbo
    cp, sp = math.cos(math.radians(cab)), math.sin(math.radians(cab))
    zf = f * cp - yr * sp; yu = f * sp + yr * cp
    az = (rumbo + np.degrees(np.arctan2(xr, zf))) % 360
    el = np.degrees(np.arctan2(yu, np.hypot(xr, zf)))
    return az, el


def elev_mdt(az, tabla):
    a, e = tabla
    return np.interp(az, a, e, period=360)


def coste(params, tabla, robusto=True):
    az, el = rayos(params)
    r = el - elev_mdt(az, tabla)
    return float(np.median(np.abs(r))) if robusto else float(np.sqrt(np.mean(r * r)))


def busca(tabla):
    res = []
    for rumbo in range(0, 360, 4):
        for hfov in (55, 67, 78):
            mejor = None
            for cab in (-5, 5):
                p0 = np.array([rumbo, cab, 1.5, hfov], float)
                o = minimize(lambda p: coste(p, tabla) + .02 * p[2] ** 2 / 25 + (0 if 40 <= p[3] <= 90 else 1e3),
                             p0, method='Nelder-Mead', options={'xatol': .05, 'fatol': 1e-4, 'maxiter': 2000})
                if mejor is None or o.fun < mejor.fun: mejor = o
            res.append((mejor.fun, *mejor.x))
    res.sort()
    # quitar duplicados (mismo rumbo ±6°)
    unicos = []
    for r in res:
        if all(abs(((r[1] - u[1] + 180) % 360) - 180) > 6 for u in unicos): unicos.append(r)
    return unicos


def dibuja(params, tabla, nombre, titulo=''):
    """Gráfica: silueta de la foto (fucsia) y horizonte del MDT (negro) en acimut-elevación, PNG con cv2."""
    import cv2
    az, el = rayos(params)
    a0, a1 = az.min() - 15, az.max() + 15
    if a1 - a0 > 300: a0, a1 = 0, 360
    WW, HH = 1200, 500
    img = np.full((HH, WW, 3), 255, np.uint8)
    ta, te = tabla
    e0, e1 = min(el.min(), 0) - 3, max(el.max(), 30) + 3
    X = lambda a: ((a - a0) % 360) / (a1 - a0) * WW
    Y = lambda e: HH - (e - e0) / (e1 - e0) * HH
    for g in range(int(e0), int(e1) + 1, 5):
        cv2.line(img, (0, int(Y(g))), (WW, int(Y(g))), (225, 225, 225), 1)
        cv2.putText(img, f'{g}', (4, int(Y(g)) - 3), cv2.FONT_HERSHEY_SIMPLEX, .4, (150, 150, 150), 1)
    for g in range(0, 360, 10):
        xx = X(g)
        if 0 <= xx <= WW:
            cv2.line(img, (int(xx), 0), (int(xx), HH), (235, 235, 235), 1)
            cv2.putText(img, f'{g}', (int(xx) + 2, HH - 4), cv2.FONT_HERSHEY_SIMPLEX, .4, (150, 150, 150), 1)
    m = ((ta - a0) % 360) <= (a1 - a0)
    pts = np.stack([X(ta[m]), Y(te[m])], 1)
    o = np.argsort(pts[:, 0]); cv2.polylines(img, [pts[o].astype(np.int32)], False, (30, 30, 30), 2)
    o = np.argsort(X(az))
    cv2.polylines(img, [np.stack([X(az), Y(el)], 1)[o].astype(np.int32)], False, (90, 29, 200), 2)
    cv2.putText(img, titulo, (10, 22), cv2.FONT_HERSHEY_SIMPLEX, .55, (0, 0, 0), 1)
    cv2.imwrite(str(vc.PRUEBA / nombre), img)


if __name__ == '__main__':
    lat, lon, ojo = (float(v) for v in sys.argv[1:4]) if len(sys.argv) > 3 else (vc.LAT0, vc.LON0, 5)
    az, el, dist, suelo, _ = vh.horizonte(lat, lon, ojo)
    tabla = (az, el)
    c = busca(tabla)
    print(f'punto {lat:.6f} {lon:.6f} suelo {suelo:.1f} ojo {ojo}')
    for k, r in enumerate(c[:8]):
        print(f'  {k}: mediana |res| {r[0]:.2f}°  rumbo {r[1] % 360:6.1f}°  cabeceo {r[2]:5.1f}°  alabeo {r[3]:5.1f}°  hfov {r[4]:5.1f}°'
              f'  rms {coste(r[1:], tabla, False):.2f}°')
    for k, r in enumerate(c[:3]):
        dibuja(r[1:], tabla, f'casar-{k}.png', f'#{k} rumbo {r[1] % 360:.1f} hfov {r[4]:.1f} med {r[0]:.2f}')
