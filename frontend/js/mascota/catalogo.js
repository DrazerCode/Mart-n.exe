// catalogo.js: quiénes son las mascotas, sus formas, sus accesorios, su comida y sus textos.
// Solo datos: las reglas están en reglas.js. Un accesorio nuevo se agrega aquí, con su hoja de
// dibujos en img/mascota/ (la dibuja maquetas/mascota/sprites.py).
import { baileDe, esArtista } from "./animaciones.js";

export const MASCOTAS = ["maqui", "mamerta", "bodoca", "juanito"];
export const NOMBRES = { maqui: "Maqui", mamerta: "Mamerta", bodoca: "Bodoca", juanito: "Juanito" };
const PERRAS = ["mamerta", "bodoca"];

// Las ocho formas adultas, en el orden del álbum. [Maqui, perras], lo que las decide y cómo se
// ganan. «chucao» es la que sale si nada se hizo más que de costumbre.
export const FORMAS = {
  chucao: { nombre: ["Chucao", "Clásica"], como: "Haz un poco de todo" },
  rockero: { nombre: ["Rockero", "Rockera"], habito: "Punk, rock y metal", como: "Escucha más punk, rock y metal que de costumbre" },
  bailarin: { nombre: ["Bailarín", "Bailarina"], habito: "Rap, urbano y disco", como: "Escucha más rap, reguetón, funk y disco que de costumbre" },
  trovador: { nombre: ["Trovador", "Trovadora"], habito: "Ensayo", como: "Ensaya más que de costumbre" },
  explorador: { nombre: ["Explorador", "Exploradora"], habito: "Artistas nuevos", como: "Escucha artistas que no conocías" },
  guardian: { nombre: ["Guardián", "Guardiana"], habito: "Cuidar la colección", como: "Completa letras, carátulas y datos" },
  nocturno: { nombre: ["Nocturno", "Nocturna"], habito: "Escuchar de noche", como: "Escucha música de noche" },
  dorado: { nombre: ["Dorado", "Dorada"], como: "Junta las otras siete" },
};
export const HABITOS = Object.keys(FORMAS).filter((f) => FORMAS[f].habito);

const CRIAS = { huevo: ["Huevo", "Huevo"], polluelo: ["Polluelo", "Cachorra"], volanton: ["Volantón", "Joven"] };
const JUANITO = { polluelo: "Chanchito", chucao: "Clásico" };
export const nombreForma = (quien, forma) => (quien === "juanito" && JUANITO[forma]) || (CRIAS[forma] || FORMAS[forma].nombre)[PERRAS.includes(quien) ? 1 : 0];

export const TEXTOS = {
  maqui: {
    chucao: "El clásico del bosque. Curioso con todo y fiel a nada en particular.",
    rockero: "Duerme con la cresta puesta. Para él, el volumen solo tiene un lado.",
    bailarin: "No camina, llega bailando. La cola le sigue el ritmo sola.",
    trovador: "Aprendió a afinar antes que a volar. Cuando ensayas le crecen hojas.",
    explorador: "Siempre vuelve con un artista nuevo bajo el ala.",
    guardian: "No se duerme si falta una carátula. Ordena las hojas por color.",
    nocturno: "Abre los ojos cuando apagas la luz. Conoce todas las estrellas por su nombre.",
    dorado: "Dicen que solo aparece cuando el bosque está completo.",
  },
  mamerta: {
    chucao: "Todo le parece bien, sobre todo la comida.",
    rockero: "Mueve las orejas al ritmo del bombo.",
    bailarin: "Da vueltas hasta marearse y empieza otra vez.",
    trovador: "Se echa al lado de la guitarra y no se mueve hasta el último acorde.",
    explorador: "Encuentra música nueva con el olfato.",
    guardian: "Ladra una vez por cada letra que falta.",
    nocturno: "Se acuesta cuando termina la última canción.",
    dorado: "Ya brillaba antes de la corona.",
  },
  bodoca: {
    chucao: "Una oreja para la música y la otra para lo que pase.",
    rockero: "Chica, blanca y la más ruidosa del bosque.",
    bailarin: "Baila de lado, como su oreja.",
    trovador: "Aúlla en el tono correcto, casi siempre.",
    explorador: "Si escucha algo nuevo, parte corriendo.",
    guardian: "Mira fijo las carátulas hasta que quedan derechas.",
    nocturno: "De noche parece una luna con patas.",
    dorado: "Nadie la vio llegar. Ella dice que siempre estuvo ahí.",
  },
  juanito: {
    chucao: "Llegó con su gorro verde y no se lo saca ni para dormir.",
    rockero: "Prueba sonido golpeando el barro.",
    bailarin: "Si hay un bajo sonando, ya está en la pista.",
    trovador: "Toca con las cuatro patas y desafina con ninguna.",
    explorador: "Mete el hocico en todos los discos que no conoce.",
    guardian: "Guarda cada carátula como si fuera una sandía.",
    nocturno: "Ensaya de madrugada, cuando los vecinos ya se rindieron.",
    dorado: "Una alcancía que solo junta canciones.",
  },
};

export const COMIDAS = {
  croqueta: { nombre: "Croqueta", una: "+1 croqueta" },
  maqui: { nombre: "Maqui", una: "+1 fruto de maqui" },
  hueso: { nombre: "Hueso", una: "+1 hueso" },
  sandia: { nombre: "Sandía", una: "+1 sandía" },
};
// La que más le gusta a cada una llena el doble (Martin, 30-12-2026).
export const PREDILECTA = { maqui: "maqui", mamerta: "hueso", bodoca: "croqueta", juanito: "sandia" };

// Cuántas canciones que bailan así (o de esos bailes) hay en las Metas de Go.
const deBaile = (...bailes) => (m) => m.generos.reduce((n, g) => n + (bailes.includes(baileDe(g.genero)) ? g.veces : 0), 0);
// Cuántas canciones de esa banda (o de varios nombres) se escucharon. En un compilado puede estar solo en la canción.
const deBanda = (...bandas) => (m) => m.artistas.reduce((n, a) => n + (bandas.some((b) => esArtista(a.artista, b) || esArtista(a.disco, b)) ? a.veces : 0), 0);
const porBanda = (nombre, sitio, banda, mas = {}) => ({ nombre, sitio, texto: `30 canciones de ${banda}`, meta: 30, van: deBanda(banda), ...mas });

// Los accesorios, del que va más abajo al que va encima. Uno por sitio. van(metas) dice cuánto va.
// propia: se toma con las manos o la boca, así que cada mascota tiene su hoja (dibujo.js).
export const ACCESORIOS = {
  peluche: porBanda("Juanito de peluche", "espalda", "Chancho en Piedra"),
  skate: porBanda("Skate", "espalda", "blink-182"),
  franela: porBanda("Camisa de franela", "cuello", "Pearl Jam"),
  poncho: porBanda("Poncho", "cuello", "Los Jaivas"),
  pepper: porBanda("Chaqueta de Pepper", "cuello", "The Beatles"),
  bufanda: { nombre: "Bufanda", sitio: "cuello", texto: "7 días seguidos de ensayo", meta: 7, van: (m) => m.racha },
  cadena: { nombre: "Cadena", sitio: "cuello", texto: "100 canciones urbanas", meta: 100, van: deBaile("urbano") },
  guitarra: { nombre: "Guitarrita", sitio: "manos", texto: "10 horas de ensayo", meta: 36000, van: (m) => m.ensayo, propia: true },
  trompeta: porBanda("Trompeta", "manos", "Ska-P", { propia: true }),
  zampona: porBanda("Zampoña", "manos", "Los Jaivas", { propia: true }),
  candelabro: porBanda("Candelabro", "manos", "Candelabro", { propia: true }),
  violin: porBanda("Violín", "manos", "Mägo de Oz", { propia: true }),
  lentes: { nombre: "Lentes", sitio: "cara", texto: "100 discos en la Colección", meta: 100, van: (m) => m.discos },
  antiparras: porBanda("Antiparras", "cabeza", "Digimon", { van: deBanda("Digimon Adventure", "Digimon", "Wada Kouji", "Kouji Wada") }),
  espinas: porBanda("Corona de espinas", "cabeza", "Kendrick Lamar"),
  audifonos: { nombre: "Audífonos", sitio: "cabeza", texto: "1.000 canciones escuchadas", meta: 1000, van: (m) => m.canciones },
  chupalla: { nombre: "Chupalla", sitio: "cabeza", texto: "100 canciones de folclor", meta: 100, van: deBaile("folclor") },
  cresta: { nombre: "Mohicano", sitio: "cabeza", texto: "200 canciones de punk y rock", meta: 200, van: deBaile("punk", "rock-chileno", "rocanrol", "rock-indie") },
  gorra: { nombre: "Gorra", sitio: "cabeza", texto: "100 canciones de rap", meta: 100, van: deBaile("rap") },
  boina: { nombre: "Boina", sitio: "cabeza", texto: "50 canciones de jazz", meta: 50, van: deBaile("jazz") },
};

// Mascotas que hay que ganarse. Al lograrlo, el huevo siguiente la trae seguro y después entra al azar.
export const SECRETAS = {
  juanito: { texto: "300 canciones de Chancho en Piedra", meta: 300, van: deBanda("Chancho en Piedra") },
};
export const cuantoVa = (logro, metas) => Math.min(100, Math.floor((100 * logro.van(metas)) / logro.meta));

// Los bailes en el orden en que se muestran, con su nombre.
export const BAILES = {
  punk: "Punk y rock", metal: "Metal", rap: "Rap y hip hop", urbano: "Reguetón y urbano", bailable: "Cumbia y pop",
  "rock-chileno": "Tocata penquista", rocanrol: "Rocanrol de bar", "rock-indie": "Bajo la lluvia",
  folclor: "Folclor", electronica: "Electrónica", funk: "Funk", disco: "Disco", ska: "Ska y reggae", jazz: "Jazz y blues",
  clasica: "Clásica", anime: "Anime y J-pop", romantica: "Romántica", tranquila: "Tranquila",
};
