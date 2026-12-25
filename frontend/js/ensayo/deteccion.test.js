import { test } from "node:test";
import assert from "node:assert/strict";
import { Ruido, centrar, volumen, detectarTono, muestrasNecesarias, Suavizador } from "./deteccion.js";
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

test("una guitarra bajita se oye igual, y el ruido de la pieza no", () => {
  const tasa = 48000, n = 4096;
  const a = (x, rms) => { const k = rms / volumen(x); return x.map((v) => v * k + 0.01); }; // con el corrimiento de algunos micrófonos
  const oir = (r, x) => { centrar(x); return r.sobresale(volumen(x)) ? detectarTono(x, tasa, { fmin: 60, fmax: 500 }) : null; };
  const r = new Ruido();
  const pieza = a(cuerda(100, tasa, n, { armonicos: [], ruido: 1 }), 0.001);
  for (let i = 0; i < 50; i++) assert.equal(oir(r, pieza.slice()), null);
  const nota = oir(r, a(cuerda(110, tasa, n), 0.004)); // la mitad del límite que había antes
  assert.ok(nota && Math.abs(cents(nota.hz, 110)) < 3);
  // Si la pieza se vuelve más ruidosa, el oído se acostumbra; y nunca queda sordo del todo.
  for (let i = 0; i < 5000; i++) r.sobresale(0.05);
  assert.ok(r.sobresale(0.008));
});
