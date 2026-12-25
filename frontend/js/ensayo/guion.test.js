import test from "node:test";
import assert from "node:assert/strict";
import { leerCancion } from "./cancion.js";
import { buscadosDe, claveDe, desplegar, guionDe, lugarEn, paraGo, tiemposDeLineas } from "./guion.js";

const HOJA = `[Verso]
[Am]Cae la lluvia en el [F]patio
[C]nadie barre las [G]hojas

[Coro]
[F]Vuelve la luz

[Verso 2]
[Am]Otra mañana más [F]larga

[Coro x2]`;

test("un coro sin contenido repite el anterior, las veces que diga", () => {
  assert.deepEqual(desplegar(leerCancion(HOJA)).map((p) => p.i), [1, 2, 5, 8, 5, 5]);
  assert.deepEqual(desplegar(leerCancion("[C]Uno\n[Coro 1]\n[G]Dos\n[Coro 2]\n[Puente]")).map((p) => p.i), [0, 2, 2]);
});

test("cada línea con su segundo, aunque la letra esté cortada en otra parte", () => {
  const pasos = desplegar(leerCancion(HOJA));
  const letra = [
    { t: 10, texto: "Cae la lluvia" }, { t: 12, texto: "en el patio, nadie barre las hojas" }, { t: 18, texto: "¡Vuelve la luz!" },
    { t: 30, texto: "Otra mañana mas larga" }, { t: 36, texto: "Vuelve la luz" }, { t: 40, texto: "Vuelve la luz" }, { t: 44, texto: "" },
  ];
  assert.deepEqual(tiemposDeLineas(pasos, letra), [10, 13.5, 18, 30, 36, 40]);
  assert.deepEqual(tiemposDeLineas(pasos, null), [null, null, null, null, null, null]);
  // Una línea que no está en la letra queda sin tiempo.
  assert.deepEqual(tiemposDeLineas(desplegar(leerCancion("Cae la lluvia\nNada que ver con esto\nVuelve la luz")), letra), [10, null, 18]);
});

test("lo que se le pide a Go", () => {
  const pasos = desplegar(leerCancion("[C5]Uno [F#m7b5]dos\n[G7]tres\n[G]cuatro\n[Dsus4]cinco"));
  const b = buscadosDe(pasos, [10, null, 20, null]);
  assert.deepEqual(paraGo(b).map((x) => [x.raiz, x.familia, x.desde, x.hasta]), [[0, "5", 7.5, 21.5], [6, "dim", 7.5, 21.5], [7, "M", 7.5, 21.5], [2, "sus", 17.5, 0]]);
  assert.equal(claveDe(b), "05' 6dim' 7M' 2sus");
});

test("el guion: qué va en cada segundo", () => {
  const pasos = desplegar(leerCancion(HOJA));
  const tl = [10, 14, 18, 30, 36, 40];
  const b = buscadosDe(pasos, tl);
  const g = guionDe(pasos, tl, b, [9.5, 12, 14.2, 18.3, 18.8, 29, 33, -1]); // el Sol suena cuando ya empezó el coro
  assert.deepEqual(lugarEn(g, 5), { linea: -1, acorde: null });
  assert.deepEqual([lugarEn(g, 9.6).linea, lugarEn(g, 9.6).acorde], [1, { linea: 1, k: 0 }]);
  assert.deepEqual([lugarEn(g, 18.4).linea, lugarEn(g, 18.4).acorde], [5, { linea: 2, k: 1 }]);
  assert.deepEqual([lugarEn(g, 41).linea, lugarEn(g, 41).acorde.linea], [5, 5]); // el Fa sigue sonando en el coro
  assert.deepEqual(guionDe(pasos, pasos.map(() => null)), []);
});

test("un acorde que sigue en la línea de abajo se marca en la línea que va", () => {
  const pasos = desplegar(leerCancion("[C]Uno [C]dos\n[C]tres [G]cuatro\n[G]cinco"));
  const a = buscadosDe(pasos, [1, 5, 9]);
  assert.deepEqual(paraGo(a).map((x) => x.raiz), [0, 7]);
  const g = guionDe(pasos, [1, 5, 9], a, [1, 7]);
  assert.deepEqual([2, 6, 8, 10].map((t) => lugarEn(g, t).acorde), [{ linea: 0, k: 0 }, { linea: 1, k: 0 }, { linea: 1, k: 1 }, { linea: 2, k: 0 }]);
});
