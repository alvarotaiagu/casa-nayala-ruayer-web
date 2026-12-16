/* ------------------------------------------------------------------
   Casa Nayala · config.js
   Los datos de la casa (ref/DATOS-NAYALA.md, recogidos el 2026-12-16 de
   Google, Booking vía ViaMichelin, OSM, OSRM y el GPX oficial del PR-AS 31).
   Lo que no se sabe no se inventa: va a null y en la página sale «por
   confirmar» (lista en PENDIENTES.md). El HTML lleva los mismos valores
   como respaldo; mandan estos.
   ------------------------------------------------------------------ */
window.NAYALA_CONFIG = {
  nombre: 'Casa Nayala',
  direccion: 'Pl. Juan Bautista Solis, 22 · 33681 Ruayer (Aller, Asturias)',
  parroquia: 'Casomera',
  telefono: '686 75 13 79',
  telefonoEnlace: '+34686751379',
  email: null,             // por confirmar
  whatsapp: null,          // por confirmar: no se ha comprobado
  titular: null,           // por confirmar (aviso legal)
  registro: 'VV-3819-AS',  // leído por el agente Dentro en la placa de la foto 74: por confirmar con la dueña
  booking: 'https://www.booking.com/hotel/es/casa-nayala.es.html',   // su ficha, sin aid ni label
  google: 'https://www.google.com/maps/search/?api=1&query=Casa%20Nayala%20Ruayer%20Aller',
  mapa: 'Casa Nayala, Plaza Juan Bautista Solis 22, 33681 Ruayer, Asturias',
  lat: 43.054654,          // de Booking; OSM pone la aldea a 70 m
  lon: -5.549834,
  altitud: 840,            // m (OSM)

  dormitorios: 3,
  banos: 2,
  plazas: null,            // por confirmar (las camas de las fotos sugieren 8: no se afirma)
  aPrAs31: 9,              // m de la puerta al PR-AS 31 (GPX oficial, punto 656)

  notas: { google: '5,0', booking: '9,5', bookingTexto: 'Excepcional' },

  entrada: null,           // por confirmar
  salida: null,            // por confirmar
  cancelacion: null,       // por confirmar
  mascota: { admitida: true, suplemento: null },   // admite (Booking: cesta y cuencos); suplemento por confirmar

  // Simulador: SUPUESTOS dichos en la página (no son sus tarifas)
  simulacion: { precioNoche: 140, minNoches: 2, maxPersonas: 8 },
};
