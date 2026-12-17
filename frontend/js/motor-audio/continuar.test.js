import { test } from "node:test";
import assert from "node:assert/strict";
import { elegirDisco } from "./continuar.js";

const discos = [
  { id: 1, artista: "Los Prisioneros", genero: "Rock", canciones: 10 },
  { id: 2, artista: "Los Prisioneros", genero: "Rock", canciones: 9 },
  { id: 3, artista: "Soda Stereo", genero: "rock ", canciones: 11 },
  { id: 4, artista: "Violeta Parra", genero: "Folclor", canciones: 12 },
  { id: 5, artista: "Vacío", genero: "Rock", canciones: 0 },
];
const ultima = { discoId: 1, artista: "Los Prisioneros", genero: "Rock" };

test("prefiere mismo género y otro artista", () => {
  assert.equal(elegirDisco(discos, ultima, new Set(), () => 0).id, 3);
});

test("si no hay otro artista, mismo género", () => {
  assert.equal(elegirDisco(discos, ultima, new Set([3]), () => 0).id, 2);
});

test("si no queda del género, cualquier otro", () => {
  assert.equal(elegirDisco(discos, ultima, new Set([2, 3]), () => 0).id, 4);
});

test("nunca el mismo disco ni discos sin canciones; null si no queda nada", () => {
  assert.equal(elegirDisco(discos, ultima, new Set([2, 3, 4])), null);
});

test("sin género conocido, al azar entre todos", () => {
  const d = elegirDisco(discos, { discoId: 4 }, new Set(), () => 0.99);
  assert.equal(d.id, 3);
});
