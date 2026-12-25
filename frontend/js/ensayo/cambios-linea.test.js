import test from "node:test";
import assert from "node:assert/strict";
import { cambiarLetra, mover, partir, ponerEn, unir } from "./cambios-linea.js";
import { escribirLinea, leerCancion } from "./cancion.js";

const L = (s) => leerCancion(s)[0];
const S = (l) => escribirLinea({ ...l, tipo: "letra" });

test("los acordes siguen a su letra al escribir", () => {
  const l = L("[Am]Cae la [F]lluvia");
  assert.equal(S(cambiarLetra(l, "Cae toda la lluvia", 8)), "[Am]Cae toda la [F]lluvia");
  assert.equal(S(cambiarLetra(l, "Y Cae la lluvia", 2)), "Y [Am]Cae la [F]lluvia"); // escribir antes corre el acorde
  assert.equal(S(cambiarLetra(l, "Cae la lluvias", 14)), "[Am]Cae la [F]lluvias");
  assert.equal(S(cambiarLetra(l, "Cae lluvia", 4)), "[Am]Cae [F]lluvia");
  assert.equal(S(cambiarLetra(l, "Cae la ", 7)), "[Am]Cae la [F]"); // se borró su palabra: queda donde estaba
  assert.equal(S(cambiarLetra(l, "", 0)), "[Am]");
  assert.equal(S(cambiarLetra(L("[C]luz"), "lluz", 1)), "l[C]luz"); // con letras repetidas manda el cursor
  assert.equal(S(cambiarLetra(L("[C]luz"), "lluz", 2)), "[C]lluz");
  assert.equal(S(cambiarLetra(L("Fin [G]"), "Final", 5)), "Final [G]");
  assert.equal(S(cambiarLetra(L("Hola[G]"), "Hola a todos", 12)), "Hola[G] a todos");
});

test("partir y unir líneas", () => {
  const [a, b] = partir(L("[Am]Cae la [F]lluvia [C]hoy"), 6);
  assert.deepEqual([S(a), S(b)], ["[Am]Cae la", "[F]lluvia [C]hoy"]);
  const u = unir(a, b);
  assert.deepEqual([S(u.linea), u.pos], ["[Am]Cae la [F]lluvia [C]hoy", 7]);
  assert.deepEqual([S(unir(L("Hola"), { letra: "", acordes: [] }).linea), unir(L("Hola"), { letra: "", acordes: [] }).pos], ["Hola", 4]);
  assert.equal(S(unir(L("nadie b"), L("arre"), true).linea), "nadie barre");
  assert.equal(S(unir({ letra: "", acordes: [] }, L("[C]Hola")).linea), "[C]Hola");
  assert.equal(S(unir(L("[Am] [F]"), L("[C]Hola")).linea), "[Am] [F]  [C]Hola");
});

test("poner, quitar y mover un acorde", () => {
  const l = L("[Am]Cae la lluvia");
  assert.equal(S(ponerEn(l, 4, "G")), "[Am]Cae [G]la lluvia");
  assert.equal(S(ponerEn(l, 0, "")), "Cae la lluvia");
  assert.equal(S(mover(l, 0, 7)), "Cae la [Am]lluvia");
  assert.equal(S(mover(ponerEn(l, 7, "F"), 0, 7)), "Cae la [F]l[Am]luvia"); // el que llega queda al lado
});
