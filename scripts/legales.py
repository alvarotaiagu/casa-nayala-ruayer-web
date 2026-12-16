"""Genera las páginas legales y la 404 de Casa Nayala (agente Web).
Uso: python -I -X utf8 scripts/legales.py   (desde la carpeta de la web)
Lo que no se sabe va «por confirmar» (PENDIENTES.md). Sin rayas largas."""
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
TEL = '<a href="tel:+34686751379">686 75 13 79</a>'
POR = '<span class="por-confirmar">por confirmar</span>'

CABEZA = """<!doctype html>
<!-- Casa Nayala: PROPUESTA de web, sin publicar. Lo que falta, «por confirmar». Generada por scripts/legales.py -->
<html lang="es" class="sin-js">
<head>
<meta charset="utf-8">
<meta name="robots" content="noindex, nofollow">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{titulo} · Casa Nayala</title>
<meta name="description" content="{desc}">
<meta name="theme-color" content="#26232A">
<link rel="icon" href="marca/favicon.svg" type="image/svg+xml">
<link rel="manifest" href="manifest.json">
<link rel="preload" href="fuentes/smooch-sans-latin-900-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="fuentes/fuentes.css">
<link rel="stylesheet" href="css/estilo.css">
<script>document.documentElement.classList.replace('sin-js', 'js');</script>
</head>
<body class="pagina">
<a class="saltar" href="#contenido">Saltar al contenido</a>
<header class="pagina-cab">
  <a class="marca" href="./" aria-label="Casa Nayala, volver a la casa">
    <svg viewBox="0 0 64 64" aria-hidden="true" focusable="false"><path d="M6 44 L23 21 L32 32 L41 19 L58 44 Z" fill="currentColor"/><path d="M15 57 L32 46 L49 57 Z" class="marca-tejado"/></svg>
    <span>Casa Nayala</span>
  </a>
</header>
<main id="contenido" class="pagina-texto">
"""
PIE = """</main>
<footer class="pagina-pie">
  <p>Propuesta de web para Casa Nayala (Ruayer, Aller), hecha con los datos de sus fichas públicas. Lo que falta está marcado «por confirmar».</p>
  <p><a href="./">Volver a la casa</a> · <a href="aviso-legal.html">Aviso legal</a> · <a href="privacidad.html">Privacidad</a> · <a href="cookies.html">Cookies</a> · <a href="accesibilidad.html">Accesibilidad</a></p>
</footer>
</body>
</html>
"""

PAGINAS = {
'aviso-legal.html': ('Aviso legal', 'Aviso legal de la web de Casa Nayala.', f"""<h1>Aviso legal</h1>
<p><b>Esta web es una propuesta</b> para Casa Nayala y todavía no es su web oficial. Desde ella no se puede reservar ni pagar: el calendario es una simulación con días y precios de ejemplo, y las reservas se hacen en Booking o por teléfono.</p>
<h2>Titular</h2>
<table class="tabla">
<tr><th scope="row">Titular de la actividad</th><td>{POR} (nombre o razón social y NIF)</td></tr>
<tr><th scope="row">Dirección</th><td>Pl. Juan Bautista Solis, 22 · 33681 Ruayer (Aller, Asturias)</td></tr>
<tr><th scope="row">Teléfono</th><td>{TEL}</td></tr>
<tr><th scope="row">Correo</th><td>{POR}</td></tr>
<tr><th scope="row">Registro de turismo del Principado de Asturias</th><td>VV-3819-AS (leído en la placa de la fachada, {POR})</td></tr>
</table>
<h2>Contenidos</h2>
<ul>
<li>Fotografías de la casa y de los alrededores: las publicadas en la ficha de Casa Nayala en Booking, a la espera de los originales.</li>
<li>Trazado del PR-AS 31: GPX oficial de Turismo Asturias.</li>
<li>Relieve (MDT05) y ortofoto (PNOA) © Instituto Geográfico Nacional, con licencia <a href="https://creativecommons.org/licenses/by/4.0/deed.es">CC BY 4.0</a>. Lo que no sale en ninguna foto, en las vistas en 3D, se ha deducido.</li>
<li>Ríos, pueblos, picos y distancias por carretera: © colaboradores de OpenStreetMap (ODbL), con rutas de OSRM.</li>
<li>Letras Smooch Sans y Gantari (SIL Open Font License) e iconos Phosphor (MIT).</li>
</ul>
<h2>Enlaces</h2>
<p>La web enlaza con Booking y Google Maps. Al pulsar esos enlaces se sale de esta web y se aplican las condiciones de cada servicio.</p>
"""),
'privacidad.html': ('Privacidad', 'Política de privacidad de la web de Casa Nayala.', f"""<h1>Privacidad</h1>
<p><b>Esta web no recoge datos personales.</b> No tiene formularios que se envíen a ningún sitio, ni cuentas, ni estadísticas de visitas.</p>
<ul>
<li>El calendario de reservas es una simulación: lo que eliges se queda en tu navegador y se borra al cerrar la página.</li>
<li>El botón «Reservar en Booking» te lleva a Booking con las fechas y las personas que has elegido; ahí se aplica su política de privacidad.</li>
<li>El único dato que se guarda en tu navegador es que has visto el aviso de cookies (ver <a href="cookies.html">Cookies</a>).</li>
</ul>
<h2>Responsable</h2>
<p>Titular: {POR}. Teléfono: {TEL}.</p>
<h2>Servicios de otros</h2>
<p>Si pulsas «Ver el mapa», se carga Google Maps, que puede tratar datos según su política. Booking, igual, al entrar en él.</p>
"""),
'cookies.html': ('Cookies', 'Cookies de la web de Casa Nayala.', """<h1>Cookies</h1>
<p><b>Esta web no usa cookies.</b></p>
<table class="tabla">
<tr><th scope="col">Qué</th><th scope="col">Dónde</th><th scope="col">Para qué</th><th scope="col">Duración</th></tr>
<tr><td><code>nayala-cookies-vistas</code></td><td>Almacenamiento local del navegador (no es una cookie)</td><td>Recordar que has visto el aviso, para no volver a enseñarlo</td><td>Hasta que lo borres</td></tr>
</table>
<p>Nada más: ni estadísticas ni publicidad. Lo que eliges en el calendario se queda en la página mientras la tienes abierta.</p>
<h2>Google Maps</h2>
<p>El mapa no se carga hasta que pulsas «Ver el mapa». Desde ese momento, Google puede poner sus cookies; las gestionas en tu navegador o en tu cuenta de Google.</p>
<h2>Cómo borrarlo</h2>
<p>En tu navegador: ajustes, privacidad, datos de sitios. O abre la web en una ventana privada.</p>
"""),
'accesibilidad.html': ('Accesibilidad', 'Accesibilidad de la web de Casa Nayala.', f"""<h1>Accesibilidad</h1>
<p>Esta web se ha hecho para que se pueda usar con teclado, con lector de pantalla y con el texto ampliado, siguiendo las pautas WCAG 2.2 en su nivel AA.</p>
<ul>
<li>Todo se puede recorrer con el tabulador; el foco se ve como el marco de una ventana con su alféizar.</li>
<li>Los textos tienen contraste suficiente (calculado, no a ojo) en el modo claro y en el oscuro.</li>
<li>Si tu sistema pide «reducir movimiento», la portada se queda quieta y nada se mueve solo; el contenido es el mismo.</li>
<li>Las fotos llevan su descripción; las que solo adornan, no.</li>
<li>El calendario de reservas se maneja con las flechas del teclado.</li>
<li>Las vistas en 3D tienen alternativa: la casa por dentro en fotos por estancias y el valle en una foto o un dibujo.</li>
</ul>
<h2>Lo que se sabe que falta</h2>
<p>El mapa de Google, cuando se carga, es de Google y no lo controla esta web.</p>
<h2>Contacto</h2>
<p>Si algo no te funciona, llama al {TEL}.</p>
"""),
'404.html': ('Página no encontrada', 'Esta página de Casa Nayala no existe.', """<h1>Por aquí no se llega a Ruayer</h1>
<p>Esta página no existe, o se ha movido.</p>
<p><a class="boton" href="./">Volver a la casa</a></p>
"""),
}

for nombre, (titulo, desc, cuerpo) in PAGINAS.items():
    (RAIZ / nombre).write_text(CABEZA.format(titulo=titulo, desc=desc) + cuerpo + PIE, encoding='utf-8', newline='\n')
    print('escrita', nombre)
