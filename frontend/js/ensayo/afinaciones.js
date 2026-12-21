// afinaciones.js: notas, frecuencias y el catálogo de afinaciones del Afinador (v0.9).
// Sin pantalla ni audio: se prueba con node --test (afinaciones.test.js).
//
// Cada cuerda se guarda como número MIDI (La 440 = 69, Mi grave de guitarra = 40).
// Las afinaciones van de la cuerda más grave a la más aguda (6ª → 1ª en guitarra).

export const INSTRUMENTOS = [
  { id: "guitarra", nombre: "Guitarra" },
  { id: "ukelele", nombre: "Ukelele" },
  { id: "bajo", nombre: "Bajo" },
];

const SOSTENIDOS = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
const BEMOLES = ["C", "D♭", "D", "E♭", "E", "F", "G♭", "G", "A♭", "A", "B♭", "B"];
const LETRAS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

// "E2", "F#3", "Eb2", "B♭1" → número MIDI. Devuelve null si no se entiende.
export function midiDe(texto) {
  const m = /^([A-Ga-g])([#♯b♭]?)(-?\d)$/.exec(String(texto).trim());
  if (!m) return null;
  const alter = m[2] === "#" || m[2] === "♯" ? 1 : m[2] === "b" || m[2] === "♭" ? -1 : 0;
  return LETRAS[m[1].toUpperCase()] + alter + (Number(m[3]) + 1) * 12;
}

// Nombre sin octava («F♯») y con octava («F♯3»). bemoles = escribir D♭ en vez de C♯.
export const nombreNota = (midi, bemoles = false) => (bemoles ? BEMOLES : SOSTENIDOS)[((midi % 12) + 12) % 12];
export const octava = (midi) => Math.floor(midi / 12) - 1;
export const nombreCompleto = (midi, bemoles = false) => nombreNota(midi, bemoles) + octava(midi);

// Frecuencia de una nota según el La de referencia (440 Hz de fábrica).
export const frecuencia = (midi, la = 440) => la * 2 ** ((midi - 69) / 12);
// Nota (con decimales) que corresponde a una frecuencia: 69,03 = La un poquito alto.
export const midiDeFrecuencia = (hz, la = 440) => 69 + 12 * Math.log2(hz / la);
// Distancia en cents (centésimas de semitono) de una frecuencia a una nota.
export const centsHasta = (hz, midi, la = 440) => Math.round((midiDeFrecuencia(hz, la) - midi) * 1000) / 10;

const af = (id, nombre, notas, bemoles = false) => ({ id, nombre, cuerdas: notas.split(" ").map(midiDe), bemoles });

// Catálogo de fábrica, en el orden en que se muestran.
export const CATALOGO = {
  guitarra: [
    af("estandar", "Estándar", "E2 A2 D3 G3 B3 E4"),
    af("drop-d", "Drop D", "D2 A2 D3 G3 B3 E4"),
    af("medio-abajo", "½ tono abajo", "Eb2 Ab2 Db3 Gb3 Bb3 Eb4", true),
    af("d-estandar", "Un tono abajo", "D2 G2 C3 F3 A3 D4"),
    af("drop-csharp", "Drop C♯", "Db2 Ab2 Db3 Gb3 Bb3 Eb4", true),
    af("drop-c", "Drop C", "C2 G2 C3 F3 A3 D4"),
    af("c-estandar", "Do estándar", "C2 F2 Bb2 Eb3 G3 C4", true),
    af("drop-b", "Drop B", "B1 F#2 B2 E3 G#3 C#4"),
    af("doble-drop-d", "Doble Drop D", "D2 A2 D3 G3 B3 D4"),
    af("dadgad", "DADGAD", "D2 A2 D3 G3 A3 D4"),
    af("open-g", "Open G", "D2 G2 D3 G3 B3 D4"),
    af("open-d", "Open D", "D2 A2 D3 F#3 A3 D4"),
    af("open-e", "Open E", "E2 B2 E3 G#3 B3 E4"),
    af("open-a", "Open A", "E2 A2 E3 A3 C#4 E4"),
    af("open-c", "Open C", "C2 G2 C3 G3 C4 E4"),
    af("siete", "7 cuerdas", "B1 E2 A2 D3 G3 B3 E4"),
  ],
  ukelele: [
    af("estandar", "Estándar", "G4 C4 E4 A4"),
    af("g-grave", "G grave", "G3 C4 E4 A4"),
    af("re", "En Re", "A4 D4 F#4 B4"),
    af("medio-abajo", "½ tono abajo", "Gb4 B3 Eb4 Ab4", true),
    af("baritono", "Barítono", "D3 G3 B3 E4"),
  ],
  bajo: [
    af("estandar", "Estándar", "E1 A1 D2 G2"),
    af("drop-d", "Drop D", "D1 A1 D2 G2"),
    af("medio-abajo", "½ tono abajo", "Eb1 Ab1 Db2 Gb2", true),
    af("d-estandar", "Un tono abajo", "D1 G1 C2 F2"),
    af("drop-c", "Drop C", "C1 G1 C2 F2"),
    af("cinco", "5 cuerdas", "B0 E1 A1 D2 G2"),
    af("cinco-aguda", "5 cuerdas (Do agudo)", "E1 A1 D2 G2 C3"),
    af("seis", "6 cuerdas", "B0 E1 A1 D2 G2 C3"),
  ],
};

// Texto corto de las notas: «E A D G B E».
export const resumen = (afinacion) => afinacion.cuerdas.map((m) => nombreNota(m, afinacion.bemoles)).join(" ");

// Rango de frecuencias que hay que escuchar para un juego de cuerdas (con margen
// para cuerdas muy destempladas): de ~5 semitonos bajo la más grave a ~7 sobre la más aguda.
export function rango(cuerdas, la = 440) {
  return { fmin: frecuencia(Math.min(...cuerdas) - 5, la), fmax: frecuencia(Math.max(...cuerdas) + 7, la) };
}

// Cuerda a la que apunta una frecuencia: la más cercana en cents.
// Devuelve { indice, cents } o null si no hay cuerdas.
export function cuerdaMasCercana(hz, cuerdas, la = 440) {
  let mejor = null;
  cuerdas.forEach((midi, indice) => {
    const cents = centsHasta(hz, midi, la);
    if (!mejor || Math.abs(cents) < Math.abs(mejor.cents)) mejor = { indice, cents };
  });
  return mejor;
}

// Qué decirle al usuario según los cents (negativo = está bajo).
export const TOLERANCIA = 4; // ± cents que cuentan como afinada
export function indicacion(cents) {
  const a = Math.abs(cents);
  if (a <= TOLERANCIA) return "afinada";
  const dir = cents < 0 ? "sube" : "baja";
  if (a <= 15) return `${dir} un poquito`;
  if (a <= 50) return dir;
  return `${dir} bastante`;
}

// ---------- Plantillas propias ----------
// Se guardan como [{ id, nombre, instrumento, cuerdas: [midi…] }].
export function leerPlantillas(json) {
  try {
    const lista = JSON.parse(json || "[]");
    return Array.isArray(lista)
      ? lista.filter((p) => p && typeof p.nombre === "string" && INSTRUMENTOS.some((i) => i.id === p.instrumento)
          && Array.isArray(p.cuerdas) && p.cuerdas.length >= 1 && p.cuerdas.length <= 12
          && p.cuerdas.every((m) => Number.isInteger(m) && m >= 12 && m <= 108))
      : [];
  } catch {
    return [];
  }
}

// Todas las afinaciones de un instrumento: las de fábrica y después las propias.
export function afinacionesDe(instrumento, plantillas = []) {
  const propias = plantillas
    .filter((p) => p.instrumento === instrumento)
    .map((p) => ({ id: p.id, nombre: p.nombre, cuerdas: p.cuerdas, bemoles: false, propia: true }));
  return [...(CATALOGO[instrumento] || []), ...propias];
}
