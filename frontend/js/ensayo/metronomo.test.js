import { test } from "node:test";
import assert from "node:assert/strict";
import { muestrasVuelta, nombreTempo, limitar, siguienteNivel, Tap, COMPASES, SONIDOS } from "./metronomo.js";

// Dónde empieza cada golpe: sonido después de un silencio.
function golpes(datos) {
  const salida = [];
  let callado = Infinity;
  datos.forEach((v, i) => {
    if (Math.abs(v) < 1e-4) { callado++; return; }
    if (callado > 400) salida.push(i);
    callado = 0;
  });
  return salida;
}
const base = { bpm: 120, niveles: [2, 1, 1, 1], sub: 1, sonido: "clic" };

test("los golpes caen a menos de 0,1 ms de su lugar y la vuelta dura compases enteros", () => {
  for (const tasa of [44100, 48000]) for (const bpm of [30, 97, 133, 200, 300]) {
    const datos = muestrasVuelta({ ...base, bpm }, tasa);
    const porPulso = (60 / bpm) * tasa;
    const pulsos = Math.round(datos.length / porPulso);
    assert.equal(pulsos % 4, 0);
    assert.ok(Math.abs(datos.length - pulsos * porPulso) <= 0.5);
    const g = golpes(datos);
    assert.equal(g.length, pulsos, `${bpm} BPM`);
    g.forEach((p, i) => assert.ok(Math.abs(p - i * porPulso) < tasa * 0.0001, `${bpm} BPM, golpe ${i}`));
  }
});

test("subdivisiones, acentos y silencios", () => {
  const fuerza = (d, i) => Math.max(...d.subarray(Math.round(i * 22050), Math.round(i * 22050) + 400).map(Math.abs));
  const d = muestrasVuelta({ ...base, niveles: [2, 1, 0, 1] }, 44100);
  assert.ok(fuerza(d, 0) > fuerza(d, 1) && fuerza(d, 1) > 0.1);
  assert.equal(fuerza(d, 2), 0);
  assert.equal(golpes(muestrasVuelta({ ...base, sub: 3 }, 44100)).length, 16 * 3);
  assert.equal(golpes(muestrasVuelta({ ...base, niveles: [2, 0], sub: 4 }, 44100)).length, 8 * 4);
});

test("ningún sonido satura, ni con golpes muy juntos", () => {
  for (const s of SONIDOS) for (const c of COMPASES) {
    const d = muestrasVuelta({ bpm: 300, niveles: c.niveles, sub: 4, sonido: s.id }, 44100);
    assert.ok(d.every((v) => Math.abs(v) <= 1), `${s.id} ${c.id}`);
  }
});

test("los compases tienen los pulsos que dicen", () => {
  for (const c of COMPASES) assert.equal(c.niveles.length, Number(c.id.split("/")[0]));
});

test("marcar el tempo a golpes", () => {
  const tap = new Tap();
  assert.equal(tap.golpe(1000), null);
  assert.equal(tap.golpe(1500), 120);
  assert.equal(tap.golpe(1990), 121);
  assert.equal(tap.golpe(9000), null); // pausa larga: empieza de nuevo
  assert.equal(tap.golpe(10000), 60);
});

test("límites, nombres y niveles", () => {
  assert.deepEqual([limitar(5), limitar(999), limitar(NaN), limitar(99.6)], [30, 300, 100, 100]);
  assert.deepEqual([nombreTempo(96), nombreTempo(120), nombreTempo(300)], ["Andante", "Allegro", "Prestissimo"]);
  assert.deepEqual([2, 1, 0].map(siguienteNivel), [1, 0, 2]);
});
