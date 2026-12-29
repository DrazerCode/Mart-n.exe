// formato.js: números y fechas en español de Chile.
export const numero = (n) => (n ?? 0).toLocaleString("es-CL");

// Con su nombre en singular o plural: cuantos(1, "canción", "canciones") → «1 canción».
export const cuantos = (n, uno, varios) => `${numero(n)} ${n === 1 ? uno : varios}`;

// Para buscar sin importar mayúsculas ni tildes: «Último» → «ultimo».
export const plano = (s) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function segundos(s) {
  return s < 1 ? `${Math.round(s * 1000)} ms` : `${s.toLocaleString("es-CL", { maximumFractionDigits: 1 })} s`;
}

export function hace(fechaUnix) {
  if (!fechaUnix) return "nunca";
  const min = Math.round((Date.now() / 1000 - fechaUnix) / 60);
  if (min < 1) return "recién";
  if (min < 60) return `hace ${min} min`;
  if (min < 60 * 24) return `hace ${Math.round(min / 60)} h`;
  const dias = Math.floor(min / (60 * 24));
  if (dias < 2) return "ayer";
  if (dias < 7) return `hace ${dias} días`;
  return new Date(fechaUnix * 1000).toLocaleDateString("es-CL");
}

// peso(3456789) → «3,5 MB»
export const peso = (bytes) => bytes ? `${(bytes / 1e6).toLocaleString("es-CL", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} MB` : "";

// Escapa texto que viene de archivos (títulos, rutas) antes de meterlo en HTML.
export const texto = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// Duración larga en horas o minutos: «14,2 h», «35 min».
export function horas(segundos) {
  if (segundos < 3600) return `${Math.round(segundos / 60)} min`;
  return `${(segundos / 3600).toLocaleString("es-CL", { maximumFractionDigits: 1 })} h`;
}

// Duración de una lista: «44 min», «1 h», «1 h 12 min».
export function duracionLarga(ms) {
  const min = Math.round((ms || 0) / 60000);
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ""}`;
}
