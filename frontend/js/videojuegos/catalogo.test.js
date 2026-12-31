import test from "node:test";
import assert from "node:assert/strict";
import { elegir, colorDeCaja, partirTitulo, tiempoJugado, ORDENES } from "./catalogo.js";

const juego = (titulo, mas = {}) => ({ titulo, orden: titulo.replace(/^The /, ""), archivo: titulo + ".smc", ultimaVez: 0, segundos: 0, agregado: 0, veces: 0, favorito: false, ...mas });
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
  assert.deepEqual(titulos({ filtros: ["favoritos"] }), ["Mega Man 2", "Pokémon"]);
  assert.deepEqual(titulos({ filtros: ["favoritos", "sinJugar"] }), ["Mega Man 2"]);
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
