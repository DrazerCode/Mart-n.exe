import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { VERSIONES, ETAPAS } from "./versiones.js";
import { comparar, entre, porEtapas, fechaLarga } from "./novedades.js";
import { iconos } from "../iconos.js";

const go = readFileSync(new URL("../../../internal/app/version.go", import.meta.url), "utf8");
const deGo = (nombre) => go.match(new RegExp(`${nombre}\\s*=\\s*"([^"]+)"`))[1];

test("la versión de version.go tiene sus novedades escritas", () => {
  const [ultima] = VERSIONES;
  assert.equal(ultima.version, deGo("versionNum"), "falta agregar esta versión arriba en novedades/versiones.js");
  assert.equal(ultima.nombre, deGo("version"), "el nombre no calza con el de version.go");
});

test("las versiones van de la más nueva a la más antigua y completas", () => {
  VERSIONES.forEach((v, i) => {
    if (i) {
      assert.ok(comparar(VERSIONES[i - 1].version, v.version) > 0, `${v.version} está fuera de orden`);
      assert.ok(VERSIONES[i - 1].fecha >= v.fecha, `la fecha de ${v.version}`);
    }
    assert.match(v.fecha, /^\d{4}-\d\d-\d\d$/);
    assert.ok(v.nombre && v.cambios.length, `${v.version} sin nombre o sin cambios`);
    // Desde la 0.10.12 se ven en la ventana: llevan ícono, título y texto.
    if (comparar(v.version, "0.10.12") >= 0) {
      for (const c of v.cambios) assert.ok(iconos[c.icono] && c.titulo && c.texto, `${v.version}: a un cambio le falta ícono, título o texto`);
    }
  });
});

test("comparar es por números, no por texto", () => {
  assert.ok(comparar("0.10.2", "0.9.9") > 0);
  assert.ok(comparar("0.10.2", "0.10.12") < 0);
  assert.equal(comparar("1.0.0", "1.0.0"), 0);
});

test("qué se muestra al actualizar", () => {
  const lista = ["0.10.14", "0.10.13", "0.10.12", "0.10.11"].map((version) => ({ version }));
  const ver = (desde, actual) => entre(desde, actual, lista).map((v) => v.version);
  assert.deepEqual(ver("0.10.13", "0.10.14"), ["0.10.14"]);
  assert.deepEqual(ver("0.10.11", "0.10.14"), ["0.10.14", "0.10.13", "0.10.12"], "se saltó varias: van todas");
  assert.deepEqual(ver("0.10.14", "0.10.14"), [], "ya se vieron");
  assert.deepEqual(ver("0.10.14", "0.10.12"), [], "volvió a una anterior");
  assert.deepEqual(ver("0.10.11", "0.10.12"), ["0.10.12"], "nunca adelanta las que aún no tiene");
});

test("cada versión cae en una sola etapa", () => {
  const etapas = porEtapas();
  assert.equal(etapas.length, ETAPAS.length, "hay una etapa vacía");
  assert.deepEqual(etapas.flatMap((e) => e.versiones), VERSIONES);
  assert.equal(etapas.at(-1).versiones.at(-1).version, "0.0.5");
});

test("fecha en palabras", () => assert.equal(fechaLarga("2026-12-08"), "8 de diciembre"));
