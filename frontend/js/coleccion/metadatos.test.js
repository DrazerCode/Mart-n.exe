// Pruebas del editor de metadatos:  cd frontend/js && node --test
import { test } from "node:test";
import assert from "node:assert/strict";
import { faltantes, valorComun, contarCambios } from "./metadatos.js";

const completa = { titulo: "Luz", artista: "Marea", disco: "Cobre", artistaDisco: "Marea", anio: 2023, genero: "Rock", pista: 1, portada: true };

test("faltantes: completa, incompleta y sin portada", () => {
  assert.equal(faltantes(completa).estado, "completa");
  const r = faltantes({ ...completa, anio: 0, genero: "" });
  assert.equal(r.estado, "incompleta");
  assert.deepEqual(r.faltan, ["año", "género"]);
  assert.equal(faltantes({ ...completa, portada: false }).estado, "sinPortada");
  // Con una portada nueva elegida ya no falta.
  assert.equal(faltantes({ ...completa, portada: false }, { datos: "x" }).estado, "completa");
  // Basta el artista del disco.
  assert.equal(faltantes({ ...completa, artista: "" }).estado, "completa");
});

test("valorComun: igual en todas o undefined si difieren", () => {
  const l = [{ anio: 1984 }, { anio: 1984 }, { anio: 1986 }];
  assert.equal(valorComun(l, [0, 1], "anio"), 1984);
  assert.equal(valorComun(l, [0, 2], "anio"), undefined);
  assert.equal(valorComun(l, [], "anio"), "");
});

test("contarCambios cuenta campos distintos, no canciones", () => {
  const o = [{ ...completa }, { ...completa, pista: 2 }];
  const e = [{ ...completa, genero: "Pop" }, { ...completa, pista: 2, genero: "Pop", titulo: "Otra" }];
  assert.equal(contarCambios(o, e), 2);
  assert.equal(contarCambios(o, o.map((x) => ({ ...x }))), 0);
});
