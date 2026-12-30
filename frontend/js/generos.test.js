import test from "node:test";
import assert from "node:assert/strict";
import { arreglarGenero, distancia, generosDe } from "./generos.js";

test("formas parecidas de un género se entienden igual", () => {
  for (const g of ["Reggaeton", "Reggaetón", "Reguetón", "regueton", "Reggueton", "REGGUETÓN", "Regaeton", "Reggeaton", "Reggaetton"]) assert.equal(arreglarGenero(g), "reggaeton", g);
  const casos = {
    Regge: "reggae", "Electrónica": "electronica", Eletronica: "electronica", Gruge: "grunge", "Rock Alternatibo": "rock alternativo",
    "Rock Arjentino": "rock argentino", Folcklore: "folklore", Cunbia: "cumbia",
  };
  for (const [g, q] of Object.entries(casos)) assert.equal(arreglarGenero(g), q, g);
});

test("lo que está bien, o no se parece a nada, queda como está", () => {
  for (const g of ["rock clasico", "hip-hop", "j-pop", "r&b", "funk", "rap", "trap", "soul", "hard rock", "shoegaze", "garage", "industrial", "house", "latin", "discografia", "score", "world music"]) assert.equal(arreglarGenero(g), g);
  assert.equal(arreglarGenero(undefined), "");
});

test("varios géneros en uno, en su orden", () => {
  assert.deepEqual(generosDe("Funk/Rock Chileno"), ["funk", "rock chileno"]);
  assert.deepEqual(generosDe("Pop; Rock, Indie"), ["pop", "rock", "indie"]);
  assert.deepEqual(generosDe(""), []);
});

test("distancia: también letras dadas vuelta", () => {
  assert.equal(distancia("regeaton", "regaeton"), 1);
  assert.equal(distancia("casa", "casas"), 1);
});
