import test from "node:test";
import assert from "node:assert/strict";
import { FILTROS, accesoriosDe, leerFiltros, logrosDe } from "./filtros.js";
import { ACCESORIOS, LOGROS } from "./catalogo.js";

const ids = (lista) => lista.map(([id]) => id);
const metas = { generos: [], artistas: [], canciones: 900, discos: 50, racha: 0, ensayo: 0 };

test("cada accesorio tiene un tema que se puede filtrar, y ningún tema queda vacío", () => {
  const temas = Object.keys(FILTROS.accesorios.tema).filter((t) => t !== "todos");
  for (const [id, a] of Object.entries(ACCESORIOS)) assert.ok(temas.includes(a.tema), id);
  const total = temas.map((tema) => accesoriosDe({ estado: "todos", tema }, {}, metas).length);
  assert.ok(total.every(Boolean));
  assert.equal(total.reduce((a, b) => a + b), Object.keys(ACCESORIOS).length);
  assert.equal(ACCESORIOS.antiparras.tema, "animes");
});

test("ganados, por ganar y su orden", () => {
  const ganados = { gorra: "2026-12-30", bufanda: "2026-12-30" };
  assert.deepEqual(ids(accesoriosDe({ estado: "ganados", tema: "todos" }, ganados, metas)), ["bufanda", "gorra"]);
  assert.deepEqual(ids(accesoriosDe({ estado: "ganados", tema: "uso" }, ganados, metas)), ["bufanda"]);
  // Primero el más cercano: 900 de 1.000, 50 de 100 y nada.
  assert.deepEqual(ids(accesoriosDe({ estado: "faltan", tema: "uso" }, ganados, metas)), ["audifonos", "lentes", "guitarra"]);
  assert.equal(accesoriosDe({ estado: "faltan", tema: "uso" }, ganados, null).length, 3, "sin los números, igual se ven");
});

test("logros completos y en curso", () => {
  const medallas = { decadas: ["2026-12-30"], puntuar: ["2026-12-30"] };
  assert.deepEqual(ids(logrosDe({ estado: "completos" }, medallas)), ["decadas"]);
  assert.equal(logrosDe({ estado: "curso" }, medallas).length, Object.keys(LOGROS).length - 1);
});

test("se recuerda lo elegido, y lo dañado o desconocido vuelve a «Todos»", () => {
  assert.deepEqual(leerFiltros('{"accesorios":{"estado":"faltan","tema":"peces"}}'), { accesorios: { estado: "faltan", tema: "todos" }, logros: { estado: "todos" } });
  for (const x of [null, "", "{", "null", "3"]) assert.equal(leerFiltros(x).logros.estado, "todos");
});
