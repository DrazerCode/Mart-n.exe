import test from "node:test";
import assert from "node:assert/strict";
import { oidasDeAnime } from "./animes.js";

test("las canciones de un anime son las de su disco, las cante quien las cante", () => {
  const m = { artistas: [["FLOW", 5, "Naruto"], ["YUI", 3, "Naruto Shippuden"], ["TVXQ", 4, "ONE PIECE"], ["SID", 2, "Bleach"], ["Nirvana", 9, "Con Bleach encima"], ["Wada Kouji", 6, "Digimon Adventure 02"], ["FLOW", 7, "Otro disco"], ["X", 1]].map(([artista, veces, album]) => ({ artista, disco: artista, album, veces })) };
  assert.deepEqual(["naruto", "onepiece", "bleach", "digimon"].map((id) => oidasDeAnime(m, id)), [8, 4, 2, 6]);
});
