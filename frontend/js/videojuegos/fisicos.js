// fisicos.js: lo que la repisa de juegos físicos calcula sin pantalla (con pruebas).
import { plano } from "../formato.js";
import { epocaDe } from "./epocas.js";
import { TODAS, VITRINA } from "./vitrina.js";

export const ESTADOS = { sin: "Sin empezar", jugando: "Jugando", pausa: "En pausa", terminado: "Terminado" };

// Cada caja de verdad: alto y grosor del lomo en milímetros, la forma de su frente (ancho / alto) y
// la franja de arriba: lo que dice, su fondo y su letra.
const CAJAS = {
  nes: [178, 22, 5 / 7, "NES", "#1A1A1C", "#E2262E"], snes: [127, 28, 7 / 5, "SNES", "#1A1A1C", "#FFFFFF"], n64: [127, 28, 7 / 5, "N64", "#C81E26", "#FFFFFF"],
  gc: [190, 14, 5 / 7, "GameCube", "#17171A", "#FFFFFF"], wii: [190, 14, 5 / 7, "Wii", "#F4F5F6", "#7E868C"], wiiu: [190, 14, 5 / 7, "Wii U", "#0A9AC9", "#FFFFFF"],
  switch: [170, 11, 10 / 16, "Switch", "#E3000F", "#FFFFFF"], switch2: [170, 11, 10 / 16, "Switch 2", "#E3000F", "#FFFFFF"],
  gb: [126, 20, 1, "Game Boy", "#C9CBD0", "#2A2F6B"], gbc: [126, 20, 1, "GB Color", "#5B3A93", "#FFFFFF"], gba: [126, 20, 1, "GBA", "#2C2F86", "#FFFFFF"],
  nds: [136, 15, 10 / 9, "DS", "#17171A", "#FFFFFF"], "3ds": [136, 13, 10 / 9, "3DS", "#F4F5F6", "#C8102E"],
  psx: [125, 11, 1, "PS", "#15161A", "#FFFFFF"], ps2: [190, 14, 5 / 7, "PS2", "#15161A", "#6F8FE8"], ps3: [172, 15, 6 / 7, "PS3", "#15161A", "#FFFFFF"],
  ps4: [172, 15, 4 / 5, "PS4", "#0A4DA2", "#FFFFFF"], ps5: [172, 15, 4 / 5, "PS5", "#F4F5F6", "#15161A"], psp: [172, 15, 4 / 7, "PSP", "#D9DBDE", "#15161A"], vita: [135, 12, 4 / 5, "PS Vita", "#0B57A8", "#FFFFFF"],
};
const DE_OTRA = [170, 14, 5 / 7, "", "#17171A", "#FFFFFF"];
const cajaDe = (consola) => CAJAS[consola] || DE_OTRA;
export const PX_MM = 2; // todos a la misma escala, así se comparan como en una repisa de verdad
export const altoLomo = (consola) => cajaDe(consola)[0] * PX_MM;
export const anchoLomo = (consola) => cajaDe(consola)[1] * PX_MM;
export const formaLomo = (consola) => cajaDe(consola)[1] / cajaDe(consola)[0];
export const formaCaja = (consola) => cajaDe(consola)[2];
export const franjaDe = (consola) => { const [, , , dice, fondo, tinta] = cajaDe(consola); return { dice, fondo, tinta }; };

// Entero si se alcanza a leer. Si no, se corta lo menos propio del nombre.
const SE_LEE = 9; // px
export function tituloLomo(t, consola) {
  const sin = t.length > 26 ? t.replace(/^The Legend of /i, "") : t;
  return letraLomo(sin, consola).px >= SE_LEE ? sin : sin.replace(/^(.{14,}?)(?:: | - ).+$/, "$1");
}

// El tamaño de la letra: la mayor que cabe en una línea, o en dos si así crece y el lomo es ancho.
const FRANJA = 0.2, LETRA = 0.56; // parte del alto que ocupa la franja, y ancho medio de una letra
export function letraLomo(titulo, consola) {
  const largo = altoLomo(consola) * (1 - FRANJA) - 28, ancho = anchoLomo(consola), n = Math.max(1, titulo.length);
  const una = Math.min(ancho * 0.6, largo / (n * LETRA)), dos = Math.min(ancho * 0.4, (largo * 2 * 0.8) / (n * LETRA));
  const conDos = titulo.includes(" ") && dos > una;
  return { px: Math.max(8, Math.round((conDos ? dos : una) * 2) / 2), lineas: conDos ? 2 : 1 };
}

// Al tocar el avance de uno sin empezar, se empezó. Terminarlo no toca el avance: puede quedar
// algo por hacer, y así un clic de más no borra nada.
export const conAvance = (f, avance) => ({ ...f, avance, estado: f.estado === "sin" && avance > 0 ? "jugando" : f.estado });
// Lo que se pinta al pie del lomo.
export const pie = (f) => (f.estado === "terminado" ? 100 : f.avance);

export function elegir(fisicos, { busqueda = "", estado = "", consola = "", epoca = "" } = {}) {
  const palabras = plano(busqueda).split(/\s+/).filter(Boolean);
  return fisicos.filter((f) => (!estado || f.estado === estado) && (!consola || f.consola === consola) && (!epoca || epocaDe(f.consola) === epoca)
    && palabras.every((p) => plano(f.titulo).includes(p)));
}

const orden = (t) => t.replace(/^(The|An?|El|La|Los|Las) /i, "");
// Cada consola con los suyos, en el orden de la Vitrina.
export const porConsola = (fisicos) => TODAS.map((c) => ({
  ...c, juegos: fisicos.filter((f) => f.consola === c.id)
    .sort((a, b) => orden(a.titulo).localeCompare(orden(b.titulo), "es", { numeric: true, sensitivity: "base" })),
})).filter((c) => c.juegos.length);

// Los muebles que tienen algo, uno por grupo de la Vitrina: se ve de a uno.
export const mueblesDe = (fisicos) => VITRINA.map((g) => ({ id: g.id, nombre: g.nombre, n: fisicos.filter((f) => g.consolas.some((c) => c.id === f.consola)).length })).filter((g) => g.n);
export const delMueble = (fisicos, id) => { const g = VITRINA.find((x) => x.id === id); return g ? fisicos.filter((f) => g.consolas.some((c) => c.id === f.consola)) : fisicos; };
