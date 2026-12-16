# Casa Nayala · fotos de la web (agente Web). Uso, desde la carpeta de la web:
#   python -I -X utf8 scripts/imagenes.py
# - img/galeria/<nombre>.webp: las de ref/fotos-375 a SU tamaño (375-500 px; nunca se amplían)
#   y, de las que hay grandes en ref/fotos-booking, una de 800 y otra a su nitidez real medida
#   (05 ~1600, 09 ~1600, 75 a su tamaño 953, 77 a su tamaño 1695).
# - img/og.jpg: 1200x630 de la foto 08 (el valle).
# - scripts/galeria.html: el marcado de la galería por estancias para pegar en index.html
#   entre <!-- GALERIA --> y <!-- /GALERIA --> (lo hace este script si encuentra las marcas).
# El nombre de cada foto es <estancia>-<n>: el visor abre por NOMBRE (window.NAYALA.abrirFoto).
import json, os, re, html
from PIL import Image

PEQ, GRA = 'ref/fotos-375/', 'ref/fotos-booking/'
os.makedirs('img/galeria', exist_ok=True)

# (estancia, título, nota, [(id, alt), ...]); id = nombre del fichero de Booking sin .jpg
ESTANCIAS = [
  ('buhardilla', 'Buhardilla', 'Comedor y salón bajo las vigas', [
    ('825771837', 'La buhardilla: la mesa larga del comedor con mantel de flores y sillas de madera, bajo el techo inclinado'),
    ('825771839', 'La buhardilla de punta a punta: el comedor, el aparador y el salón al fondo'),
    ('825771838', 'El comedor de la buhardilla con el aparador de madera y el espejo redondo'),
    ('825771832', 'El salón de la buhardilla: sofá, mesa baja y lámpara de pie'),
    ('825771840', 'El aparador de madera con lámparas y el espejo redondo, junto al comedor'),
    ('825771841', 'La barandilla de madera de la escalera que sube a la buhardilla, junto a la mesa'),
    ('825771836', 'Libros y una lámpara sobre el aparador de la buhardilla'),
    ('825771842', 'Tazas de flores y una cafetera amarilla sobre la mesa'),
  ]),
  ('cocina', 'Cocina', 'Con lavavajillas, nevera y horno', [
    ('824405474', 'La cocina: encimera, cocina y nevera, con la pared de piedra'),
    ('825771705', 'La cocina con la nevera, el microondas y los muebles blancos'),
    ('825771833', 'La encimera de la cocina con el horno y el microondas'),
    ('825771709', 'La cocina vista desde la puerta, con la nevera y una mesa pequeña'),
    ('825771844', 'La cocina: horno, encimera y nevera bajo las vigas'),
  ]),
  ('dormitorio-azul', 'Dormitorio azul', 'Cama de matrimonio', [
    ('824405470', 'El dormitorio azul: cama de matrimonio con colcha azul, cabecero de azulejos pintados y ventana'),
    ('825784530', 'El dormitorio azul con la cama de matrimonio, las mesillas y el perchero'),
    ('825784525', 'El dormitorio azul visto desde la puerta, bajo las vigas de madera'),
    ('824405455', 'La colcha azul con bombones de bienvenida sobre la cama'),
  ]),
  ('dormitorio-mostaza', 'Dormitorio mostaza', 'Con la pared de piedra', [
    ('824405472', 'El dormitorio mostaza: cama con colcha amarilla delante de la pared de piedra'),
    ('825771696', 'El dormitorio mostaza con la pared de piedra, la ventana y un cuadro'),
    ('825771720', 'El dormitorio mostaza visto desde la cama, con la puerta y el armario'),
    ('824405468', 'Cojines mostaza y bombones de bienvenida sobre la cama'),
  ]),
  ('dormitorio-cuatro', 'Dormitorio de cuatro camas', 'Bajo los velux', [
    ('825780261', 'El dormitorio grande bajo el tejado: camas con colchas de rayas y ventanas velux'),
    ('825780263', 'Dos de las camas del dormitorio grande, bajo los velux'),
    ('825780264', 'El dormitorio grande con las camas junto a la pared de piedra'),
    ('825780265', 'Camas con colchas de rayas de colores bajo el techo inclinado'),
    ('825780267', 'El dormitorio grande visto desde la otra punta'),
  ]),
  ('banos', 'Baños', 'Dos, con ducha', [
    ('825771698', 'Un baño: lavabo, ducha con mampara y suelo de barro'),
    ('825771711', 'El otro baño, con ducha de mampara, lavabo y ventana'),
    ('825771702', 'La ducha con azulejos de hojas y una estantería'),
    ('825771703', 'Lavabo con espejo junto a la pared de piedra'),
    ('825771699', 'El inodoro, entre la pared de piedra y el techo de madera'),
  ]),
  ('escaleras', 'Escaleras y pasillos', 'De madera', [
    ('825771701', 'La escalera de madera junto a la pared de piedra'),
    ('825771712', 'La escalera de madera con su barandilla torneada'),
    ('825771708', 'Lo alto de la escalera, con la pared de piedra y la barandilla'),
    ('825771695', 'El pasillo entre puertas de madera, con la escalera al fondo'),
    ('825771704', 'Un pasillo con un calendario antiguo colgado en la pared'),
    ('825791205', 'El pasillo con un reloj de pared y una mesita'),
    ('825771706', 'Una ventana con visillo de encaje y suelo de madera'),
    ('825771707', 'Las puertas de madera del portal'),
  ]),
  ('balcon', 'Balcón', 'De madera, sobre el valle', [
    ('825771710', 'El banco del balcón con cojines fucsia, la barandilla de madera y el valle verde'),
    ('825789125', 'El balcón de madera con la mesa de mantel de flores y el valle al fondo'),
  ]),
  ('fuera', 'Fuera', 'Piedra y madera', [
    ('824405481', 'Una ventana de piedra de la casa con una mesa y sillas de enea delante'),
    ('824405489', 'La casa de piedra vista desde arriba, con su tejado y sus velux, y los montes detrás'),
    ('825771383', 'El tejado con sus chimeneas y velux, visto desde el balcón, con el monte al fondo'),
    ('825771373', 'Una madreña con una maceta colgada en la pared de piedra'),
    ('825771375', 'Una madreña con plantas crasas en un hueco de la pared'),
    ('824405391', 'Una flor en un jarrón sobre un mantel de flores, junto a la ventana'),
  ]),
]
# fotos de otras secciones (a su tamaño): ruta, alrededor
SUELTAS = {
  'ruta-pista': '825771391', 'ruta-bosque': '825771393', 'ruta-camino': '825771396', 'ruta-rio': '825770510',
  'ruta-puente': '825771382', 'ruta-regato': '825771387', 'ruta-pena': '825771719',
  'alrededor-capilla': '825770506', 'alrededor-corderos': '825770799', 'alrededor-vacas': '825771388',
  'alrededor-nieve': '825770492', 'alrededor-nubes': '825771394',
}
# grandes: id -> anchos (el último, su nitidez real medida)
GRANDES = {'824405470': (800, 1600), '825784530': (800, 1695), '825784525': (953,), '824405481': (800, 1600)}
# las del balcón ya están en img/ (balcon-*, banco-*)
YA = {'825771710': ('img/banco-800.webp', 'img/banco-1695.webp', 1695, 1271), '825789125': ('img/balcon-800.webp', 'img/balcon-1695.webp', 1695, 1271)}

def guarda(im, ruta, w=None):
    if w and w < im.width: im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
    im.save(ruta, quality=82, method=6)
    return im.size

piezas = []
for est, tit, nota, fotos in ESTANCIAS:
    figs = []
    for n, (fid, alt) in enumerate(fotos, 1):
        nombre = f'{est}-{n}'
        if fid in YA:
            peque, grande, gw, gh = YA[fid]
            pw, ph = Image.open(peque).size
        elif fid in GRANDES:
            im = Image.open(GRA + fid + '.jpg').convert('RGB')
            anchos = GRANDES[fid]
            for w in anchos: gw, gh = guarda(im, f'img/galeria/{nombre}-{w}.webp', w)
            peque, grande = f'img/galeria/{nombre}-{anchos[0]}.webp', f'img/galeria/{nombre}-{anchos[-1]}.webp'
            pw, ph = Image.open(peque).size
        else:
            im = Image.open(PEQ + fid + '.jpg').convert('RGB')
            pw, ph = guarda(im, f'img/galeria/{nombre}.webp')
            peque = grande = f'img/galeria/{nombre}.webp'; gw, gh = pw, ph
        srcset = f' srcset="{peque} {pw}w, {grande} {gw}w"' if grande != peque else ''
        orient = 'v' if ph > pw else 'h'
        figs.append(f'          <button class="foto foto-{orient}" type="button" data-foto="{nombre}" data-grande="{grande}" data-gw="{gw}" data-gh="{gh}" aria-label="Ver: {html.escape(alt)}">'
                    f'<img src="{peque}"{srcset} sizes="{min(pw, 380)}px" width="{pw}" height="{ph}" alt="{html.escape(alt)}" loading="lazy" decoding="async"></button>')
    piezas.append(f'''      <section class="estancia" id="e-{est}" aria-labelledby="t-{est}">
        <header class="estancia-cab"><h3 id="t-{est}">{tit}</h3><p>{nota}</p></header>
        <div class="estancia-fotos">
{chr(10).join(figs)}
        </div>
      </section>''')
indice = '\n'.join(f'        <li><a href="#e-{e}" data-estancia="e-{e}">{t}</a></li>' for e, t, _, _ in ESTANCIAS)
marcado = f'''    <nav class="estancias-indice" aria-label="Estancias">
      <ul>
{indice}
      </ul>
    </nav>
    <div class="estancias">
{chr(10).join(piezas)}
    </div>'''
open('scripts/galeria.html', 'w', encoding='utf-8').write(marcado + '\n')

for nombre, fid in SUELTAS.items():
    s = guarda(Image.open(PEQ + fid + '.jpg').convert('RGB'), f'img/galeria/{nombre}.webp')
    print(nombre, s)

# og:image 1200x630 de la foto 08
im = Image.open(GRA + '824405476.jpg').convert('RGB')
w, h = im.size; ch = round(w * 630 / 1200); top = round((h - ch) * 0.55)
im.crop((0, top, w, top + ch)).resize((1200, 630), Image.LANCZOS).save('img/og.jpg', quality=84, optimize=True, progressive=True)

# pegar en index.html si están las marcas
if os.path.exists('index.html'):
    s = open('index.html', encoding='utf-8').read()
    a, b = s.find('<!-- GALERIA -->'), s.find('<!-- /GALERIA -->')
    if a >= 0 and b > a:
        n0 = s.count('\n')
        s = s[:a] + '<!-- GALERIA -->\n' + marcado + '\n    ' + s[b:]
        open('index.html', 'w', encoding='utf-8').write(s)
        print('index.html: galería puesta', n0, '→', s.count('\n'), 'líneas')
print('listo:', sum(len(f) for _, _, _, f in ESTANCIAS), 'fotos en', len(ESTANCIAS), 'estancias')
