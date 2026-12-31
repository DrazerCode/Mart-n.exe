// animes.js: los animes que tienen accesorio. Una canción es de un anime si su disco se llama como él: así
// ordena Martin su música de anime, con los openings y endings juntos en un disco y cada artista real en su
// canción (30-12-2026). Vale también con apellido, «Naruto Shippuden» o «Pokémon Games Themes».
// Uno nuevo se agrega aquí, y su accesorio en catalogo.js.
import { plano } from "../formato.js";

export const ANIMES = {
  digimon: { nombre: "Digimon", se: /\bdigimon\b/ },
  onepiece: { nombre: "One Piece", se: /\bone ?piece\b/ },
  naruto: { nombre: "Naruto", se: /\bnaruto\b/ },
  bleach: { nombre: "Bleach", se: /^bleach\b/ },
};
// Cuántas veces se escuchó, con las Metas de Go.
export const oidasDeAnime = (m, id) => m.artistas.reduce((n, a) => n + (ANIMES[id].se.test(plano(a.album)) ? a.veces : 0), 0);
