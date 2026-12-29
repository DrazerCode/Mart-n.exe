// Pruebas de los órdenes y filtros de la Colección:  cd frontend/js && node --test
import { test } from "node:test";
import assert from "node:assert/strict";
import { ordenar, ORDENES } from "./ordenes.js";
import { filtrar, artistaDeDiscos, FILTROS, alternarFijado, incompleto } from "./filtros.js";

const ahora = 1_800_000_000;
const discos = [
  { id: 1, titulo: "Pateando piedras", artista: "Los Prisioneros", artistaOrden: "Prisioneros, Los", anio: 1986, genero: "Rock", escuchas: 40, calificacion: 5, agregado: ahora - 100 * 86400, portada: "a" },
  { id: 2, titulo: "La voz de los 80", artista: "Los Prisioneros", artistaOrden: "Prisioneros, Los", anio: 1984, genero: "Rock", escuchas: 10, calificacion: 0, agregado: ahora - 5 * 86400, portada: "b" },
  { id: 3, titulo: "Ángeles", artista: "Ana Tijoux", artistaOrden: "Ana Tijoux", anio: 2014, genero: "Hip hop", escuchas: 0, calificacion: 3, agregado: ahora - 2 * 86400, portada: "" },
  { id: 4, titulo: "Zeta", artista: "Artista desconocido", artistaOrden: "Artista desconocido", anio: 0, genero: "", escuchas: 3, calificacion: 0, agregado: ahora - 400 * 86400, portada: "c" },
];
const ids = (l) => l.map((d) => d.id);

test("ordenar por artista ignora el artículo y ordena por año dentro del artista", () => {
  assert.deepEqual(ids(ordenar(discos, "artista")), [3, 4, 2, 1]);
});

test("título con tildes, años con discos sin año al final, más escuchados", () => {
  assert.deepEqual(ids(ordenar(discos, "titulo")), [3, 2, 1, 4]);
  assert.deepEqual(ids(ordenar(discos, "anio")), [2, 1, 3, 4]);
  assert.deepEqual(ids(ordenar(discos, "anioDesc")), [3, 1, 2, 4]);
  assert.deepEqual(ids(ordenar(discos, "escuchados")), [1, 2, 4, 3]);
  assert.deepEqual(ids(ordenar(discos, "agregado")), [3, 2, 1, 4]);
  assert.deepEqual(ids(ordenar(discos, "calificacion")), [1, 3, 2, 4]);
});

test("al azar se mantiene igual entre dibujos", () => {
  const copia = discos.map((d) => ({ ...d }));
  const a = ids(ordenar(copia, "azar"));
  assert.deepEqual(ids(ordenar(copia, "azar")), a);
  assert.equal(a.length, 4);
});

test("marcas de la barra para recorrer", () => {
  assert.equal(ORDENES.artista.marca(discos[0]), "P");
  assert.equal(ORDENES.anio.marca(discos[3]), "—");
  assert.equal(ORDENES.calificacion.marca(discos[0]), "★★★★★");
});

test("valores de los filtros salen de la colección, con cuántos discos", () => {
  assert.deepEqual(FILTROS.artista.valores(discos), [
    { valor: "Ana Tijoux", cuantos: 1 }, { valor: "Artista desconocido", cuantos: 1 }, { valor: "Los Prisioneros", cuantos: 2 },
  ]);
  assert.deepEqual(FILTROS.decada.valores(discos).map((v) => v.valor), [2010, 1980]);
  assert.deepEqual(FILTROS.genero.valores(discos).map((v) => v.valor), ["Hip hop", "Rock"]);
});

test("filtrar por valor, listas rápidas y buscador", () => {
  assert.deepEqual(ids(filtrar(discos, { tipo: "artista", valor: "Los Prisioneros" })), [1, 2]);
  assert.deepEqual(ids(filtrar(discos, { tipo: "decada", valor: 1980 })), [1, 2]);
  assert.deepEqual(ids(filtrar(discos, { tipo: "calificacion", valor: 3 })), [1, 3]);
  assert.deepEqual(ids(filtrar(discos, { tipo: "recientes" }, null, ahora)), [2, 3]);
  assert.deepEqual(ids(filtrar(discos, { tipo: "escuchados" })), [1, 2, 4]);
  assert.deepEqual(ids(filtrar(discos, { tipo: "incompletos" })), [3, 4]);
  assert.deepEqual(ids(filtrar(discos, { tipo: "artista", valor: "Los Prisioneros" }, new Set([2, 3]))), [2]);
  assert.equal(incompleto(discos[0]), false);
});

test("filtrar por marca: discos con alguna canción que la tenga", () => {
  const con = discos.map((d) => ({ ...d, marcas: { 1: ["En vivo"], 3: ["Anime", "En vivo"] }[d.id] }));
  assert.deepEqual(FILTROS.marca.valores(con), [{ valor: "Anime", cuantos: 1 }, { valor: "En vivo", cuantos: 2 }]);
  assert.deepEqual(ids(filtrar(con, { tipo: "marca", valor: "En vivo" })), [1, 3]);
  assert.deepEqual(FILTROS.marca.valores(discos), []);
});

test("fijar como acceso rápido: máximo 3", () => {
  let f = ["artista", "anio"];
  f = alternarFijado(f, "genero");
  assert.deepEqual(f, ["artista", "anio", "genero"]);
  assert.deepEqual(alternarFijado(f, "decada"), f, "no deja fijar un cuarto");
  assert.deepEqual(alternarFijado(f, "anio"), ["artista", "genero"]);
});

test("el artista de una canción se reconoce sin mayúsculas ni tildes; un invitado no tiene discos", () => {
  assert.equal(artistaDeDiscos(discos, "los prisioneros"), "Los Prisioneros");
  assert.equal(artistaDeDiscos(discos, "Ana Tijóux"), "Ana Tijoux");
  assert.equal(artistaDeDiscos(discos, "Invitada"), null);
});
