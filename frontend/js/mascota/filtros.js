// filtros.js: los filtros de Accesorios y Logros en su rincón. Lo elegido se recuerda en este aparato
// (localStorage «mascota.filtros»). Sin pantalla: se prueba con node --test.
import { ACCESORIOS, LOGROS } from "./catalogo.js";

export const FILTROS = {
  accesorios: {
    estado: { todos: "Todos", ganados: "Ganados", faltan: "Por ganar" },
    tema: { todos: "Todos", bandas: "Bandas", generos: "Géneros", animes: "Animes", uso: "Tu uso" },
  },
  logros: { estado: { todos: "Todos", curso: "En curso", completos: "Completos" } },
};

// Lo guardado, sin lo que ya no exista: una opción que se quita no puede dejar la lista vacía.
export function leerFiltros(guardado) {
  let g;
  try { g = JSON.parse(guardado); } catch { /* dañado: de fábrica */ }
  return Object.fromEntries(Object.entries(FILTROS).map(([p, grupos]) => [p, Object.fromEntries(
    Object.entries(grupos).map(([k, opciones]) => [k, Object.hasOwn(opciones, g?.[p]?.[k]) ? g[p][k] : "todos"]))]));
}

// Los que faltan van del más cercano al más lejano; los demás, en el orden del catálogo.
export function accesoriosDe({ estado, tema }, ganados, metas) {
  const lista = Object.entries(ACCESORIOS).filter(([id, a]) =>
    (tema === "todos" || a.tema === tema) && (estado === "todos" || Boolean(ganados[id]) === (estado === "ganados")));
  const va = (a) => a.van(metas) / a.meta;
  return estado === "faltan" && metas ? lista.sort(([, a], [, b]) => va(b) - va(a)) : lista;
}

// Completo es con todos sus niveles; en curso, todo lo demás, aunque no haya partido.
export const logrosDe = ({ estado }, medallas) => Object.entries(LOGROS).filter(([id, l]) =>
  estado === "todos" || ((medallas[id] || []).length >= l.metas.length) === (estado === "completos"));
