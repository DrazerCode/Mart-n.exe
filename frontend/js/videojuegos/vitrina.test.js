import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { ADORNOS, ADORNOS_EPOCA, META, TODAS, VITRINA, accesorioDe, cuantasGanadas, cuentaDe, ganada, ganadasDe, ganados, pasar, premiosDe, repisaDe, repisasDe, siguiente, terminadosDe, totalTerminados, VITRINAS, vitrinaDe, vitrinaDelAdorno } from "./vitrina.js";
import { EPOCAS, epocaDe } from "./epocas.js";
import { leerFecha, mostrarFecha } from "./fechas.js";
import { altoLomo, anchoLomo, conAvance, delMueble, elegir, formaCaja, formaLomo, franjaDe, letraLomo, mueblesDe, pie, porConsola, tituloLomo } from "./fisicos.js";
import { colorDeSaga } from "./sagas.js";
import { nombreConsola } from "./catalogo.js";

const juegos = (n) => Array.from({ length: n }, (_, i) => ({ titulo: `J${i}` }));

test("una consola se gana con tres juegos terminados", () => {
  const r = [{ consola: "snes", terminados: juegos(META) }, { consola: "ps4", terminados: juegos(META - 1) }, { consola: "md", terminados: juegos(9) }];
  assert.ok(ganada(r, "snes"));
  assert.ok(!ganada(r, "ps4"));
  assert.ok(!ganada(r, "wii"));
  assert.equal(cuantasGanadas(r), 1); // Mega Drive está en el Catálogo, no en la Vitrina
  assert.equal(repisaDe(r, "wii").jugados, 0);
});
test("cada consola tiene su dibujo, su nombre de siempre y existe en Go", () => {
  const go = readFileSync(new URL("../../../internal/juegos/consolas.go", import.meta.url), "utf8");
  assert.equal(new Set(TODAS.map((c) => c.id)).size, 20);
  for (const c of TODAS) {
    assert.ok(existsSync(new URL(`../../img/consolas/${c.id}.png`, import.meta.url)), c.id);
    assert.ok(go.includes(`{ID: "${c.id}", Nombre: "${c.nombre}"`), c.id);
    assert.ok([c.id, c.nombre].includes(nombreConsola(c.id)), c.id);
    assert.ok(altoLomo(c.id) <= 400 && formaCaja(c.id) > 0 && franjaDe(c.id).dice, c.id);
    assert.ok(formaLomo(c.id) > 0.05 && formaLomo(c.id) <= 0.28, c.id); // hasta ahí Go lo toma por un lomo (lomos.go)
  }
});
test("cada decoración tiene su dibujo, con las medidas que dice la app", () => {
  const medidas = (id) => { const b = readFileSync(new URL(`../../img/vitrina/${id}.png`, import.meta.url)); return [b.readUInt32BE(16), b.readUInt32BE(20) / 4]; };
  for (const { id } of TODAS) {
    const a = accesorioDe(id);
    assert.ok(a.nombre);
    assert.deepEqual(medidas(`accesorio-${id}`), [a.ancho, a.alto], id);
    assert.deepEqual(medidas(`especial-${id}`), [52, 36], id);
  }
  for (const a of ADORNOS) { assert.deepEqual(medidas(a.id), [a.ancho, a.alto], a.id); assert.ok(VITRINA.some((g) => g.id === a.vitrina) && a.repisa < 2, a.id); }
  for (const a of ADORNOS_EPOCA) { assert.deepEqual(medidas(a.id), [a.ancho, a.alto], a.id); assert.ok(EPOCAS[a.epoca]); }
  assert.deepEqual(ADORNOS.map((a) => a.meta), ADORNOS.map((a) => a.meta).sort((x, y) => x - y));
});
test("las vitrinas se pasan de a una y dan la vuelta", () => {
  assert.deepEqual(VITRINAS.map((v) => v.id), ["sobremesa", "portatiles", "playstation", "epocas"]);
  assert.equal(pasar("sobremesa", 1), "portatiles");
  assert.equal(pasar("epocas", 1), "sobremesa");
  assert.equal(pasar("sobremesa", -1), "epocas");
  assert.deepEqual(["switch2", "gba", "vita"].map(vitrinaDe), ["sobremesa", "portatiles", "playstation"]);
  assert.deepEqual([ADORNOS[0], ADORNOS_EPOCA[0]].map(vitrinaDelAdorno), ["sobremesa", "epocas"]);
  for (const g of VITRINA) { const r = repisasDe(g); assert.deepEqual(r.flat(), g.consolas); assert.ok(r.every((f) => f.length && f.length <= 4)); }
});
test("qué se gana con cada juego terminado", () => {
  const que = (n, total) => ganados({ n: n - 1, total: total - 1 }, { n, total }).map((g) => g.adorno?.id || g.que);
  assert.deepEqual(que(1, 1), []);
  assert.deepEqual(que(3, 3), ["consola"]);
  assert.deepEqual(que(5, 20), ["accesorio", "planta"]);
  assert.deepEqual(que(10, 11), ["especial"]);
  assert.deepEqual(ganados({ n: 3, total: 10 }, { n: 3, total: 10 }), []);
  assert.deepEqual([0, 2, 3, 4, 9, 10].map(siguiente), ["Faltan 3 juegos", "Falta 1 juego", "Faltan 2 juegos para su accesorio", "Falta 1 juego para su accesorio", "Falta 1 juego para la edición especial", ""]);
  assert.equal(totalTerminados([{ consola: "snes", terminados: juegos(4) }, { consola: "md", terminados: juegos(9) }]), 4);
});
test("retro es la consola que salió hasta 2005", () => {
  for (const c of TODAS) assert.equal(epocaDe(c.id), parseInt(c.sale, 10) <= 2005 ? "retro" : "moderna", c.id);
  assert.equal(TODAS.filter((c) => epocaDe(c.id) === "retro").length, 11);
  assert.equal(epocaDe("md"), "retro");
});
test("lo de cada época se gana solo con sus consolas", () => {
  const r = (snes, ps4) => [{ consola: "snes", terminados: juegos(snes) }, { consola: "ps4", terminados: juegos(ps4) }, { consola: "md", terminados: juegos(9) }];
  const que = (antes, ahora, id) => ganados(cuentaDe(antes, id), cuentaDe(ahora, id)).map((g) => g.adorno?.id || g.que);
  assert.equal(terminadosDe(r(4, 2), "retro"), 4); // Mega Drive no está en la Vitrina
  assert.deepEqual([ganadasDe(r(3, 2), "retro"), ganadasDe(r(3, 2), "moderna")], [1, 0]);
  assert.deepEqual(que(r(0, 4), r(0, 5), "ps4"), ["accesorio", "audifonos"]);
  assert.deepEqual(que(r(9, 5), r(10, 5), "snes"), ["especial", "tele"]);
  assert.deepEqual(que(r(4, 0), r(5, 0), "snes"), ["accesorio"]);
  assert.deepEqual(premiosDe(r(0, 4), r(0, 5), ["ps4"])[0].ganados.map((g) => g.adorno?.id || g.que), ["accesorio", "audifonos"]);
});
test("fechas a medias", () => {
  const casos = { "": "", " 1998 ": "1998", "dic 2021": "2021-12", "Diciembre de 2021": "2021-12", "12-2021": "2021-12", "24/12/2021": "2021-12-24", "4 sept 2020": "2020-09-04", "1 de setiembre de 2020": "2020-09-01", "29 feb 2024": "2024-02-29" };
  for (const [escrito, f] of Object.entries(casos)) assert.equal(leerFecha(escrito), f, escrito);
  for (const mala of ["ayer", "98", "13-2021", "31 feb 2021", "29-2-2023", "1 2 3 2021", "24 2021", "xyz 2021", "di 2021"]) assert.equal(leerFecha(mala), null, mala);
  assert.equal(mostrarFecha("2021-12-04"), "4 dic 2021");
  assert.equal(mostrarFecha("2021-12"), "dic 2021");
  assert.equal(mostrarFecha(""), "");
  for (const f of ["2021", "2021-09", "2021-09-30"]) assert.equal(leerFecha(mostrarFecha(f)), f);
});

const f = (titulo, consola, estado = "sin", avance = 0) => ({ titulo, consola, estado, avance });
const LISTA = [f("Persona 5", "ps4", "jugando", 71), f("The Last of Us", "ps4", "terminado", 80), f("Metroid Dread", "switch"), f("God of War", "ps4", "terminado", 100)];
test("la repisa: por consola, sin contar «The»", () => {
  assert.deepEqual(porConsola(LISTA).map((c) => [c.id, c.juegos.map((x) => x.titulo)]), [["switch", ["Metroid Dread"]], ["ps4", ["God of War", "The Last of Us", "Persona 5"]]]);
  assert.equal(elegir(LISTA, { estado: "terminado", consola: "ps4" }).length, 2);
  assert.equal(elegir(LISTA, { epoca: "moderna" }).length, 4);
  assert.equal(elegir(LISTA, { epoca: "retro" }).length, 0);
  assert.deepEqual(elegir(LISTA, { busqueda: "dread METROID" }).map((x) => x.titulo), ["Metroid Dread"]);
});
test("mover el avance empieza un juego, y terminarlo no lo borra", () => {
  assert.equal(conAvance(LISTA[2], 5).estado, "jugando");
  assert.equal(conAvance(LISTA[2], 0).estado, "sin");
  assert.equal(conAvance(LISTA[1], 90).estado, "terminado");
  assert.equal(pie(LISTA[1]), 100);
  assert.equal(LISTA[1].avance, 80);
});
test("en el lomo, lo más propio del nombre", () => {
  assert.equal(tituloLomo("The Legend of Zelda: Breath of the Wild", "switch"), "Zelda: Breath of the Wild");
  assert.equal(tituloLomo("Castlevania: Order of Ecclesia", "nds"), "Castlevania: Order of Ecclesia");
  assert.equal(tituloLomo("Hollow Knight", "switch"), "Hollow Knight");
  const torna = "Xenoblade Chronicles 2: Torna The Golden Country"; // que no se confunda con el juego base
  assert.equal(tituloLomo(torna, "switch"), torna);
  assert.equal(tituloLomo(`${torna} Limited Collector's Edition with Steelbook`, "switch"), "Xenoblade Chronicles 2");
});
test("la letra del lomo cabe en su caja", () => {
  for (const { id } of TODAS) for (const t of ["Ico", "Hollow Knight", "Castlevania: Order of Ecclesia", "Xenoblade Chronicles 2: Torna The Golden Country"]) {
    const { px, lineas } = letraLomo(tituloLomo(t, id), id);
    assert.ok(px >= 8 && px * lineas * 1.08 <= anchoLomo(id), `${id} ${t} ${px} × ${lineas}`);
  }
  assert.ok(letraLomo("Ico", "ps4").px > letraLomo("Castlevania: Order of Ecclesia", "ps4").px);
});
test("el color de una saga: manda lo más específico", () => {
  assert.notDeepEqual(colorDeSaga("Mario Kart 8"), colorDeSaga("Super Mario World"));
  assert.deepEqual(colorDeSaga("Pokémon Azul"), colorDeSaga("Pokemon Azul"));
  assert.equal(colorDeSaga("Ico"), null);
});
test("un mueble por grupo, solo los que tienen juegos", () => {
  const l = [{ consola: "ps4" }, { consola: "vita" }, { consola: "nds" }];
  assert.deepEqual(mueblesDe(l).map((m) => [m.id, m.n]), [["portatiles", 1], ["playstation", 2]]);
  assert.equal(delMueble(l, "playstation").length, 2);
});
test("lo que se gana cuando llegan terminados de varias consolas", () => {
  const r = (snes, psx, md = 0) => [{ consola: "snes", terminados: juegos(snes) }, { consola: "psx", terminados: juegos(psx) }, { consola: "md", terminados: juegos(md) }];
  const que = (l) => l.map((p) => [p.id, ...p.ganados.map((g) => g.adorno?.id || g.que)]);
  assert.deepEqual(que(premiosDe(r(2, 6), r(3, 7), ["snes", "psx", "snes"])), [["snes", "consola"], ["psx", "luces", "tele"]]);
  assert.deepEqual(que(premiosDe(r(3, 0), r(3, 0, 5), ["md"])), []); // Mega Drive no está en la Vitrina
  assert.deepEqual(que(premiosDe([], r(3, 0), ["snes"])), [["snes", "consola"]]);
});
