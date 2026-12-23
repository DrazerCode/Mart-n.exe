import test from "node:test";
import assert from "node:assert/strict";
import { SIN_FILTROS, cuantosFiltros, filtrar, valoresDe } from "./filtros-cancionero.js";

const hoja = (id, titulo, artista, tono, acordes, mas = {}) => ({ id, titulo, artista, genero: "", tono, acordes, transporte: 0, cejilla: 0, cancioneros: [], ...mas });
const H = [
  hoja(1, "Órbita", "Marea", "Am", ["Am", "F", "C", "G"], { genero: "Rock", cancioneros: [7] }),
  hoja(2, "Faro", "Ánima", "D", ["D", "A", "Bm", "G"], { genero: "Folclor" }),
  hoja(3, "Brisa", "Marea", "Bm", ["Bm", "G", "D", "A/C♯"], { cejilla: 2 }), // se toca Am F C G/B
];
const ids = (f) => filtrar(H, f).map((h) => h.id);

test("por texto, sin tildes, y ordenadas por título", () => {
  assert.deepEqual(ids({}), [3, 2, 1]);
  assert.deepEqual(ids({ busca: "orb mar" }), [1]);
  assert.deepEqual(ids({ busca: "anima" }), [2]);
});
test("por cancionero, artista, género y tono", () => {
  assert.deepEqual(ids({ grupo: 7 }), [1]);
  assert.deepEqual(ids({ artista: "Marea" }), [3, 1]);
  assert.deepEqual(ids({ genero: "Folclor" }), [2]);
  assert.deepEqual(ids({ tono: "Bm" }), [3]);
});
test("por acordes: los que se pisan, con la cejilla puesta", () => {
  assert.deepEqual(ids({ acordes: "Am F" }), [3, 1]);
  assert.deepEqual(ids({ acordes: "am, f c g", modo: "solo" }), [3, 1]);
  assert.deepEqual(ids({ acordes: "D G A", modo: "solo" }), []);
  assert.deepEqual(ids({ acordes: "D G A Bm Em", modo: "solo" }), [2]);
  assert.deepEqual(ids({ acordes: "zz" }), [3, 2, 1]); // a medio escribir no filtra
});
test("valores y cuenta de filtros", () => {
  assert.deepEqual(valoresDe(H).artistas, ["Ánima", "Marea"]);
  assert.equal(cuantosFiltros(SIN_FILTROS), 0);
  assert.equal(cuantosFiltros({ ...SIN_FILTROS, tono: "Am", acordes: "C" }), 2);
});
