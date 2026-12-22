// metronomo-ajustes.js: lo que comparten las dos pantallas del Metrónomo, la de la app
// (paginas/metronomo.js) y la del Remoto (remoto/metronomo.js): qué se recuerda y el dibujo
// de las subdivisiones. Cada aparato recuerda lo suyo (localStorage «metronomo»).
import { COMPASES, SONIDOS, limitar } from "./metronomo.js";

export const NIVELES = ["en silencio", "normal", "con acento"];

// Subdivisión: 1 a 4 notas unidas por su barra.
export const SUBDIVISIONES = ["Sin subdivisión", "En dos", "En tres", "En cuatro"];
export function notas(n) {
  const x = (i) => 9 + i * 11;
  const fin = x(n - 1);
  return `<svg aria-hidden="true" viewBox="0 0 ${fin + 7} 26" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
    ${Array.from({ length: n }, (_, i) => `<ellipse cx="${x(i) - 3.5}" cy="21" rx="3.6" ry="2.8" fill="currentColor" stroke="none"/><path d="M${x(i)} 21V8"/>`).join("")}
    ${n > 1 ? `<path d="M${x(0)} 8H${fin}" stroke-width="3"/>` : ""}${n === 4 ? `<path d="M${x(0)} 12.5H${fin}" stroke-width="2.4"/>` : ""}
    ${n === 3 ? `<text x="${x(1)}" y="5.5" text-anchor="middle" font-size="7.5" font-weight="700" fill="currentColor" stroke="none">3</text>` : ""}</svg>`;
}

export function leerAjustes() {
  let g = {};
  try { g = JSON.parse(localStorage.getItem("metronomo")) || {}; } catch { /* dañado: de fábrica */ }
  return {
    bpm: limitar(g.bpm ?? 96),
    compas: COMPASES.some((c) => c.id === g.compas) ? g.compas : "4/4",
    acentos: g.acentos || {},
    sub: [1, 2, 3, 4].includes(g.sub) ? g.sub : 1,
    sonido: SONIDOS.some((s) => s.id === g.sonido) ? g.sonido : "madera",
    volumen: g.volumen >= 0 && g.volumen <= 1 ? g.volumen : 0.8,
  };
}

// Los acentos del compás elegido: los que se cambiaron a mano o los de fábrica.
export function nivelesDe(ajustes) {
  const deFabrica = COMPASES.find((c) => c.id === ajustes.compas).niveles;
  const propios = ajustes.acentos[ajustes.compas];
  return propios?.length === deFabrica.length ? propios : deFabrica;
}
