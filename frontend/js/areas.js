// areas.js: las cuatro áreas de la app y sus secciones.
// Para agregar una sección nueva a un área, se suma aquí y se crea su página en paginas/.
import { iconos } from "./iconos.js";

export const areas = [
  {
    id: "musica",
    nombre: "Música",
    color: "var(--area-musica)",
    sobreColor: "#23190A", // texto sobre el banner mostaza
    secciones: [
      { id: "coleccion", nombre: "Colección", icono: iconos.coleccion, pestanas: ["Discos", "Listas"] },
      { id: "descubridor", nombre: "Descubridor", icono: iconos.descubridor },
      { id: "ensayo", nombre: "Ensayo", icono: iconos.ensayo, pestanas: ["Afinador", "Metrónomo", "Acordes", "Cancionero", "Tablaturas"] },
      { id: "agregar", nombre: "Agregar", icono: iconos.descargar },
    ],
  },
  { id: "videojuegos", nombre: "Videojuegos", color: "var(--area-videojuegos)", sobreColor: "#FFFFFF", secciones: [{ id: "catalogo", nombre: "Catálogo", icono: iconos.mando }, { id: "fisicos", nombre: "Físicos", icono: iconos.cartucho }, { id: "vitrina", nombre: "Vitrina", icono: iconos.vitrina }] },
  { id: "biblioteca", nombre: "Biblioteca", color: "var(--area-biblioteca)", sobreColor: "#FFFFFF", secciones: [] },
  { id: "cartelera", nombre: "Cartelera", color: "var(--area-cartelera)", sobreColor: "#FFFFFF", secciones: [] },
];

export const buscarArea = (id) => areas.find((a) => a.id === id);
