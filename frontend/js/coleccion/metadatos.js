// Lógica del editor de metadatos que no toca la pantalla (se prueba con node --test).

// Campos del disco: lo que se escribe aquí va a TODAS las canciones del disco.
export const CAMPOS_DISCO = [
  { clave: "disco", nombre: "Título del disco", ancho: true },
  { clave: "artistaDisco", nombre: "Artista del disco", ancho: true },
  { clave: "anio", nombre: "Año", numero: true },
  { clave: "genero", nombre: "Género" },
  { clave: "sello", nombre: "Sello", ancho: true },
];

// Campos de la canción: van a las canciones elegidas. Los «unaPorUna» (título y
// número de pista) solo se editan con una canción elegida: con varias se bloquean.
export const CAMPOS_CANCION = [
  { clave: "titulo", nombre: "Título", ancho: true, unaPorUna: true },
  { clave: "artista", nombre: "Artista", ancho: true },
  { clave: "pista", nombre: "Nº de pista", numero: true, corto: true, unaPorUna: true },
  { clave: "totalPistas", nombre: "de", numero: true, corto: true },
  { clave: "numDisco", nombre: "Disco", numero: true, corto: true },
  { clave: "totalDiscos", nombre: "de", numero: true, corto: true },
  { clave: "compositor", nombre: "Compositor", ancho: true },
  { clave: "bpm", nombre: "BPM", numero: true },
  { clave: "tono", nombre: "Tono" },
];

const CLAVES = [...CAMPOS_DISCO, ...CAMPOS_CANCION].map((c) => c.clave);

// Qué le falta a una canción (mismo criterio que biblioteca.faltantes en Go).
// portadaNueva: si se eligió una portada para el disco, ya no falta.
export function faltantes(e, portadaNueva = null) {
  const faltan = [];
  if (!e.titulo) faltan.push("título");
  if (!e.artista && !e.artistaDisco) faltan.push("artista");
  if (!e.disco) faltan.push("disco");
  if (!e.anio) faltan.push("año");
  if (!e.genero) faltan.push("género");
  if (!e.pista) faltan.push("nº de pista");
  if (!e.portada && !portadaNueva) {
    faltan.push("portada");
    return { estado: "sinPortada", faltan };
  }
  return { estado: faltan.length ? "incompleta" : "completa", faltan };
}

// El valor de un campo si todas las canciones (índices) lo comparten; undefined si difieren.
export function valorComun(lista, indices, clave) {
  if (!indices.length) return "";
  const v = lista[indices[0]][clave];
  return indices.every((i) => lista[i][clave] === v) ? v : undefined;
}

// Cuántos campos distintos cambiaron (un mismo campo en 10 canciones cuenta 1).
export function contarCambios(original, editado) {
  const cambiados = new Set();
  original.forEach((o, i) => {
    for (const k of CLAVES) if ((o[k] ?? "") !== (editado[i][k] ?? "")) cambiados.add(k);
  });
  return cambiados.size;
}
