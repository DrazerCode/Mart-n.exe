// filtros.js: los filtros de la Colección (botón «Filtros» y accesos rápidos).
// Lógica pura (sin pantalla): se prueba con node --test (filtros.test.js).
//
// Hay dos tipos:
//   - con valor (Artista, Año, Década, Género, Marca, Calificación): al elegirlos se
//     muestra la lista de valores posibles, sacada de la misma colección.
//   - listas rápidas (Agregados recientes, Más escuchados, Metadatos incompletos):
//     se aplican directo.
// Hay un solo filtro activo a la vez (más el buscador).

const texto = new Intl.Collator("es", { sensitivity: "base", numeric: true }).compare;
const DIA = 24 * 60 * 60;

export const incompleto = (d) => !d.anio || !d.genero || !d.portada || d.artista === "Artista desconocido";

export const FILTROS = {
  artista: {
    nombre: "Artista", grupo: "dato",
    valores: (discos) => contar(discos, (d) => d.artista, (a, b) => texto(a, b)),
    prueba: (v) => (d) => d.artista === v,
    etiqueta: (v) => `Artista: ${v}`,
  },
  anio: {
    nombre: "Año", grupo: "dato",
    valores: (discos) => contar(discos.filter((d) => d.anio), (d) => d.anio, (a, b) => b - a),
    prueba: (v) => (d) => d.anio === v,
    etiqueta: (v) => `Año: ${v}`,
  },
  decada: {
    nombre: "Década", grupo: "dato",
    valores: (discos) => contar(discos.filter((d) => d.anio), (d) => Math.floor(d.anio / 10) * 10, (a, b) => b - a),
    prueba: (v) => (d) => d.anio >= v && d.anio < v + 10,
    etiqueta: (v) => `Década: ${v}`,
    mostrar: (v) => `${v}s`,
  },
  genero: {
    nombre: "Género", grupo: "dato",
    valores: (discos) => contar(discos.filter((d) => d.genero), (d) => d.genero, (a, b) => texto(a, b)),
    prueba: (v) => (d) => d.genero === v,
    etiqueta: (v) => `Género: ${v}`,
  },
  marca: {
    nombre: "Marca", grupo: "dato", // discos con alguna canción que la tenga
    valores: (discos) => contar(discos.flatMap((d) => d.marcas || []), (m) => m, (a, b) => texto(a, b)),
    prueba: (v) => (d) => Boolean(d.marcas?.includes(v)),
    etiqueta: (v) => `Marca: ${v}`,
  },
  calificacion: {
    nombre: "Calificación", grupo: "dato",
    valores: (discos) => [5, 4, 3, 2, 1].map((n) => ({ valor: n, cuantos: discos.filter((d) => d.calificacion >= n).length })),
    prueba: (v) => (d) => d.calificacion >= v,
    etiqueta: (v) => `Calificación: ${"★".repeat(v)}${v < 5 ? " o más" : ""}`,
    mostrar: (v) => "★".repeat(v) + "☆".repeat(5 - v),
  },
  recientes: {
    nombre: "Agregados recientes", grupo: "rapida", detalle: "últimos 30 días",
    prueba: (_, ahora = Date.now() / 1000) => (d) => d.agregado >= ahora - 30 * DIA,
    etiqueta: () => "Agregados recientes",
  },
  escuchados: {
    nombre: "Más escuchados", grupo: "rapida", detalle: "top 50",
    // Los 50 discos con más escuchas (y al menos una).
    preparar: (discos) => new Set(discos.filter((d) => d.escuchas > 0).sort((a, b) => b.escuchas - a.escuchas).slice(0, 50).map((d) => d.id)),
    prueba: (_, __, top) => (d) => top.has(d.id),
    etiqueta: () => "Más escuchados",
  },
  incompletos: {
    nombre: "Metadatos incompletos", grupo: "rapida",
    prueba: () => incompleto,
    etiqueta: () => "Metadatos incompletos",
  },
};

// El artista tal como está escrito en los discos (sin importar mayúsculas ni tildes), o null
// si no tiene discos propios.
export const artistaDeDiscos = (discos, nombre) => discos.find((d) => texto(d.artista, nombre) === 0)?.artista ?? null;

export const FIJADOS_POR_DEFECTO = ["artista", "anio", "genero"];
export const MAX_FIJADOS = 3;

// Valores posibles con cuántos discos tiene cada uno.
function contar(discos, clave, comparar) {
  const mapa = new Map();
  for (const d of discos) mapa.set(clave(d), (mapa.get(clave(d)) || 0) + 1);
  return [...mapa].sort((a, b) => comparar(a[0], b[0])).map(([valor, cuantos]) => ({ valor, cuantos }));
}

// Aplica el filtro activo ({ tipo, valor }) y el resultado del buscador (Set de ids o null).
export function filtrar(discos, activo, encontrados = null, ahora = Date.now() / 1000) {
  let lista = discos;
  if (activo) {
    const f = FILTROS[activo.tipo];
    const extra = f.preparar ? f.preparar(discos) : null;
    lista = lista.filter(f.prueba(activo.valor, ahora, extra));
  }
  if (encontrados) lista = lista.filter((d) => encontrados.has(d.id));
  return lista;
}

// Fijar / soltar un acceso rápido (máximo 3). Devuelve la nueva lista.
export function alternarFijado(fijados, tipo) {
  if (fijados.includes(tipo)) return fijados.filter((t) => t !== tipo);
  if (fijados.length >= MAX_FIJADOS) return fijados;
  return [...fijados, tipo];
}
