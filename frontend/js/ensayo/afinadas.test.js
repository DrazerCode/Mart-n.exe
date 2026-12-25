import { test } from "node:test";
import assert from "node:assert/strict";
import { Afinadas } from "./afinadas.js";

// Lecturas cada 40 ms, como el micrófono.
function tocar(a, reloj, cuerda, cents) {
  let recien = 0;
  for (const c of cents) { reloj.t += 40; if (a.leer(cuerda, c, reloj.t)) recien++; }
  return recien;
}
const repetir = (n, v) => Array(n).fill(v);

test("se marca al sostenerse en tono, aunque alguna lectura se escape", () => {
  const a = new Afinadas(), r = { t: 0 };
  assert.equal(tocar(a, r, 0, [22, 16, 9, ...repetir(5, 2)]), 0); // el ataque y muy poco rato
  assert.equal(tocar(a, r, 0, [7, 1, 1, 40, 2, 2, 1, 1, 0, 0]), 1);
  assert.ok(a.has(0) && !a.has(1));
});

test("sigue marcada al tocarla de nuevo o al pasar a otra", () => {
  const a = new Afinadas(), r = { t: 0 };
  tocar(a, r, 0, repetir(15, 1));
  tocar(a, r, 0, [35, 28, 20, 16, 8, 3, 3]);
  r.t += 5000; // silencio
  tocar(a, r, 0, [45]); // una lectura suelta
  tocar(a, r, 1, repetir(30, -30));
  assert.ok(a.has(0) && !a.has(1));
});

test("se desmarca si se mueve la clavija, y se puede volver a afinar", () => {
  const a = new Afinadas(), r = { t: 0 };
  tocar(a, r, 2, repetir(15, 0));
  tocar(a, r, 2, repetir(45, 30));
  assert.ok(!a.has(2));
  assert.equal(tocar(a, r, 2, repetir(15, -2)), 1);
  a.vaciar();
  assert.ok(!a.has(2));
});
