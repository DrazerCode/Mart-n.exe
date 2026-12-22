import { test } from "node:test";
import assert from "node:assert/strict";
import { wav, muestrasCuerda, muestrasCuerdas } from "./cuerda.js";

test("WAV de 16 bits mono bien armado", () => {
  const m = muestrasCuerda(110, 44100, 0.1);
  const v = new DataView(wav(m, 44100));
  const texto = (p) => String.fromCharCode(...[0, 1, 2, 3].map((i) => v.getUint8(p + i)));
  assert.equal(texto(0), "RIFF");
  assert.equal(texto(8), "WAVE");
  assert.equal(v.getUint32(24, true), 44100);
  assert.equal(v.getUint16(34, true), 16);
  assert.equal(v.getUint32(40, true), m.length * 2);
  assert.equal(v.byteLength, 44 + m.length * 2);
  assert.ok(Math.abs(v.getInt16(44 + 2 * 100, true) - m[100] * 32767) <= 1);
});

test("un acorde es un solo sonido: entran una por una y no satura", () => {
  const tasa = 8000;
  const m = muestrasCuerdas([110, 220, 330], tasa, 1, 0.1);
  assert.equal(m.length, tasa);
  assert.ok(Math.abs(Math.max(...m.map(Math.abs)) - 1) < 1e-6);
  // En los primeros 0,1 s solo suena la primera: es la misma nota, a otro volumen.
  const sola = muestrasCuerda(110, tasa, 1);
  const k = m[50] / sola[50];
  for (let i = 0; i < 700; i++) assert.ok(Math.abs(m[i] - sola[i] * k) < 1e-5);
});
