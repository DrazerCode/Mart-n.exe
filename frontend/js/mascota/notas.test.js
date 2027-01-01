import test from "node:test";
import assert from "node:assert/strict";
import { diaNota, paraCopiar } from "./notas.js";

test("el día de una nota", () => {
  const ahora = new Date(2027, 0, 2, 0, 30), dia = (...f) => diaNota(new Date(...f).getTime() / 1000, ahora);
  assert.equal(dia(2027, 0, 2, 0, 5), "hoy");
  assert.equal(dia(2027, 0, 1, 23, 59), "ayer");
  assert.equal(dia(2026, 11, 31, 23, 59), "31 dic 26");
  assert.equal(diaNota(new Date(2027, 2, 4).getTime() / 1000, new Date(2027, 4, 1)), "4 mar");
});
test("se copian solo las pendientes, en el orden en que se anotaron", () => {
  const n = (id, texto, lista = 0) => ({ id, texto, creada: 100 + id, lista });
  assert.equal(paraCopiar([n(3, "tres"), n(1, "uno\ncon más"), n(2, "dos", 500)]), "- uno\n  con más\n- tres");
  assert.equal(paraCopiar([]), "");
});
