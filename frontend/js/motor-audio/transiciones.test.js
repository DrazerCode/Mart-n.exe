import { test } from "node:test";
import assert from "node:assert/strict";
import { leerAjustes, sonSeguidas, transicionEntre, curvasCruce, SOLAPE_SEGUIDO } from "./transiciones.js";

const c = (discoId, pista, numDisco = 1) => ({ discoId, pista, numDisco });

test("ajustes guardados", () => {
  assert.deepEqual(leerAjustes(null), { cruce: 0, sinPausas: true });
  assert.deepEqual(leerAjustes('{"cruce":40,"sinPausas":false}'), { cruce: 12, sinPausas: false });
  assert.deepEqual(leerAjustes("basura"), { cruce: 0, sinPausas: true });
});

test("pistas seguidas del mismo disco", () => {
  assert.ok(sonSeguidas(c(1, 3), c(1, 4)));
  assert.ok(sonSeguidas(c(1, 12, 1), c(1, 1, 2)));
  assert.ok(!sonSeguidas(c(1, 3), c(1, 5)));
  assert.ok(!sonSeguidas(c(1, 3), c(2, 4)));
  assert.ok(!sonSeguidas(c(1, 4), c(1, 3)));
});

test("qué transición usar", () => {
  const con = { cruce: 6, sinPausas: true };
  assert.deepEqual(transicionEntre(c(1, 1), c(1, 2), con, 200), { tipo: "seguido", segundos: SOLAPE_SEGUIDO });
  assert.deepEqual(transicionEntre(c(1, 1), c(2, 5), con, 200), { tipo: "cruzado", segundos: 6 });
  assert.deepEqual(transicionEntre(c(1, 1), c(2, 5), con, 9), { tipo: "cruzado", segundos: 3 });
  assert.deepEqual(transicionEntre(c(1, 1), c(1, 2), { cruce: 6, sinPausas: false }, 200), { tipo: "cruzado", segundos: 6 });
  assert.deepEqual(transicionEntre(c(1, 1), c(2, 1), { cruce: 0, sinPausas: true }, 200), { tipo: "normal", segundos: 0 });
  assert.deepEqual(transicionEntre(c(1, 1), null, con, 200), { tipo: "normal", segundos: 0 });
});

test("curvas de igual potencia", () => {
  const { sube, baja } = curvasCruce(11);
  assert.equal(sube[0], 0);
  assert.equal(baja[0], 1);
  assert.ok(Math.abs(sube[10] - 1) < 1e-6);
  for (let i = 0; i < 11; i++) assert.ok(Math.abs(sube[i] ** 2 + baja[i] ** 2 - 1) < 1e-5);
});
