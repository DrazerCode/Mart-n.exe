// vitrina.js: las consolas de la Vitrina y lo que se calcula de ellas, sin pantalla (con pruebas).
//
// Una consola se gana al terminar META juegos suyos, en archivo o físicos. Lo jugado y terminado
// lo junta internal/juegos/vitrina.go. Los dibujos salen de maquetas/videojuegos/consolas.py.
import { epocaDe } from "./epocas.js";

export const META = 3;
// Con más terminados en la misma consola: su accesorio al lado, y una edición especial (otros colores).
export const META_ACCESORIO = 5, META_ESPECIAL = 10;
export const CUADROS = 4, MS_CUADRO = 320; // cada hoja trae sus cuadros uno debajo del otro

// Millones vendidos: solo de las que ya no se fabrican, según Nintendo y Sony (30-09-2026).
// Game Boy y Game Boy Color se cuentan juntas. De PS Vita, Sony nunca lo dijo.
// Cada grupo es una vitrina, y se ve de a una.
export const VITRINA = [
  { id: "sobremesa", nombre: "Nintendo de sobremesa", consolas: [
    { id: "nes", nombre: "Nintendo", sale: "1983 en Japón, 1985 en América", tipo: "8 bits, tercera generación", millones: 61.91 },
    { id: "snes", nombre: "Super Nintendo", sale: "1990 en Japón, 1991 en América", tipo: "16 bits, cuarta generación", millones: 49.1 },
    { id: "n64", nombre: "Nintendo 64", sale: "1996", tipo: "64 bits, quinta generación", millones: 32.93 },
    { id: "gc", nombre: "GameCube", sale: "2001", tipo: "Sexta generación", millones: 21.74 },
    { id: "wii", nombre: "Wii", sale: "2006", tipo: "Séptima generación", millones: 101.63 },
    { id: "wiiu", nombre: "Wii U", sale: "2012", tipo: "Octava generación", millones: 13.56 },
    { id: "switch", nombre: "Switch", sale: "2017", tipo: "De sobremesa y portátil" },
    { id: "switch2", nombre: "Switch 2", sale: "2025", tipo: "De sobremesa y portátil" },
  ] },
  { id: "portatiles", nombre: "Nintendo portátil", consolas: [
    { id: "gb", nombre: "Game Boy", sale: "1989", tipo: "8 bits, cuarta generación", millones: 118.69, junto: "con la Color" },
    { id: "gbc", nombre: "Game Boy Color", sale: "1998", tipo: "8 bits, quinta generación", millones: 118.69, junto: "con la primera Game Boy" },
    { id: "gba", nombre: "Game Boy Advance", sale: "2001", tipo: "32 bits, sexta generación", millones: 81.51 },
    { id: "nds", nombre: "Nintendo DS", sale: "2004", tipo: "Séptima generación", millones: 154.02 },
    { id: "3ds", nombre: "Nintendo 3DS", sale: "2011", tipo: "Octava generación", millones: 75.94 },
  ] },
  { id: "playstation", nombre: "PlayStation", consolas: [
    { id: "psx", nombre: "PlayStation", sale: "1994 en Japón, 1995 en América", tipo: "32 bits, quinta generación", millones: 102.4 },
    { id: "ps2", nombre: "PlayStation 2", sale: "2000", tipo: "Sexta generación", millones: 160 },
    { id: "ps3", nombre: "PlayStation 3", sale: "2006", tipo: "Séptima generación", millones: 87.4 },
    { id: "ps4", nombre: "PlayStation 4", sale: "2013", tipo: "Octava generación" },
    { id: "ps5", nombre: "PlayStation 5", sale: "2020", tipo: "Novena generación" },
    { id: "psp", nombre: "PSP", sale: "2004 en Japón, 2005 en América", tipo: "Portátil, séptima generación", millones: 76.4 },
    { id: "vita", nombre: "PS Vita", sale: "2011 en Japón, 2012 en América", tipo: "Portátil, octava generación" },
  ] },
];
export const TODAS = VITRINA.flatMap((g) => g.consolas);
export const consolaDe = (id) => TODAS.find((c) => c.id === id);


// Los accesorios: nombre, medidas en puntos y dónde va su borde izquierdo (la consola mide 52).
const ACCESORIOS = {
  nes: ["Su mando", 20, 10], snes: ["Su mando", 22, 11], n64: ["Su mando", 22, 16], gc: ["Su mando", 22, 14], wii: ["El nunchuk", 10, 16, 45],
  wiiu: ["Un juego", 16, 12], switch: ["Un mando Pro", 22, 15], switch2: ["Un mando Pro", 22, 15],
  gb: ["Un cartucho", 14, 13, 38], gbc: ["Dos cartuchos", 22, 11, 37], gba: ["Dos cartuchos", 22, 11, 42], nds: ["Una tarjeta y su lápiz", 17, 10, 42], "3ds": ["Dos tarjetas", 21, 10, 42],
  psx: ["Su mando", 22, 14], ps2: ["Su mando", 22, 14], ps3: ["Su mando", 22, 14], ps4: ["Su mando", 22, 14], ps5: ["Un juego", 9, 13, -1], psp: ["Un disco UMD", 14, 13], vita: ["Un juego", 12, 14],
};
export const accesorioDe = (id) => { const [nombre, ancho, alto, x = 56 - ancho] = ACCESORIOS[id]; return { nombre, ancho, alto, x }; };

// Los adornos se ganan sumando los terminados de todas las consolas. «vitrina» es el grupo y
// «repisa», arriba (0) o abajo (1). «x» es un porcentaje de su ancho; sin «y» (puntos desde arriba) se apoya en la tabla. Las luces se repiten a lo ancho.
export const ADORNOS = [
  { id: "luces", nombre: "Luces de colores", meta: 10, ancho: 155, alto: 9, vitrina: "sobremesa", repisa: 0, x: 0, y: 0 },
  { id: "planta", nombre: "Una planta", meta: 20, ancho: 18, alto: 27, vitrina: "portatiles", repisa: 1, x: 3 },
  { id: "cubo", nombre: "El cubo dorado", meta: 30, ancho: 13, alto: 13, vitrina: "portatiles", repisa: 1, x: 47.5 },
  { id: "corazones", nombre: "Tres corazones", meta: 45, ancho: 34, alto: 10, vitrina: "playstation", repisa: 1, x: 26, y: 3 },
  { id: "neon", nombre: "El letrero de neón", meta: 60, ancho: 46, alto: 17, vitrina: "portatiles", repisa: 1, x: 41, y: 6 },
  { id: "trofeo", nombre: "El trofeo", meta: 100, ancho: 18, alto: 25, vitrina: "portatiles", repisa: 1, x: 90 },
];

// Los de cada época se ganan solo con los terminados de sus consolas, y van en su propia repisa.
export const ADORNOS_EPOCA = [
  { id: "tele", nombre: "Tele de tubo", meta: 10, ancho: 38, alto: 35, epoca: "retro" },
  { id: "arcade", nombre: "Máquina arcade", meta: 25, ancho: 24, alto: 36, epoca: "retro" },
  { id: "cartuchos", nombre: "Estante de cartuchos", meta: 50, ancho: 42, alto: 35, epoca: "retro" },
  { id: "audifonos", nombre: "Audífonos con luces", meta: 5, ancho: 24, alto: 30, epoca: "moderna" },
  { id: "teleplana", nombre: "Tele plana", meta: 12, ancho: 50, alto: 33, epoca: "moderna" },
  { id: "silla", nombre: "Silla gamer", meta: 25, ancho: 26, alto: 36, epoca: "moderna" },
];

// Las vitrinas en el orden en que se pasan. La última es la de las épocas.
export const EPOCAS_ID = "epocas";
export const VITRINAS = [...VITRINA.map(({ id, nombre }) => ({ id, nombre })), { id: EPOCAS_ID, nombre: "Retro y Modernos" }];
export const vitrinaDe = (consola) => VITRINA.find((g) => g.consolas.some((c) => c.id === consola))?.id;
export const vitrinaDelAdorno = (a) => (a.epoca ? EPOCAS_ID : a.vitrina);
// La de al lado; después de la última viene la primera.
export const pasar = (id, paso) => VITRINAS[(VITRINAS.findIndex((v) => v.id === id) + paso + VITRINAS.length) % VITRINAS.length].id;
// Sus consolas en dos repisas: así caben grandes.
export function repisasDe(grupo) {
  const mitad = Math.ceil(grupo.consolas.length / 2);
  return [grupo.consolas.slice(0, mitad), grupo.consolas.slice(mitad)];
}

const VACIA = { terminados: [], jugados: 0, total: 0, segundos: 0, primera: 0, ultima: 0 };
// repisas: lo que devuelve Vitrina() de Go. Una consola sin nada no viene.
export const repisaDe = (repisas, id) => repisas.find((r) => r.consola === id) || { consola: id, ...VACIA };
export const ganada = (repisas, id) => repisaDe(repisas, id).terminados.length >= META;
export const cuantasGanadas = (repisas) => TODAS.filter((c) => ganada(repisas, c.id)).length;

const sumarTerminados = (repisas, consolas) => consolas.reduce((n, c) => n + repisaDe(repisas, c.id).terminados.length, 0);
export const totalTerminados = (repisas) => sumarTerminados(repisas, TODAS);
const deEpoca = (epoca) => TODAS.filter((c) => epocaDe(c.id) === epoca);
export const terminadosDe = (repisas, epoca) => sumarTerminados(repisas, deEpoca(epoca));
export const ganadasDe = (repisas, epoca) => deEpoca(epoca).filter((c) => ganada(repisas, c.id)).length;
// Todo lo que hace falta para saber qué se gana con una consola.
export const cuentaDe = (repisas, id) => ({ n: repisaDe(repisas, id).terminados.length, total: totalTerminados(repisas), epoca: epocaDe(id), deEpoca: terminadosDe(repisas, epocaDe(id)) });

// Qué se gana al pasar de «antes» a «ahora», cada uno { n, total, epoca, deEpoca }:
// los terminados de esa consola, de todas y de las de su época.
export const ganados = (antes, ahora) => [
  ...[[META, "consola"], [META_ACCESORIO, "accesorio"], [META_ESPECIAL, "especial"]].filter(([m]) => antes.n < m && ahora.n >= m).map(([, que]) => ({ que })),
  ...ADORNOS.filter((a) => antes.total < a.meta && ahora.total >= a.meta).map((adorno) => ({ que: "adorno", adorno })),
  ...ADORNOS_EPOCA.filter((a) => a.epoca === ahora.epoca && antes.deEpoca < a.meta && ahora.deEpoca >= a.meta).map((adorno) => ({ que: "adorno", adorno })),
];

// Lo mismo entre dos vitrinas, cuando se terminaron juegos de una o más consolas. El total avanza de
// consola en consola: así un adorno sale una sola vez.
export function premiosDe(antes, ahora, consolas) {
  let total = totalTerminados(antes);
  const suma = { retro: terminadosDe(antes, "retro"), moderna: terminadosDe(antes, "moderna") };
  return [...new Set(consolas)].filter(consolaDe).map((id) => {
    const epoca = epocaDe(id), n = repisaDe(ahora, id).terminados.length;
    const de = { n: repisaDe(antes, id).terminados.length, total, epoca, deEpoca: suma[epoca] };
    total += n - de.n;
    suma[epoca] += n - de.n;
    return { id, ganados: ganados(de, { n, total, epoca, deEpoca: suma[epoca] }) };
  }).filter((p) => p.ganados.length);
}

// Lo que falta en una consola, para su ficha.
export function siguiente(n) {
  const [meta, para] = [[META, ""], [META_ACCESORIO, " para su accesorio"], [META_ESPECIAL, " para la edición especial"]].find(([m]) => n < m) || [];
  return meta ? `${meta - n === 1 ? "Falta 1 juego" : `Faltan ${meta - n} juegos`}${para}` : "";
}

// Martin puede quedarse con los colores originales aunque haya ganado la especial.
const ORIGINALES = "vitrina.originales";
const originales = () => { try { return JSON.parse(localStorage.getItem(ORIGINALES)) || []; } catch { return []; } };
export const conEspecial = (id, n) => n >= META_ESPECIAL && !originales().includes(id);
export function alternarEspecial(id) {
  const l = originales();
  localStorage.setItem(ORIGINALES, JSON.stringify(l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));
}

// Un dibujo que se mueve. Sus medidas van en puntos (--p) y el cuadro (--k) lo pone mover().
const pieza = (id, { ancho, alto }, estilo = "", clase = "") => `<span class="pieza ${clase}" style="--an:${ancho};--al:${alto};background-image:url(/img/vitrina/${id}.png);${estilo}"></span>`;
export const htmlAdorno = (a) => pieza(a.id, a, `left:${a.x}%;${a.y === undefined ? "bottom:0" : `top:calc(${a.y} * var(--p))`}`, `adorno-vitrina ${a.id === "luces" ? "a-lo-ancho" : ""}`);
export const htmlSuelta = (a) => pieza(a.id, a, "", a.id === "luces" ? "recortada" : "");
export const htmlAccesorio = (id, suelto = false) => { const a = accesorioDe(id); return pieza(`accesorio-${id}`, a, suelto ? "" : `left:calc(${a.x} * var(--p))`, suelto ? "" : "accesorio"); };

// n: los terminados en esa consola. Según eso lleva su accesorio y sus colores.
export const htmlConsola = (id, clase = "", n = 0) => `<span class="consola-pixel ${clase}" style="background-image:url(/img/${conEspecial(id, n) ? `vitrina/especial-${id}` : `consolas/${id}`}.png)">${n >= META_ACCESORIO ? htmlAccesorio(id) : ""}</span>`;

// Un solo reloj mueve todos los dibujos de un lugar, y se detiene si la ventana no está a la vista.
// Devuelve cómo soltarlo.
export function mover(donde) {
  const quieta = matchMedia("(prefers-reduced-motion: reduce)");
  let reloj = 0, k = 0;
  const partir = () => {
    clearInterval(reloj);
    if (!document.hidden && !quieta.matches) reloj = setInterval(() => donde.style.setProperty("--k", k = (k + 1) % CUADROS), MS_CUADRO);
  };
  document.addEventListener("visibilitychange", partir);
  partir();
  return () => { clearInterval(reloj); document.removeEventListener("visibilitychange", partir); };
}
