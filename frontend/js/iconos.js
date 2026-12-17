// iconos.js: íconos de trazo 2 (los mismos de las maquetas), como texto SVG.
const svg = (contenido) =>
  `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${contenido}</svg>`;

export const iconos = {
  coleccion: svg('<path d="M4 4v16M9 4v16M14 5l4 15"/>'),
  descubridor: svg('<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>'),
  ensayo: svg('<path d="M12 21v-6M8 3v6a4 4 0 0 0 8 0V3"/>'),
  ajustes: svg('<path d="M4 7h3M11 7h9M4 17h9M17 17h3"/><circle cx="9" cy="7" r="2"/><circle cx="15" cy="17" r="2"/>'),
  flecha: svg('<path d="M9 6l6 6-6 6"/>'),
  volver: svg('<path d="M15 6l-6 6 6 6"/>'),
  // Barra de reproducción
  reproducir: svg('<path d="M7 4.5v15l12-7.5z" fill="currentColor"/>'),
  pausa: svg('<path d="M7 4h3.5v16H7zM13.5 4H17v16h-3.5z" fill="currentColor" stroke="none"/>'),
  anterior: svg('<path d="M6 5v14"/><path d="M19 5L9 12l10 7z" fill="currentColor"/>'),
  siguiente: svg('<path d="M18 5v14"/><path d="M5 5l10 7-10 7z" fill="currentColor"/>'),
  aleatorio: svg('<path d="M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/>'),
  repetir: svg('<path d="M17 2l4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>'),
  repetirUna: svg('<path d="M17 2l4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/><path d="M11 10h1v5"/>'),
  volumen: svg('<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>'),
  silencio: svg('<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M17 9l5 6M22 9l-5 6"/>'),
  subir: svg('<path d="M6 15l6-6 6 6"/>'),
  bajar: svg('<path d="M6 9l6 6 6-6"/>'),
  aContinuacion: svg('<path d="M4 6h10M4 12h10M4 18h6"/><path d="M16 15l4 3-4 3z" fill="currentColor"/>'),
  alFinal: svg('<path d="M4 6h16M4 12h16M4 18h9M18 15v6M15 18h6"/>'),
  quitar: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
  letra: svg('<path d="M4 6h16M4 11h16M4 16h10"/><path d="M17 15v5l3-1.5"/>'),
  acordes: svg('<path d="M6 3v18M10 3v18M14 3v18M18 3v18M6 7h12M6 11h12"/><circle cx="10" cy="9" r="1.4" fill="currentColor"/><circle cx="14" cy="13" r="1.4" fill="currentColor"/>'),
  filtro: svg('<path d="M3 5h18l-7 8v6l-4-2v-4z"/>'),
  ordenar: svg('<path d="M7 4v16M3 16l4 4 4-4M17 20V4M13 8l4-4 4 4"/>'),
  buscar: svg('<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>'),
  chincheta: svg('<path d="M9 3h6l-1 6 4 4H6l4-4zM12 13v8"/>'),
  abajo: svg('<path d="M6 9l6 6 6-6"/>'),
  // Listas
  lista: svg('<path d="M4 6h11M4 11h11M4 16h7"/><path d="M19 13v6"/><circle cx="17" cy="19" r="2"/><path d="M19 13l2 1"/>'),
  inteligente: svg('<path d="M4 6h9M4 11h7M4 16h5"/><path d="M17 12l1.2 2.8L21 16l-2.8 1.2L17 20l-1.2-2.8L13 16l2.8-1.2z"/>'),
  pendiente: svg('<path d="M7 3h10v18l-5-4-5 4z"/>'),
  varita: svg('<path d="M5 19L15 9M14 4v3M18 8h3M17 4l2 2"/>'),
  mas: svg('<path d="M12 5v14M5 12h14"/>'),
  editar: svg('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13 7l4 4"/>'),
  borrar: svg('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>'),
  arrastrar: svg('<circle cx="9" cy="6" r="1.2" fill="currentColor"/><circle cx="15" cy="6" r="1.2" fill="currentColor"/><circle cx="9" cy="12" r="1.2" fill="currentColor"/><circle cx="15" cy="12" r="1.2" fill="currentColor"/><circle cx="9" cy="18" r="1.2" fill="currentColor"/><circle cx="15" cy="18" r="1.2" fill="currentColor"/>'),
  // Sonido
  sonido: svg('<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>'),
  guardar: svg('<path d="M6 4h10l3 3v13H6z"/><path d="M9 4v5h6M9 20v-6h6v6"/>'),
  restablecer: svg('<path d="M9 14 4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>'),
  windows: svg('<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8M12 17v4"/>'),
  nota: svg('<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>'),
};
