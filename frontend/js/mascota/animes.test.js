import test from "node:test";
import assert from "node:assert/strict";
import { oidasDeAnime } from "./animes.js";

test("las canciones de un anime son las que tienen su nombre de artista", () => {
  const m = { artistas: [["Naruto", 5], ["Naruto Shippuden", 3], ["ONE PIECE", 4], ["OnePiece", 1], ["Varios", 2, "Bleach"], ["The Bleachers", 9], ["Digimon Adventure 02", 6]].map(([artista, veces, disco = artista]) => ({ artista, disco, veces })) };
  assert.deepEqual(["naruto", "onepiece", "bleach", "digimon"].map((id) => oidasDeAnime(m, id)), [8, 5, 2, 6]);
});
