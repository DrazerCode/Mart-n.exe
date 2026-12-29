import { test } from "node:test";
import assert from "node:assert/strict";
import { vieneElegido, notaDe, resumenLista } from "./lista-youtube.js";

test("lo que ya se tiene viene desmarcado y lo dice", () => {
  const otra = { misma: false, titulo: "Tema", artista: "Otra" };
  assert.deepEqual([{}, { enCola: true }, { agregado: true }, { parecida: { misma: true } }, { parecida: otra }].map(vieneElegido), [true, false, false, false, true]);
  assert.equal(notaDe({}), "");
  assert.equal(notaDe({ enCola: true }), "Ya está en la cola");
  assert.equal(notaDe({ agregado: true }), "Ya está en tu Colección");
  assert.equal(notaDe({ parecida: otra }), "Ya tienes «Tema» de Otra");
});

test("resumen de la lista", () => {
  const videos = (n) => Array.from({ length: n }, () => ({}));
  assert.equal(resumenLista({ canal: "Yo", total: 5, faltan: 2, videos: videos(3) }), "Yo · 5 videos · 2 no disponibles");
  assert.equal(resumenLista({ canal: "", total: 900, faltan: 1, videos: videos(499) }), "900 videos · se muestran los primeros 500 · 1 no disponible");
  assert.equal(resumenLista({ canal: "", total: 0, faltan: 0, videos: videos(1) }), "1 video");
});
