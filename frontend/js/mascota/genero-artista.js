// genero-artista.js: el género de una canción que no lo dice, según los otros discos de su artista.
// Más de la mitad de la música de Martin no trae género, y así la mascota bailaba siempre lo mismo.
import { escuchar, llamar } from "../go.js";
import { plano } from "../formato.js";
import { marcasDe } from "../marcas.js";
import { baileDe } from "./animaciones.js";

let porArtista = null, pidiendo = false;
escuchar("musica:cambio", () => { porArtista = null; });

// El género más repetido de cada artista: { artista sin tildes: género }. Se prueba con node --test.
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

// alSaber se llama si hubo que ir a buscarlo: la primera vez no está a mano.
export function generoDe(cancion, alSaber) {
  if (!cancion || cancion.genero) return cancion?.genero || "";
  // Una marca como «Anime» también dice qué música es.
  const marca = marcasDe(cancion).find((x) => baileDe(x) !== "bailable");
  if (marca) return marca;
  if (porArtista) return porArtista.get(plano(cancion.artista)) || "";
  if (!pidiendo) {
    pidiendo = true;
    llamar("musica.Servicio.Discos").then((d) => { porArtista = generosPorArtista(d); }, () => { porArtista = new Map(); })
      .finally(() => { pidiendo = false; alSaber(); });
  }
  return "";
}
