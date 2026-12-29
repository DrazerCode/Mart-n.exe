// tablatura-estructura.js: lo que lleva un compás además de sus notas (0.10.18): dónde empieza una
// parte, qué se repite y desde dónde cambian el compás y el tempo. Sin pantalla: se prueba sola.
//
// Todo es opcional y se guarda en el mismo compás, junto a sus pulsos:
//   parte: "Coro"        el nombre de la parte que empieza ahí
//   compas: "3/4"        desde ahí en adelante
//   bpm: 120             desde ahí en adelante
//   abre: true           empieza una repetición (|:)
//   cierra: 2            termina (:|) y se toca 2 veces en total
//   casilla: [1]         solo se toca en esas pasadas (la 1ª, la 2ª…)
import { MAX_BPM, MIN_BPM } from "./metronomo.js";

export const MAX_VECES = 16;
export const MAX_CASILLA = 8;
const MAX_COMPASES = 3000; // al desplegar: que una repetición de repeticiones no se dispare

const entero = (x, min, max) => Number.isInteger(x) && x >= min && x <= max;

// Se escriben los del Metrónomo, pero un archivo de Guitar Pro puede traer otros: 1/4, 3/8, 13/16…
export const esCompas = (x) => /^([1-9]|[12]\d|3[0-2])\/(1|2|4|8|16|32)$/.test(x);

// Solo lo que se entiende de un compás guardado.
export function leerEstructura(c) {
  const r = {};
  const parte = typeof c?.parte === "string" ? c.parte.trim().slice(0, 40) : "";
  if (parte) r.parte = parte;
  if (esCompas(c?.compas)) r.compas = c.compas;
  if (entero(c?.bpm, MIN_BPM, MAX_BPM)) r.bpm = c.bpm;
  if (c?.abre === true) r.abre = true;
  if (entero(c?.cierra, 2, MAX_VECES)) r.cierra = c.cierra;
  const casilla = Array.isArray(c?.casilla) ? [...new Set(c.casilla.filter((x) => entero(x, 1, MAX_CASILLA)))].sort((a, b) => a - b) : [];
  if (casilla.length) r.casilla = casilla;
  return r;
}

// El compás y el tempo que rigen en cada uno: [{ compas, bpm }]. base = los de la tablatura.
export function medidasDe(compases, base) {
  let va = { compas: base.compas, bpm: base.bpm };
  return compases.map((c) => (va = c.compas || c.bpm ? { compas: c.compas || va.compas, bpm: c.bpm || va.bpm } : va));
}

// En qué orden se tocan, con las repeticiones desplegadas: [0, 1, 0, 1, 2…].
export function ordenDe(compases) {
  const orden = [];
  let inicio = 0; // dónde vuelve la repetición
  let vez = 1;
  for (let m = 0; m < compases.length && orden.length < MAX_COMPASES;) {
    const c = compases[m];
    // Después de la última casilla, lo que sigue ya no es parte de la repetición.
    const yaSalio = vez > 1 && !c.casilla && compases[m - 1]?.casilla;
    if (m !== inicio && (c.abre || yaSalio)) { inicio = m; vez = 1; }
    if (c.casilla && !c.casilla.includes(vez)) { m++; continue; }
    orden.push(m);
    if (c.cierra && vez < c.cierra) { vez++; m = inicio; continue; }
    if (c.cierra && !compases[m + 1]?.casilla) { inicio = m + 1; vez = 1; }
    m++;
  }
  return orden;
}

// Al borrar un compás, lo que valía desde él en adelante pasa al siguiente, y el fin de una
// repetición, al anterior.
export function heredar(compases, m) {
  const c = compases[m], sigue = compases[m + 1], antes = compases[m - 1];
  if (sigue) for (const que of ["compas", "bpm", "parte", "abre"]) if (c[que] && !sigue[que]) sigue[que] = c[que];
  if (antes && c.cierra && !antes.cierra) antes.cierra = c.cierra;
}
