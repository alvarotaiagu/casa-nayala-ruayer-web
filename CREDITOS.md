# Casa Nayala · créditos

## Fotos

- Todas las fotos de la casa, el valle, la ruta y los alrededores: **Casa Nayala**, las publicadas en su ficha de
  Booking (`ref/fotos-booking/`, `ref/fotos-375/`). Son provisionales hasta tener los originales de la dueña.
  Ninguna se amplía: las de 375 a 500 px salen a su tamaño o menos (`scripts/imagenes.py`, `img/galeria/`).
- No se usan las de `ref/descartadas/` ni las dos del labrador (02 y 56), por si el perro no es de la casa.
- `img/og.jpg` (1200×630): recorte de la foto 08 (el valle desde la ventana).
- Portadas A y B y el pie: la foto 08 (`img/valle-*.webp`), con el recorte de la tierra sacado de su silueta del cielo
  (`data/horizonte-08.json`, `data/tierra-08.txt`).

## Datos y mapas

- Relieve **MDT05** y ortofoto **PNOA**: © Instituto Geográfico Nacional, CC BY 4.0. Cortes de la garganta de la
  portada B (`data/foces.json`, de los bocetos) y perfil del pie B; curvas y perfil de «La ruta desde la puerta»
  (`data/ruta.json`, del agente Valle).
- Trazado del **PR-AS 31** (Foces del Pino y Foces de Ruayer): GPX oficial de Turismo Asturias. Kilómetros, desnivel y
  dificultad que se enseñan: los de la ficha oficial (17,9 km, +935 m, muy difícil).
- Ríos, pueblos y picos: © colaboradores de OpenStreetMap (ODbL).
- Distancias y minutos en coche («Alrededor»): OSRM sobre datos de OpenStreetMap (`data/distancias.json`, del agente
  Valle). Sin ese fichero, las de `ref/DATOS-NAYALA.md`.
- Mapa del contacto: Google Maps, solo al pulsar «Ver el mapa».

(El detalle de lo que usan los 3D está en `VALLE.md` y `DENTRO.md`.)

## Letras e iconos

- **Smooch Sans** y **Gantari**, SIL Open Font License 1.1, autoalojadas en `fuentes/`.
- Iconos **Phosphor** (peso light), licencia MIT, en el `<svg>` de símbolos de `index.html`.
- La marca (los montes y el tejado) y el favicon: dibujados para esta propuesta, no son un logo de la casa.

## Código

- Sin librerías en la web (las de `js/vendor/` son de Valle y Dentro). Playwright solo para `verificar.mjs`.
