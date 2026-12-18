// Pruebas de letra.js:  cd frontend/js && node --test
import { test } from "node:test";
import assert from "node:assert/strict";
import { leerLetra, lineaActual } from "./letra.js";

test("LRC: marcas, varias por línea, etiquetas y desfase", () => {
  const l = leerLetra("[ar:Marea Lenta]\n[00:12.50] Hola\n[00:05.00][00:20.00] Coro\n[00:30.123]\n[offset:+500]");
  assert.equal(l.sincronizada, true);
  assert.deepEqual(l.lineas.map((x) => x.texto), ["Coro", "Hola", "Coro", ""]);
  assert.deepEqual(l.lineas.map((x) => x.t), [4.5, 12, 19.5, 29.623]);
});

test("letra sin tiempos y vacía", () => {
  assert.deepEqual(leerLetra("Una\nDos"), { sincronizada: false, lineas: [{ t: null, texto: "Una" }, { t: null, texto: "Dos" }] });
  assert.deepEqual(leerLetra(""), { sincronizada: false, lineas: [] });
});

test("lineaActual", () => {
  const { lineas } = leerLetra("[00:01.00] a\n[00:05.00] b\n[00:09.00] c");
  assert.equal(lineaActual(lineas, 0.5), -1);
  assert.equal(lineaActual(lineas, 1), 0);
  assert.equal(lineaActual(lineas, 7), 1);
  assert.equal(lineaActual(lineas, 100), 2);
});
