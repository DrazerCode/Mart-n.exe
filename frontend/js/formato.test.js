import { test } from "node:test";
import assert from "node:assert/strict";
import { cuantos, duracionLarga, peso, plano } from "./formato.js";

test("duración de una lista", () => {
  assert.equal(duracionLarga(0), "0 min");
  assert.equal(duracionLarga(44 * 60000), "44 min");
  assert.equal(duracionLarga(60 * 60000), "1 h");
  assert.equal(duracionLarga(72 * 60000 + 20000), "1 h 12 min");
});

test("peso de un archivo", () => {
  assert.equal(peso(3456789), "3,5 MB");
  assert.equal(peso(12000000), "12,0 MB");
  assert.equal(peso(0), "");
});

test("singular y plural", () => {
  assert.equal(cuantos(1, "canción", "canciones"), "1 canción");
  assert.equal(cuantos(0, "canción", "canciones"), "0 canciones");
  assert.equal(cuantos(12345, "canción", "canciones"), "12.345 canciones");
});

test("buscar sin importar mayúsculas ni tildes", () => {
  assert.equal(plano("Último ÑANDÚ"), "ultimo nandu");
  assert.equal(plano(null), "");
});
