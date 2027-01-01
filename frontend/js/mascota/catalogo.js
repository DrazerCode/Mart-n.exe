// catalogo.js: quiénes son las mascotas, sus formas, sus accesorios, su comida y sus textos.
// Solo datos: las reglas están en reglas.js. Un accesorio nuevo se agrega aquí, con su hoja de
// dibujos en img/mascota/ (la dibuja maquetas/mascota/sprites.py).
import { baileDe, esArtista } from "./animaciones.js";
import { ANIMES, oidasDeAnime } from "./animes.js";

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

// Cuántas canciones que bailan así (o de esos bailes) hay en las Metas de Go: las mismas que baila al sonar.
const deBaile = (...bailes) => (m) => m.generos.reduce((n, g) => n + (bailes.includes(baileDe(g.genero, g.artista)) ? g.veces : 0), 0);
// Cuántas canciones de esa banda (o de varios nombres) se escucharon. En un compilado puede estar solo en la canción.
const deBanda = (...bandas) => (m) => m.artistas.reduce((n, a) => n + (bandas.some((b) => esArtista(a.artista, b) || esArtista(a.disco, b)) ? a.veces : 0), 0);
const porBanda = (nombre, sitio, banda, mas = {}) => ({ nombre, sitio, tema: "bandas", texto: `30 canciones de ${banda}`, meta: 30, van: deBanda(banda), ...mas });

const porAnime = (nombre, sitio, id, mas = {}) => { const meta = mas.meta || 20; return { nombre, sitio, tema: "animes", texto: `${meta} canciones de ${ANIMES[id].nombre}`, meta, van: (m) => oidasDeAnime(m, id), ...mas }; };
const porGenero = (nombre, sitio, texto, bailes, mas = {}) => ({ nombre, sitio, tema: "generos", texto: `50 canciones de ${texto}`, meta: 50, van: deBaile(...bailes), ...mas });

// Los accesorios, del que va más abajo al que va encima. Uno por sitio. van(metas) dice cuánto va.
// tema: para el filtro de su rincón (filtros.js).
// propia: se toma con las manos o la boca, así que cada mascota tiene su hoja (dibujo.js).
export const ACCESORIOS = {
  peluche: porBanda("Juanito de peluche", "espalda", "Chancho en Piedra"),
  skate: porBanda("Skate", "espalda", "blink-182"),
  franela: porBanda("Camisa de franela", "cuello", "Pearl Jam"),
  poncho: porBanda("Poncho", "cuello", "Los Jaivas"),
  pepper: porBanda("Chaqueta de Pepper", "cuello", "The Beatles"),
  pijama: porBanda("Pijama a rayas", "cuello", "Bersuit Vergarabat"),
  jounin: porAnime("Chaleco jounin", "cuello", "naruto"),
  tachas: porGenero("Collar de tachas", "cuello", "metal", ["metal"]),
  bufanda: { nombre: "Bufanda", sitio: "cuello", tema: "uso", texto: "7 días seguidos de ensayo", meta: 7, van: (m) => m.racha },
  cadena: { nombre: "Cadena", sitio: "cuello", tema: "generos", texto: "100 canciones urbanas", meta: 100, van: deBaile("urbano") },
  guitarra: { nombre: "Guitarrita", sitio: "manos", tema: "uso", texto: "10 horas de ensayo", meta: 36000, van: (m) => m.ensayo, propia: true },
  trompeta: porBanda("Trompeta", "manos", "Ska-P", { propia: true }),
  zampona: porBanda("Zampoña", "manos", "Los Jaivas", { propia: true }),
  candelabro: porBanda("Candelabro", "manos", "Candelabro", { propia: true }),
  violin: porBanda("Violín", "manos", "Mägo de Oz", { propia: true }),
  teclado: porGenero("Keytar", "manos", "electrónica", ["electronica"], { propia: true }),
  espadon: porAnime("Espadón", "manos", "bleach", { propia: true }),
  lentes: { nombre: "Lentes", sitio: "cara", tema: "uso", texto: "100 discos en la Colección", meta: 100, van: (m) => m.discos },
  antiparras: porBanda("Antiparras", "cabeza", "Digimon", { tema: "animes", van: (m) => Math.max(deBanda("Digimon Adventure", "Digimon", "Wada Kouji", "Kouji Wada")(m), oidasDeAnime(m, "digimon")) }),
  espinas: porBanda("Corona de espinas", "cabeza", "Kendrick Lamar"),
  audifonos: { nombre: "Audífonos", sitio: "cabeza", tema: "uso", texto: "1.000 canciones escuchadas", meta: 1000, van: (m) => m.canciones },
  chupalla: { nombre: "Chupalla", sitio: "cabeza", tema: "generos", texto: "100 canciones de folclor", meta: 100, van: deBaile("folclor") },
  cresta: { nombre: "Mohicano", sitio: "cabeza", tema: "generos", texto: "200 canciones de punk y rock", meta: 200, van: deBaile("punk", "rock-chileno", "rocanrol", "rock-indie", "rock-argentino", "grunge") },
  gorra: { nombre: "Gorra", sitio: "cabeza", tema: "generos", texto: "100 canciones de rap", meta: 100, van: deBaile("rap") },
  boina: { nombre: "Boina", sitio: "cabeza", tema: "generos", texto: "50 canciones de jazz", meta: 50, van: deBaile("jazz") },
  rastas: porGenero("Rastas", "cabeza", "ska y reggae", ["ska"]),
  afro: porGenero("Afro", "cabeza", "funk y disco", ["funk", "disco"]),
  paja: porAnime("Sombrero de paja", "cabeza", "onepiece"),
  bandana: porAnime("Bandana ninja", "cabeza", "naruto", { meta: 40 }),
  calabaza: porBanda("Calabaza rota", "cabeza", "The Smashing Pumpkins"),
  "casco-dorado": porBanda("Casco dorado", "cabeza", "Daft Punk"),
  "casco-plateado": porBanda("Casco plateado", "cabeza", "Daft Punk", { texto: "60 canciones de Daft Punk", meta: 60 }),
};

// Los logros (0.11.7, metas aprobadas por Martin el 30-12-2026), con hasta tres niveles. va(metas) dice
// cuánto lleva; una meta puede depender de la Colección (función). El último nivel da la medalla dorada
// y los otros, comida: REGLAS.premios. Uno nuevo se agrega aquí, y si hay que contar algo más, en Metas (Go).
export const GRUPOS = { coleccion: "Cuidar la Colección", escuchar: "Escuchar", tocar: "Tocar", jugar: "Jugar" };
const hasta = (desde, a) => Array.from({ length: (a - desde) / 10 + 1 }, (_, i) => desde + 10 * i);
const DECADAS = hasta(1960, 2020);
export const LOGROS = {
  puntuar: { grupo: "coleccion", nombre: "Buen oído", que: "canciones puntuadas", metas: [25, 100, 500], va: (m) => m.calificadas },
  completos: { grupo: "coleccion", nombre: "Todo en su lugar", que: "discos con carátula, año y género", metas: [400, 600, 800], va: (m) => m.completos },
  letras: { grupo: "coleccion", nombre: "Con todas sus letras", que: "canciones con letra", metas: [2000, 2200, (m) => Math.max(2201, m.total)], va: (m) => m.letras },
  favoritas: { grupo: "coleccion", nombre: "Del corazón", que: "favoritas", metas: [10, 50, 100], va: (m) => m.favoritas },
  escuchas: { grupo: "escuchar", nombre: "Sin parar", que: "canciones escuchadas", metas: [1000, 5000], va: (m) => m.canciones },
  artistas: { grupo: "escuchar", nombre: "Caras nuevas", que: "artistas distintos", metas: [100, 250, 500], va: (m) => m.distintos },
  dias: { grupo: "escuchar", nombre: "Todos los días", que: "días con música", metas: [30, 100, 365], va: (m) => m.dias },
  decadas: { grupo: "escuchar", nombre: "Viaje en el tiempo", que: "décadas, de los 60 a los 2020", metas: [DECADAS.length], va: (m) => DECADAS.filter((d) => m.decadas.includes(d)).length },
  anime: { grupo: "escuchar", nombre: "Opening tras opening", que: "canciones de anime", metas: [50, 150, 300], va: (m) => m.anime },
  ensayo: { grupo: "tocar", nombre: "Manos a la obra", que: "horas de ensayo", metas: [1, 10, 50], va: (m) => Math.floor(m.ensayo / 360) / 10 },
  hojas: { grupo: "tocar", nombre: "Mi cancionero", que: "canciones en el Cancionero", metas: [10, 25, 50], va: (m) => m.hojas },
  tablaturas: { grupo: "tocar", nombre: "Seis líneas", que: "tablaturas", metas: [5, 15], va: (m) => m.tablaturas },
  traducidos: { grupo: "jugar", nombre: "Con subtítulos", que: "juegos con sus logros en español", metas: [1, 10, 30], va: (m) => m.traducidos || 0 },
  retro: { grupo: "jugar", nombre: "Vieja escuela", que: "juegos retro terminados", metas: [5, 20, 50], va: (m) => m.retro || 0 },
  modernos: { grupo: "jugar", nombre: "Nueva generación", que: "juegos modernos terminados", metas: [3, 10, 25], va: (m) => m.modernos || 0 },
  epocas: { grupo: "jugar", nombre: "Dos épocas", que: "consolas ganadas de cada época", metas: [1, 3, 5], va: (m) => m.epocas || 0 },
};
export const metaDe = (id, nivel, m) => { const x = LOGROS[id].metas[nivel]; return typeof x === "function" ? x(m) : x; };
export const esUltimo = (id, nivel) => nivel === LOGROS[id].metas.length - 1;
// De qué color es la medalla de un nivel: la última siempre es dorada.
export const colorMedalla = (id, nivel) => (nivel < 0 ? "gris" : esUltimo(id, nivel) ? "oro" : nivel ? "plata" : "bronce");

// Mascotas que hay que ganarse. Al lograrlo, el huevo siguiente la trae seguro y después entra al azar.
export const SECRETAS = {
  juanito: { texto: "300 canciones de Chancho en Piedra", meta: 300, van: deBanda("Chancho en Piedra") },
};
export const cuantoVa = (logro, metas) => Math.min(100, Math.floor((100 * logro.van(metas)) / logro.meta));

// Los bailes en el orden en que se muestran, con su nombre.
export const BAILES = {
  punk: "Punk y rock", metal: "Metal", rap: "Rap y hip hop", urbano: "Reguetón y urbano", bailable: "Cumbia y pop",
  "rock-chileno": "Tocata penquista", rocanrol: "Rocanrol de bar", "rock-indie": "Bajo la lluvia",
  "rock-argentino": "Recital en la cancha", grunge: "Grunge",
  folclor: "Folclor", electronica: "Electrónica", funk: "Funk", disco: "Disco", ska: "Ska y reggae", jazz: "Jazz y blues",
  clasica: "Clásica", anime: "Anime y J-pop", romantica: "Romántica", tranquila: "Tranquila",
};
