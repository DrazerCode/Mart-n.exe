import test from "node:test";
import assert from "node:assert/strict";
import { arreglarAcorde, datosDe, desdePegado } from "./pegar.js";
import { leerAcorde, nombreAcorde } from "./acordes.js";

const leido = (s) => { const n = arreglarAcorde(s); return n && nombreAcorde(leerAcorde(n)); };

test("las formas de escribir acordes de cada sitio", () => {
  const casos = {
    "A7(4)": "A7sus4", "A4": "Asus4", "D2": "Dsus2", "C7M": "Cmaj7", "Bm7(5-)": "Bm7♭5", "Bm7(b5)": "Bm7♭5", "E7(b9)": "E7♭9", "E7(9)": "E9",
    "Am7(9)": "Am9", "G*": "G", "F#º": "F♯dim", "D/F#": "D/F♯", "SOL": "G", "LAm": "Am", "C(9)": "Cadd9", "G7(13)": "G13",
  };
  for (const [a, b] of Object.entries(casos)) assert.equal(leido(a), b, a);
  assert.equal(leido("C7M(9,11+)"), "Cmaj7"); // uno que la app no conoce
  for (const letra of ["Amor", "Dame", "El", "Cada", "Eres", "Bebé", "Casa", "Fama", "Sola", "Mira"]) assert.equal(arreglarAcorde(letra), null, letra);
});

test("como en Ultimate Guitar", () => {
  const t = `Capo: 2nd fret
Key: A
[Intro]
| Am  F  | C  G/B | x2

e|-----0-----0---|
B|---1-----1-----|

[Verse 1]
Am            F
Llueve sobre el patio
C           G/B
nadie sale hoy

[Chorus]
F   G
Vuelve`;
  assert.equal(datosDe(t).cejilla, 2);
  assert.equal(desdePegado(t), `[Intro]
[Am] [F] [C] [G/B]

[Verse 1]
[Am]Llueve sobre e[F]l patio
[C]nadie sale h[G/B]oy

[Chorus]
[F]Vuel[G]ve`);
});

test("como en Cifra Club y en LaCuerda", () => {
  assert.equal(desdePegado("Tom: G\nCapotraste na 3ª casa\n[Intro] G  D/F#  Em7(9)  C7M\n\n[Primeira Parte]\n\n       G         A7(4)\nChove no quintal\n"),
    "[Intro]\n[G] [D/F#] [Em9] [C7M]\n\n[Primeira Parte]\n\nChove n[G]o quintal [A7sus4]");
  assert.equal(datosDe("Capotraste na 3ª casa").cejilla, 3);
  assert.equal(datosDe("Cejilla en el traste 4\nLa casa 12").cejilla, 4);
  assert.equal(datosDe("Me falta 1 cejilla de luz y 20 canciones para el largo camino de vuelta").cejilla, 0);
  assert.equal(desdePegado("INTRO: DO SOL LAm FA\n\nDO          SOL\nLa la la, la mañana\nCORO x2\nFA SOL"),
    "[INTRO]\n[DO] [SOL] [LAm] [FA]\n\n[DO]La la la, la[SOL] mañana\n[CORO x2]\n[FA] [SOL]");
});
