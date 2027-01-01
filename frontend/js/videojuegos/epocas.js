// epocas.js: qué consolas son retro y cuáles modernas. Manda la consola y no el año del juego: es
// retro la que salió hasta 2005 (lo decidió Martin: Wii y PlayStation 3, de 2006, son modernas).
export const EPOCAS = { retro: "Retro", moderna: "Modernos" };
const MODERNAS = new Set(["wii", "wiiu", "switch", "switch2", "3ds", "ps3", "ps4", "ps5", "vita"]);
export const epocaDe = (consola) => (MODERNAS.has(consola) ? "moderna" : "retro");
