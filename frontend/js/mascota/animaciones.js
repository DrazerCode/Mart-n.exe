// animaciones.js: qué animación le toca a la mascota.
//
// Los dibujos están en hojas (img/mascota/), una por mascota, forma y accesorio: 8 cuadros de 40 × 34 por fila y una
// fila por animación, la misma en todas. Las dibuja maquetas/mascota/; si ahí se agrega una fila, se
// agrega aquí. Sin pantalla ni Go: se prueba con node --test.
import { plano } from "../formato.js";
import { generosDe } from "../generos.js";

export const CUADROS = 8, ANCHO = 40, ALTO = 34;

// nombre: [fila en la hoja, ms que dura la vuelta]
export const ANIMACIONES = {
  quieto: [0, 3600], habla: [1, 1300], duerme: [2, 4000], celebra: [3, 880], punk: [4, 720],
  tranquila: [5, 3600], bailable: [6, 1300], rap: [7, 1500], urbano: [8, 1280], electronica: [9, 1400],
  funk: [10, 1150], disco: [11, 1050], ska: [12, 1150], metal: [13, 900], jazz: [14, 3000],
  clasica: [15, 3000], anime: [16, 1200], romantica: [17, 3200], folclor: [18, 1500], vuela: [19, 900],
  come: [20, 2200], bano: [21, 2400], juega: [22, 1500], ordena: [23, 2600], pinta: [24, 3000],
  lupa: [25, 3000], escucha: [26, 2000], regalon: [27, 1300], busca: [28, 1500], duda: [29, 2400],
  carino: [30, 1500], huevo: [31, 3200], "huevo-musica": [32, 1500], "huevo-1": [33, 1800], "huevo-2": [34, 1800],
  "huevo-3": [35, 1800], "huevo-4": [36, 1800], nace: [37, 2400], polluelo: [38, 2800], "polluelo-musica": [39, 1200],
  volanton: [40, 2800], "volanton-musica": [41, 1300], "rock-chileno": [42, 1280], rocanrol: [43, 1280], "rock-indie": [44, 2560],
  "polluelo-rock": [45, 1000], "polluelo-ritmo": [46, 1600], "polluelo-fiesta": [47, 1150], "polluelo-calma": [48, 3200],
  "volanton-rock": [49, 1000], "volanton-ritmo": [50, 1600], "volanton-fiesta": [51, 1150], "volanton-calma": [52, 3200],
  "rock-argentino": [53, 1280], grunge: [54, 2000],
};
export const FILAS_HOJA = Object.keys(ANIMACIONES).length;

// Un baile para cada música. Gana el primero que calza, así que lo específico va antes:
// «ska punk» es ska, y «pop punk» es punk. Se compara con el género ya bien escrito (generos.js).
const ROCK = /rock\b|\balternativ/; // el general: cede ante cualquier otro
const BAILES = [
  ["anime", /\banim[ei]|\bj-?(pop|rock)\b|\bvocaloid/],
  ["urbano", /\bregg?aeton|\burban|\btrap\b|\bdembow|\bperreo/],
  ["rap", /\brap\b|\bhip[ -]?hop|\bboom bap/],
  ["ska", /\bska\b|\breggae\b|\bdub\b|\brocksteady|\bdancehall/],
  ["metal", /metal|\bdjent|\bgrindcore/],
  ["electronica", /\belectr(o|onic|onica|onico)\b|\bedm\b|\bhouse\b|\btechno|\btrance\b|\bdubstep|\bdrum|\bsynth|\bdance\b|\brave\b/],
  ["punk", /punk|\bhardcore|\bemo\b/],
  ["grunge", /\bgrunge/],
  ["rock-argentino", /\brock (argentin|nacional)|\bargentin\w* rock/],
  ["rock-indie", /\brock indie chilen|\bindie (rock )?chilen/],
  ["rock-chileno", /\brock chilen|\bchilean rock/],
  ["funk", /\bfunk|\bsoul\b|\bgroove|\br ?(&|and|n) ?b\b/],
  ["disco", /\bdisco\b|\bcity pop/],
  ["jazz", /\bjazz|\bblues|\bswing\b|\bbossa/],
  ["folclor", /\bfol[ck]?k?lor|\bcueca|\bandin|\btrova|\bnueva cancion|\bcantautor|\bfolk\b|\bcountry|\branchera|\bcorrido|\btonada/],
  ["romantica", /\bromant|\bbalad|\bballad|\bbolero/],
  ["tranquila", /\bambient|\bchill|\blo-?fi\b|\bnew age|\bacustic|\bacoustic|\bindie folk|\bpiano/],
  ["punk", ROCK],
  ["clasica", /\bclasic[ao]\b|\bclassical|\borquest|\borchest|\bopera\b|\bbarroc|\bbaroque|\bsinfon|\bbanda sonora|\bsoundtrack|\bscore\b/],
];
// Artistas con baile propio, diga lo que diga el género. Se escriben como en esArtista.
const TODAS = (baile, ...bandas) => Object.fromEntries(bandas.map((b) => [b, baile]));
export const BAILE_DE_ARTISTA = {
  ...TODAS("rocanrol", "los tres", "la rata blusera"), "chancho en piedra": "funk",
  ...TODAS("rock-argentino", "charly garcia", "soda stereo", "gustavo cerati", "andres calamaro", "fito paez", "seru giran", "sui generis", "almendra",
    "los abuelos de la nada", "virus", "sumo", "enanitos verdes", "los enanitos verdes", "la renga", "los piojos", "bersuit vergarabat"),
  ...TODAS("grunge", "nirvana", "pearl jam", "soundgarden", "alice in chains", "temple of the dog", "the smashing pumpkins"),
};

// ¿«artista» es esa banda? Sin importar tildes ni guiones («blink‐182», «Blink 182»), y también si va
// con otros («Ska-P feat. X»). «Los Tres Ases» no es Los Tres.
const nombreSimple = (s) => plano(s).replace(/[^a-z0-9]+/g, " ").trim();
const partes = (artista) => [artista, ...plano(artista).split(/[,;/&(]| (?:feat|ft|featuring|con|y|x)\b\.? /)].map(nombreSimple);
export const esArtista = (artista, banda) => partes(artista).includes(nombreSimple(banda));

export function baileDe(genero, artista = "") {
  const suyo = artista && partes(artista).find((p) => BAILE_DE_ARTISTA[p]);
  if (suyo) return BAILE_DE_ARTISTA[suyo];
  // «Funk/Rock Chileno»: manda el primero que tenga baile. «Rock» a secas es muy general y espera a
  // los demás: «Rock/Hip-Hop» es rap, y «Rock Progresivo/Rock Chileno», rock chileno.
  const cada = generosDe(genero).map((g) => BAILES.find(([, re]) => re.test(g))).filter(Boolean);
  return (cada.find(([, re]) => re !== ROCK) || cada[0])?.[0] || "bailable"; // cumbia, pop, salsa y lo que no dice género
}

// Lo que se ve ahora: un gesto corto manda sobre la música, y la música sobre el sueño. trabaja es la
// animación de una tarea de fondo (tareas.js); con música se turnan, y descansa dice que toca bailar.
export function animacionDe({ gesto = "", suena = false, genero = "", artista = "", trabaja = "", descansa = false, duerme = false }) {
  if (gesto) return gesto;
  if (trabaja && !(suena && descansa)) return trabaja;
  if (suena) return baileDe(genero, artista);
  return duerme ? "duerme" : "quieto";
}

// Las crías todavía no saben los bailes de las adultas: tienen cuatro, uno por familia de música
// (Martin, 30-12-2026: que hagan algo más que saltar). Con lo demás, y en los cuidados, dan su salto.
const DE_CRIA = {
  rock: ["punk", "metal", "rock-chileno", "rocanrol", "rock-indie", "rock-argentino", "grunge"],
  ritmo: ["rap", "urbano"],
  fiesta: ["electronica", "funk", "disco", "ska", "anime"],
  calma: ["jazz", "clasica", "romantica", "tranquila"],
};
const familiaDe = (baile) => Object.keys(DE_CRIA).find((f) => DE_CRIA[f].includes(baile)) || "musica";

// La fila que corresponde a la forma: el huevo solo sabe estar quieto o contento, y las crías, lo suyo.
const CALMA = ["quieto", "habla", "duerme", "duda"];
export function filaDe(forma, animacion, cantos = 0) {
  if (animacion === "nace") return "nace";
  if (forma === "huevo" && cantos) return `huevo-${Math.min(4, cantos)}`;
  if (forma === "huevo") return CALMA.includes(animacion) ? forma : "huevo-musica";
  if (forma === "polluelo" || forma === "volanton") return CALMA.includes(animacion) ? forma : `${forma}-${familiaDe(animacion)}`;
  return animacion;
}
