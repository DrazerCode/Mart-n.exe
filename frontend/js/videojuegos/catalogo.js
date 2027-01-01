// catalogo.js: lo que el Catálogo de Videojuegos calcula sin pantalla (con pruebas).
import { plano, duracionLarga } from "../formato.js";
import { EPOCAS, epocaDe } from "./epocas.js";

// Las consolas (los id y el orden son los de internal/juegos/consolas.go): su nombre y la forma
// de sus cajas, ancho / alto.
export const CONSOLAS = {
  nes: { nombre: "Nintendo", forma: 5 / 7 },
  snes: { nombre: "Super Nintendo", forma: 7 / 5 },
  n64: { nombre: "Nintendo 64", forma: 7 / 5 },
  gc: { nombre: "GameCube", forma: 5 / 7 },
  wii: { nombre: "Wii", forma: 5 / 7 },
  gb: { nombre: "Game Boy", forma: 1 },
  gbc: { nombre: "Game Boy Color", forma: 1 },
  gba: { nombre: "Game Boy Advance", forma: 1 },
  nds: { nombre: "Nintendo DS", forma: 10 / 9 },
  "3ds": { nombre: "Nintendo 3DS", forma: 10 / 9 },
  psx: { nombre: "PlayStation", forma: 1 },
  psp: { nombre: "PSP", forma: 4 / 7 },
  md: { nombre: "Mega Drive", forma: 5 / 7 },
};
export const nombreConsola = (id) => CONSOLAS[id]?.nombre || id;
export const consolasDe = (juegos) => Object.keys(CONSOLAS).filter((id) => juegos.some((j) => j.consola === id));

// La forma de las casillas del estante: la de la consola con más juegos a la vista.
// Una portada con otra forma (las japonesas de Super Nintendo son altas) entra completa al centro.
export function formaDeCasilla(juegos) {
  const cuantos = (id) => juegos.filter((j) => j.consola === id).length;
  const [id] = consolasDe(juegos).sort((a, b) => cuantos(b) - cuantos(a));
  return CONSOLAS[id]?.forma || 1;
}

const porNombre = (a, b) => a.orden.localeCompare(b.orden, "es", { numeric: true, sensitivity: "base" }) || a.archivo.localeCompare(b.archivo);

export const ORDENES = {
  nombre: { nombre: "Nombre", comparar: porNombre },
  recientes: { nombre: "Jugados hace poco", comparar: (a, b) => b.ultimaVez - a.ultimaVez || porNombre(a, b) },
  jugados: { nombre: "Más jugados", comparar: (a, b) => b.segundos - a.segundos || porNombre(a, b) },
  anio: { nombre: "Año", comparar: (a, b) => (a.anio || 9999) - (b.anio || 9999) || porNombre(a, b) },
  agregados: { nombre: "Agregados hace poco", comparar: (a, b) => b.agregado - a.agregado || porNombre(a, b) },
};

// Los filtros se suman: { genero: "Rol", decada: 1990, favoritos: true }.
//   - con «valores»: se elige uno de los que hay en el catálogo
//   - sin ellos: se encienden y se apagan
export const FILTROS = {
  consola: { nombre: "Consola", dato: (j) => j.consola, etiqueta: nombreConsola, valores: true, chips: true },
  favoritos: { nombre: "Favoritos", pasa: (j) => j.favorito, chips: true },
  sinJugar: { nombre: "Sin jugar", pasa: (j) => !j.veces, chips: true },
  epoca: { nombre: "Época", dato: (j) => epocaDe(j.consola), etiqueta: (v) => EPOCAS[v], valores: true },
  genero: { nombre: "Género", dato: (j) => j.genero, valores: true },
  decada: { nombre: "Década", dato: (j) => Math.floor(j.anio / 10) * 10, etiqueta: (v) => `${v}s`, valores: true },
  anio: { nombre: "Año", dato: (j) => j.anio, valores: true },
  jugadores: { nombre: "Jugadores", dato: (j) => Math.min(j.jugadores, 4), etiqueta: (v) => (v === 1 ? "1 jugador" : v === 4 ? "4 o más" : `${v} jugadores`), valores: true },
  estudio: { nombre: "Estudio", dato: (j) => j.estudio, valores: true },
  region: { nombre: "Región", dato: (j) => j.region, valores: true },
  terminados: { nombre: "Terminados", pasa: (j) => j.terminado },
  porTraducir: { nombre: "Logros por traducir", pasa: (j) => j.logros > 0 && !j.traducido && (j.ganados > 0 || j.veces > 0) },
  conLogros: { nombre: "Con logros", pasa: (j) => j.logros > 0 && !j.otraVersion },
  espanol: { nombre: "En español", pasa: (j) => j.espanol },
  sinPortada: { nombre: "Sin portada", pasa: (j) => !j.portada },
};
const etiquetaDe = (f, v) => (f.etiqueta ? f.etiqueta(v) : String(v));
export const textoFiltro = (tipo, valor) => (FILTROS[tipo].valores ? etiquetaDe(FILTROS[tipo], valor) : FILTROS[tipo].nombre);
const pasa = (tipo, valor) => (FILTROS[tipo].valores ? (j) => FILTROS[tipo].dato(j) === valor : FILTROS[tipo].pasa);

// Los valores que se pueden elegir, con cuántos juegos quedarían junto a los demás filtros.
export function valoresDe(juegos, tipo, filtros = {}) {
  const f = FILTROS[tipo], { [tipo]: _, ...otros } = filtros, cuenta = new Map();
  for (const j of juegos.filter((x) => cumple(x, otros))) { const v = f.dato(j); if (v) cuenta.set(v, (cuenta.get(v) || 0) + 1); }
  const lista = [...cuenta].map(([valor, cuantos]) => ({ valor, cuantos, texto: etiquetaDe(f, valor) }));
  return tipo === "consola" ? consolasDe(juegos).flatMap((id) => lista.filter((v) => v.valor === id))
    : lista.sort((a, b) => a.texto.localeCompare(b.texto, "es", { numeric: true, sensitivity: "base" }));
}
const cumple = (j, filtros) => Object.entries(filtros).every(([t, v]) => !FILTROS[t] || pasa(t, v)(j));

// Los que calzan con lo escrito (todas las palabras, en cualquier orden) y con los filtros.
export function elegir(juegos, { orden = "nombre", busqueda = "", filtros = {} } = {}) {
  const palabras = plano(busqueda).split(/\s+/).filter(Boolean);
  return juegos
    .filter((j) => cumple(j, filtros))
    .filter((j) => { const t = plano(j.titulo); return palabras.every((p) => t.includes(p)); })
    .sort((ORDENES[orden] || ORDENES.nombre).comparar);
}

// Una caja sin portada lleva uno de estos colores de la identidad, siempre el mismo.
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
