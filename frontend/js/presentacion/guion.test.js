import test from "node:test";
import assert from "node:assert/strict";
import { generoTop, guionDe } from "./guion.js";
import { ANIMACIONES } from "../mascota/animaciones.js";

const g = (genero, artista, veces) => ({ genero, artista, veces });
const datos = (mas = {}) => ({
  escuchas: 20, artistas: [{ nombre: "Bersuit Vergarabat", veces: 8 }], discos: [{ titulo: "Ten", artista: "Pearl Jam", genero: "Grunge", veces: 5 }],
  canciones: [{ titulo: "1979", artista: "The Smashing Pumpkins", genero: "", veces: 4 }], generos: [g("Rock Argentino", "Bersuit Vergarabat", 8), g("Grunge", "Pearl Jam", 5)], ...mas,
});

test("el recital completo, y cada uno con su baile", () => {
  const guion = guionDe(datos());
  assert.deepEqual(guion.map((p) => p.id), ["entrada", "cuanto", "artistas", "disco", "genero", "cancion", "afiche"]);
  assert.deepEqual(guion.slice(2, 6).map((p) => p.baile), ["rock-argentino", "grunge", "rock-argentino", "grunge"]);
  for (const p of guion) assert.ok(ANIMACIONES[p.baile], p.id);
});

test("con poca música, solo lo que tiene algo que contar", () => {
  const una = { artistas: [{ nombre: "X", veces: 1 }], discos: [], canciones: [{ titulo: "Y", artista: "X", veces: 1 }], generos: [g("", "X", 1)] };
  assert.deepEqual(guionDe(datos({ escuchas: 1, ...una })).map((p) => p.id), ["entrada", "cuanto"]);
  assert.deepEqual(guionDe(datos({ escuchas: 0, artistas: [], discos: [], canciones: [], generos: [] })), []);
});

test("el género que más sonó: suma por baile y se dice como está escrito", () => {
  const t = generoTop([g("Rock Progresivo/Rock Chileno", "Uno", 3), g("Rock Chileno", "Dos", 3), g("Grunge", "Pearl Jam", 5), g("", "Dos", 1), g("", "Nadie", 50)]);
  assert.deepEqual(t, { baile: "rock-chileno", veces: 7, nombre: "Rock Chileno" });
  // Sin género escrito, una banda con baile propio igual cuenta.
  assert.deepEqual(generoTop([g("", "Soda Stereo", 4)]), { baile: "rock-argentino", veces: 4, nombre: "Rock argentino" });
  assert.equal(generoTop([g("", "Nadie", 9)]), null);
});
