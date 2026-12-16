# El horizonte real desde un punto (agente Valle): ángulo de elevación del perfil del MDT05 (MDT25 más allá) por rumbo.
#
#   horizonte(lat, lon, ojo, paso_az=.1, max_km=30, ignora=25) → (az[], elev°[], dist m[], cotaSuelo)
#
# Cada rumbo se recorre a pasos de 5 m hasta 6 km y de 15 m después; descuenta la curvatura con refracción normal
# (radio efectivo R/(1−k), k = 0,13). Los primeros `ignora` metros no cuentan (el MDT es el suelo desnudo: ahí está
# la propia casa y la del vecino).
#
# Uso suelto: python -I -X utf8 scripts/valle-horizonte.py [lat lon ojo]  → resumen en pantalla.
import sys; sys.dont_write_bytecode = True  # sin __pycache__ en scripts/
import importlib.util, math, pathlib, sys
import numpy as np
_s = importlib.util.spec_from_file_location('vc', pathlib.Path(__file__).with_name('valle-comun.py'))
vc = importlib.util.module_from_spec(_s); _s.loader.exec_module(vc)

R_EF = vc.R_TIERRA / (1 - vc.K_REFR)
_D = np.concatenate([np.arange(5, 6000, 5.0), np.arange(6000, 30000, 15.0)])


def horizonte(lat, lon, ojo, paso_az=.1, max_km=30, ignora=25, cota_ojo=None):
    d = _D[(_D >= ignora) & (_D <= max_km * 1000)]
    az = np.arange(0, 360, paso_az)
    a = np.radians(az)[:, None]
    x0, z0 = vc.loc(lat, lon)
    X = x0 + np.sin(a) * d[None, :]; Z = z0 - np.cos(a) * d[None, :]
    la, lo = vc.geo(X, Z)
    h = vc.cota(la, lo)
    suelo = float(vc.cota(np.array([lat]), np.array([lon]))[0])
    oj = (cota_ojo if cota_ojo is not None else suelo) + ojo
    el = np.degrees(np.arctan2(h - oj - d[None, :] ** 2 / (2 * R_EF), d[None, :]))
    k = el.argmax(1)
    return az, el[np.arange(len(az)), k], d[k], suelo, (d, el)


if __name__ == '__main__':
    lat, lon, ojo = (float(v) for v in sys.argv[1:4]) if len(sys.argv) > 3 else (vc.LAT0, vc.LON0, 5)
    az, el, dist, suelo, _ = horizonte(lat, lon, ojo)
    print(f'suelo {suelo:.1f} m, ojo {ojo} m')
    for i in range(0, len(az), 50):
        print(f'{az[i]:5.0f}° {el[i]:6.2f}° {dist[i] / 1000:6.2f} km')
