import { test } from "node:test";
import assert from "node:assert/strict";
import { Editor, capacidad, destinoDe, entradaDe, escribirTecnica, eventoEn, guionDe, leerContenido, leerTecnica, mismoLugar, partes, partesDe, tiemposDe } from "./tablatura.js";
import { altoFila, disponer, lugarDe, pulsoEn, svgFila, yCuerda } from "./tablatura-dibujo.js";
import { VIBRATO, alturaEn, estiraEn, lugarDelAudio, mezclar, mezclarEntrada, partesDeVoz } from "./tablatura-sonido.js";

const GUITARRA = [40, 45, 50, 55, 59, 64];
const nuevo = (contenido = "[]", compas = "4/4") => new Editor({ cuerdas: GUITARRA, afinacion: "Estándar", compas, contenido });
// Escribe una nota en cada paso, avanzando con →.
const escribir = (ed, cifras) => cifras.forEach((c, i) => { if (i) ed.mover("derecha"); ed.escribirCifra(c, i * 5000); });

test("duraciones, puntillos y tresillos", () => {
  assert.equal(partes({ d: 4 }), 960);
  assert.equal(partes({ d: 8, p: true }), 720);
  assert.equal(partes({ d: 8, t: true }) * 3, 960);
  assert.equal(capacidad("4/4"), 3840);
  assert.equal(capacidad("6/8"), 2880);
  assert.deepEqual(tiemposDe("4/4"), [0, 960, 1920, 2880]);
  assert.deepEqual(tiemposDe("6/8"), [0, 1440]);
  assert.deepEqual(tiemposDe("7/8"), [0, 960, 1920]);
});

test("escribir y avanzar llena el compás y abre otro", () => {
  const ed = nuevo();
  escribir(ed, [0, 1, 2, 3, 5]);
  assert.deepEqual(ed.compases.map((c) => c.pulsos.length), [4, 1]);
  assert.deepEqual(ed.compases[1].pulsos[0], { d: 4, n: [[5, 5]] });
  assert.deepEqual(ed.cursor, { m: 1, b: 0, c: 5 });
});

test("→ en un compás final vacío no agrega más compases", () => {
  const ed = nuevo();
  for (let i = 0; i < 5; i++) ed.mover("derecha");
  assert.equal(ed.compases.length, 1);
});

test("dos cifras seguidas son un traste de dos cifras", () => {
  const ed = nuevo();
  ed.escribirCifra(1, 0);
  ed.escribirCifra(2, 300);
  assert.deepEqual(ed.pulso.n, [[5, 12]]);
  ed.escribirCifra(3, 500); // 123 no existe: es un 3 nuevo
  assert.deepEqual(ed.pulso.n, [[5, 3]]);
  ed.escribirCifra(1, 5000);
  ed.escribirCifra(2, 7000); // pasó mucho rato
  assert.deepEqual(ed.pulso.n, [[5, 2]]);
  ed.escribirCifra(9, 7100); // 29 no existe
  assert.deepEqual(ed.pulso.n, [[5, 9]]);
  ed.deshacer();
  assert.deepEqual(ed.pulso.n, [[5, 2]]);
});

test("el 12 se deshace de una vez", () => {
  const ed = nuevo();
  ed.escribirCifra(1, 0);
  ed.escribirCifra(2, 100);
  ed.deshacer();
  assert.equal(ed.pulsos.length, 0);
  ed.rehacer();
  assert.deepEqual(ed.pulso.n, [[5, 12]]);
});

test("acorde: varias cuerdas en un pulso, ordenadas", () => {
  const ed = nuevo();
  ed.escribirCifra(0, 0);
  ed.mover("abajo");
  ed.escribirCifra(1, 50); // otra cuerda: no se junta con el 0
  assert.deepEqual(ed.pulso.n, [[4, 1], [5, 0]]);
});

test("si la duración no cabe, entra la más larga que quepa", () => {
  const ed = nuevo();
  ed.ponerDuracion({ d: 2, p: true });
  ed.escribirCifra(1, 0);
  ed.mover("derecha");
  ed.ponerDuracion({ d: 2, p: false });
  ed.escribirCifra(2, 5000);
  assert.deepEqual(ed.pulsos.map((x) => x.d), [2, 4]);
  assert.equal(ed.libre(0), 0);
});

test("borrar: nota, silencio, pulso y compás", () => {
  const ed = nuevo();
  escribir(ed, [1, 2]);
  assert.ok(ed.borrarNota());
  assert.deepEqual(ed.pulso.n, []); // queda el silencio
  assert.ok(ed.borrarNota());
  assert.equal(ed.pulsos.length, 1);
  assert.equal(ed.cursor.b, 1); // el lugar libre
  assert.ok(ed.borrarPulso());
  assert.equal(ed.pulsos.length, 0);
  assert.equal(ed.borrarPulso(), false); // el único compás no se borra
  escribir(ed, [1, 2, 3, 4, 5]);
  ed.borrarPulso();
  ed.borrarPulso();
  assert.equal(ed.compases.length, 1);
  assert.equal(ed.pulsos.length, 4);
});

test("cambiar la duración puede pasarse, y el cursor sigue en un lugar que existe", () => {
  const ed = nuevo();
  escribir(ed, [1, 2, 3, 4]);
  ed.ponerDuracion({ d: 1 });
  assert.ok(ed.libre(0) < 0);
  ed.ponerCompas("2/4");
  assert.ok(ed.pulso);
});

test("cambiar la afinación conserva la cuerda y cuenta lo que no cabe", () => {
  const ed = nuevo(JSON.stringify([{ pulsos: [{ d: 4, n: [[0, 3], [5, 7]] }] }]));
  assert.equal(ed.ponerAfinacion({ nombre: "7 cuerdas", cuerdas: [35, ...GUITARRA] }), 0);
  assert.deepEqual(ed.pulso.n, [[1, 3], [6, 7]]);
  assert.equal(ed.ponerAfinacion({ nombre: "cinco", cuerdas: GUITARRA.slice(1) }), 1);
  assert.deepEqual(ed.pulso.n, [[4, 7]]);
  ed.deshacer();
  assert.equal(ed.cuerdas.length, 7);
  assert.deepEqual(ed.pulso.n, [[1, 3], [6, 7]]);
});

test("leer: ida y vuelta, y lo dañado no rompe", () => {
  const ed = nuevo();
  ed.ponerDuracion({ d: 8, t: true });
  escribir(ed, [1, 2, 3]);
  assert.deepEqual(leerContenido(ed.contenido, 6), ed.compases);
  assert.deepEqual(leerContenido("no es json", 6), [{ pulsos: [] }]);
  assert.deepEqual(leerContenido('[{"pulsos":[{"d":3,"n":[]},{"d":4,"n":[[9,1],[0,2]]}]},null]', 6), [{ pulsos: [{ d: 4, n: [[0, 2]] }] }, { pulsos: [] }]);
});

test("guion: tiempos, compás incompleto y final vacío", () => {
  const ed = nuevo('[{"pulsos":[{"d":4,"n":[[0,3]]}]},{"pulsos":[{"d":8,"n":[]},{"d":8,"n":[[5,0]]}]},{"pulsos":[]}]');
  const g = guionDe({ compases: ed.compases, cuerdas: GUITARRA, compas: "4/4", bpm: 120 });
  assert.deepEqual(g.eventos.map((e) => e.s), [0, 2, 2.25]);
  assert.deepEqual(g.eventos[0].notas, [43]);
  assert.equal(g.total, 2.5);
  assert.equal(eventoEn(g.eventos, -1), -1);
  assert.equal(eventoEn(g.eventos, 1), 0);
  assert.equal(eventoEn(g.eventos, 2.3), 2);
});

test("disponer: llena el ancho, y punto y lugar se corresponden", () => {
  const ed = nuevo();
  escribir(ed, Array.from({ length: 40 }, (_, i) => i % 5));
  const filas = disponer(ed, 700);
  assert.ok(filas.length > 1);
  assert.deepEqual(filas.flat().map((c) => c.m), ed.compases.map((_, i) => i));
  for (const f of filas) assert.ok(f.at(-1).x + f.at(-1).ancho <= 700);
  assert.ok(Math.abs(filas[0].at(-1).x + filas[0].at(-1).ancho - 698) < 0.01);
  for (const [m, b, c] of [[0, 0, 5], [3, 2, 0], [9, 3, 2]]) {
    const l = lugarDe(filas, m, b);
    assert.deepEqual(pulsoEn(filas[l.fila], l.x + 3, yCuerda(c, 6) + 2, 6), { m, b, c });
  }
});

test("el dibujo no tiene números inválidos en ningún compás ni duración", () => {
  for (const compas of ["2/4", "4/4", "5/4", "6/8", "7/8", "12/8"]) {
    for (const d of [1, 2, 4, 8, 16, 32]) {
      for (const extra of [{}, { p: true }, { t: true }]) {
        const pulsos = Array.from({ length: 7 }, (_, i) => ({ d, ...extra, n: i % 3 ? [[i % 6, i * 3]] : [] }));
        const ed = nuevo(JSON.stringify([{ pulsos }]), compas);
        for (const fila of disponer(ed, 600)) {
          const svg = svgFila(ed, fila, 600);
          assert.ok(!/NaN|undefined|Infinity/.test(svg), `${compas} ${d}`);
          assert.ok(svg.includes(`height="${altoFila(6)}"`));
        }
      }
    }
  }
});

test("mezclar: cada nota en su lugar, sin saturar y callada al final", async () => {
  const tasa = 8000;
  const acorde = { s: 1, dura: 0.5, notas: GUITARRA };
  const datos = await mezclar({ eventos: [acorde], total: 1.5 }, { tasa });
  const nivel = (a, z) => Math.max(...datos.slice(a * tasa, z * tasa).map(Math.abs));
  assert.equal(nivel(0, 0.99), 0);
  assert.ok(nivel(1, 1.2) > 0.3 && nivel(1, 1.5) <= 0.9001);
  assert.equal(nivel(1.55, 1.8), 0);
  assert.equal(await mezclar({ eventos: [acorde], total: 1.5 }, { tasa, respirar: async () => false }), null);
});

test("mezclar es rápido: 3 minutos de corcheas", async () => {
  const eventos = Array.from({ length: 720 }, (_, i) => ({ s: i / 4, dura: 0.25, notas: [40 + (i % 24)] }));
  const t = performance.now();
  await mezclar({ eventos, total: 180 });
  assert.ok(performance.now() - t < 2000);
  assert.equal(partesDe({ pulsos: [] }), 0);
});

// ---------- Practicar (0.10.10) ----------
const TRES = '[{"pulsos":[{"d":4,"n":[[0,3]]}]},{"pulsos":[{"d":8,"n":[]},{"d":8,"n":[[5,0]]}]},{"pulsos":[]}]';
const guion = (opciones, cambios) => guionDe({ compases: nuevo(TRES).compases, cuerdas: GUITARRA, compas: "4/4", bpm: 120, ...cambios }, opciones);

test("tramo: solo esos compases, desde cero y enteros", () => {
  const g = guion({ tramo: { de: 1, a: 2 } });
  assert.deepEqual(g.eventos.map((e) => [e.m, e.s]), [[1, 0], [1, 0.25]]);
  assert.equal(g.total, 4);
  assert.equal(g.golpes.length, 8);
  assert.deepEqual(g.golpes.slice(0, 5).map((x) => [x.s, x.nivel]), [[0, 2], [0.5, 1], [1, 1], [1.5, 1], [2, 2]]);
});

test("repetir todo completa el último compás escrito", () => {
  assert.equal(guion().total, 2.5);
  assert.equal(guion({ repetir: true }).total, 4);
});

test("un compás pasado lleva golpes hasta su final", () => {
  const ed = nuevo('[{"pulsos":[{"d":1,"n":[]},{"d":4,"n":[[0,1]]}]}]');
  const g = guionDe({ compases: ed.compases, cuerdas: GUITARRA, compas: "4/4", bpm: 60 });
  assert.equal(g.golpes.length, 5);
});

test("cuenta de entrada: un compás, al tempo", () => {
  assert.deepEqual(entradaDe({ compas: "3/4", bpm: 60 }).golpes, [{ s: 0, nivel: 2 }, { s: 1, nivel: 1 }, { s: 2, nivel: 1 }]);
  assert.equal(entradaDe({ compas: "6/8", bpm: 60 }).total, 3);
});

test("mismo lugar al cambiar la velocidad o el tramo", () => {
  const normal = guion(), lento = guion({}, { bpm: 60 }), tramo = guion({ tramo: { de: 1, a: 1 } });
  assert.equal(mismoLugar(normal, lento, 1.5), 3);
  assert.equal(mismoLugar(normal, tramo, 2.25), 0.25);
  assert.equal(mismoLugar(tramo, normal, 0.25), 2.25);
  assert.equal(mismoLugar(normal, tramo, 1), 0); // quedó fuera del tramo
});

test("dónde va el audio: entrada, primera pasada y vueltas", () => {
  const r = { entrada: 2, desde: 3, vuelta: 4, repetir: true };
  assert.deepEqual(lugarDelAudio(1.5, r), { entrada: 1.5, segundo: null });
  assert.equal(lugarDelAudio(2.5, r).segundo, 3.5);
  assert.equal(lugarDelAudio(3.5, r).segundo, 0.5);
  assert.equal(lugarDelAudio(11.5, r).segundo, 0.5);
  assert.equal(lugarDelAudio(9, { ...r, repetir: false }).segundo, 10);
});

test("mezclar una vuelta: mide justo lo que dura y lo del final sigue al principio", async () => {
  const tasa = 8000;
  const g = { eventos: [{ s: 0.5, dura: 0.5, notas: [40] }], golpes: [], total: 1 };
  const vuelta = await mezclar(g, { tasa, repetir: true });
  assert.equal(vuelta.length, tasa);
  assert.ok(vuelta.slice(0, 200).some((v) => v !== 0)); // la nota terminando de apagarse
  assert.ok(vuelta.slice(400, 3900).every((v) => v === 0));
});

test("metrónomo: suena en sus golpes, calla en los silencios y no satura", async () => {
  const tasa = 8000;
  const metronomo = { sonido: "clic", volumen: 1 };
  const golpes = [{ s: 0, nivel: 2 }, { s: 0.5, nivel: 0 }, { s: 1, nivel: 1 }];
  const datos = await mezclar({ eventos: [], golpes, total: 1.5 }, { tasa, metronomo });
  const nivel = (d, a) => Math.max(...d.slice(a * tasa, (a + 0.1) * tasa).map(Math.abs));
  assert.ok(nivel(datos, 0) > nivel(datos, 1) && nivel(datos, 1) > 0.05 && nivel(datos, 0) <= 0.9001);
  assert.equal(nivel(datos, 0.5), 0);
  assert.equal(nivel(await mezclar({ eventos: [], golpes, total: 1.5 }, { tasa }), 0), 0);
  assert.equal(mezclarEntrada(entradaDe({ compas: "4/4", bpm: 60 }), metronomo, tasa).length, 4 * tasa);
});

test("pegar compases: después del actual o en vez de una vacía, y se deshace", () => {
  const dos = [{ pulsos: [{ d: 1, n: [[0, 1]] }] }, { pulsos: [{ d: 1, n: [[0, 2]] }] }];
  const ed = nuevo();
  ed.insertarCompases(dos);
  assert.equal(ed.compases.length, 2);
  ed.insertarCompases(dos);
  assert.deepEqual(ed.compases.map((c) => c.pulsos[0].n[0][1]), [1, 1, 2, 2]);
  assert.equal(ed.cursor.m, 1);
  ed.pulso.n = []; // lo pegado es una copia
  assert.equal(dos[0].pulsos[0].n.length, 1);
  ed.deshacer();
  assert.equal(ed.compases.length, 2);
});

// ---------- Ligados y slides (0.10.14) ----------
const conTecnica = (...notas) => nuevo(JSON.stringify([{ pulsos: notas.map((n) => ({ d: 4, n: n ? [[5, ...n]] : [] })) }]));
const vocesDe = (ed, opciones) => guionDe({ compases: ed.compases, cuerdas: GUITARRA, compas: "4/4", bpm: 60 }, opciones).voces;

test("técnica: se pone, se quita, y h y s no van juntas", () => {
  const ed = nuevo();
  assert.equal(ed.alternarTecnica("h"), false); // no hay nota
  ed.escribirCifra(5, 0);
  ed.alternarTecnica("h");
  assert.deepEqual(ed.nota, [5, 5, "h"]);
  ed.alternarTecnica("e");
  ed.alternarTecnica("s");
  assert.deepEqual(ed.nota, [5, 5, "es"]);
  ed.escribirCifra(7, 9000); // corregir el traste la conserva
  assert.deepEqual(ed.nota, [5, 7, "es"]);
  ed.alternarTecnica("s");
  ed.alternarTecnica("e");
  assert.deepEqual(ed.nota, [5, 7]);
  ed.deshacer();
  assert.deepEqual(ed.nota, [5, 7, "e"]);
});

test("técnica: se guarda, y una que no existe se descarta", () => {
  assert.deepEqual(conTecnica([5, "h"], [7]).pulsos[0].n, [[5, 5, "h"]]);
  assert.deepEqual(leerContenido('[{"pulsos":[{"d":4,"n":[[0,1,"zz"],[1,2,""],[2,3,"eh"]]}]}]', 6)[0].pulsos[0].n, [[0, 1], [1, 2], [2, 3, "eh"]]);
});

test("destino: el pulso que sigue, también en el otro compás; con otro traste", () => {
  assert.deepEqual(destinoDe(conTecnica([5, "h"], [7]).compases, 0, 0, 5), { m: 0, b: 1, traste: 7 });
  assert.equal(destinoDe(conTecnica([5, "h"], [5]).compases, 0, 0, 5), null);
  assert.equal(destinoDe(conTecnica([5, "h"], null, [7]).compases, 0, 0, 5), null);
  assert.equal(destinoDe(conTecnica([5], [7]).compases, 0, 0, 5), null);
  const dos = nuevo('[{"pulsos":[{"d":1,"n":[[5,5,"s"]]}]},{"pulsos":[{"d":1,"n":[[5,9]]}]}]');
  assert.deepEqual(destinoDe(dos.compases, 0, 0, 5), { m: 1, b: 0, traste: 9 });
});

test("voces: una cadena se pulsa una vez; un slide sin destino cae", () => {
  const v = vocesDe(conTecnica([5, "h"], [7, "s"], [9], [5, "es"]));
  assert.equal(v.length, 2);
  assert.deepEqual(v[0].tramos.map((x) => [x.nota, x.union]), [[69, null], [71, "h"], [73, "s"]]);
  assert.deepEqual([v[1].entra, v[1].cae], [3, 5]);
  assert.equal(conTecnica([5, "h"]).compases.length && vocesDe(conTecnica([5, "h"]))[0].cae, 0);
});

test("voces: si el tramo termina antes de la llegada, no se une ni cae", () => {
  const dos = nuevo('[{"pulsos":[{"d":1,"n":[[5,5,"s"]]}]},{"pulsos":[{"d":1,"n":[[5,9]]}]}]');
  const [uno, ...resto] = vocesDe(dos, { tramo: { de: 0, a: 0 } });
  assert.deepEqual([resto.length, uno.tramos.length, uno.cae], [0, 1, 0]);
  assert.equal(vocesDe(dos).length, 1);
});

test("altura: el slide llega justo a la nota; entra desde abajo y cae al final", () => {
  const [p] = partesDeVoz({ s: 0, tramos: [{ nota: 60, dura: 1, union: null }, { nota: 65, dura: 1, union: "s" }] });
  assert.equal(alturaEn(0.5, p), 0);
  assert.ok(alturaEn(0.9, p) > 0 && alturaEn(0.9, p) < 5);
  assert.equal(alturaEn(1, p), 5);
  const q = partesDeVoz({ s: 0, tramos: [{ nota: 60, dura: 1, union: null }], entra: 3, cae: 5 })[0];
  assert.deepEqual([alturaEn(0, q), alturaEn(0.4, q)], [-3, 0]);
  assert.ok(alturaEn(0.99, q) < -3);
  assert.deepEqual(partesDeVoz({ s: 0, tramos: [{ nota: 60, dura: 1, union: null }, { nota: 62, dura: 1, union: "h" }] }).map((x) => [x.s, x.suave]), [[0, false], [1, true]]);
});

test("dibujo: arcos y rayas, también cuando la nota de llegada queda en otra fila", () => {
  const cuenta = (svg, clase) => svg.split(`class="${clase}"`).length - 1;
  const ed = conTecnica([5, "h"], [3, "s"], [9, "e"], [7, "es"]);
  const svg = svgFila(ed, disponer(ed, 600)[0], 600);
  assert.equal(cuenta(svg, "tb-arco"), 1);
  assert.ok(svg.includes(">P</text>"));
  assert.equal(cuenta(svg, "tb-slide"), 3); // 3→9, y el 7 que entra y cae; el 9 ya viene deslizando
  const largo = nuevo(JSON.stringify(Array.from({ length: 12 }, (_, i) => ({ pulsos: [{ d: 1, n: [[5, 5 + (i % 2), "s"]] }] }))));
  const filas = disponer(largo, 300);
  assert.ok(filas.length > 1);
  for (const f of filas) assert.ok(!/NaN|undefined|null/.test(svgFila(largo, f, 300)));
});

// Frecuencia de un pedazo de audio, buscando su período.
function hz(datos, tasa, desde) {
  const inicio = Math.round(desde * tasa);
  let mejor = 0, periodo = 1;
  for (let k = Math.floor(tasa / 700); k < tasa / 150; k++) {
    let suma = 0;
    for (let i = 0; i < 1200; i++) suma += datos[inicio + i] * datos[inicio + i + k];
    if (suma > mejor) { mejor = suma; periodo = k; }
  }
  return tasa / periodo;
}
test("el sonido de ligados y slides queda afinado en la nota de llegada", async () => {
  const tasa = 44100;
  for (const tecnica of ["h", "s"]) {
    for (const [de, a] of [[5, 7], [7, 5], [3, 8]]) {
      const ed = conTecnica([de, tecnica], [a]);
      const datos = await mezclar(guionDe({ compases: ed.compases, cuerdas: GUITARRA, compas: "4/4", bpm: 60 }), { tasa });
      for (const [en, traste] of [[0.3, de], [1.3, a]]) {
        const cents = 1200 * Math.log2(hz(datos, tasa, en) / (329.63 * 2 ** (traste / 12)));
        assert.ok(Math.abs(cents) < 25, `${tecnica} ${de}→${a} en ${en}: ${cents.toFixed(0)} cents`);
      }
    }
  }
});

// ---------- Bends y vibrato (0.10.14) ----------
test("técnica: ida y vuelta de todas las combinaciones", () => {
  for (const texto of ["", "e", "h", "s", "v", "b1", "b2r", "b3v", "eb2rvh", "vs", "x", "xm", "m", "dl", "mdevs"]) assert.equal(escribirTecnica(leerTecnica(texto)), texto);
  for (const mala of ["b", "b4", "r", "hv", "hs", "b2b1", "z"]) assert.equal(leerTecnica(mala), null);
});

test("bend: la tecla pasa por 1, ½, 1½ y ninguno; no va con un slide", () => {
  const ed = nuevo();
  assert.equal(ed.pasarBend(), false);
  ed.escribirCifra(7, 0);
  const vistos = [];
  for (let i = 0; i < 4; i++) { ed.pasarBend(); vistos.push(ed.nota[2] || ""); }
  assert.deepEqual(vistos, ["b2", "b1", "b3", ""]);
  ed.alternarTecnica("s");
  ed.alternarVuelta();
  assert.equal(ed.nota[2], "b2r");
  ed.alternarTecnica("h");
  ed.alternarTecnica("v");
  assert.equal(ed.nota[2], "b2rvh");
  ed.ponerBend(1);
  assert.equal(ed.nota[2], "b1rvh"); // conserva la vuelta
  ed.alternarVuelta();
  assert.equal(ed.nota[2], "b1vh");
  ed.alternarTecnica("s");
  assert.equal(ed.nota[2], "vs");
});

test("estirar: el bend llega y se queda, con vuelta termina donde empezó, y el vibrato no baja de la nota", () => {
  for (const dura of [0.15, 0.5, 2]) {
    for (const bend of [1, 2, 3]) {
      assert.equal(estiraEn(0, { dura, bend }), 0);
      assert.ok(Math.abs(estiraEn(dura * 0.48, { dura, bend }) - bend) < 0.01);
      assert.equal(estiraEn(dura * 0.99, { dura, bend }), bend);
      assert.ok(Math.abs(estiraEn(dura * 0.99, { dura, bend, vuelta: true })) < 0.01);
    }
  }
  const alturas = (nota) => Array.from({ length: 200 }, (_, i) => estiraEn(i / 100, { dura: 2, vibra: true, ...nota }));
  assert.ok(Math.min(...alturas({})) >= 0 && Math.max(...alturas({})) <= VIBRATO.ancho && Math.max(...alturas({})) > VIBRATO.ancho * 0.9);
  assert.ok(Math.max(...alturas({ bend: 2 })) <= 2.0001);
});

test("el sonido de un bend queda afinado arriba, y con vuelta regresa", async () => {
  const tasa = 44100;
  for (const [tecnica, en, sube] of [["b1", 0.7, 1], ["b2", 0.7, 2], ["b3", 0.7, 3], ["b2r", 0.9, 0], ["b2r", 0.42, 2]]) {
    const ed = conTecnica([7, tecnica]);
    const datos = await mezclar(guionDe({ compases: ed.compases, cuerdas: GUITARRA, compas: "4/4", bpm: 60 }), { tasa });
    const cents = 1200 * Math.log2(hz(datos, tasa, en) / (329.63 * 2 ** ((7 + sube) / 12)));
    assert.ok(Math.abs(cents) < 30, `${tecnica} en ${en}: ${cents.toFixed(0)} cents`);
  }
});

// ---------- Mano derecha (0.10.15) ----------
test("apagada: con nota, sin nota, y escribir un traste la devuelve", () => {
  const ed = nuevo();
  ed.alternarApagada();
  assert.deepEqual(ed.nota, [5, 0, "x"]);
  ed.alternarTecnica("h");
  assert.equal(ed.nota[2], "x"); // no hay nota que ligar
  ed.escribirCifra(5, 9000);
  assert.deepEqual(ed.nota, [5, 5]);
  ed.alternarTecnica("v");
  ed.alternarApagada();
  assert.deepEqual(ed.nota, [5, 5, "x"]);
});

test("palm mute y dejar sonar: en el pulso o en un tramo, y no van juntos", () => {
  const ed = nuevo('[{"pulsos":[{"d":2,"n":[[0,1],[1,3,"x"]]},{"d":2,"n":[[2,2,"h"]]}]},{"pulsos":[{"d":1,"n":[[3,4]]}]}]');
  const todas = () => ed.compases.flatMap((c) => c.pulsos.flatMap((p) => p.n.map((n) => n[2] || "")));
  ed.alternarMarca("m");
  assert.deepEqual(todas(), ["m", "xm", "h", ""]);
  ed.alternarMarca("m", { de: 0, a: 1 }); // no todas lo tenían: se completa
  assert.deepEqual(todas(), ["m", "xm", "mh", "m"]);
  ed.alternarMarca("d", { de: 0, a: 0 });
  assert.deepEqual(todas(), ["d", "xm", "dh", "m"]);
  ed.alternarMarca("d", { de: 0, a: 0 });
  assert.deepEqual(todas(), ["", "xm", "h", "m"]);
});

test("unir con el pulso anterior: crea el pulso, cruza el compás y se puede separar", () => {
  const ed = nuevo('[{"pulsos":[{"d":1,"n":[[0,3],[4,1]]}]},{"pulsos":[]}]');
  assert.equal(ed.unirConAnterior(), false);
  ed.ir(1, 0);
  assert.ok(ed.unirConAnterior());
  assert.deepEqual(ed.compases[1].pulsos[0].n, [[0, 3], [4, 1]]);
  assert.ok(ed.vieneUnida(1, 0, 4) && !ed.vieneUnida(1, 0, 2));
  const g = guionDe({ compases: ed.compases, cuerdas: GUITARRA, compas: "4/4", bpm: 60 });
  assert.equal(g.voces.length, 2);
  assert.equal(partesDeVoz(g.voces[0]).length, 1);
  assert.equal(partesDeVoz(g.voces[0])[0].dura, 8);
  ed.unirConAnterior();
  assert.deepEqual(ed.compases[0].pulsos[0].n, [[0, 3], [4, 1]]);
  assert.equal(ed.compases[1].pulsos[0].n.length, 2);
});

test("dejar sonar: hasta que la cuerda se pulsa de nuevo, y al repetir, en la otra vuelta", () => {
  const ed = nuevo('[{"pulsos":[{"d":4,"n":[[0,0,"d"]]},{"d":4,"n":[[1,2,"d"]]},{"d":4,"n":[[0,3]]},{"d":4,"n":[]}]}]');
  const duras = (opciones) => vocesDe(ed, opciones).map((v) => v.tramos[0].dura);
  assert.deepEqual(duras(), [2, 4, 1]); // la segunda pasa del final
  assert.deepEqual(duras({ repetir: true }), [2, 4, 1]);
  assert.ok(vocesDe(ed).every((v) => !("suena" in v)));
});

test("sonido: palm mute más corta y opaca, apagada casi nada, y dejar sonar no se corta", async () => {
  const tasa = 44100;
  const una = async (tecnica) => mezclar(guionDe({ compases: conTecnica([5, tecnica]).compases, cuerdas: GUITARRA, compas: "4/4", bpm: 120 }), { tasa });
  const fuerza = (d, en) => { const i = Math.round(en * tasa); return Math.sqrt(d.slice(i, i + 900).reduce((s, v) => s + v * v, 0) / 900); };
  const [normal, palma, apagada, suena] = await Promise.all(["", "m", "x", "d"].map(una));
  assert.ok(fuerza(palma, 0.3) < fuerza(normal, 0.3) / 2);
  assert.ok(fuerza(apagada, 0.01) > 0.01 && fuerza(apagada, 0.15) < 0.002);
  assert.ok(fuerza(suena, 1) > 0.005);
  assert.ok(normal.length < 0.9 * tasa);
});

// ---------- Acordes y rasgueo (0.10.19) ----------
test("acorde: nombre y notas; se guarda, y cambiar la duración no lo pierde", () => {
  const ed = nuevo();
  assert.equal(ed.ponerAcorde("Am"), false); // solo el nombre, y no hay pulso
  ed.ponerAcorde("Am", [-1, 0, 2, 2, 1, 0]);
  assert.deepEqual(ed.pulso, { d: 4, a: "Am", n: [[1, 0], [2, 2], [3, 2], [4, 1], [5, 0]] });
  assert.deepEqual(ed.trastes, [-1, 0, 2, 2, 1, 0]);
  ed.rasguear("b");
  ed.ponerDuracion({ d: 8, p: true });
  assert.deepEqual([ed.pulso.d, ed.pulso.p, ed.pulso.a, ed.pulso.r], [8, true, "Am", "b"]);
  assert.deepEqual(leerContenido(ed.contenido, 6), ed.compases);
  ed.ponerAcorde("Am7");
  assert.equal(ed.pulso.n.length, 5);
  ed.ponerAcorde("");
  assert.equal(ed.pulso.a, undefined);
  assert.deepEqual(leerContenido('[{"pulsos":[{"d":4,"a":5,"r":"x","n":[]}]}]', 6)[0].pulsos[0], { d: 4, n: [] });
});

test("repetir el pulso: copia notas y rasgueo sin el nombre, y avanza hasta abrir otro compás", () => {
  const ed = nuevo();
  assert.equal(ed.repetirPulso(), false);
  ed.ponerAcorde("C", [-1, 3, 2, 0, 1, 0]);
  ed.rasguear("b");
  ed.mover("derecha");
  for (let i = 0; i < 4; i++) ed.repetirPulso();
  assert.deepEqual(ed.compases.map((c) => c.pulsos.length), [4, 1]);
  assert.ok(ed.compases.flatMap((c) => c.pulsos).every((p) => p.n.length === 5 && p.r === "b"));
  assert.equal(ed.compases[0].pulsos[1].a, undefined);
});

test("rasgueo: en el pulso, en un tramo, y no en una nota sola", () => {
  const ed = nuevo('[{"pulsos":[{"d":4,"n":[[0,1],[1,3]]},{"d":4,"n":[[2,2]]},{"d":4,"n":[[0,1],[1,3]]}]}]');
  const van = () => ed.pulsos.map((p) => p.r || "-").join("");
  ed.rasguear("b");
  assert.equal(van(), "b--");
  ed.rasguear("s", { de: 0, a: 0 });
  assert.equal(van(), "s-s");
  ed.rasguear("s", { de: 0, a: 0 });
  assert.equal(van(), "---");
  ed.ir(0, 1);
  assert.equal(ed.rasguear("b"), false);
});

test("rasgueo de corrido: en un lugar libre repite el acorde y avanza", () => {
  const ed = nuevo();
  ed.ponerAcorde("Am", [-1, 0, 2, 2, 1, 0]);
  ed.rasguear("b");
  ed.mover("derecha");
  for (const r of "bsbs") ed.rasguear(r);
  assert.equal(ed.compases.flatMap((c) => c.pulsos).map((p) => p.r).join(""), "bbsbs");
  assert.deepEqual([ed.cursor.m, ed.cursor.b], [1, 1]);
  const sola = nuevo('[{"pulsos":[{"d":4,"n":[[0,1]]}]}]');
  sola.ir(0, 1);
  assert.equal(sola.rasguear("b"), false);
});

test("rasgueo: hacia abajo parte por la grave, hacia arriba por la aguda, y en un pulso corto se aprieta", () => {
  const inicios = (r, d = 4) => vocesDe(nuevo(JSON.stringify([{ pulsos: [{ d, r, n: [[0, 0], [2, 2], [5, 0]] }] }]))).map((v) => Math.round(v.s * 1000));
  assert.deepEqual(inicios(undefined), [0, 0, 0]);
  assert.deepEqual(inicios("b"), [0, 20, 40]);
  assert.deepEqual(inicios("s"), [40, 20, 0]);
  const [, , ultima] = vocesDe(nuevo('[{"pulsos":[{"d":32,"r":"b","n":[[0,0],[1,0],[2,0],[3,0],[4,0],[5,0]]}]}]')).slice(-3);
  assert.ok(ultima.s <= 0.125 * 0.41 && ultima.tramos[0].dura > 0.07);
});
