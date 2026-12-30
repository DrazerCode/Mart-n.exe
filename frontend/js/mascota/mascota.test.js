import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ANIMACIONES, ALTO, ANCHO, CUADROS, FILAS_HOJA, animacionDe, baileDe } from "./animaciones.js";
import { DESCANSO, ENTRE_AVISOS, MEMORIA_VACIA, anotarDicho, anotarHecho, anotarIgnorado, anotarVisto, haceCuanto, sumarEnsayo, tiposAhora } from "./avisos.js";

const DIA = 24 * 3600_000, HOY = Date.UTC(2026, 11, 30);

test("la hoja de dibujos calza con la lista de animaciones", () => {
  const png = readFileSync(new URL("../../img/mascota/chucao.png", import.meta.url));
  assert.equal(png.readUInt32BE(16), ANCHO * CUADROS);
  assert.equal(png.readUInt32BE(20), ALTO * FILAS_HOJA);
  assert.deepEqual(Object.values(ANIMACIONES).map(([f]) => f), [...Array(FILAS_HOJA).keys()]);
});

test("un baile para cada género", () => {
  const casos = {
    "Hip-Hop": "rap", "Rap Chileno": "rap", "Reggaetón": "urbano", "Latin Urban": "urbano", Trap: "urbano", Reggae: "ska", "Ska Punk": "ska",
    "Pop Punk": "punk", "Rock Clásico": "punk", "Alternative Rock": "punk", "Classic Rock": "punk", "Heavy Metal": "metal", Metalcore: "metal",
    "Electrónica": "electronica", House: "electronica", "Funk / Soul": "funk", "R&B": "funk", Disco: "disco", Jazz: "jazz", "Música Clásica": "clasica", Classical: "clasica",
    Folclor: "folclor", "Folklore": "folclor", "Nueva Canción Chilena": "folclor", "Balada": "romantica", "Lo-Fi": "tranquila", Anime: "anime", "J-Pop": "anime",
    Cumbia: "bailable", Pop: "bailable", "": "bailable", Discografia: "bailable",
  };
  for (const [g, b] of Object.entries(casos)) assert.equal(baileDe(g), b, g);
  assert.equal(baileDe(undefined), "bailable");
  for (const b of new Set(Object.values(casos))) assert.ok(ANIMACIONES[b], b);
});

test("qué se ve: el gesto manda, después la música y después el sueño", () => {
  assert.equal(animacionDe({ gesto: "celebra", suena: true, genero: "Rap" }), "celebra");
  assert.equal(animacionDe({ suena: true, genero: "Rap", duerme: true }), "rap");
  assert.equal(animacionDe({ duerme: true }), "duerme");
  assert.equal(animacionDe({}), "quieto");
});

test("habla poco: uno cada media hora, y cada tipo descansa", () => {
  assert.deepEqual(tiposAhora(MEMORIA_VACIA, HOY), Object.keys(DESCANSO));
  const m = anotarDicho(MEMORIA_VACIA, "pendientes", HOY);
  assert.deepEqual(tiposAhora(m, HOY + ENTRE_AVISOS - 1), []);
  assert.ok(!tiposAhora(m, HOY + ENTRE_AVISOS).includes("pendientes"));
  assert.equal(tiposAhora(m, HOY + 3 * DIA).at(-1), "pendientes", "vuelve, y al final de la fila");
  assert.deepEqual(tiposAhora({ ...m, callado: true }, HOY + 9 * DIA), []);
});

test("lo que se ignora descansa el doble, y al hacerle caso vuelve a lo normal", () => {
  let m = anotarDicho(MEMORIA_VACIA, "olvidado", HOY);
  m = anotarIgnorado(m, "olvidado");
  assert.ok(!tiposAhora(m, HOY + 2 * DIA).includes("olvidado"));
  assert.ok(tiposAhora(m, HOY + 4 * DIA).includes("olvidado"));
  for (let i = 0; i < 20; i++) m = anotarIgnorado(m, "olvidado");
  assert.ok(tiposAhora(m, HOY + 32 * DIA).includes("olvidado"), "nunca desaparece del todo");
  assert.ok(tiposAhora(anotarHecho(m, "olvidado"), HOY + 2 * DIA).includes("olvidado"));
});

test("si ya entró al Descubridor no se le avisa, y no gasta el turno", () => {
  const t = tiposAhora(anotarVisto(MEMORIA_VACIA, "descubridor", HOY), HOY);
  assert.ok(!t.includes("descubridor") && t.length);
});

test("el ensayo se celebra una vez al día, a los 20 minutos", () => {
  const tramo = (segundos, dia = "2026-12-30") => [{ dia, segundos }];
  let r = sumarEnsayo(null, tramo(19 * 60));
  assert.ok(!r.llego);
  r = sumarEnsayo(r.ensayo, tramo(60));
  assert.ok(r.llego);
  r = sumarEnsayo({ ...r.ensayo, dicho: true }, tramo(600));
  assert.ok(!r.llego);
  assert.equal(sumarEnsayo(r.ensayo, tramo(30, "2026-12-31")).ensayo.segundos, 30, "otro día parte de cero");
  assert.ok(!sumarEnsayo(null, []).llego);
});

test("hace cuánto", () => {
  const hace = (d) => haceCuanto(HOY / 1000 - d * 86400, HOY);
  assert.deepEqual([31, 60, 200, 370, 800].map(hace), ["un mes", "2 meses", "7 meses", "un año", "2 años"]);
});
