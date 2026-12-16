# Superpone la vista previa por software (scripts/valle-previa.mjs, vista=ventana, formato 4:3) a la foto 08 y mide
# cuánto se separan las dos siluetas del cielo (agente Valle).
#   python -I -X utf8 scripts/valle-superpone.py ref/valle-prueba/previa-ventana.png ref/valle-prueba/superpuesta-ventana.jpg
# Sale: la foto con la previa al 45 %, la silueta medida en la foto (fucsia) y la del 3D (cian), y al lado la previa
# sola. En pantalla, la diferencia por columnas en píxeles y en grados.
import json, math, pathlib, sys
import numpy as np
import cv2

R = pathlib.Path(__file__).resolve().parent.parent
previa, salida = sys.argv[1], sys.argv[2]
info = json.loads(pathlib.Path(previa).with_suffix('.json').read_text(encoding='utf-8'))
W, H = info['W'], info['H']
foto = cv2.imread(str(R / 'ref' / 'fotos-booking' / '824405476.jpg'))
assert abs(foto.shape[1] / foto.shape[0] - W / H) < .01, 'la previa tiene que ir a 4:3, como la foto'
foto = cv2.resize(foto, (W, H), interpolation=cv2.INTER_AREA)
ren = cv2.imread(previa)
mezcla = cv2.addWeighted(foto, .55, ren, .45, 0)
hz = json.loads((R / 'data' / 'horizonte-08.json').read_text(encoding='utf-8'))
s = W / 3000
pf = np.array([[min(i * hz['paso'], 2999) * s, y * s] for i, y in enumerate(hz['y'])], np.float32)
cielo = np.array(info['cielo'], float); cielo[cielo < 0] = np.nan
pr = np.array([[i, c] for i, c in enumerate(cielo) if not math.isnan(c)], np.float32)
cv2.polylines(mezcla, [pf.astype(np.int32)], False, (90, 29, 200), 2, cv2.LINE_AA)
cv2.polylines(mezcla, [pr.astype(np.int32)], False, (230, 220, 40), 2, cv2.LINE_AA)
for m in info.get('marcas', []):
    if m['seVe']:
        cv2.drawMarker(mezcla, (m['x'], m['y']), (255, 255, 255), cv2.MARKER_TILTED_CROSS, 12, 2)
        cv2.putText(mezcla, m['nombre'], (m['x'] + 8, m['y'] - 8), cv2.FONT_HERSHEY_SIMPLEX, .45, (255, 255, 255), 1, cv2.LINE_AA)
cv2.putText(mezcla, 'fucsia: silueta de la foto 08 | cian: silueta del 3D (previa por software)', (10, H - 12), cv2.FONT_HERSHEY_SIMPLEX, .45, (255, 255, 255), 1, cv2.LINE_AA)
cv2.imwrite(salida, np.hstack([mezcla, ren]), [cv2.IMWRITE_JPEG_QUALITY, 88])
# la diferencia, columna a columna
yf = np.interp(np.arange(W), pf[:, 0], pf[:, 1])
d = cielo - yf
ok = ~np.isnan(d)
vf = info['pose'].get('hfov')
K = (H / 2) / math.tan(math.radians(2 * math.degrees(math.atan(math.tan(math.radians(vf) / 2) / max(W / H, 4 / 3)))) / 2)
deg = np.degrees(np.arctan(np.abs(d[ok]) / K))
tercios = [d[ok][(np.arange(W)[ok] < W / 3)], d[ok][(np.arange(W)[ok] >= W / 3) & (np.arange(W)[ok] < 2 * W / 3)], d[ok][np.arange(W)[ok] >= 2 * W / 3]]
print(f'columnas {ok.sum()}/{W}; diferencia mediana {np.median(np.abs(d[ok])):.1f} px ({np.median(deg):.2f}°), p90 {np.percentile(np.abs(d[ok]), 90):.1f} px ({np.percentile(deg, 90):.2f}°)')
print('por tercios (px, + = el 3D más bajo que la foto):', ', '.join(f'{np.median(t):+.1f}' for t in tercios))
print('escrito', salida)
