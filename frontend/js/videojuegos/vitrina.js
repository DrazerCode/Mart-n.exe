// vitrina.js: las consolas de la Vitrina y lo que se calcula de ellas, sin pantalla (con pruebas).
//
// Una consola se gana al terminar META juegos suyos, en archivo o físicos. Lo jugado y terminado
// lo junta internal/juegos/vitrina.go. Los dibujos salen de maquetas/videojuegos/consolas.py.
export const META = 3;
export const CUADROS = 4, MS_CUADRO = 320; // cada hoja trae sus cuadros uno debajo del otro

// Millones vendidos: solo de las que ya no se fabrican, según Nintendo y Sony (30-09-2026).
// Game Boy y Game Boy Color se cuentan juntas. De PS Vita, Sony nunca lo dijo.
export const VITRINA = [
  { nombre: "Nintendo, de sobremesa", consolas: [
    { id: "nes", nombre: "Nintendo", sale: "1983 en Japón, 1985 en América", tipo: "8 bits, tercera generación", millones: 61.91 },
    { id: "snes", nombre: "Super Nintendo", sale: "1990 en Japón, 1991 en América", tipo: "16 bits, cuarta generación", millones: 49.1 },
    { id: "n64", nombre: "Nintendo 64", sale: "1996", tipo: "64 bits, quinta generación", millones: 32.93 },
    { id: "gc", nombre: "GameCube", sale: "2001", tipo: "Sexta generación", millones: 21.74 },
    { id: "wii", nombre: "Wii", sale: "2006", tipo: "Séptima generación", millones: 101.63 },
    { id: "wiiu", nombre: "Wii U", sale: "2012", tipo: "Octava generación", millones: 13.56 },
    { id: "switch", nombre: "Switch", sale: "2017", tipo: "De sobremesa y portátil" },
    { id: "switch2", nombre: "Switch 2", sale: "2025", tipo: "De sobremesa y portátil" },
  ] },
  { nombre: "Nintendo, portátiles", consolas: [
    { id: "gb", nombre: "Game Boy", sale: "1989", tipo: "8 bits, cuarta generación", millones: 118.69, junto: "con la Color" },
    { id: "gbc", nombre: "Game Boy Color", sale: "1998", tipo: "8 bits, quinta generación", millones: 118.69, junto: "con la primera Game Boy" },
    { id: "gba", nombre: "Game Boy Advance", sale: "2001", tipo: "32 bits, sexta generación", millones: 81.51 },
    { id: "nds", nombre: "Nintendo DS", sale: "2004", tipo: "Séptima generación", millones: 154.02 },
    { id: "3ds", nombre: "Nintendo 3DS", sale: "2011", tipo: "Octava generación", millones: 75.94 },
  ] },
  { nombre: "PlayStation", consolas: [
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

const VACIA = { terminados: [], jugados: 0, total: 0, segundos: 0, primera: 0, ultima: 0 };
// repisas: lo que devuelve Vitrina() de Go. Una consola sin nada no viene.
export const repisaDe = (repisas, id) => repisas.find((r) => r.consola === id) || { consola: id, ...VACIA };
export const ganada = (repisas, id) => repisaDe(repisas, id).terminados.length >= META;
export const cuantasGanadas = (repisas) => TODAS.filter((c) => ganada(repisas, c.id)).length;

export const htmlConsola = (id, clase = "") => `<span class="consola-pixel ${clase}" style="background-image:url(/img/consolas/${id}.png)"></span>`;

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
