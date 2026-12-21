import { test } from "node:test";
import assert from "node:assert/strict";
import { midiDe, nombreCompleto, frecuencia, centsHasta, cuerdaMasCercana, indicacion, CATALOGO, resumen, leerPlantillas, afinacionesDe } from "./afinaciones.js";

test("notas y frecuencias", () => {
  assert.equal(midiDe("A4"), 69);
  assert.equal(midiDe("E2"), 40);
  assert.equal(midiDe("F#3"), midiDe("Gb3"));
  assert.equal(midiDe("B0"), 23);
  assert.equal(midiDe("H2"), null);
  assert.equal(nombreCompleto(40), "E2");
  assert.equal(nombreCompleto(63, true), "E♭4");
  assert.ok(Math.abs(frecuencia(40) - 82.4069) < 0.001);
  assert.ok(Math.abs(frecuencia(69, 432) - 432) < 1e-9);
  assert.equal(centsHasta(440, 69), 0);
  assert.equal(centsHasta(frecuencia(69) * 2 ** (-3 / 1200), 69), -3);
});

test("catálogo completo y bien escrito", () => {
  for (const lista of Object.values(CATALOGO)) {
    const ids = new Set();
    for (const af of lista) {
      assert.ok(af.cuerdas.every(Number.isInteger), af.nombre);
      assert.ok(!ids.has(af.id), af.id);
      ids.add(af.id);
    }
  }
  assert.equal(resumen(CATALOGO.guitarra[0]), "E A D G B E");
  assert.equal(resumen(CATALOGO.guitarra[2]), "E♭ A♭ D♭ G♭ B♭ E♭");
});

test("cuerda más cercana e indicación", () => {
  const std = CATALOGO.guitarra[0].cuerdas;
  assert.equal(cuerdaMasCercana(109.8, std).indice, 1);
  assert.equal(Math.round(cuerdaMasCercana(109.8, std).cents), -3);
  assert.equal(cuerdaMasCercana(330, std).indice, 5);
  assert.equal(indicacion(-3), "afinada");
  assert.equal(indicacion(-10), "sube un poquito");
  assert.equal(indicacion(30), "baja");
  assert.equal(indicacion(-80), "sube bastante");
});

test("plantillas propias: se validan y se suman al final", () => {
  const json = JSON.stringify([
    { id: "p1", nombre: "Mi Open C", instrumento: "guitarra", cuerdas: [36, 43, 48, 55, 60, 64] },
    { id: "p2", nombre: "Rota", instrumento: "guitarra", cuerdas: ["x"] },
    { id: "p3", nombre: "Otra", instrumento: "violín", cuerdas: [55] },
  ]);
  const p = leerPlantillas(json);
  assert.equal(p.length, 1);
  assert.deepEqual(leerPlantillas("{malo"), []);
  const todas = afinacionesDe("guitarra", p);
  assert.equal(todas.at(-1).nombre, "Mi Open C");
  assert.ok(todas.at(-1).propia);
  assert.equal(afinacionesDe("bajo", p).length, CATALOGO.bajo.length);
});
