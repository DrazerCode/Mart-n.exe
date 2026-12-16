// iconos.js: íconos de trazo 2 (los mismos de las maquetas), como texto SVG.
const svg = (contenido) =>
  `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${contenido}</svg>`;

export const iconos = {
  coleccion: svg('<path d="M4 4v16M9 4v16M14 5l4 15"/>'),
  descubridor: svg('<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>'),
  ensayo: svg('<path d="M12 21v-6M8 3v6a4 4 0 0 0 8 0V3"/>'),
  ajustes: svg('<path d="M4 7h3M11 7h9M4 17h9M17 17h3"/><circle cx="9" cy="7" r="2"/><circle cx="15" cy="17" r="2"/>'),
  flecha: svg('<path d="M9 6l6 6-6 6"/>'),
};
