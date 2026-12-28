import { test } from "node:test";
import assert from "node:assert/strict";
import { Editor, capacidad, entradaDe, eventoEn, guionDe, leerContenido, mismoLugar, partes, partesDe, tiemposDe } from "./tablatura.js";
import { altoFila, disponer, lugarDe, pulsoEn, svgFila, yCuerda } from "./tablatura-dibujo.js";
import { lugarDelAudio, mezclar, mezclarEntrada } from "./tablatura-sonido.js";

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
