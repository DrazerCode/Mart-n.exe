import test from "node:test";
import assert from "node:assert/strict";
import { CADA, Cuenta, PAUSA, TiempoEnsayo, diaDe } from "./tiempo.js";

const T0 = new Date(2026, 11, 22, 18, 0, 0).getTime();
const MIN = 60_000;
// Avanza de 30 en 30 segundos durante `ms`, y devuelve la hora final.
const correr = (c, desde, ms, sigue = false) => { let t = desde; while (t < desde + ms) { t += CADA; c.avanzar(t, sigue); } return t; };
const total = (c) => c.sacar().reduce((s, x) => s + x.segundos, 0);
const nueva = (h = "cancionero", t = T0) => { const c = new Cuenta(); c.empezar(h, t); return c; };

test("cuenta por día, herramienta y canción", () => {
  const c = nueva();
  let t = correr(c, T0, 2 * MIN);
  c.hoja = 7;
  c.ultima = t;
  t = correr(c, t, 3 * MIN);
  assert.deepEqual(c.sacar(), [
    { dia: "2026-12-22", herramienta: "cancionero", hoja: 0, segundos: 120 },
    { dia: "2026-12-22", herramienta: "cancionero", hoja: 7, segundos: 180 },
  ]);
  assert.deepEqual(c.sacar(), []); // no se guarda dos veces
});

test("a los 10 minutos quieto se pausa y los descuenta, aunque ya se hayan guardado", () => {
  const c = nueva();
  let t = correr(c, T0, 4 * MIN);
  c.ultima = t - 10_000; // el último movimiento no calza justo con una vuelta
  let guardado = total(c);
  assert.equal(guardado, 240);
  while (!c.pausada) { t += CADA; c.avanzar(t); guardado += total(c); }
  assert.equal(guardado, 230);
  c.avanzar(t + CADA);
  assert.equal(total(c), 0); // en pausa no cuenta
  c.retomar(t + 60 * MIN);
  correr(c, t + 60 * MIN, MIN);
  assert.equal(total(c), 60);
});

test("un movimiento antes de los 10 minutos conserva todo", () => {
  const c = nueva();
  let t = correr(c, T0, 9 * MIN);
  c.ultima = t;
  t = correr(c, t, 9 * MIN);
  assert.ok(!c.pausada);
  assert.equal(total(c), 18 * 60);
});

test("si algo sigue andando no se pausa, y al callarse parten los 10 minutos", () => {
  const c = nueva("metronomo");
  let t = correr(c, T0, 40 * MIN, true);
  assert.ok(!c.pausada);
  t = correr(c, t, PAUSA);
  assert.ok(c.pausada);
  assert.equal(total(c), 40 * 60);
});

test("la medianoche reparte entre los dos días, también al descontar", () => {
  const noche = new Date(2026, 11, 22, 23, 57, 0).getTime();
  const c = nueva("acordes", noche);
  const t = correr(c, noche, 5 * MIN);
  assert.deepEqual(c.sacar().map((x) => [x.dia, x.segundos]), [["2026-12-22", 180], ["2026-12-23", 120]]);
  correr(c, t, 5 * MIN); // nunca se movió: se descuenta todo
  assert.ok(c.pausada);
  assert.deepEqual(c.sacar().map((x) => [x.dia, x.segundos]), [["2026-12-23", -120], ["2026-12-22", -180]]);
  assert.equal(diaDe(noche), "2026-12-22");
});

test("con el equipo dormido no se cuenta, y lo que no se pudo guardar vuelve", () => {
  const c = nueva();
  c.avanzar(T0 + CADA);
  c.avanzar(T0 + 8 * 60 * MIN);
  const tramos = c.sacar();
  assert.equal(tramos[0].segundos, 30);
  c.devolver(tramos);
  assert.equal(total(c), 30);
});

test("en la app: un solo reloj, y ninguno en pausa, minimizada o fuera de Ensayo", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: T0 });
  const relojes = new Map();
  let n = 0;
  t.mock.method(globalThis, "setInterval", (f) => { relojes.set(++n, f); return n; });
  t.mock.method(globalThis, "clearInterval", (id) => relojes.delete(id));
  globalThis.window = new EventTarget();
  globalThis.document = Object.assign(new EventTarget(), { hidden: false });
  t.after(() => { delete globalThis.window; delete globalThis.document; });
  const pasar = async (ms) => {
    for (let x = 0; x < ms; x += CADA) { t.mock.timers.setTime(Date.now() + CADA); for (const f of [...relojes.values()]) f(); }
    await null;
  };
  const verse = (si) => { document.hidden = !si; document.dispatchEvent(new Event("visibilitychange")); };

  const suma = {};
  let falla = false;
  const tiempo = new TiempoEnsayo(async (tramos) => {
    if (falla) throw new Error("ocupada");
    for (const x of tramos) suma[`${x.herramienta}${x.hoja}`] = (suma[`${x.herramienta}${x.hoja}`] || 0) + x.segundos;
  });
  assert.equal(relojes.size, 0);

  tiempo.poner("cancionero");
  tiempo.hoja = 7;
  await pasar(5 * MIN);
  assert.equal(relojes.size, 1);
  assert.equal(suma.cancionero7, 300);
  verse(false);
  assert.equal(relojes.size, 0);
  await pasar(20 * MIN);
  verse(true); // vuelve a la misma canción
  await pasar(MIN);
  assert.equal(suma.cancionero7, 360);

  await pasar(PAUSA); // quieto desde que volvió: se descuenta también ese minuto
  assert.equal(relojes.size, 0);
  assert.equal(suma.cancionero7, 300);
  window.dispatchEvent(new Event("pointermove"));
  assert.equal(relojes.size, 1);
  falla = true;
  await pasar(MIN);
  await tiempo.guardado;
  falla = false;
  await pasar(MIN);
  assert.equal(suma.cancionero7, 420);

  tiempo.poner("metronomo");
  tiempo.mientras = () => true;
  await pasar(30 * MIN);
  assert.equal(suma.metronomo0, 1800);
  tiempo.poner(null);
  assert.equal(relojes.size, 0);
  verse(false); verse(true);
  assert.equal(relojes.size, 0);
});
