// Pruebas del editor de metadatos:  cd frontend/js && node --test
import { test } from "node:test";
import assert from "node:assert/strict";
import { faltantes, valorComun, contarCambios } from "./metadatos.js";

const completa = { titulo: "Luz", artista: "Marea", disco: "Cobre", artistaDisco: "Marea", anio: 2023, genero: "Rock", pista: 1, portada: true };

test("faltantes: completa, incompleta y sin portada", () => {
  assert.equal(faltantes(completa).estado, "completa");
  const r = faltantes({ ...completa, anio: 0, genero: "" });
  assert.equal(r.estado, "incompleta");
  assert.deepEqual(r.faltan, ["año", "género"]);
  assert.equal(faltantes({ ...completa, portada: false }).estado, "sinPortada");
  // Con una portada nueva elegida ya no falta.
  assert.equal(faltantes({ ...completa, portada: false }, { datos: "x" }).estado, "completa");
  // Basta el artista del disco.
  assert.equal(faltantes({ ...completa, artista: "" }).estado, "completa");
});

test("valorComun: igual en todas o undefined si difieren", () => {
  const l = [{ anio: 1984 }, { anio: 1984 }, { anio: 1986 }];
  assert.equal(valorComun(l, [0, 1], "anio"), 1984);
  assert.equal(valorComun(l, [0, 2], "anio"), undefined);
  assert.equal(valorComun(l, [], "anio"), "");
});

test("contarCambios cuenta campos distintos, no canciones", () => {
  const o = [{ ...completa }, { ...completa, pista: 2 }];
  const e = [{ ...completa, genero: "Pop" }, { ...completa, pista: 2, genero: "Pop", titulo: "Otra" }];
  assert.equal(contarCambios(o, e), 2);
  assert.equal(contarCambios(o, o.map((x) => ({ ...x }))), 0);
});

test("cambiosSugeridos: disco a todas, canción solo a las que calzaron, nunca borra", async () => {
  const { cambiosSugeridos } = await import("./metadatos.js");
  const canciones = [{ id: 1, editable: true }, { id: 2, editable: true }, { id: 3, editable: false }];
  const editado = [
    { titulo: "track01", disco: "Cobre", genero: "Rock", pista: 1, sello: "EMI" },
    { titulo: "track02", disco: "Cobre", genero: "Rock", pista: 2, sello: "EMI" },
    { titulo: "x", disco: "Cobre", genero: "Rock", pista: 3 },
  ];
  const propuesta = { canciones: [
    { id: 1, encontrada: true, etiquetas: { titulo: "Luz de calle", disco: "Hilo de cobre", genero: "Rock", pista: 1, sello: "" } },
    { id: 2, encontrada: false, etiquetas: { titulo: "track02", disco: "Hilo de cobre", genero: "Rock", pista: 2, sello: "" } },
    { id: 3, encontrada: true, etiquetas: { titulo: "Otra", disco: "Hilo de cobre" } },
  ] };
  const c = cambiosSugeridos(canciones, editado, propuesta);
  assert.deepEqual(c.map((x) => x.clave), ["disco", "titulo"]);
  assert.equal(c[0].cuantas, 2);        // la no editable queda fuera
  assert.equal(c[0].antes, "Cobre");
  assert.equal(c[1].cuantas, 1);        // la no encontrada no cambia de título
  assert.deepEqual(c[1].aplicar, [{ i: 0, valor: "Luz de calle" }]);
});

test("armarEditado: archivos + propuesta + lo tocado a mano, en ese orden", async () => {
  const { armarEditado, esRecopilatorio } = await import("./metadatos.js");
  const canciones = [{ id: 1, editable: true }, { id: 2, editable: true }];
  const original = [{ titulo: "pista 1", anio: 0, genero: "" }, { titulo: "pista 2", anio: 0, genero: "" }];
  const propuesta = { canciones: [
    { id: 1, encontrada: true, etiquetas: { titulo: "Luz", anio: 2023, genero: "Rock" } },
    { id: 2, encontrada: false, etiquetas: { titulo: "Otra", anio: 2023, genero: "Rock" } },
  ] };
  const manual = new Map([["0:genero", "Pop"]]);
  const e = armarEditado(canciones, original, propuesta, manual);
  assert.equal(e[0].titulo, "Luz");
  assert.equal(e[1].titulo, "pista 2"); // no calzó: su título no se toca
  assert.equal(e[1].anio, 2023);        // dato del disco: va a todas
  assert.equal(e[0].genero, "Pop");     // lo escrito a mano gana
  assert.equal(original[0].titulo, "pista 1"); // el original no cambia
  assert.deepEqual(armarEditado(canciones, original, null, new Map()), original);
  assert.equal(esRecopilatorio([{ artista: "A" }, { artista: "A" }], [0, 1]), false);
  assert.equal(esRecopilatorio([{ artista: "A" }, { artista: "B" }], [0, 1]), true);
});

test("completarDisco: las canciones sin año/género toman el del disco", async () => {
  const { completarDisco } = await import("./metadatos.js");
  const canciones = [{ editable: true }, { editable: true }, { editable: true }, { editable: false }];
  const e = [
    { anio: 1986, genero: "Rock", sello: "EMI" },
    { anio: 0, genero: "", sello: "Otro" },
    { anio: 0, genero: "" },
    { anio: 0, genero: "" },
  ];
  completarDisco(canciones, e);
  assert.equal(e[1].anio, 1986);
  assert.equal(e[2].genero, "Rock");
  assert.equal(e[2].sello, undefined, "sello no es común: no se copia");
  assert.equal(e[3].genero, "", "las que no se pueden editar no se tocan");
});

test("diferencias: cuenta lo que cambiaría, sin cambiarlo", async () => {
  const { diferencias } = await import("./metadatos.js");
  const ahora = [{ disco: "Uno", anio: 0, titulo: "a" }, { disco: "Uno", anio: 0, titulo: "b" }];
  const hallado = [{ disco: "Uno", anio: 1999, titulo: "A" }, { disco: "Uno", anio: 1999, titulo: "b" }];
  const d = diferencias(ahora, hallado, [0, 1]);
  assert.deepEqual(d.disco.map((x) => [x.clave, x.antes, x.despues]), [["anio", 0, 1999]]);
  assert.equal(d.canciones, 1);
  assert.equal(ahora[0].anio, 0);
  assert.deepEqual(diferencias(ahora, ahora, [0, 1]), { disco: [], canciones: 0 });
});

test("propuestaDelNombre: el artista del archivo, y el del disco solo si era el mismo", async () => {
  const { propuestaDelNombre } = await import("./metadatos.js");
  const delNombre = { artista: "Los Inventados", titulo: "Uno" };
  const p = propuestaDelNombre([
    { id: 1, editable: true, delNombre, etiquetas: { artista: "Canal", artistaDisco: "Canal" } },
    { id: 2, editable: true, delNombre, etiquetas: { artista: "Canal", artistaDisco: "Varios" } },
    { id: 3, editable: true, etiquetas: { artista: "Otra" } },
  ]);
  assert.deepEqual(p.canciones.map((c) => c.id), [1, 2]);
  assert.equal(p.canciones[0].etiquetas.artistaDisco, "Los Inventados");
  assert.equal(p.canciones[1].etiquetas.artistaDisco, undefined);
  assert.equal(propuestaDelNombre([{ id: 3, editable: true, etiquetas: {} }]), null);
});
