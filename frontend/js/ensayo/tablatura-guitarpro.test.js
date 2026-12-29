import { test } from "node:test";
import assert from "node:assert/strict";
import { convertirPista, figuraDe, leerGuitarPro, pistasDe } from "./tablatura-guitarpro.js";
import { leerContenido, guionDe } from "./tablatura.js";
import { esCompas, ordenDe } from "./tablatura-estructura.js";
import { exporter, importer, Settings } from "../vendor/alphatab/alphatab.js";

// Los archivos de prueba se hacen aquí mismo: se escribe la partitura en alphaTex y se guarda como .gp.
function archivo(tex) {
  const lector = new importer.AlphaTexImporter();
  lector.initFromString(tex, new Settings());
  return new exporter.Gp7Exporter().export(lector.readScore(), new Settings());
}
const abrir = async (tex, pista = 0) => {
  const p = await leerGuitarPro(archivo(tex));
  const { tablatura, fuera } = convertirPista(p, pista, { titulo: "Prueba" });
  return { p, tablatura, fuera, compases: leerContenido(tablatura.contenido, tablatura.cuerdas.length) };
};
const notas = (c) => c.pulsos.map((p) => `${p.d}${p.p ? "." : ""}${p.t ? "t" : ""}/${p.n.map((n) => `${n[0]}:${n[1]}${n[2] ? n[2] : ""}`).join("+") || "s"}`).join(" ");

test("notas, silencios, figuras y cuerdas", async () => {
  const { tablatura, compases } = await abrir(`\\title "Prueba" \\tempo 95 . \\ts 4 4 3.6.4 0.1.8 5.1.8{d} r.16 (2.3 1.2).4 |`);
  assert.deepEqual([tablatura.instrumento, tablatura.afinacion, tablatura.compas, tablatura.bpm], ["guitarra", "Estándar", "4/4", 95]);
  assert.deepEqual(tablatura.cuerdas, [40, 45, 50, 55, 59, 64]);
  assert.equal(notas(compases[0]), "4/0:3 8/5:0 8./5:5 16/s 4/3:2+4:1");
});

test("técnicas: ligados, slides, bend, vibrato, palm mute, apagada y ligadura", async () => {
  const { compases } = await abrir(`. 5.3{h}.4 7.3.4 5.3{sl}.4 9.3.4 | 7.2{b (0 4)}.4 7.2{b (0 4 0)}.4 7.2{v}.4 x.3.4 | 3.6{pm}.4 0.5{lr}.4 5.4.4 -.4.4 | 7.3{sod}.2 7.3{sib}.2 |`);
  assert.equal(notas(compases[0]), "4/3:5h 4/3:7 4/3:5s 4/3:9");
  assert.equal(notas(compases[1]), "4/4:7b2 4/4:7b2r 4/4:7v 4/3:0x");
  assert.equal(notas(compases[2]), "4/0:3m 4/1:0d 4/2:5l 4/2:5");
  assert.equal(notas(compases[3]), "2/3:7s 2/3:7e");
});

test("repeticiones, compás, tempo y partes", async () => {
  const { compases, tablatura } = await abrir(`\\tempo 100 . \\section "Intro" 1.1.1 | \\ro \\ts 3 4 \\tempo 140 2.1.2{d} | \\rc 3 3.1.2{d} | \\section "Coro" \\ts 4 4 4.1.1 |`);
  assert.equal(tablatura.bpm, 100);
  assert.deepEqual(compases.map(({ pulsos, ...e }) => e), [{ parte: "Intro" }, { compas: "3/4", bpm: 140, abre: true }, { cierra: 3 }, { parte: "Coro", compas: "4/4" }]);
  assert.deepEqual(ordenDe(compases), [0, 1, 2, 1, 2, 1, 2, 3]);
});

test("pistas: bajo, batería y afinación con cejilla", async () => {
  const p = await leerGuitarPro(archivo(`\\track "Guitarra" { instrument 25 } \\staff {tabs} \\tuning (E4 B3 G3 D3 A2 D2) \\capo 2 3.6.1 | \\track "Bajo" { instrument 33 } \\staff {tabs} \\tuning (G2 D2 A1 E1) 3.4.1 | \\track "Vacía" { instrument 25 } \\staff {tabs} \\tuning (E4 B3 G3 D3 A2 E2) r.1 |`));
  const pistas = pistasDe(p);
  assert.deepEqual(pistas.map((x) => [x.nombre, x.instrumento, x.afinacion, x.sirve]), [["Guitarra", "guitarra", "Drop D, cejilla 2", true], ["Bajo", "bajo", "Estándar", true], ["Vacía", "guitarra", "Estándar", false]]);
  const { tablatura } = convertirPista(p, 0);
  const compases = leerContenido(tablatura.contenido, 6);
  assert.deepEqual(guionDe({ ...tablatura, compases }).eventos[0].notas, [38 + 2 + 3]); // suena con la cejilla
});

test("figuras que el editor no tiene pasan a la más parecida", () => {
  assert.deepEqual(figuraDe({ duration: 8, tupletNumerator: 6, tupletDenominator: 4 }), { d: 8, t: true, exacta: true });
  assert.equal(figuraDe({ duration: 16, tupletNumerator: 5, tupletDenominator: 4 }).exacta, false);
  assert.deepEqual(figuraDe({ duration: 64 }), { d: 32, exacta: false });
  assert.deepEqual(figuraDe({ duration: 4, dots: 1 }), { d: 4, p: true, exacta: true });
  assert.ok(esCompas("1/4") && esCompas("13/16") && !esCompas("4/3") && !esCompas("0/4"));
});

test("un archivo que no es de Guitar Pro da error", async () => {
  await assert.rejects(leerGuitarPro(new Uint8Array([1, 2, 3, 4, 5])));
});
