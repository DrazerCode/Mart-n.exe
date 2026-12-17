// ecualizador.js: presets y reglas del ecualizador (sin audio: se prueba sola con node --test).
//
// 10 bandas, en dB (de -12 a +12). El motor (motor.js) las aplica con filtros de
// Web Audio; aquí solo se decide QUÉ curva usar:
//
//   - Un preset fijo (Plano, Acústico, Rock…) o uno propio de Martin.
//   - «Automática por género»: según el género del disco que suena elige un preset.
//     Si Martin ajusta la curva mientras suena ese género, se recuerda para ese género.

export const FRECUENCIAS = [32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
export const ETIQUETAS = ["32", "64", "125", "250", "500", "1k", "2k", "4k", "8k", "16k"];
export const MAX_DB = 12;

export const PRESETS = {
  plano:    { nombre: "Plano",    bandas: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  acustico: { nombre: "Acústico", bandas: [2, 2, 1, 0, 1, 1, 2, 2, 2, 1] },
  rock:     { nombre: "Rock",     bandas: [3, 2, 1, -1, -2, 0, 1, 3, 2, 1] },
  voz:      { nombre: "Voz",      bandas: [-2, -1, 0, 1, 2, 3, 3, 2, 1, 0] },
  graves:   { nombre: "Graves",   bandas: [5, 4, 3, 1, 0, 0, 0, 0, 0, 0] },
  noche:    { nombre: "Noche",    bandas: [-3, -2, -1, 0, 1, 1, 1, 0, -2, -3] },
};

// Palabras del género → preset. Se revisan en orden: la primera que calza gana.
const POR_GENERO = [
  [["metal", "punk", "rock", "grunge", "hardcore", "emo", "ska"], "rock"],
  [["hip hop", "hiphop", "rap", "trap", "reggaeton", "reggaetón", "electr", "techno", "house", "dance", "edm", "dubstep", "drum", "cumbia", "dembow"], "graves"],
  [["folk", "acust", "acúst", "cantautor", "trova", "bossa", "country", "bluegrass", "jazz", "blues", "clásic", "clasic", "classical", "andina", "folclor", "folklor"], "acustico"],
  [["podcast", "spoken", "habla", "audiolibro", "audiobook"], "voz"],
  [["ambient", "chill", "lo-fi", "lofi", "new age"], "noche"],
];

// Género tal como se compara: minúsculas, sin espacios de más.
export const normalizarGenero = (g) => String(g || "").toLocaleLowerCase("es").replace(/\s+/g, " ").trim();

export function presetParaGenero(genero) {
  const g = normalizarGenero(genero);
  if (!g) return "plano";
  for (const [palabras, preset] of POR_GENERO) if (palabras.some((p) => g.includes(p))) return preset;
  return "plano";
}

export const limitar = (db) => Math.max(-MAX_DB, Math.min(MAX_DB, Math.round(Number(db) * 2) / 2 || 0));

// Estado guardado (localStorage «sonido.eq»). modo: "auto" | clave de PRESETS | "mio:<nombre>".
export const ESTADO_INICIAL = Object.freeze({
  activo: true,
  modo: "auto",
  bandas: PRESETS.plano.bandas,
  preamp: 0,
  porGenero: {},   // género normalizado → bandas ajustadas por Martin
  mios: {},        // nombre → bandas
});

export function leerEstado(texto) {
  let e = {};
  try { e = JSON.parse(texto) || {}; } catch {}
  const bandas = (b) => (Array.isArray(b) && b.length === 10 ? b.map(limitar) : null);
  const mapa = (m) => Object.fromEntries(Object.entries(m && typeof m === "object" ? m : {}).map(([k, v]) => [k, bandas(v)]).filter(([, v]) => v));
  return {
    activo: e.activo !== false,
    modo: typeof e.modo === "string" ? e.modo : "auto",
    bandas: bandas(e.bandas) || [...PRESETS.plano.bandas],
    preamp: limitar(e.preamp ?? 0),
    porGenero: mapa(e.porGenero),
    mios: mapa(e.mios),
  };
}

// curvaPara: las bandas que deben sonar con este estado y este género.
// Devuelve también de dónde salieron (para mostrarlo: «Rock (por el género)»).
export function curvaPara(estado, genero) {
  if (estado.modo === "auto") {
    const g = normalizarGenero(genero);
    if (g && estado.porGenero[g]) return { bandas: estado.porGenero[g], origen: "tuya", preset: null, genero: g };
    const p = presetParaGenero(genero);
    return { bandas: PRESETS[p].bandas, origen: "genero", preset: p, genero: g };
  }
  if (estado.modo.startsWith("mio:")) {
    const b = estado.mios[estado.modo.slice(4)];
    if (b) return { bandas: b, origen: "mio", preset: null, genero: null };
  }
  if (PRESETS[estado.modo]) return { bandas: PRESETS[estado.modo].bandas, origen: "preset", preset: estado.modo, genero: null };
  return { bandas: estado.bandas, origen: "manual", preset: null, genero: null };
}

// moverBanda: Martin movió una banda. En «auto», queda recordado para el género que suena;
// en otro modo pasa a «manual» (curva propia sin nombre), partiendo de la curva actual.
export function moverBanda(estado, genero, i, db) {
  const actual = [...curvaPara(estado, genero).bandas];
  actual[i] = limitar(db);
  const g = normalizarGenero(genero);
  if (estado.modo === "auto" && g) return { ...estado, porGenero: { ...estado.porGenero, [g]: actual } };
  return { ...estado, modo: "manual", bandas: actual };
}

// Preamplificador sugerido: baja tanto como sube la banda más alta, para que no sature.
export const preampSugerido = (bandas) => -Math.max(0, ...bandas);
