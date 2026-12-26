import test from "node:test";
import assert from "node:assert/strict";
import { yaEsta } from "./repetida.js";

test("yaEsta compara sin tildes ni mayúsculas", () => {
  const hay = [{ titulo: "Canción Uno", artista: "Los Ñandúes" }];
  assert.equal(yaEsta(hay, { titulo: "cancion uno ", artista: "LOS NANDUES" }), true);
  assert.equal(yaEsta(hay, { titulo: "Canción Dos", artista: "Los Ñandúes" }), false);
  assert.equal(yaEsta([], { titulo: "", artista: "" }), false);
});
