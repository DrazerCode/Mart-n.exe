import { test } from "node:test";
import assert from "node:assert/strict";
import { presetParaGenero, curvaPara, moverBanda, leerEstado, PRESETS, preampSugerido, limitar } from "./ecualizador.js";

test("preset según el género", () => {
  assert.equal(presetParaGenero("Rock"), "rock");
  assert.equal(presetParaGenero("Punk Rock"), "rock");
  assert.equal(presetParaGenero("Hip Hop"), "graves");
  assert.equal(presetParaGenero("Reggaetón"), "graves");
  assert.equal(presetParaGenero("Trova"), "acustico");
  assert.equal(presetParaGenero("Música Clásica"), "acustico");
  assert.equal(presetParaGenero("Pop"), "plano");
  assert.equal(presetParaGenero(""), "plano");
});

test("curva automática y lo que Martin ajusta por género", () => {
  let e = leerEstado("");
  assert.deepEqual(curvaPara(e, "Rock").bandas, PRESETS.rock.bandas);
  assert.equal(curvaPara(e, "Rock").origen, "genero");
  e = moverBanda(e, "Rock", 0, 6);
  assert.equal(curvaPara(e, "rock ").bandas[0], 6); // mismo género, otra forma de escribirlo
  assert.equal(curvaPara(e, "Rock").origen, "tuya");
  assert.deepEqual(curvaPara(e, "Pop").bandas, PRESETS.plano.bandas); // otros géneros no cambian
});

test("mover una banda fuera de «auto» pasa a manual", () => {
  let e = { ...leerEstado(""), modo: "voz" };
  e = moverBanda(e, "Rock", 9, 30);
  assert.equal(e.modo, "manual");
  assert.equal(e.bandas[9], 12); // límite
  assert.equal(e.bandas[5], PRESETS.voz.bandas[5]); // parte de la curva que sonaba
});

test("estado guardado dañado vuelve a lo inicial", () => {
  const e = leerEstado('{"bandas":[1,2],"preamp":"x","mios":{"a":[1,1,1,1,1,1,1,1,1,1],"b":5}}');
  assert.equal(e.bandas.length, 10);
  assert.equal(e.preamp, 0);
  assert.deepEqual(Object.keys(e.mios), ["a"]);
  assert.equal(limitar(3.26), 3.5);
  assert.equal(preampSugerido(PRESETS.graves.bandas), -5);
});
