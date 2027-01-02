// guion.js: qué pantallas lleva el recital del semestre o del año y qué baila la mascota en cada una.
// Sin pantalla ni Go: se prueba con node --test. Lo dibuja recital.js.
import { BAILE_DE_ARTISTA, baileDe, esArtista } from "../mascota/animaciones.js";
import { BAILES } from "../mascota/catalogo.js";
import { generosDe } from "../generos.js";

// Cómo se dice el género si nadie lo escribió: algunos bailes llevan nombre de lugar.
const NOMBRES = { "rock-argentino": "Rock argentino", "rock-chileno": "Rock chileno", rocanrol: "Rocanrol", "rock-indie": "Rock indie" };
const MINIMO = 2; // con una sola escucha todo empata: no hay un «número uno»

// Las veces por baile, con el género tal como lo escribió Martin. Lo que no tiene género usa el de su artista.
export function generoTop(generos) {
  const deArtista = new Map();
  for (const g of generos) if (g.genero && !deArtista.has(g.artista)) deArtista.set(g.artista, g.genero);
  const bailes = new Map();
  for (const { genero, artista, veces } of generos) {
    const suyo = genero || deArtista.get(artista) || "";
    if (!suyo && !Object.keys(BAILE_DE_ARTISTA).some((b) => esArtista(artista, b))) continue;
    const baile = baileDe(suyo, artista), b = bailes.get(baile) || { baile, veces: 0, nombres: new Map() };
    b.veces += veces;
    // De «Rock Progresivo/Rock Chileno» se dice el que baila.
    const nombre = suyo.split(/[/;,|]+/).map((x) => x.trim()).find((x) => generosDe(x).length && baileDe(x) === baile);
    if (nombre) b.nombres.set(nombre, (b.nombres.get(nombre) || 0) + veces);
    bailes.set(baile, b);
  }
  const top = [...bailes.values()].sort((a, b) => b.veces - a.veces)[0];
  if (!top) return null;
  return { baile: top.baile, veces: top.veces, nombre: [...top.nombres].sort((a, b) => b[1] - a[1])[0]?.[0] || NOMBRES[top.baile] || BAILES[top.baile] };
}

// d: lo que devuelve musica.Servicio.Presentacion. Devuelve [{ id, baile, … }], o nada si no sonó música.
export function guionDe(d) {
  if (!d.escuchas) return [];
  const generoDeArtista = (a) => d.generos.find((g) => g.genero && g.artista.toLowerCase() === a.toLowerCase())?.genero || "";
  const vale = (x) => x && x.veces >= MINIMO;
  const [artista] = d.artistas, [disco] = d.discos, [cancion] = d.canciones, genero = generoTop(d.generos);
  const bailaCancion = cancion && baileDe(cancion.genero || generoDeArtista(cancion.artista), cancion.artista);
  return [
    { id: "entrada", baile: "celebra" },
    { id: "cuanto", baile: "escucha" },
    vale(artista) && { id: "artistas", baile: baileDe(generoDeArtista(artista.nombre), artista.nombre), color: artista.color },
    vale(disco) && { id: "disco", baile: baileDe(disco.genero, disco.artista), color: disco.color },
    vale(genero) && { id: "genero", ...genero },
    vale(cancion) && { id: "cancion", baile: bailaCancion, color: cancion.color },
    (vale(artista) || vale(cancion)) && { id: "afiche", baile: "celebra" },
  ].filter(Boolean);
}
