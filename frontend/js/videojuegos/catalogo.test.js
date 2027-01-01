import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { elegir, colorDeCaja, partirTitulo, tiempoJugado, ORDENES, CONSOLAS, FILTROS, valoresDe, formaDeCasilla, textoFiltro } from "./catalogo.js";

const juego = (titulo, mas = {}) => ({ titulo, orden: titulo.replace(/^The /, ""), archivo: titulo + ".smc", ultimaVez: 0, segundos: 0, agregado: 0, veces: 0, favorito: false, consola: "snes", anio: 0, genero: "", ...mas });
const JUEGOS = [
  juego("The Lion King", { ultimaVez: 5, veces: 1, segundos: 30 }),
  juego("Mega Man 10"), juego("Mega Man 2", { favorito: true }),
  juego("Pokémon", { ultimaVez: 9, veces: 3, segundos: 10, favorito: true }),
];
const titulos = (o) => elegir(JUEGOS, o).map((j) => j.titulo);

test("por nombre: sin contar «The» y con los números en orden", () => {
  assert.deepEqual(titulos(), ["The Lion King", "Mega Man 2", "Mega Man 10", "Pokémon"]);
});
test("los demás órdenes, con el nombre para desempatar", () => {
  assert.deepEqual(titulos({ orden: "recientes" }), ["Pokémon", "The Lion King", "Mega Man 2", "Mega Man 10"]);
  assert.deepEqual(titulos({ orden: "jugados" })[0], "The Lion King");
  assert.deepEqual(titulos({ orden: "uno que ya no existe" }), titulos());
  assert.ok(Object.values(ORDENES).every((o) => o.nombre));
});
test("buscar sin tildes y con las palabras en cualquier orden", () => {
  assert.deepEqual(titulos({ busqueda: "pokemon" }), ["Pokémon"]);
  assert.deepEqual(titulos({ busqueda: " man  MEGA 1" }), ["Mega Man 10"]);
});
test("los filtros se suman", () => {
  assert.deepEqual(titulos({ filtros: { favoritos: true } }), ["Mega Man 2", "Pokémon"]);
  assert.deepEqual(titulos({ filtros: { favoritos: true, sinJugar: true } }), ["Mega Man 2"]);
});
test("elegir no desordena la lista original", () => {
  titulos({ orden: "recientes" });
  assert.equal(JUEGOS[0].titulo, "The Lion King");
});
test("caja, título y tiempo", () => {
  assert.equal(colorDeCaja("Doom"), colorDeCaja("Doom"));
  assert.match(colorDeCaja(""), /^#/);
  assert.deepEqual(partirTitulo("Zelda: A Link: to"), ["Zelda", "A Link: to"]);
  assert.deepEqual(partirTitulo("Doom"), ["Doom", ""]);
  assert.deepEqual([0, 40, 3720].map(tiempoJugado), ["0 min", "menos de 1 min", "1 h 2 min"]);
});

const VARIOS = [
  juego("A", { consola: "psp", anio: 1994, genero: "Rol", jugadores: 1 }), juego("B", { anio: 1999, genero: "Rol", jugadores: 2 }),
  juego("C", { anio: 2003, genero: "Acción", jugadores: 8 }), juego("D", { jugadores: 0 }),
];
test("los valores de un filtro cuentan lo que queda con los otros filtros", () => {
  const v = (t, f) => valoresDe(VARIOS, t, f).map((x) => [x.texto, x.cuantos]);
  assert.deepEqual(v("genero"), [["Acción", 1], ["Rol", 2]]);
  assert.deepEqual(v("genero", { consola: "snes", genero: "Rol" }), [["Acción", 1], ["Rol", 1]]);
  assert.deepEqual(v("decada"), [["1990s", 2], ["2000s", 1]]);
  assert.deepEqual(v("jugadores"), [["1 jugador", 1], ["2 jugadores", 1], ["4 o más", 1]]);
  assert.deepEqual(v("epoca"), [["Retro", 4]]);
  assert.deepEqual(v("consola"), [["Super Nintendo", 3], ["PSP", 1]]);
  assert.equal(textoFiltro("decada", 1990), "1990s");
  assert.equal(textoFiltro("espanol", true), "En español");
});
test("un filtro guardado que ya no existe no esconde nada", () => {
  assert.equal(elegir(VARIOS, { filtros: { otro: 1 } }).length, 4);
});
test("por año, los que no lo dicen van al final", () => {
  assert.deepEqual(elegir(VARIOS, { orden: "anio" }).map((j) => j.titulo), ["A", "B", "C", "D"]);
});
test("la casilla toma la forma de la consola, o la de la que más tiene", () => {
  assert.equal(formaDeCasilla(VARIOS.slice(1)), 7 / 5);
  assert.equal(formaDeCasilla(VARIOS), 7 / 5);
  assert.equal(formaDeCasilla(VARIOS.slice(0, 1)), 4 / 7);
  assert.equal(formaDeCasilla([]), 1);
});
test("las consolas son las mismas que en Go", () => {
  const go = readFileSync(new URL("../../../internal/juegos/consolas.go", import.meta.url), "utf8").split("var SoloFisicas")[0];
  assert.deepEqual([...go.matchAll(/\{ID: "(\w+)", Nombre: "([^"]+)"/g)].map((m) => [m[1], m[2]]), Object.entries(CONSOLAS).map(([id, c]) => [id, c.nombre]));
  assert.ok(Object.values(FILTROS).every((f) => f.nombre && (f.valores ? f.dato : f.pasa)));
});
