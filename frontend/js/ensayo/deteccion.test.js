import { test } from "node:test";
import assert from "node:assert/strict";
import { centrar, detectarTono, muestrasNecesarias, Suavizador } from "./deteccion.js";
import { frecuencia, midiDe, rango, CATALOGO } from "./afinaciones.js";

// Cuerda pulsada de mentira: fundamental + armónicos que se apagan + un poco de ruido.
function cuerda(hz, tasa, n, { armonicos = [1, 0.8, 0.6, 0.45, 0.3, 0.2], ruido = 0.02, fase = 0.3 } = {}) {
  const x = new Float32Array(n);
  let semilla = 7;
  const azar = () => ((semilla = (semilla * 16807) % 2147483647) / 2147483647) * 2 - 1;
  for (let i = 0; i < n; i++) {
    let v = 0;
    armonicos.forEach((a, k) => { v += a * Math.sin(2 * Math.PI * hz * (k + 1) * (i / tasa) + fase * k); });
    x[i] = 0.2 * v + ruido * azar();
  }
  return x;
}
const cents = (a, b) => 1200 * Math.log2(a / b);
const tamano = (fmin, tasa) => 2 ** Math.ceil(Math.log2(muestrasNecesarias(fmin, tasa)));

for (const [instrumento, lista] of Object.entries(CATALOGO)) {
  for (const tasa of [44100, 48000]) {
    test(`${instrumento} a ${tasa} Hz: cada cuerda de cada afinación a menos de 1 cent`, () => {
      for (const af of lista) {
        const r = rango(af.cuerdas);
        const n = tamano(r.fmin, tasa);
        for (const midi of af.cuerdas) {
          for (const desvio of [-30, 0, 17]) {
            const hz = frecuencia(midi) * 2 ** (desvio / 1200);
            const res = detectarTono(cuerda(hz, tasa, n), tasa, r);
            assert.ok(res, `${af.nombre} ${midi} sin lectura`);
            assert.ok(Math.abs(cents(res.hz, hz)) < 1, `${af.nombre} ${midi}: ${res.hz} vs ${hz}`);
          }
        }
      }
    });
  }
}

test("fundamental débil (bajo): no salta una octava", () => {
  const hz = frecuencia(midiDe("E1"));
  const r = rango(CATALOGO.bajo[0].cuerdas);
  const res = detectarTono(cuerda(hz, 48000, 8192, { armonicos: [0.3, 1, 0.7, 0.5, 0.3] }), 48000, r);
  assert.ok(Math.abs(cents(res.hz, hz)) < 1);
});

test("silencio y ruido no dan lectura", () => {
  assert.equal(detectarTono(new Float32Array(4096), 48000), null);
  const ruido = cuerda(100, 48000, 4096, { armonicos: [], ruido: 0.3 });
  assert.equal(detectarTono(ruido, 48000, { fmin: 60, fmax: 700 }), null);
});

test("suavizador: mediana y reinicio al cambiar de nota", () => {
  const s = new Suavizador(3);
  s.agregar(110); s.agregar(130); // salto > 1 semitono: reinicia
  assert.equal(s.agregar(110.2), 110.2);
  s.agregar(110.1);
  assert.equal(s.agregar(115), 110.2);
});

test("la cuerda de referencia suena afinada (cuerda.js + detección)", async () => {
  const { muestrasCuerda } = await import("./cuerda.js");
  for (const nota of ["E2", "A2", "G3", "E4", "A4", "E1"]) {
    const hz = frecuencia(midiDe(nota));
    const x = muestrasCuerda(hz, 48000, 0.6).subarray(4800, 4800 + 8192);
    const res = detectarTono(x, 48000, { fmin: 30, fmax: 900 });
    assert.ok(Math.abs(cents(res.hz, hz)) < 2, `${nota}: ${res.hz} vs ${hz}`);
  }
});

// Una nota de verdad: suena, se apaga de a poco y se mezcla con la pieza y con la cuerda anterior.
test("afinar todas las cuerdas seguidas, con la guitarra bajita", () => {
  const tasa = 48000, n = 4096, lectura = 1920, cada = 3 * tasa;
  const cuerdas = CATALOGO.guitarra[0].cuerdas.map((m) => (typeof m === "number" ? m : midiDe(m)));
  let semilla = 3;
  const azar = () => ((semilla = (semilla * 16807) % 2147483647) / 2147483647) * 2 - 1;
  const x = new Float32Array(cada * cuerdas.length + tasa);
  for (let i = 0; i < x.length; i++) x[i] = 0.01 + 0.0014 * azar(); // pieza, y el corrimiento de algunos micrófonos
  cuerdas.forEach((m, k) => {
    const hz = frecuencia(m);
    for (let i = 0; i < cada + tasa / 2; i++) { // sigue sonando medio segundo sobre la que viene
      const t = i / tasa;
      x[tasa / 2 + k * cada + i] += 0.008 * Math.exp(-t) * (Math.sin(2 * Math.PI * hz * t) + 0.6 * Math.sin(4 * Math.PI * hz * t) + 0.3 * Math.sin(6 * Math.PI * hz * t));
    }
  });
  const r = rango(cuerdas);
  cuerdas.forEach((m, k) => {
    let bien = 0, total = 0;
    for (let i = tasa / 2 + k * cada + tasa * 0.6; i + n < tasa / 2 + (k + 1) * cada - tasa; i += lectura) {
      const w = x.slice(i, i + n);
      centrar(w);
      const d = detectarTono(w, tasa, r);
      total++;
      if (d && Math.abs(cents(d.hz, frecuencia(m))) < 20) bien++;
    }
    assert.ok(bien / total > 0.8, `cuerda ${k + 1}: ${bien} de ${total}`);
  });
  for (let i = 0; i + n < tasa / 2; i += lectura) { const w = x.slice(i, i + n); centrar(w); assert.equal(detectarTono(w, tasa, r), null); }
});
