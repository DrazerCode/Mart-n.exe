import { test } from "node:test";
import assert from "node:assert/strict";
import { wav, muestrasCuerda } from "./cuerda.js";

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
