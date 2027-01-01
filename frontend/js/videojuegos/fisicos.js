// fisicos.js: lo que la repisa de juegos físicos calcula sin pantalla (con pruebas).
import { plano } from "../formato.js";
import { epocaDe } from "./epocas.js";
import { TODAS } from "./vitrina.js";

export const ESTADOS = { sin: "Sin empezar", jugando: "Jugando", pausa: "En pausa", terminado: "Terminado" };

// El alto del lomo en la repisa y la forma de la caja en la ficha (ancho / alto), por consola.
const MEDIDAS = {
  nes: [178, 5 / 7], snes: [150, 7 / 5], n64: [150, 7 / 5], gc: [190, 5 / 7], wii: [190, 5 / 7], wiiu: [190, 5 / 7], switch: [176, 10 / 16], switch2: [176, 10 / 16],
  gb: [138, 1], gbc: [138, 1], gba: [138, 1], nds: [138, 10 / 9], "3ds": [138, 10 / 9],
  psx: [144, 1], ps2: [190, 5 / 7], ps3: [174, 6 / 7], ps4: [174, 4 / 5], ps5: [174, 4 / 5], psp: [172, 4 / 7], vita: [150, 4 / 5],
};
export const altoLomo = (consola) => (MEDIDAS[consola] || [170])[0];
export const formaCaja = (consola) => (MEDIDAS[consola] || [0, 5 / 7])[1];

// En el lomo no cabe todo: lo que se corta es lo menos propio del nombre.
export const tituloLomo = (t) => (t.length > 26 ? t.replace(/^The Legend of /, "").replace(/^(.{14,}?)(?:: | - ).+$/, "$1") : t);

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
