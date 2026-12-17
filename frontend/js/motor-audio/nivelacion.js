// nivelacion.js: cuánto subir o bajar cada canción para que todas suenen parejo
// (ReplayGain; los dB los calcula Go, ver internal/biblioteca/nivelacion.go). Lógica pura, con pruebas.
//
// Modos:
//   "apagada" → nada.
//   "cancion" → cada canción a −18 LUFS (todas parejas, aunque un disco tenga temas suaves a propósito).
//   "disco"   → todo el disco con la misma ganancia (respeta los temas suaves y fuertes del disco).
//   "auto"    → «disco» si la anterior o la siguiente son del mismo disco (estás escuchando un
//               disco); si no (aleatorio, listas), «cancion».

export const MODOS = { auto: "Automática", cancion: "Por canción", disco: "Por disco", apagada: "Apagada" };
export const MODO_INICIAL = "auto";
// Canciones que aún no se miden: casi toda la música actual está ~7 dB sobre la referencia,
// así no saltan de volumen mientras esperan su turno.
export const SIN_DATOS = -7;

export const leerModo = (v) => (v in MODOS ? v : MODO_INICIAL);

const mismoDisco = (a, b) => !!(a && b && a.discoId && a.discoId === b.discoId);

// dB para «cancion», sabiendo cuál suena antes y cuál después.
export function gananciaPara(cancion, modo, { anterior = null, siguiente = null } = {}) {
  if (!cancion || modo === "apagada") return 0;
  const usarDisco = modo === "disco" || (modo === "auto" && (mismoDisco(anterior, cancion) || mismoDisco(cancion, siguiente)));
  let g = usarDisco ? (cancion.gananciaDisco ?? cancion.ganancia) : cancion.ganancia;
  if (g == null) return SIN_DATOS;
  // Subir una canción suave no puede hacer que su pico pase del máximo (saturaría).
  if (g > 0 && cancion.pico > 0) g = Math.min(g, -20 * Math.log10(cancion.pico));
  return Math.round(g * 100) / 100;
}
