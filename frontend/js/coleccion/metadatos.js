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

const NOMBRE_SUGERENCIA = {
  disco: "Título del disco", artistaDisco: "Artista del disco", anio: "Año", genero: "Género", sello: "Sello",
  titulo: "Títulos", artista: "Artistas", pista: "Nº de pista", totalPistas: "Total de pistas",
  numDisco: "Nº de disco", totalDiscos: "Total de discos",
};
const DE_DISCO = new Set(["disco", "artistaDisco", "anio", "genero", "sello"]);

// cambiosSugeridos compara una propuesta del autocompletar con lo que hay en pantalla.
// Devuelve un cambio por campo: { clave, nombre, deDisco, antes, despues, cuantas, aplicar: [{ i, valor }] }.
// Los campos del disco valen para todas las canciones; los de canción, solo para las que calzaron.
export function cambiosSugeridos(canciones, editado, propuesta) {
  const indice = new Map(canciones.map((c, i) => [c.id, i]));
  const cambios = [];
  for (const clave of Object.keys(NOMBRE_SUGERENCIA)) {
    const aplicar = [];
    for (const s of propuesta.canciones) {
      const i = indice.get(s.id);
      if (i === undefined || !canciones[i].editable) continue;
      if (!DE_DISCO.has(clave) && !s.encontrada) continue;
      const nuevo = s.etiquetas[clave];
      if (nuevo === undefined || nuevo === "" || nuevo === 0) continue; // nunca se borra un dato
      if ((editado[i][clave] ?? "") !== nuevo) aplicar.push({ i, valor: nuevo });
    }
    if (!aplicar.length) continue;
    const antes = new Set(aplicar.map(({ i }) => editado[i][clave] || ""));
    const despues = new Set(aplicar.map(({ valor }) => valor));
    cambios.push({
      clave, nombre: NOMBRE_SUGERENCIA[clave], deDisco: DE_DISCO.has(clave),
      antes: antes.size === 1 ? [...antes][0] : undefined,   // undefined = varios
      despues: despues.size === 1 ? [...despues][0] : undefined,
      cuantas: aplicar.length, aplicar,
    });
  }
  return cambios;
}

// Si el nombre del archivo dice otro artista (delNombre, biblioteca/nombres.go), se propone igual
// que lo de MusicBrainz. El artista del disco se cambia solo donde repetía el de la canción.
export function propuestaDelNombre(canciones) {
  const con = canciones.filter((c) => c.editable && c.delNombre);
  if (!con.length) return null;
  return {
    delNombre: true,
    canciones: con.map((c) => ({ id: c.id, encontrada: true, etiquetas: {
      ...c.delNombre, ...(c.etiquetas.artistaDisco && c.etiquetas.artistaDisco === c.etiquetas.artista ? { artistaDisco: c.delNombre.artista } : {}),
    } })),
  };
}

// ---------- Revisar y aceptar (0.5.4) ----------
// Lo que se ve en pantalla se arma en capas: lo que hay en los archivos, encima lo
// que propone MusicBrainz y encima lo que Martin escribió o devolvió a mano
// (manual: Map "i:clave" → valor). Así, cambiar de edición o volver a buscar nunca
// pisa lo que él tocó.
export function armarEditado(canciones, original, propuesta, manual) {
  const editado = original.map((e) => ({ ...e }));
  if (propuesta) {
    for (const c of cambiosSugeridos(canciones, original, propuesta)) {
      for (const { i, valor } of c.aplicar) editado[i][c.clave] = valor;
    }
  }
  completarDisco(canciones, editado);
  for (const [llave, valor] of manual) {
    const [i, clave] = llave.split(":");
    if (editado[i]) editado[i][clave] = valor;
  }
  return editado;
}

// En qué se diferencia lo que hay en pantalla de lo encontrado, para contarlo en la nota sin
// aplicarlo: los datos del disco uno por uno, y cuántas canciones cambiarían.
export function diferencias(ahora, encontrado, idx) {
  const igual = (a, b) => (a ?? "") === (b ?? "");
  const disco = CAMPOS_DISCO.filter(({ clave }) => idx.some((i) => !igual(ahora[i][clave], encontrado[i][clave])))
    .map(({ clave, nombre }) => ({ clave, nombre, antes: valorComun(ahora, idx, clave), despues: valorComun(encontrado, idx, clave) }));
  const delDisco = new Set(CAMPOS_DISCO.map((c) => c.clave));
  const canciones = idx.filter((i) => Object.keys(encontrado[i]).some((k) => !delDisco.has(k) && !igual(ahora[i][k], encontrado[i][k]))).length;
  return { disco, canciones };
}

// Los datos propios del disco son de todas sus canciones: si unas los tienen y otras
// no, las vacías toman el valor de las otras (solo cuando hay uno solo). Igual que
// biblioteca/completar.go, que lo hace solo con las canciones que llegan después.
export function completarDisco(canciones, editado) {
  for (const { clave } of CAMPOS_DISCO) {
    if (clave === "disco") continue;
    const idx = editado.map((_, i) => i).filter((i) => canciones[i]?.editable !== false);
    const llenos = new Set(idx.map((i) => editado[i][clave]).filter((v) => v !== "" && v !== 0 && v != null));
    if (llenos.size !== 1) continue;
    const [valor] = llenos;
    for (const i of idx) if (!editado[i][clave]) editado[i][clave] = valor;
  }
  return editado;
}

// Disco con canciones de varios artistas (recopilatorio): solo entonces se muestra
// la columna «Artista» por canción.
export function esRecopilatorio(editado, indices) {
  const artistas = new Set(indices.map((i) => editado[i].artista).filter(Boolean));
  return artistas.size > 1;
}
