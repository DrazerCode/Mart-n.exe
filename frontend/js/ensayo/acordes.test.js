import { test } from "node:test";
import assert from "node:assert/strict";
import { CATALOGO, midiDe } from "./afinaciones.js";
import {
  TIPOS, buscarAcordes, digitar, leerAcorde, leerPropios, nombreAcorde, notasAcorde, notasQueSuenan, posiciones, reconocer,
} from "./acordes.js";
import { svgDiagrama, ventana } from "./diagrama.js";

const guitarra = CATALOGO.guitarra[0].cuerdas;
const ukelele = CATALOGO.ukelele[0].cuerdas;
const bajo = CATALOGO.bajo[0].cuerdas;
const escrita = (p) => p.trastes.map((f) => (f < 0 ? "x" : f)).join("");
const primera = (nombre, cuerdas) => escrita(posiciones(leerAcorde(nombre), cuerdas)[0]);

test("la primera posición es la que todos conocen", () => {
  const conocidas = {
    C: "x32010", D: "xx0232", E: "022100", F: "133211", G: "320003", A: "x02220", B: "x24442",
    Am: "x02210", Bm: "x24432", Dm: "xx0231", Em: "022000", "F#m": "244222", E7: "020100", A7: "x02020", D7: "xx0212",
    G7: "320001", Cmaj7: "x32000", Fmaj7: "xx3210", Am7: "x02010", Dsus4: "xx0233", Asus2: "x02200", Cadd9: "x32030", E5: "022xxx",
  };
  for (const [nombre, forma] of Object.entries(conocidas)) assert.equal(primera(nombre, guitarra), forma, nombre);
  const enUkelele = { C: "0003", G: "0232", F: "2010", D: "2220", A: "2100", Am: "2000", Dm: "2210", G7: "0212", C7: "0001" };
  for (const [nombre, forma] of Object.entries(enUkelele)) assert.equal(primera(nombre, ukelele), forma, nombre);
  assert.equal(primera("E", bajo), "0221");
});

test("toda posición tiene solo notas del acorde, las necesarias, y se puede pisar", () => {
  for (const cuerdas of [guitarra, ukelele, bajo, CATALOGO.guitarra.find((a) => a.id === "dadgad").cuerdas]) {
    for (const { id: tipo } of TIPOS) for (let raiz = 0; raiz < 12; raiz++) {
      const acorde = { raiz, tipo, bajo: null };
      const notas = notasAcorde(acorde);
      const lista = posiciones(acorde, cuerdas);
      assert.ok(lista.length, `${nombreAcorde(acorde)} sin posiciones`);
      for (const p of lista) {
        const suenan = notasQueSuenan(p.trastes, cuerdas).map((m) => m % 12);
        assert.ok(suenan.every((c) => notas.some((n) => n.clase === c)));
        const sinRaiz = cuerdas === ukelele && notas.length > 4;
        assert.ok(notas.every((n) => n.falta || (sinRaiz && n.clase === raiz) || suenan.includes(n.clase)));
        const pisados = p.trastes.filter((f) => f > 0);
        if (pisados.length) assert.ok(Math.max(...pisados) - Math.min(...pisados) <= 3);
        assert.ok(Math.max(...p.dedos) <= 4);
        if (cuerdas === guitarra) assert.equal(suenan[0], raiz);
      }
    }
  }
});

test("otras afinaciones y bajo cambiado", () => {
  const drop = "D2 A2 D3 G3 B3 E4".split(" ").map(midiDe);
  assert.ok(posiciones(leerAcorde("D5"), drop).some((p) => escrita(p) === "000xxx"));
  assert.equal(notasQueSuenan(posiciones(leerAcorde("C/G"), guitarra)[0].trastes, guitarra)[0] % 12, 7);
  assert.equal(notasQueSuenan(posiciones(leerAcorde("Am/F#"), guitarra)[0].trastes, guitarra)[0] % 12, 6);
});

test("notas bien escritas", () => {
  const notas = (n) => notasAcorde(leerAcorde(n)).map((x) => x.nota).join(" ");
  assert.equal(notas("D"), "D F♯ A");
  assert.equal(notas("C#m"), "C♯ E G♯");
  assert.equal(notas("Ab7"), "A♭ C E♭ G♭");
  assert.equal(notas("Cdim7"), "C E♭ G♭ B♭♭");
  assert.equal(notas("G9"), "G B D F A");
  assert.equal(notas("D/C"), "C D F♯ A");
});

test("leer nombres en cifrado y en español", () => {
  const casos = {
    Am: "Am", "F#m7/C#": "F♯m7/C♯", "Bb/D": "B♭/D", Solm: "Gm", La7: "A7", "Do#m": "C♯m", Fadd9: "Fadd9", Faug: "Faug", Dom7: "Cm7",
    CM7: "Cmaj7", Cm7: "Cm7", CMaj7: "Cmaj7", "C6/9": "C6/9", "Bm7b5": "Bm7♭5", Bdim: "Bdim", Esus: "Esus4", "C/C": "C", "D♭": "D♭", "C#": "D♭",
  };
  for (const [escrito, nombre] of Object.entries(casos)) assert.equal(nombreAcorde(leerAcorde(escrito) || { raiz: 0, tipo: "13" }), nombre, escrito);
  for (const malo of ["", "H", "Cxyz", "C/", "C/H", "hola", "/G"]) assert.equal(leerAcorde(malo), null, malo);
  // Todos los nombres que la app escribe, la app los lee.
  for (const { id: tipo } of TIPOS) for (let raiz = 0; raiz < 12; raiz++) {
    assert.deepEqual(leerAcorde(nombreAcorde({ raiz, tipo, bajo: null })), { raiz, tipo, bajo: null });
  }
});

test("buscador", () => {
  const nombres = (t) => buscarAcordes(t).map(nombreAcorde);
  assert.equal(nombres("Cm")[0], "Cm");
  assert.ok(nombres("Cm").includes("Cm7"));
  assert.ok(!nombres("C").some((n) => n.startsWith("C♯")));
  assert.deepEqual(nombres("C/G"), ["C/G"]);
  assert.deepEqual(nombres("Fadd"), ["Fadd9"]);
  assert.deepEqual(nombres("zz"), []);
});

test("reconocer lo que se pisa", () => {
  const leer = (s) => [...s].map((c) => (c === "x" ? -1 : Number(c)));
  assert.equal(reconocer(leer("x32010"), guitarra), "C");
  assert.equal(reconocer(leer("332010"), guitarra), "C/G");
  assert.equal(reconocer(leer("x32030"), guitarra), "Cadd9");
  assert.equal(reconocer(leer("x02210"), guitarra), "Am");
  assert.equal(reconocer(leer("0xxxxx"), guitarra), "");
  assert.equal(reconocer(leer("012345"), guitarra), "");
});

test("dedos y cejilla", () => {
  assert.deepEqual(digitar([1, 3, 3, 2, 1, 1]), { dedos: [1, 3, 4, 2, 1, 1], cejilla: { traste: 1, desde: 0, hasta: 5 } });
  assert.deepEqual(digitar([-1, 3, 2, 0, 1, 0]).dedos, [0, 3, 2, 0, 1, 0]);
  assert.equal(digitar([1, 2, 3, 4, 5, 0]), null);
});

test("diagrama", () => {
  assert.deepEqual(ventana([-1, 3, 2, 0, 1, 0]), { desde: 1, filas: 4 });
  assert.deepEqual(ventana([5, 7, 7, 5, 5, 5]), { desde: 5, filas: 4 });
  assert.deepEqual(ventana([0, 0, 0]), { desde: 1, filas: 4 });
  const svg = svgDiagrama([5, 7, 7, 5, 5, 5], { cejilla: { traste: 5, desde: 0, hasta: 5 }, nombre: "Am" });
  assert.match(svg, /class="traste"[^>]*>5</);
  assert.equal(svg.match(/class="punto"/g).length, 6);
});

test("acordes propios: lo dañado se ignora", () => {
  const bueno = { id: "a", nombre: "C/G", instrumento: "guitarra", cuerdas: guitarra, trastes: [3, 3, 2, 0, 1, 0] };
  assert.deepEqual(leerPropios(JSON.stringify([bueno, { id: "b" }, { ...bueno, trastes: [1] }, null])), [bueno]);
  assert.deepEqual(leerPropios("{mal"), []);
});
