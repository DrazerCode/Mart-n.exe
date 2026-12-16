// ordenes.js: las formas de ordenar los discos del Cover Flow (menú «Ordenar»).
// Lógica pura (sin pantalla): se prueba con node --test (ordenes.test.js).
//
// Cada orden tiene:
//   nombre  → lo que dice el menú
//   comparar(a, b) → cómo ordenar dos discos
//   marca(disco)   → lo que muestran los extremos de la barra para recorrer (letra, año…)

const texto = new Intl.Collator("es", { sensitivity: "base", numeric: true }).compare;
const inicial = (s) => (s || "?").trim().charAt(0).toLocaleUpperCase("es");
const porArtista = (a, b) => texto(a.artistaOrden || a.artista, b.artistaOrden || b.artista) || a.anio - b.anio || texto(a.titulo, b.titulo);

export const ORDENES = {
  artista: { nombre: "Artista", comparar: porArtista, marca: (d) => inicial(d.artistaOrden || d.artista) },
  titulo: { nombre: "Título del disco", comparar: (a, b) => texto(a.titulo, b.titulo), marca: (d) => inicial(d.titulo) },
  anio: { nombre: "Año, del más antiguo", comparar: (a, b) => (a.anio || 9999) - (b.anio || 9999) || porArtista(a, b), marca: (d) => d.anio || "—" },
  anioDesc: { nombre: "Año, del más nuevo", comparar: (a, b) => (b.anio || 0) - (a.anio || 0) || porArtista(a, b), marca: (d) => d.anio || "—" },
  agregado: { nombre: "Agregados recientemente", comparar: (a, b) => b.agregado - a.agregado || porArtista(a, b), marca: (d) => fechaCorta(d.agregado) },
  escuchados: { nombre: "Más escuchados", comparar: (a, b) => b.escuchas - a.escuchas || porArtista(a, b), marca: (d) => d.escuchas },
  calificacion: { nombre: "Calificación", comparar: (a, b) => b.calificacion - a.calificacion || b.escuchas - a.escuchas || porArtista(a, b), marca: (d) => (d.calificacion ? "★".repeat(d.calificacion) : "—") },
  genero: { nombre: "Género", comparar: (a, b) => texto(a.genero || "~", b.genero || "~") || porArtista(a, b), marca: (d) => d.genero || "—" },
  azar: { nombre: "Al azar", comparar: (a, b) => a.azar - b.azar, marca: () => "" },
};

function fechaCorta(unix) {
  if (!unix) return "—";
  return new Date(unix * 1000).toLocaleDateString("es-CL", { day: "numeric", month: "short" });
}

// Devuelve una copia ordenada. Para "al azar", cada disco recibe un número
// al azar (se guarda en el disco para que el orden no cambie a cada dibujo).
export function ordenar(discos, clave, azar = Math.random) {
  const orden = ORDENES[clave] || ORDENES.artista;
  if (clave === "azar") discos.forEach((d) => { if (d.azar === undefined) d.azar = azar(); });
  return discos.slice().sort(orden.comparar);
}

// Para volver a mezclar cuando se elige "Al azar" otra vez.
export function olvidarAzar(discos) { discos.forEach((d) => delete d.azar); }
