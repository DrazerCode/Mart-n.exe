import { test } from "node:test";
import assert from "node:assert/strict";
import { gananciaPara, leerModo, SIN_DATOS } from "./nivelacion.js";

const c = (discoId, ganancia, gananciaDisco, pico) => ({ discoId, ganancia, gananciaDisco, pico });

test("modos", () => {
  const x = c(1, -6, -8);
  assert.equal(gananciaPara(x, "apagada"), 0);
  assert.equal(gananciaPara(x, "cancion"), -6);
  assert.equal(gananciaPara(x, "disco"), -8);
  assert.equal(gananciaPara(c(1, -6, undefined), "disco"), -6); // sin dato de disco: la de la canción
});

test("automática: disco solo si se escucha el disco", () => {
  const x = c(1, -6, -8);
  assert.equal(gananciaPara(x, "auto", { anterior: c(1, -5, -8) }), -8);
  assert.equal(gananciaPara(x, "auto", { siguiente: c(1, -5, -8) }), -8);
  assert.equal(gananciaPara(x, "auto", { anterior: c(2, -5, -4), siguiente: c(3, 0, 0) }), -6);
  assert.equal(gananciaPara(x, "auto"), -6);
});

test("sin medir y sin saturar", () => {
  assert.equal(gananciaPara(c(1, null, null), "cancion"), SIN_DATOS);
  assert.equal(gananciaPara(c(1, 6, 6, 0.8), "cancion"), 1.94); // −20·log10(0,8)
  assert.equal(gananciaPara(c(1, 1, 1, 0.5), "cancion"), 1);
  assert.equal(leerModo("raro"), "auto");
  assert.equal(leerModo("disco"), "disco");
});
