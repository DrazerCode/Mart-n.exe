// genero-artista.js: el género de una canción que no lo dice, con los discos de la Colección a mano.
// La regla está en sin-genero.js. Sin esto la mascota bailaba siempre lo mismo.
import { escuchar, llamar } from "../go.js";
import { marcasDe } from "../marcas.js";
import { generoDeMarca, generoSegun, generosPorArtista } from "./sin-genero.js";

let porArtista = null, pidiendo = null;
escuchar("musica:cambio", () => { porArtista = null; });

// Si Go no responde queda vacío hasta el próximo cambio, para no preguntar en cada cuadro.
const pedir = () => (pidiendo ||= llamar("musica.Servicio.Discos").then(generosPorArtista).catch(() => new Map())
  .then((m) => { porArtista = m; pidiendo = null; return m; }));

// Para el baile, que no puede esperar: alSaber se llama si hubo que ir a buscarlo.
export function generoDe(cancion, alSaber) {
  if (!cancion || cancion.genero) return cancion?.genero || "";
  const datos = { ...cancion, marcas: marcasDe(cancion) };
  if (porArtista) return generoSegun(datos, porArtista);
  const marca = generoDeMarca(datos.marcas);
  if (!marca) pedir().then(alSaber);
  return marca;
}

// Para lo que se cuenta: las escuchas por género que da Go (Metas y Habitos), con el que les falta.
export async function conGenero(generos) {
  if (generos.every((g) => g.genero)) return generos;
  const m = porArtista || await pedir();
  return generos.map((g) => ({ ...g, genero: generoSegun(g, m) }));
}
