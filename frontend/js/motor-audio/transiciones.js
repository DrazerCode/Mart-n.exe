// transiciones.js: cómo se pasa de una canción a la siguiente (lógica pura, con pruebas).
//
// Tres formas:
//   "normal"  → la siguiente empieza cuando la actual termina (ya está precargada: casi sin espera).
//   "cruzado" → crossfade: la actual se apaga mientras la siguiente se enciende, durante N segundos.
//   "seguido" → sin pausas: dos pistas seguidas del mismo disco (discos en vivo, conceptuales)
//               se empalman con un solape mínimo, sin fundido audible. Tapa el silencio que
//               los MP3 traen al final.
//
// Ajustes (localStorage «sonido.transicion»): { cruce: segundos (0 = apagado), sinPausas: true|false }.

export const MAX_CRUCE = 12;
export const SOLAPE_SEGUIDO = 0.06; // segundos
export const AJUSTES_INICIALES = { cruce: 0, sinPausas: true };

export function leerAjustes(json) {
  try {
    const a = JSON.parse(json || "{}");
    const cruce = Number(a.cruce);
    return {
      cruce: Number.isFinite(cruce) ? Math.min(Math.max(0, Math.round(cruce)), MAX_CRUCE) : 0,
      sinPausas: a.sinPausas !== false,
    };
  } catch {
    return { ...AJUSTES_INICIALES };
  }
}

// ¿«b» va justo después de «a» en el mismo disco? (también del último del CD 1 al primero del CD 2)
export function sonSeguidas(a, b) {
  if (!a || !b || !a.discoId || a.discoId !== b.discoId) return false;
  const da = a.numDisco || 1, db = b.numDisco || 1;
  if (da === db) return b.pista === a.pista + 1;
  return db === da + 1 && b.pista === 1;
}

// Qué transición usar entre la canción actual y la siguiente.
// «total» = duración de la actual en segundos (el cruce nunca pasa de un tercio de ella).
export function transicionEntre(actual, siguiente, ajustes, total = 0) {
  if (!actual || !siguiente) return { tipo: "normal", segundos: 0 };
  if (ajustes.sinPausas && sonSeguidas(actual, siguiente)) return { tipo: "seguido", segundos: SOLAPE_SEGUIDO };
  if (ajustes.cruce > 0) {
    const tope = total > 0 ? total / 3 : ajustes.cruce;
    return { tipo: "cruzado", segundos: Math.min(ajustes.cruce, tope) };
  }
  return { tipo: "normal", segundos: 0 };
}

// Curvas de «igual potencia»: al sumar las dos el volumen se siente parejo (sin bache al medio).
export function curvasCruce(pasos = 64) {
  const sube = new Float32Array(pasos);
  const baja = new Float32Array(pasos);
  for (let i = 0; i < pasos; i++) {
    const t = i / (pasos - 1);
    sube[i] = Math.sin((t * Math.PI) / 2);
    baja[i] = Math.cos((t * Math.PI) / 2);
  }
  return { sube, baja };
}
