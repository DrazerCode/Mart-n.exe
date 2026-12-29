import { test } from "node:test";
import assert from "node:assert/strict";
import { heredar, leerEstructura, medidasDe, ordenDe } from "./tablatura-estructura.js";
import { Editor, escribirContenido, eventoEn, guionDe, leerContenido, mismoLugar } from "./tablatura.js";

const GUITARRA = [40, 45, 50, 55, 59, 64];
// «A |: B [1 C :| [2 D» → compases con esa estructura
const armar = (...cs) => cs.map((c) => ({ pulsos: [{ d: 1, n: [[0, 1]] }], ...c }));
const orden = (...cs) => ordenDe(armar(...cs)).join("");
const guion = (compases, opciones) => guionDe({ compases, cuerdas: GUITARRA, compas: "4/4", bpm: 120 }, opciones);

test("orden: repeticiones, con y sin inicio, varias veces y seguidas", () => {
  assert.equal(orden({}, {}, {}), "012");
  assert.equal(orden({}, { abre: true }, { cierra: 2 }, {}), "012123");
  assert.equal(orden({}, { cierra: 3 }, {}), "0101012");
  assert.equal(orden({ cierra: 2 }, { cierra: 2 }, {}), "00112");
  assert.equal(orden({ abre: true }, { cierra: 2 }, { abre: true, cierra: 2 }), "010122");
  assert.equal(orden({ abre: true }, {}), "01");
});

test("orden: casillas", () => {
  assert.equal(orden({ abre: true }, { casilla: [1], cierra: 2 }, { casilla: [2] }, {}), "01023");
  assert.equal(orden({ abre: true }, { casilla: [1, 2], cierra: 3 }, { casilla: [3] }, {}), "0101023");
  assert.equal(orden({ abre: true }, { casilla: [1], cierra: 2 }, { casilla: [2] }, {}, { cierra: 2 }), "0102343" + "4");
  assert.equal(orden({ abre: true }, { casilla: [1], cierra: 2 }, { casilla: [2] }, { abre: true }, { cierra: 2 }), "0102" + "3434");
});

test("medidas: cada cambio rige hasta el próximo", () => {
  const m = medidasDe(armar({}, { compas: "3/4" }, { bpm: 60 }, {}, { compas: "4/4", bpm: 90 }), { compas: "4/4", bpm: 120 });
  assert.deepEqual(m.map((x) => `${x.compas} ${x.bpm}`), ["4/4 120", "3/4 120", "3/4 60", "3/4 60", "4/4 90"]);
});

test("se guarda, y lo dañado se descarta", () => {
  const todo = armar({ parte: "Coro", compas: "3/4", bpm: 100, abre: true, cierra: 3, casilla: [1, 2] });
  assert.deepEqual(leerContenido(escribirContenido(todo), 6), todo);
  assert.deepEqual(leerEstructura({ parte: "  ", compas: "9/7", bpm: 5000, abre: "sí", cierra: 1, casilla: [0, "2", 99] }), {});
  assert.deepEqual(leerEstructura({ casilla: [2, 1, 2] }), { casilla: [1, 2] });
  assert.deepEqual(leerEstructura(null), {});
});

test("guion: el tiempo sigue los cambios de compás y tempo, y la velocidad vale para todos", () => {
  const cs = armar({}, { compas: "2/4", bpm: 60 }, {});
  cs[1].pulsos = [{ d: 2, n: [[0, 1]] }];
  cs[2].pulsos = [{ d: 2, n: [[0, 1]] }];
  assert.deepEqual(guion(cs).eventos.map((e) => e.s), [0, 2, 4]);
  assert.deepEqual(guion(cs, { velocidad: 0.5 }).eventos.map((e) => e.s), [0, 4, 8]);
  assert.equal(guion(cs).total, 6);
  assert.equal(guion(cs).golpes.length, 8);
  assert.deepEqual(guion(cs, { nivelesDe: (c) => (c === "2/4" ? [0, 0] : [1]) }).golpes.map((g) => g.nivel).join(""), "11110000");
});

test("guion: las repeticiones suenan, menos en un tramo; y las uniones siguen el orden en que se toca", () => {
  const cs = armar({ abre: true }, { cierra: 2 }, {});
  cs[1].pulsos = [{ d: 1, n: [[0, 3, "h"]] }]; // ligado a la nota del compás 3
  cs[2].pulsos = [{ d: 1, n: [[0, 5]] }];
  const g = guion(cs);
  assert.deepEqual(g.eventos.map((e) => `${e.m}${e.pasada}`), ["00", "10", "01", "11", "20"]);
  assert.deepEqual(g.voces.map((v) => v.tramos.length), [1, 1, 1, 2]); // solo la segunda vez llega al 3
  assert.deepEqual(guion(cs, { tramo: { de: 0, a: 1 } }).eventos.map((e) => e.m), [0, 1]);
});

test("mismo lugar: en la misma pasada de la repetición", () => {
  const cs = armar({ abre: true }, { cierra: 2 });
  const normal = guion(cs), lento = guion(cs, { velocidad: 0.5 });
  assert.equal(mismoLugar(normal, lento, 5), 10); // segunda vuelta del primer compás
  assert.equal(lento.eventos[eventoEn(lento.eventos, 10)].pasada, 1);
  assert.equal(mismoLugar(normal, guion(cs, { tramo: { de: 0, a: 0 } }), 5), 1); // el tramo tiene una sola
});

test("borrar un compás no pierde lo que valía desde él", () => {
  const cs = armar({}, { compas: "3/4", bpm: 60, abre: true, parte: "Coro" }, { parte: "Solo" }, { cierra: 2 });
  heredar(cs, 1);
  assert.deepEqual(leerEstructura(cs[2]), { parte: "Solo", compas: "3/4", bpm: 60, abre: true });
  heredar(cs, 3);
  assert.equal(cs[2].cierra, 2);
});

test("editor: el compás cambia desde el cursor, y se deshace", () => {
  const ed = new Editor({ cuerdas: GUITARRA, afinacion: "Estándar", compas: "4/4", contenido: escribirContenido(armar({}, {}, {})) });
  ed.ir(1, 0);
  ed.ponerCompas("3/4");
  assert.deepEqual([0, 1, 2].map((m) => ed.compasEn(m)), ["4/4", "3/4", "3/4"]);
  assert.ok(ed.libre(1) < 0 && ed.libre(0) === 0);
  ed.ir(2, 0);
  ed.ponerCompas("4/4");
  ed.ir(1, 0);
  ed.ponerCompas("4/4"); // igual al anterior: ya no es un cambio
  assert.equal(ed.compases[1].compas, undefined);
  ed.deshacer();
  assert.equal(ed.compasEn(1), "3/4");
  ed.ponerEstructura({ parte: "Coro", bpm: 80 });
  ed.ponerEstructura({ bpm: null });
  assert.deepEqual(ed.estructura, { parte: "Coro", compas: "3/4" });
  ed.repetirTramo({ de: 0, a: 1 }, 3);
  assert.deepEqual(ordenDe(ed.compases), [0, 1, 0, 1, 0, 1, 2]);
  ed.ir(1, 0);
  ed.borrarCompas();
  assert.deepEqual(ordenDe(ed.compases), [0, 0, 0, 1]);
});
