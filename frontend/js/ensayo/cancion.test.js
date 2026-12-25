import test from "node:test";
import assert from "node:assert/strict";
import {
  acordesDe, borradorDetectado, datosDe, desdeLetra, desdePegado, diatonicos, emparejarTiempos, escribirCancion, estimarTono, leerCancion, lineaEn, ponerAcorde,
  tonoDeTexto, transponer, transponerTexto, transponerTono, usaBemoles,
} from "./cancion.js";

const HOJA = "[Verso 1]\n[Am]La lluvia pinta el [F]patio\n\n[Coro]\n[C]Vuelve la l[G/B]uz";

test("leer y volver a escribir no cambia nada", () => {
  const l = leerCancion(HOJA);
  assert.deepEqual(l[0], { tipo: "titulo", texto: "Verso 1" });
  assert.deepEqual(l[1], { tipo: "letra", letra: "La lluvia pinta el patio", acordes: [{ pos: 0, nombre: "Am" }, { pos: 19, nombre: "F" }] });
  assert.equal(l[2].tipo, "vacia");
  assert.equal(escribirCancion(l), HOJA);
  // Acordes sin letra y más allá del final.
  assert.equal(escribirCancion(leerCancion("[Am] [F] [C]")), "[Am] [F] [C]");
  assert.equal(escribirCancion(ponerAcorde(leerCancion("Hola"), 0, 6, "G")), "Hola  [G]");
});

test("datos y partes de un ChordPro", () => {
  const t = "{title: Faro}\n{artist: Banda}\n{key: Em}\n{capo: 2}\n{soc}\n[Em]Luz [sic] aquí\n{eoc}";
  assert.deepEqual(datosDe(t), { titulo: "Faro", artista: "Banda", tono: "Em", cejilla: 2 });
  const l = leerCancion(t);
  assert.deepEqual(l.map((x) => x.tipo), ["titulo", "letra"]);
  assert.equal(l[0].texto, "Coro");
  assert.equal(l[1].letra, "Luz [sic] aquí");
});

test("poner, cambiar y quitar un acorde", () => {
  let l = leerCancion("La [C]luz");
  l = ponerAcorde(l, 0, 0, "Am");
  l = ponerAcorde(l, 0, 3, "G7");
  assert.equal(escribirCancion(l), "[Am]La [G7]luz");
  assert.equal(escribirCancion(ponerAcorde(l, 0, 0, "")), "La [G7]luz");
});

test("pegar una canción con los acordes en su renglón", () => {
  const pegado = "Intro: Am F C G\n\nVerso 1:\n  Am            F\n  La lluvia cae el patio\nCoro\nC    G/B\nLa la la\nSolm  Do7 | x2";
  assert.equal(desdePegado(pegado), [
    "[Intro]", "[Am] [F] [C] [G]", "", "[Verso 1]", "[Am]La lluvia cae [F]el patio", "[Coro]", "[C]La la[G/B] la", "[Solm] [Do7]",
  ].join("\n"));
  assert.equal(desdePegado("La la la\nSi no estás"), "La la la\nSi no estás"); // letra, no acordes
  assert.equal(desdePegado("[Am]Ya viene [F]lista"), "[Am]Ya viene [F]lista");
});

test("transponer con la escritura del tono", () => {
  assert.equal(transponer("Bb", 0), "B♭");
  assert.equal(transponer("F#m7/C#", 1), "Gm7/D");
  assert.equal(transponer("Solm", 2), "Am");
  assert.equal(transponer("A", 1, true), "B♭");
  assert.equal(transponer("A", 1, false), "A♯");
  assert.equal(transponer("N.C.", 3), "N.C.");
  assert.equal(transponerTono("Am", 1), "B♭m");
  assert.equal(transponerTono("C", 6), "F♯");
  assert.ok(usaBemoles("F") && usaBemoles("Gm") && !usaBemoles("G") && !usaBemoles("Am"));
  assert.equal(transponerTexto("[Am]La [F]luz", -2, false), "[Gm]La [D♯]luz");
  assert.equal(transponerTexto(transponerTexto(HOJA, 5, false), -5, false), HOJA);
});

test("acordes que usa y tono", () => {
  assert.deepEqual(acordesDe(HOJA), ["Am", "F", "C", "G/B"]);
  assert.equal(estimarTono(["Am", "F", "C", "G", "Am"]), "Am");
  assert.equal(estimarTono(["C", "Am", "F", "G", "C"]), "C");
  assert.equal(estimarTono(["Em", "C", "G", "D", "Em"]), "Em");
  assert.equal(estimarTono(["Am", "Dm", "E7", "Am"]), "Am");
  assert.equal(estimarTono(["E♭", "A♭", "B♭7", "E♭"]), "E♭");
  assert.equal(estimarTono([]), "");
  assert.equal(tonoDeTexto("sin acordes"), "");
  assert.deepEqual(diatonicos("G"), ["G", "Am", "Bm", "C", "D", "Em", "F♯dim"]);
});

test("la letra de la Colección como punto de partida", () => {
  assert.equal(desdeLetra([{ texto: "Uno" }, { texto: "" }, { texto: "" }, { texto: "" }, { texto: "Dos [bis]" }]), "Uno\n\nDos bis");
});

test("cada línea con su tiempo, aunque el coro se repita", () => {
  const lineas = leerCancion("[Verso]\n[Am]Uno, dos\nCoro aquí\n\n[C]Otra cosa mía\nTrés\nCoro aquí");
  const tiempos = emparejarTiempos(lineas, [
    { t: 1, texto: "Uno dos" }, { t: 4, texto: "Coro aquí" }, { t: 6, texto: "" }, { t: 9, texto: "Tres" }, { t: 12, texto: "¡Coro aquí!" },
  ]);
  assert.deepEqual(tiempos, [null, 1, 4, null, null, 9, 12]);
  assert.equal(lineaEn(tiempos, 0.5), -1);
  assert.equal(lineaEn(tiempos, 10), 5);
});

test("borrador con los acordes detectados", () => {
  const tramos = [{ t: 0, a: "" }, { t: 0.5, a: "Am" }, { t: 3, a: "F" }, { t: 5, a: "C" }, { t: 5.2, a: "F" }, { t: 10, a: "G" }, { t: 14, a: "Am" }, { t: 20, a: "C" }, { t: 23, a: "G" }];
  const lineas = [{ t: 9.9, texto: "Uno dos tres" }, { t: 13.8, texto: "Otra más" }, { t: 18, texto: "" }];
  assert.equal(borradorDetectado({ sincronizada: true, lineas }, tramos), "[Am] [F]\n\n[G]Uno dos tres\n[Am]Otra más");
  const largo = [{ t: 0, texto: "Uno dos tres cuatro" }, { t: 8, texto: "Cinco" }];
  assert.equal(borradorDetectado({ sincronizada: true, lineas: largo }, [{ t: 0, a: "C" }, { t: 1.4, a: "G" }, { t: 8, a: "Am" }, { t: 13, a: "F" }]), "[C]Uno dos [G]tres cuatro\n[Am]Cinco\n\n[F]");
  assert.equal(borradorDetectado({ sincronizada: false, lineas: [{ t: null, texto: "Hola" }] }, tramos), "[Acordes]\n[Am] [F] [G] [Am]\n[C] [G]\n\nHola");
  assert.equal(borradorDetectado({ sincronizada: false, lineas: [] }, tramos), "[Am] [F] [G] [Am]\n[C] [G]");
  assert.equal(borradorDetectado({ sincronizada: false, lineas: [{ t: null, texto: "Hola" }] }, []), "Hola");
});

test("los acordes que reconoce el detector se leen, se escriben y se transponen", () => {
  // Los nombres de internal/acordes/secuencia.go.
  for (const tipo of ["m", "", "dim", "aug", "m6", "6", "m7", "m(maj7)", "maj7", "7", "dim7", "m7♭5", "sus2", "sus4"]) {
    const nombre = `F♯${tipo}`;
    const texto = borradorDetectado({ sincronizada: true, lineas: [{ t: 0, texto: "Hola mundo" }] }, [{ t: 0, a: nombre }]);
    assert.equal(texto, `[${nombre}]Hola mundo`);
    assert.deepEqual(acordesDe(texto), [nombre]);
    assert.equal(transponer(nombre, 1), `G${tipo}`);
  }
});
