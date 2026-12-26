import test from "node:test";
import assert from "node:assert/strict";
import { discosQueCalzan } from "./elegir-disco.js";

const discos = ["La Voz de los 80", "Deseo, carne y voluntad", "Moderno", "Década", "Pateando piedras"].map((titulo, id) => ({ id, titulo }));
const nombres = (t, n) => discosQueCalzan(discos, t, n).map((d) => d.titulo);

test("primero los que empiezan así, después por palabra y al final dentro de una", () => {
  assert.deepEqual(nombres("de"), ["Década", "Deseo, carne y voluntad", "La Voz de los 80", "Moderno"]);
  assert.deepEqual(nombres("de", 2), ["Década", "Deseo, carne y voluntad"]);
});

test("no se fija en tildes, mayúsculas ni signos", () => {
  assert.deepEqual(nombres("DESEO CARNE"), ["Deseo, carne y voluntad"]);
  assert.deepEqual(nombres("deseo, carne , vol"), ["Deseo, carne y voluntad"]);
  assert.deepEqual(nombres("decada"), ["Década"]);
  assert.deepEqual(nombres("  "), []);
  assert.deepEqual(nombres("zzz"), []);
});
