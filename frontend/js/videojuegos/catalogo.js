// catalogo.js: lo que el Catálogo de Videojuegos calcula sin pantalla (con pruebas).
import { plano, duracionLarga } from "../formato.js";

// Nombres de las consolas (los id son los de internal/juegos/consolas.go).
export const CONSOLAS = { snes: "Super Nintendo" };

const porNombre = (a, b) => a.orden.localeCompare(b.orden, "es", { numeric: true, sensitivity: "base" }) || a.archivo.localeCompare(b.archivo);

export const ORDENES = {
  nombre: { nombre: "Nombre", comparar: porNombre },
  recientes: { nombre: "Jugados hace poco", comparar: (a, b) => b.ultimaVez - a.ultimaVez || porNombre(a, b) },
  jugados: { nombre: "Más jugados", comparar: (a, b) => b.segundos - a.segundos || porNombre(a, b) },
  agregados: { nombre: "Agregados hace poco", comparar: (a, b) => b.agregado - a.agregado || porNombre(a, b) },
};

export const FILTROS = {
  favoritos: { nombre: "Favoritos", pasa: (j) => j.favorito },
  sinJugar: { nombre: "Sin jugar", pasa: (j) => !j.veces },
};

// Los que calzan con lo escrito (todas las palabras, en cualquier orden) y con los filtros.
export function elegir(juegos, { orden = "nombre", busqueda = "", filtros = [] } = {}) {
  const palabras = plano(busqueda).split(/\s+/).filter(Boolean);
  return juegos
    .filter((j) => filtros.every((f) => FILTROS[f].pasa(j)))
    .filter((j) => { const t = plano(j.titulo); return palabras.every((p) => t.includes(p)); })
    .sort((ORDENES[orden] || ORDENES.nombre).comparar);
}

// Mientras no haya portadas, cada caja lleva uno de estos colores de la identidad, siempre el mismo.
const COLORES = ["#865988", "#4C5E2B", "#A74D39", "#745415", "#5E3D60", "#37461C", "#7A3527", "#5F5B4E"];
export function colorDeCaja(titulo) {
  let n = 0;
  for (const c of titulo) n = (n * 31 + c.codePointAt(0)) >>> 0;
  return COLORES[n % COLORES.length];
}

// «Star Fox: algo» → en la caja, el nombre grande y lo demás abajo.
export function partirTitulo(titulo) {
  const i = titulo.indexOf(": ");
  return i < 0 ? [titulo, ""] : [titulo.slice(0, i), titulo.slice(i + 2)];
}

export const tiempoJugado = (s) => (!s ? "0 min" : s < 60 ? "menos de 1 min" : duracionLarga(s * 1000));
