// animes.js: los animes que tienen accesorio. Una canción es de un anime si su artista es el nombre del
// anime: así ordena Martin su música de anime (30-12-2026). Vale también con apellido, «Naruto Shippuden».
// Uno nuevo se agrega aquí, y su accesorio en catalogo.js.
import { plano } from "../formato.js";

export const ANIMES = {
  digimon: { nombre: "Digimon", se: /\bdigimon\b/ },
  onepiece: { nombre: "One Piece", se: /\bone ?piece\b/ },
  naruto: { nombre: "Naruto", se: /\bnaruto\b/ },
  bleach: { nombre: "Bleach", se: /^bleach\b/ },
};
const es = (id, quien) => ANIMES[id].se.test(plano(quien));
// Cuántas veces se escuchó, con las Metas de Go.
export const oidasDeAnime = (m, id) => m.artistas.reduce((n, a) => n + (es(id, a.artista) || es(id, a.disco) ? a.veces : 0), 0);
