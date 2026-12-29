import { test } from "node:test";
import assert from "node:assert/strict";
import { afinacionPegada, compasPegado, cuadricula, figuras, leerPegada } from "./tablatura-pegar.js";
import { capacidad, partesDe } from "./tablatura.js";
import { leerEstructura, ordenDe } from "./tablatura-estructura.js";

const ritmo = (c) => c.pulsos.map((p) => `${p.n.length ? "" : "s"}${p.d}${p.p ? "." : ""}${p.t ? "t" : ""}`).join(" ");
const trastes = (c) => c.pulsos.filter((p) => p.n.length).map((p) => p.n.map((x) => x.slice(0, 2).join(":")).join(","));

const ARPEGIO = `
Intro (x2)
Am              C
e|---------0-------|---------0-------|
B|-------1---1-----|-------1---1-----|
G|-----2-------2---|-----0-------0---|
D|---2-----------2-|---2-----------2-|
A|-0---------------|-3---------------|
E|-----------------|-----------------| x2
Letra de la canción que va debajo
`;

test("arpegio: corcheas, dos compases, estándar", () => {
  const r = leerPegada(ARPEGIO);
  assert.equal(r.cuerdas, 6);
  assert.equal(r.compases.length, 2);
  assert.deepEqual(r.compases.map(ritmo), ["8 8 8 8 8 8 8 8", "8 8 8 8 8 8 8 8"]);
  assert.deepEqual(trastes(r.compases[1]), ["1:3", "2:2", "3:0", "4:1", "5:0", "4:1", "3:0", "2:2"]);
  assert.equal(r.notas, 16);
  const a = afinacionPegada(r);
  assert.deepEqual([a.instrumento, a.afinacion.id], ["guitarra", "estandar"]);
});

test("un guion de más al final no cambia el ritmo", () => {
  const r = leerPegada(ARPEGIO.replace(/-\|(?=[-\n ]|$)/gm, "--|"));
  assert.equal(ritmo(r.compases[0]), "8 8 8 8 8 8 8 8");
});

test("todos los compases quedan completos", () => {
  const r = leerPegada(`
e|--3-----2-0---|-------5h7--|-10-12--9--|
B|--3-----------|--8---------|-----------|
G|--0-----------|------------|-----------|
D|--0-----------|------------|--------9--|
A|--2-----------|------------|-----------|
E|--3---3-------|------------|-----------|`);
  for (const c of r.compases) assert.ok(Math.abs(partesDe(c) - capacidad("4/4")) < 0.01, ritmo(c));
  assert.deepEqual(trastes(r.compases[1]), ["4:8", "5:5", "5:7"]);
  assert.deepEqual(trastes(r.compases[2]), ["5:10", "5:12", "2:9,5:9"]);
  assert.deepEqual(r.tecnicas, []);
});

test("margen disparejo: ningún compás parte con silencio, salvo que el hueco sea grande", () => {
  const r = leerPegada(["-0-2-3-5-|--0------|-----7---", ...Array(5).fill("---------|---------|---------")].map((c, i) => `${"eBGDAE"[i]}|${c}|`).join("\n"));
  assert.deepEqual(r.compases.map((c) => c.pulsos[0].n.length), [1, 1, 0]);
});

test("acorde con 10 y 9 alineados a la derecha", () => {
  const r = leerPegada("e|--10----|\nB|--10----|\nG|---9----|\nD|--------|\nA|--------|\nE|--------|");
  assert.deepEqual(trastes(r.compases[0]), ["3:9,4:10,5:10"]);
});

test("bends: el destino y la vuelta no se pulsan; un slide sí", () => {
  const una = (cuerpo) => trastes(leerPegada(`e|${cuerpo}|\n${"BGDAE".split("").map((l) => `${l}|${"-".repeat(cuerpo.length)}|`).join("\n")}`).compases[0]);
  assert.deepEqual(una("--7b9r7--5--"), ["5:7", "5:5"]);
  assert.deepEqual(una("--7b(9)--5--"), ["5:7", "5:5"]);
  assert.deepEqual(una("--5/7---(5)-"), ["5:5", "5:7", "5:5"]);
  assert.deepEqual(una("--x--3--<12>"), ["5:0", "5:3", "5:12"]);
});

const tecnicas = (r) => r.compases.map((c) => c.pulsos.map((p) => p.n.map((x) => `${x[1]}${x[2] ? `:${x[2]}` : ""}`).join("+")).join(" ")).join(" | ");
const conResto = (cuerpo, arriba = "") => `${arriba}e|${"-".repeat(cuerpo.length)}|\n${"BGDA".split("").map((l) => `${l}|${cuerpo.replace(/[^|]/g, "-")}|`).join("\n")}\nE|${cuerpo}|`;

test("apagadas, palm mute y dejar sonar", () => {
  const r = leerPegada(["-x-x-3-3-", ...Array(5).fill("-x-x-----")].map((c, i) => `${"eBGDAE"[i]}|${c}|`).join("\n"));
  assert.equal(ritmo(r.compases[0]), "4 4 4 4");
  assert.equal(tecnicas(r), "0:x+0:x+0:x+0:x+0:x+0:x 0:x+0:x+0:x+0:x+0:x+0:x 3 3");
  assert.deepEqual(r.tecnicas, []);
  assert.equal(tecnicas(leerPegada(conResto("-0-0-3-5-", "   PM-|\n"))), "0:m 0:m 3 5");
  assert.equal(tecnicas(leerPegada(conResto("-0-0-3-5-", "   P.M.      let ring\n"))).slice(0, 7), "0:m 0:m");
  assert.equal(tecnicas(leerPegada(conResto("-0-2-3-5-", "  let ring|\n"))), "0:d 2:d 3:d 5:d");
  assert.equal(tecnicas(leerPegada(conResto("-0-0-3-5-", "Am    PM\n"))), "0 0 3 5"); // con otra cosa antes, no se adivina
});

test("una nota entre paréntesis sigue sonando, también desde el otro compás", () => {
  assert.equal(tecnicas(leerPegada(conResto("-7---(7)--"))), "7:l 7");
  assert.equal(tecnicas(leerPegada(conResto("-7---(5)--"))), "7 5");
});

test("ligados y slides", () => {
  const una = (cuerpo) => leerPegada(`e|${cuerpo}|\n${"BGDAE".split("").map((l) => `${l}|${cuerpo.replace(/[^|]/g, "-")}|`).join("\n")}`).compases
    .flatMap((c) => c.pulsos.flatMap((p) => p.n.map((x) => `${x[1]}${x[2] || ""}`))).join(" ");
  assert.equal(una("-5h7-5p3-"), "5h 7 5h 3");
  assert.equal(una("-5h7p5-5-"), "5h 7h 5 5");
  assert.equal(una("-5/7-7\\5-"), "5s 7 7s 5");
  assert.equal(una("-5-h-7----"), "5h 7");
  assert.equal(una("-5s7---5--"), "5s 7 5");
  assert.equal(una("-/7---5---"), "7e 5");
  assert.equal(una("-5--------/7--"), "5 7e");
  assert.equal(una("-7\\------5--"), "7s 5");
  assert.equal(una("-10/12-12\\10-"), "10s 12 12s 10");
  assert.equal(una("-5h5---"), "5 5");
  assert.equal(una("---5h-|-7----"), "5 7");
});

test("bends y vibrato", () => {
  const una = (cuerpo) => {
    const r = leerPegada(`e|${cuerpo}|\n${"BGDAE".split("").map((l) => `${l}|${"-".repeat(cuerpo.length)}|`).join("\n")}`);
    assert.deepEqual(r.tecnicas, []);
    return r.compases[0].pulsos.flatMap((p) => p.n.map((x) => `${x[1]}${x[2] ? `:${x[2]}` : ""}`)).join(" ");
  };
  assert.equal(una("-7b9---5--"), "7:b2 5");
  assert.equal(una("-7b8-7b10--"), "7:b1 7:b3");
  assert.equal(una("-7b---5---"), "7:b2 5");
  assert.equal(una("-7b9r7--5-"), "7:b2r 5");
  assert.equal(una("-7b(9)r7-5-"), "7:b2r 5");
  assert.equal(una("-7b9r7p5--"), "7:b2rh 5");
  assert.equal(una("-7~~~--5~-"), "7:v 5:v");
  assert.equal(una("-7b9~---5-"), "7:b2v 5");
  assert.equal(una("-10b12--8-"), "10:b2 8");
  assert.equal(una("-5h7~--5/7~-"), "5:h 7:v 5:s 7:v");
});

test("Drop D, bajo y ukelele por sus letras", () => {
  const de = (letras) => {
    const r = leerPegada(letras.split(" ").map((l) => `${l}|--0--2--3--|`).join("\n"));
    const a = afinacionPegada(r);
    return `${a.instrumento} ${a.afinacion.id}`;
  };
  assert.equal(de("e B G D A D"), "guitarra drop-d");
  assert.equal(de("G D A E"), "bajo estandar");
  assert.equal(de("A E C G"), "ukelele estandar");
  assert.equal(de("Eb Bb Gb Db Ab Eb"), "guitarra medio-abajo");
});

test("la grave arriba se da vuelta", () => {
  const r = leerPegada("E|--3--|\nA|-----|\nD|-----|\nG|-----|\nB|-----|\ne|-----|");
  assert.deepEqual(trastes(r.compases[0]), ["0:3"]);
});

test("sin letras, sin barras o con renglones en blanco entre medio", () => {
  const cuerpo = ["--0--1--3--0--", ...Array(5).fill("--------------")];
  assert.deepEqual(trastes(leerPegada(cuerpo.join("\n")).compases[0]), ["5:0", "5:1", "5:3", "5:0"]);
  assert.equal(leerPegada(cuerpo.map((l) => `|${l}|`).join("\n\n")).cuerdas, 6);
  const dichas = leerPegada(`Tuning: D A D G B E\n${cuerpo.join("\n")}`);
  assert.equal(afinacionPegada(dichas).afinacion.id, "drop-d");
  assert.equal(afinacionPegada({ cuerdas: 4, etiquetas: null }, { texto: "Bass tab" }).instrumento, "bajo");
});

test("varios sistemas seguidos, sin espacio entre ellos", () => {
  const s = "e|--0--|\nB|--1--|\nG|-----|\nD|-----|\nA|-----|\nE|-----|";
  assert.equal(leerPegada(`${s}\n${s}\n${s}`).compases.length, 3);
});

test("tresillos y compás de 3/4", () => {
  assert.deepEqual(cuadricula([0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22], 24, 3840).paso, 320);
  const linea = "e|-0-1-3-0-1-3-|\n" + "BGDAE".split("").map((l) => `${l}|-------------|`).join("\n");
  assert.equal(ritmo(leerPegada(linea, { compas: "3/4" }).compases[0]), "8 8 8 8 8 8");
});

test("figuras: una duración rara se parte en nota y silencios", () => {
  assert.deepEqual(figuras(1200), [{ d: 4 }, { d: 16 }]);
  assert.deepEqual(figuras(1440), [{ d: 4, p: true }]);
  assert.deepEqual(figuras(320, true), [{ d: 8, t: true }]);
});

test("muy apretada no revienta, y lo que no es tablatura da null", () => {
  const r = leerPegada(`e|${"5".padEnd(2, "-").repeat(40)}|\n${"BGDAE".split("").map((l) => `${l}|${"-".repeat(80)}|`).join("\n")}`);
  assert.equal(r.notas, 40);
  assert.equal(leerPegada("Am  F  C  G\nGuardé la tarde - en un cajón - y no volvió"), null);
  assert.equal(leerPegada(""), null);
  assert.equal(leerPegada("e|-----|\nB|-----|\nG|-----|\nD|-----|\nA|-----|\nE|-----|"), null);
});

test("repeticiones, partes, tempo y compás", () => {
  const seis = (primera, otra) => "eBGDAE".split("").map((l, i) => `${l}${i ? otra : primera}`).join("\n");
  const est = (t) => leerPegada(t).compases.map(leerEstructura);
  assert.deepEqual(est(seis("|:-0-2-3-|-5---5-:|-0---0-|", "|:-------|-------:|-------|")), [{ abre: true }, { cierra: 2 }, {}]);
  assert.deepEqual(est(seis("|:-0-2-3-|-5---5-:| x4", "|:-------|-------:|")), [{ abre: true }, { cierra: 4 }]);
  assert.deepEqual(est(seis("|*-0-2-3-*|", "|---------|").replace("B|-", "B|*").replace("-|\nG", "*|\nG")), [{ abre: true, cierra: 2 }]);
  assert.deepEqual(est(seis("|-0-2-3-|-5---5-|  (x3)", "|-------|-------|")), [{ abre: true }, { cierra: 3 }]);
  assert.deepEqual(est(`[Intro]\n${seis("|-0-2-3-|", "|-------|")}\n\nVerso 1:\nAm      F\n${seis("|-0-2-3-|-5---|", "|-------|-----|")}\n\nuna letra cualquiera\n${seis("|-7---|", "|-----|")}`),
    [{ parte: "Intro" }, { parte: "Verso 1" }, {}, {}]);
  assert.equal(leerPegada(`Tempo: 132\n${seis("|-0-2-3-|", "|-------|")}`).bpm, 132);
  assert.equal(leerPegada(seis("|-0-2-3-|", "|-------|")).bpm, null);
  assert.equal(compasPegado("Time signature: 3/4"), "3/4");
  assert.equal(compasPegado("Compás 9/7"), null);
  assert.deepEqual(ordenDe(leerPegada(seis("|:-0-2-3-|-5---5-:|-0---0-|", "|:-------|-------:|-------|")).compases), [0, 1, 0, 1, 2]);
});

test("los acordes de arriba quedan en su pulso", () => {
  const nombres = (t) => leerPegada(t).compases.map((c) => c.pulsos.map((p) => p.a || "-").join(" ")).join(" | ");
  assert.equal(nombres(ARPEGIO), "Am - - - - - - - | C - - - - - - -");
  const seis = (p) => `${p}\n${"eBGDAE".split("").map((l) => `${l}|-3---3---|-1---1---|`).join("\n")}`;
  assert.equal(nombres(seis("   G   G7   F/C")), "G G7 | F/C -");
  assert.equal(nombres(seis("La la la que no son acordes")), "- - | - -");
  assert.equal(nombres(seis("   G\nuna letra entre medio")), "- - | - -");
  assert.equal(nombres(seis("   G\n   PM---|")), "G - | - -");
});
