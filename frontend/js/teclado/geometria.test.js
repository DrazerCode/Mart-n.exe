// Pruebas de «cuál es el más cercano»:  cd frontend/js && node --test
import { test } from "node:test";
import assert from "node:assert/strict";
import { masCercana } from "./geometria.js";

const caja = (left, top, ancho = 40, alto = 40) => ({ left, top, right: left + ancho, bottom: top + alto });

test("en una cuadrícula va a la vecina de cada lado", () => {
  const c = [];
  for (let f = 0; f < 3; f++) for (let k = 0; k < 3; k++) c.push(caja(k * 60, f * 60));
  const centro = c[4], otras = c.map((x, i) => (i === 4 ? caja(9999, 9999) : x));
  assert.equal(masCercana(centro, otras, "derecha"), 5);
  assert.equal(masCercana(centro, otras, "izquierda"), 3);
  assert.equal(masCercana(centro, otras, "arriba"), 1);
  assert.equal(masCercana(centro, otras, "abajo"), 7);
});

test("sin nada hacia ese lado devuelve -1", () => {
  assert.equal(masCercana(caja(0, 0), [caja(100, 0)], "izquierda"), -1);
  assert.equal(masCercana(caja(0, 0), [], "abajo"), -1);
});

test("prefiere la enfrentada antes que una más cercana pero corrida", () => {
  assert.equal(masCercana(caja(0, 0), [caja(300, 50), caja(0, 120)], "abajo"), 1);
});

test("desde una fila ancha baja a la primera de una hilera de botones", () => {
  assert.equal(masCercana(caja(0, 0, 800), [caja(500, 60), caja(0, 60), caja(250, 60)], "abajo"), 1);
});

test("botones de distinto alto en la misma línea no cuentan como arriba o abajo", () => {
  assert.equal(masCercana(caja(0, 10, 40, 30), [caja(60, 0, 40, 50)], "abajo"), -1);
  assert.equal(masCercana(caja(0, 10, 40, 30), [caja(60, 0, 40, 50)], "derecha"), 0);
});
