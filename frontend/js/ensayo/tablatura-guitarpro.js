// tablatura-guitarpro.js: abrir archivos de Guitar Pro (.gp3, .gp4, .gp5, .gpx y .gp) (0.10.20).
//
//   leerGuitarPro(bytes)          → la partitura, como la entiende alphaTab
//   pistasDe(partitura)           → [{ indice, nombre, instrumento, afinacion, cuerdas, compases, notas, sirve }]
//   convertirPista(partitura, i)  → { tablatura, fuera }: una pista como tablatura de la app
//
// Leer el archivo es cosa de alphaTab (vendor/alphatab, MPL-2.0), que se carga recién al usarla:
// pesa 1,2 MB. De ella se usa solo eso; el dibujo y el sonido son los de la app.
//
// Lo que el editor no tiene (batería, segunda voz, armónicos, notas de adorno…) queda fuera, y se
// cuenta en «fuera» para poder decirlo. El archivo original no se toca.
import { INSTRUMENTOS, afinacionesDe, resumen } from "./afinaciones.js";
import { MAX_BPM, MIN_BPM } from "./metronomo.js";
import { DURACIONES, TRASTE_MAXIMO, destinoDe, escribirContenido, escribirTecnica, partes } from "./tablatura.js";

export async function leerGuitarPro(bytes) {
  const { Settings, importer } = await import("../vendor/alphatab/alphatab.js");
  return importer.ScoreLoader.loadScoreFromBytes(bytes, new Settings());
}

// Las cuerdas de la más grave a la más aguda, con la cejilla ya sumada. null = no es de cuerdas.
function cuerdasDe(pauta) {
  const afinacion = [...(pauta.stringTuning?.tunings || [])].reverse();
  if (pauta.isPercussion || afinacion.length < 3 || afinacion.length > 12 || afinacion.some((n) => n < 12)) return null;
  return afinacion.map((n) => n + (pauta.capo || 0));
}
const instrumentoDe = (cuerdas) => {
  if (Math.min(...cuerdas) <= 33 && cuerdas.length <= 6) return "bajo";
  return cuerdas.length === 4 && Math.min(...cuerdas) >= 48 ? "ukelele" : "guitarra";
};
// La del catálogo que tiene esas cuerdas o, si no hay, sus notas.
function afinacionDe(cuerdas, capo) {
  const sin = cuerdas.map((n) => n - capo);
  const igual = INSTRUMENTOS.flatMap((i) => afinacionesDe(i.id)).find((a) => a.cuerdas.length === sin.length && a.cuerdas.every((n, i) => n === sin[i]));
  return (igual?.nombre || resumen({ cuerdas: sin })) + (capo ? `, cejilla ${capo}` : "");
}

// La voz que se convierte: la primera que tenga algo.
const vozDe = (compas) => compas.voices.find((v) => !v.isEmpty) || compas.voices[0];

export function pistasDe(partitura) {
  return partitura.tracks.map((pista, indice) => {
    const pauta = pista.staves[0];
    const cuerdas = cuerdasDe(pauta);
    const notas = pauta.bars.reduce((s, c) => s + (vozDe(c)?.beats || []).reduce((x, b) => x + b.notes.length, 0), 0);
    return {
      indice, nombre: pista.name.trim() || `Pista ${indice + 1}`, notas, compases: pauta.bars.length, cuerdas,
      instrumento: cuerdas && instrumentoDe(cuerdas), afinacion: cuerdas && afinacionDe(cuerdas, pauta.capo || 0),
      sirve: Boolean(cuerdas) && notas > 0,
      motivo: pauta.isPercussion ? "Batería" : !cuerdas ? "Sin cuerdas" : !notas ? "Vacía" : "",
    };
  });
}

// La figura de un pulso. Lo que el editor no tiene (cinquillos, fusas dobles…) pasa a la más parecida
// que no se pase; exacta dice si calzó.
const FIGURAS = DURACIONES.flatMap((d) => [{ d }, { d, p: true }, { d, t: true }]).sort((a, b) => partes(b) - partes(a));
export function figuraDe({ duration, dots = 0, tupletNumerator = 0, tupletDenominator = 0 }) {
  const base = duration < 0 ? 3840 * -duration : 3840 / duration;
  const tuplet = tupletNumerator > 0 && tupletDenominator > 0 ? tupletDenominator / tupletNumerator : 1;
  const largo = base * (2 - 0.5 ** dots) * tuplet;
  const f = FIGURAS.find((x) => partes(x) <= largo + 0.5) || { d: 32 };
  return { ...f, exacta: Math.abs(partes(f) - largo) < 1 };
}

// Una nota a un traste que exista: la misma altura en una cuerda más aguda y libre, o null.
function acomodar(c, traste, cuerdas, ocupadas) {
  if (traste >= 0 && traste <= TRASTE_MAXIMO) return [c, traste];
  for (let otra = c + 1; otra < cuerdas.length; otra++) {
    const f = cuerdas[c] + traste - cuerdas[otra];
    if (f >= 0 && f <= TRASTE_MAXIMO && !ocupadas.has(otra)) return [otra, f];
  }
  return null;
}

// Los valores de alphaTab que se usan (model.SlideInType, SlideOutType, BrushType).
const DESDE_ABAJO = 1;
const DESLIZA = [1, 2]; // a la nota que sigue, pulsándola de nuevo o no
const CAE = 4;
const RASGUEO = { 1: "s", 2: "b", 3: "s", 4: "b" };

function tecnicaDe(nota, pulso) {
  // En los bends, 1 es un cuarto de tono. Si la nota viene ligada, el bend ya se hizo antes.
  const puntos = nota.isTieDestination ? [] : (nota.bendPoints || []).map((p) => p.value);
  const alto = Math.max(0, ...puntos);
  return {
    apagada: nota.isDead, muda: nota.isPalmMute, suena: nota.isLetRing && !nota.isPalmMute,
    entra: nota.slideInType === DESDE_ABAJO,
    bend: Math.min(3, Math.round(alto / 2)), vuelta: alto >= 1 && puntos.at(-1) <= alto / 2,
    vibra: Boolean(nota.vibrato || pulso.vibrato),
    une: nota.isHammerPullOrigin ? "h" : DESLIZA.includes(nota.slideOutType) || nota.slideOutType === CAE ? "s" : "",
  };
}

const tempoLimpio = (v) => Math.min(MAX_BPM, Math.max(MIN_BPM, Math.round(v)));

// Compás, tempo, partes y repeticiones de toda la partitura: un objeto por compás, como los de
// tablatura-estructura.js, y el compás y el tempo del comienzo.
function estructuraDe(partitura) {
  const barras = partitura.masterBars;
  const cambios = new Map(); // compás → tempo. Uno escrito al final de un compás es para el que sigue.
  for (const b of barras) for (const a of b.tempoAutomations || []) cambios.set(Math.min(barras.length - 1, b.index + (a.ratioPosition > 0.5 ? 1 : 0)), tempoLimpio(a.value));
  const compas = (b) => `${b.timeSignatureNumerator}/${b.timeSignatureDenominator}`;
  const inicio = { compas: compas(barras[0]), bpm: cambios.get(0) || tempoLimpio(partitura.tempo) };
  let va = { ...inicio };
  let casilla = null; // una casilla sigue hasta el compás que cierra la repetición
  const lista = barras.map((b, m) => {
    const r = {};
    if (b.section?.text?.trim() || b.section?.marker?.trim()) r.parte = (b.section.text || b.section.marker).trim();
    if (compas(b) !== va.compas) r.compas = va.compas = compas(b);
    if (cambios.has(m) && cambios.get(m) !== va.bpm) r.bpm = va.bpm = cambios.get(m);
    if (b.isRepeatStart) { r.abre = true; casilla = null; }
    if (b.repeatCount > 1) r.cierra = b.repeatCount;
    if (b.alternateEndings) casilla = Array.from({ length: 8 }, (_, i) => i + 1).filter((n) => b.alternateEndings & (1 << (n - 1)));
    if (casilla) r.casilla = casilla;
    if (r.cierra || (casilla && !barras.slice(m + 1).some((x) => x.repeatCount > 1))) casilla = null;
    return r;
  });
  return { inicio, lista };
}

// Las notas vienen con su técnica como objeto: aquí se escriben, dejando solo las uniones que en el
// editor llegan a alguna parte.
function unir(compases, unidas, caen) {
  const pulsos = compases.flatMap((c, m) => c.pulsos.map((p, b) => ({ p, m, b })));
  // Una nota que sigue sonando se marca en la anterior, que es de donde sale.
  pulsos.forEach(({ p }, i) => p.n.forEach((nota) => {
    const antes = unidas.has(nota) && pulsos[i - 1]?.p.n.find((x) => x[0] === nota[0] && x[1] === nota[1]);
    if (antes && !antes[2].apagada) antes[2].une = "l";
  }));
  const notas = pulsos.flatMap(({ p, m, b }) => p.n.map((nota) => ({ nota, m, b, tecnica: nota[2] })));
  const escribir = ({ nota, tecnica }) => { nota[2] = escribirTecnica(tecnica); };
  notas.forEach(escribir);
  for (const x of notas) {
    const llega = destinoDe(compases, x.m, x.b, x.nota[0]) !== null;
    if (x.tecnica.une && x.tecnica.une !== "l" && llega === caen.has(x.nota)) x.tecnica.une = ""; // no llega, o debía caer
    if (x.tecnica.une === "s") x.tecnica.bend = 0;
    escribir(x);
  }
  for (const { nota } of notas) if (!nota[2]) nota.length = 2;
}

export function convertirPista(partitura, indice, { titulo = "" } = {}) {
  const pauta = partitura.tracks[indice].staves[0];
  const cuerdas = cuerdasDe(pauta);
  const { inicio, lista } = estructuraDe(partitura);
  const fuera = { voces: 0, adornos: 0, armonicos: 0, trastes: 0, ritmos: 0 };
  const unidas = new Set(), caen = new Set(); // notas que siguen de la anterior, y las que terminan cayendo
  const compases = pauta.bars.map((barra, m) => {
    const voz = vozDe(barra);
    if (barra.voices.some((v) => v !== voz && !v.isEmpty)) fuera.voces++;
    const pulsos = [];
    for (const beat of voz?.beats || []) {
      if (beat.isEmpty) continue;
      if (beat.graceType) { fuera.adornos++; continue; }
      const { exacta, ...figura } = figuraDe(beat);
      if (!exacta) fuera.ritmos++;
      const ocupadas = new Set(beat.notes.map((n) => n.string - 1));
      const n = [];
      for (const nota of [...beat.notes].sort((x, y) => x.string - y.string)) {
        const lugar = acomodar(nota.string - 1, nota.fret, cuerdas, ocupadas);
        if (!lugar) { fuera.trastes++; continue; }
        ocupadas.add(lugar[0]);
        if (nota.harmonicType) fuera.armonicos++;
        const escrita = [...lugar, tecnicaDe(nota, beat)];
        if (nota.isTieDestination) unidas.add(escrita);
        if (nota.slideOutType === CAE) caen.add(escrita);
        n.push(escrita);
      }
      const nombre = beat.hasChord ? beat.chord?.name?.trim() : "";
      pulsos.push({ ...figura, ...(nombre ? { a: nombre } : {}), ...(RASGUEO[beat.brushType] && n.length > 1 ? { r: RASGUEO[beat.brushType] } : {}), n: n.sort((x, y) => x[0] - y[0]) });
    }
    return { ...lista[m], pulsos };
  });
  unir(compases, unidas, caen);
  while (compases.length > 1 && !compases.at(-1).pulsos.some((p) => p.n.length) && !compases.at(-1).cierra) compases.pop();
  return {
    fuera,
    tablatura: {
      id: 0, titulo, instrumento: instrumentoDe(cuerdas), afinacion: afinacionDe(cuerdas, pauta.capo || 0), cuerdas,
      ...inicio, contenido: escribirContenido(compases), hoja: 0,
    },
  };
}
