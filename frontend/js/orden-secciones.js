// orden-secciones.js: el orden de las secciones de cada área, que Martin puede cambiar (0.10.11).
// Se guarda en localStorage «secciones.orden»: { musica: ["agregar", "coleccion", …] }.
// Los atajos Ctrl + 1, 2, 3… siguen este orden.
import { areas } from "./areas.js";

const CLAVE = "secciones.orden";
const DE_FABRICA = Object.fromEntries(areas.map((a) => [a.id, a.secciones.map((s) => s.id)]));

// enOrden pone las secciones como dice `ids`. Una sección nueva de la app, que no está ahí, va al final.
export function enOrden(secciones, ids) {
  const puesto = (s) => { const i = (Array.isArray(ids) ? ids : []).indexOf(s.id); return i < 0 ? Infinity : i; };
  return secciones.map((s, i) => ({ s, i, p: puesto(s) }))
    .sort((a, b) => (a.p === b.p ? a.i - b.i : a.p - b.p)).map((x) => x.s);
}

function leer() {
  try { return JSON.parse(localStorage.getItem(CLAVE)) || {}; } catch { return {}; }
}

export function cargarOrden() {
  const guardado = leer();
  for (const a of areas) a.secciones = enOrden(a.secciones, guardado[a.id]);
}

export function ponerOrden(area, ids) {
  area.secciones = enOrden(area.secciones, ids);
  localStorage.setItem(CLAVE, JSON.stringify({ ...leer(), [area.id]: ids }));
}

export const cambiado = (area) => area.secciones.some((s, i) => s.id !== DE_FABRICA[area.id][i]);
export const restablecer = (area) => ponerOrden(area, DE_FABRICA[area.id]);
