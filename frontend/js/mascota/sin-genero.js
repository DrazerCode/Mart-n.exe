// sin-genero.js: qué género tiene una canción que no lo dice. Más de la mitad de la música de Martin no
// lo trae. La misma regla vale para el baile y para todo lo que se cuenta por género (accesorios, forma
// adulta y bailes conocidos): si la baila, suma. Sin pantalla ni Go: se prueba con node --test. La
// usa genero-artista.js, que trae los discos.
import { plano } from "../formato.js";
import { baileDe } from "./animaciones.js";

// El género más repetido de cada artista: { artista sin tildes: género }.
export function generosPorArtista(discos) {
  const cuenta = new Map();
  for (const { artista, genero, canciones } of discos) {
    if (!genero) continue;
    const suyos = cuenta.get(plano(artista)) || new Map();
    suyos.set(genero, (suyos.get(genero) || 0) + canciones);
    cuenta.set(plano(artista), suyos);
  }
  return new Map([...cuenta].map(([a, g]) => [a, [...g].sort((x, y) => y[1] - x[1])[0][0]]));
}

// Lo que dice una marca suya, como «Anime», si tiene baile.
export const generoDeMarca = (marcas) => (marcas || []).find((x) => baileDe(x) !== "bailable") || "";

// El suyo; si no, el de una marca; si no, el de los otros discos de su artista.
export const generoSegun = ({ genero, artista, marcas }, porArtista) =>
  genero || generoDeMarca(marcas) || porArtista.get(plano(artista)) || "";
