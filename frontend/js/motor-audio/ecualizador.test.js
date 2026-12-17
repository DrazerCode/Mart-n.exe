import { test } from "node:test";
import assert from "node:assert/strict";
import { presetParaGenero, curvaPara, moverBanda, leerEstado, guardarPara, PRESETS, preampSugerido, limitar } from "./ecualizador.js";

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

test("ajustes guardados por canción, disco y artista", () => {
  const tema = { id: 7, discoId: 3, artista: "Los Bunkers", genero: "Rock" };
  const otroDelDisco = { id: 8, discoId: 3, artista: "Los Bunkers", genero: "Rock" };
  const otroDelArtista = { id: 9, discoId: 4, artista: "los bunkers", genero: "Rock" };
  const b = (v) => new Array(10).fill(v);
  let e = { ...leerEstado(""), modo: "voz" };
  e = guardarPara(e, "artista", tema, b(1));
  e = guardarPara(e, "disco", tema, b(2));
  e = guardarPara(e, "cancion", tema, b(3));
  assert.equal(curvaPara(e, tema).origen, "cancion");
  assert.equal(curvaPara(e, otroDelDisco).origen, "disco");
  assert.equal(curvaPara(e, otroDelArtista).origen, "artista");
  assert.equal(curvaPara(e, { id: 1, discoId: 1, artista: "Otro" }).origen, "preset"); // sigue en «voz»
  // Mover una banda corrige el ajuste que suena, sin pasar a manual.
  e = moverBanda(e, otroDelDisco, 0, 5);
  assert.equal(e.modo, "voz");
  assert.equal(curvaPara(e, otroDelDisco).bandas[0], 5);
  assert.equal(curvaPara(e, tema).bandas[0], 3);
  // Quitar y sobrevivir a guardar/leer.
  e = guardarPara(e, "cancion", tema, null);
  assert.equal(curvaPara(e, tema).origen, "disco");
  assert.deepEqual(leerEstado(JSON.stringify(e)).porArtista, { "los bunkers": b(1) });
});
