# Casa Nayala (Ruayer, Aller) · propuesta de web

Casa rural entera en Ruayer, a 840 m, con el PR-AS 31 a nueve metros de la puerta. **Propuesta sin publicar**: todas
las páginas llevan `noindex, nofollow`; lo que no se sabe va «por confirmar» y está en `PENDIENTES.md`.
Encargo: `ENCARGO.md`. Datos: `ref/DATOS-NAYALA.md`. Créditos: `CREDITOS.md`.

Web estática (HTML, CSS y módulos JS, sin librerías ni compilar). Solo castellano, de tú.

## Concepto

**La ventana.** La foto 08 (el valle desde la casa) es la marca: la portada A se asoma por ella, la B baja por la
garganta que la ruta recorre hasta la puerta, y el pie cierra lo que abrió la portada. Pizarra (#26232A), niebla
(#EEF0EC) y yeso de la pared; un solo acento, el fucsia de los cojines del balcón (#C81D5A). Smooch Sans para el
nombre y los titulares, Gantari para el texto. Botones en píldora, fotos con canto vivo. Modo oscuro según el sistema.

## Lo nuevo de esta web (PLIEGO §5 bis)

- **Portada A, «Asómate»**: una ventana de madera dibujada (jambas con sombra, alféizar de mármol con su canto,
  bisagras, la luz que entra) sobre la pared; al bajar, la ventana crece hasta ser la pantalla y **el nombre sube
  desde detrás de los montes reales** de la foto (la tierra recortada con su silueta medida tapa el pie de las letras).
  El texto se mueve con la pared, así que en el móvil no queda pared vacía a media bajada.
  Gesto: arrastrar de lado sobre la ventana cierra las hojas; al soltar se vuelven a abrir con muelle.
- **Portada B, «Al final de las Foces»**: la garganta en cortes del relieve real (MDT05) a lo largo del PR-AS 31,
  de La Paraya a la casa; un contador de kilómetros y altitud baja con la página hasta «Casa Nayala, 840 m».
  Gesto: arrastrar de lado gira la mirada dentro de la garganta (28° a cada lado); al soltar vuelve al frente.
- **El pie es el objeto completo**: con la A, la misma ventana cerrada, al anochecer, con el nombre detrás de los
  montes; con la B, el perfil del camino de La Paraya a la casa, que se dibuja al llegar.
- **Los cortes entre secciones** llevan la silueta de los montes de la foto 08 (versión «Horizonte»).
- **El foco del teclado** es un hueco de ventana con su alféizar debajo.
- **La ruta desde la puerta**: el trazado del GPX sobre las curvas de nivel del MDT05 (de Valle), con la variante
  corta por las Foces de Ruayer en fucsia y el perfil; cambiar de variante acerca o aleja el mapa.
- **Alrededor** como una línea de minutos en coche (las estaciones de esquí en fucsia).

Menú: cabecera fija de una línea con las secciones y «Ver fechas»; en el móvil, el menú se abre a pantalla entera
sobre pizarra con letras grandes. Sin cortina de entrada.

## Las dos portadas y las dos versiones: el mando de la reunión

Sin nada en la URL sale la web limpia, con la portada A y la versión «Horizonte». Con **`?revision`** aparece abajo a
la izquierda un mando: **Portada: La ventana · Las Foces** y **Versión: Horizonte · Sobria**. La elección vive en la URL
(`?revision&portada=b&version=sobria`), nunca en el navegador; el `<head>` la resuelve antes de pintar.

- Solo se descarga la portada que se ve (su CSS y su JS; los cortes de la B, `data/foces.json`, solo con la B). Cada
  portada es `montar(seccion) → desmontar()` y cambiar no deja bucles, oyentes ni observadores vivos
  (`NAYALA.portadas.inventario()`; lo mira `verificar.mjs`).
- **Sobria** quita el dibujo y deja el dato: sin siluetas entre secciones, servicios sin iconos y Alrededor en tabla
  con los km. Avisa con `nayala:densidad`.
- El mando no se ve mientras está el aviso de cookies ni con el menú abierto.
- Con `?revision` sale también la nota «Fotos provisionales» en la galería.

### Quitar los mandos (cuando la dueña elija)

Desde la carpeta de la web:

```
node scripts/quitar-portada.mjs a        # o b: la portada que se QUEDA (se va la otra, su pie y su botón)
node scripts/quitar-mando.mjs --version=horizonte   # o --version=sobria
node verificar.mjs
```

La receta está comprobada por `scripts/probar-quitar.mjs`, que la corre sobre copias temporales (A y B, con las dos
versiones), mira que no quede ninguna referencia al mando ni a la otra portada, pasa `comprobar-codigo` y
`verificar.mjs` (puerto 9044, sin la medida de rendimiento). `SIN_VERIFICAR=1` se salta el navegador.

Las marcas en el código: `MANDO DE MAQUETA`, `MANDO DE PORTADA`, `PORTADA A`, `PIE A`, `PIE B`, `VERSION SOBRIA`,
`solo-mando`, `solo-mando-portada`, `solo-portada-a`, `solo-portada-b`.

## Secciones

| # | Sección | `id` | Quién | Notas |
|---|---|---|---|---|
| 0 | Portada | `portada` | Web | A o B |
| 1 | La casa | `casa` | Web | Cifras (3 dormitorios, 2 baños, 840 m, 9 m al PR-AS 31; plazas por confirmar) y servicios por grupos con icono y detalle |
| 2 | La casa por dentro | `por-dentro` | Dentro + Web | Hueco `<figure id="dentro" hidden>`; respaldo: botones por estancia que abren el visor |
| 3 | Habitación por habitación | `estancias` | Web | 47 fotos en 9 estancias, índice fijo, alturas igualadas, visor por nombre |
| 4 | Lo que ve la ventana | `ventana` | Valle + Web | Hueco `<figure id="valle3d" hidden>`; respaldo: la foto 08 |
| 5 | La ruta pasa por la puerta | `ruta` | Web con datos de Valle | `js/ruta.js` lee `data/ruta.json`; sin él, aviso y los datos de la ficha |
| 6 | Con perro | `perro` | Web | Cesta y cuencos; suplemento por confirmar |
| 7 | En coche desde la casa | `alrededor` | Web con datos de Valle | `data/distancias.json` (OSRM); sin él, lo de DATOS |
| 8 | La nota | `opiniones` | Web | Google 5,0 y Booking 9,5, sin recuentos ni textos de reseñas |
| 9 | Elige fechas | `reservar` | Web | Simulador (`js/reserva.js`) marcado «Simulación: días y precios de ejemplo»; sigue en Booking o por teléfono |
| 10 | Antes de llegar | `contacto` | Web | Condiciones por confirmar, registro VV-3819-AS (leído en la placa), mapa solo bajo clic |
| · | Pie | `pie` | Web | El objeto completo de la portada que se vea |

Orden del ENCARGO sin cambios.

## Contrato con Valle y Dentro

- Variables CSS en `css/estilo.css`: `--pizarra`, `--niebla`, `--yeso`, `--fucsia`, `--fucsia-texto`, `--cielo`,
  `--f-nombre`, `--f-texto` (y las de superficie: `--fondo`, `--texto`, `--acento-texto`…). Web enlaza
  `css/valle.css` y `css/dentro.css` y carga `js/valle/arranque.js` y `js/dentro/arranque.js` al final del `<body>`.
- Eventos: `nayala:densidad` `{ densidad: 'horizonte'|'sobria' }`, `nayala:portada` `{ portada }`,
  `nayala:sin-3d` (`?sin-3d`, ahorro de datos o sin WebGL; `NAYALA.sin3d` y `html.sin-3d`). La versión, también en
  `html.sobria` y `NAYALA.densidad()`.
- `window.NAYALA.abrirFoto(nombre, boton)`: abre el visor en la foto (`cocina-2`) o en la primera de una estancia:
  `buhardilla`, `cocina`, `dormitorio-azul`, `dormitorio-mostaza`, `dormitorio-cuatro`, `banos`, `escaleras`,
  `balcon`, `fuera` (y alias: «baño», «salón», «escalera», «terraza»…). Al cerrar, el foco vuelve a `boton`.
  Devuelve `false` si no hay fotos de eso. `NAYALA.estancias()` da la lista.
- Ningún antepasado de `#dentro` tiene `overflow` que rompa su `sticky` (lo mira `verificar.mjs`).
- Puertos de prueba: Web 9041, Valle 9042, Dentro 9043 (y 9044 para `probar-quitar`).

## Rendimiento

Presupuesto en el móvil con CPU ×4 y sin los 3D: LCP ≤ 2,5 s, interacción ≤ 200 ms, ninguna tarea larga > 150 ms al
bajar por la portada. La foto de la portada va precargada; la ruta, Valle y Dentro se cargan al acercarse; la
portada que no se ve no se descarga. Scroll nativo (sin GSAP ni Lenis); un solo `requestAnimationFrame` por portada,
que se para cuando la portada no se ve. Con «reducir movimiento», nada se mueve solo y el contenido es el mismo.

## Comprobar

```
node ../plantillas-negocios-web/scripts/comprobar-codigo.mjs .
node verificar.mjs                       # puerto 9041; SIN_RENDIMIENTO=1 se salta la medida
node scripts/contraste.mjs               # WCAG 2 y APCA de las parejas de color
node scripts/probar-quitar.mjs           # la receta de «Quitar los mandos»
```

Que `verificar.mjs` salga en verde no quiere decir que se vea bien: los 3D, el tacto de los gestos en un iPhone y
el aspecto de las dos portadas hay que mirarlos a ojo.

## Ficheros de Web

`index.html`, legales (`aviso-legal`, `privacidad`, `cookies`, `accesibilidad`) y `404.html` (generados por
`scripts/legales.py`), `css/estilo.css`, `css/portada-a.css`, `css/portada-b.css`, `js/config.js`
(`window.NAYALA_CONFIG`: lo que se confirme se cambia aquí), `js/main.js`, `js/portada-comun.js`, `js/portada-a.js`,
`js/portada-b.js`, `js/reserva.js`, `js/ruta.js`, `img/` (menos `valle3d/` y `dentro/`; fotos con
`scripts/imagenes.py`), `manifest.json`, `verificar.mjs`, `scripts/` (menos `valle-*` y `dentro-*`).
