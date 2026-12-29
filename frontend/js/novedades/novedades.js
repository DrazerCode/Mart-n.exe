// novedades.js: qué versiones mostrar (sin pantalla: se prueba con node --test).
import { VERSIONES, ETAPAS } from "./versiones.js";

// comparar("0.10.2", "0.9.1") > 0: número por número, no como texto.
export function comparar(a, b) {
  const [x, y] = [a, b].map((v) => v.split(".").map(Number));
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0);
  return 0;
}

// Lo que hay que contar al pasar de la versión «desde» a «actual», de la más nueva a la más
// antigua. Si Martin se saltó varias, vienen todas.
export const entre = (desde, actual, versiones = VERSIONES) =>
  versiones.filter((v) => comparar(v.version, desde) > 0 && comparar(v.version, actual) <= 0);

// Todas las versiones repartidas en etapas: [{ nombre, desde, hasta, versiones }].
export function porEtapas(versiones = VERSIONES, etapas = ETAPAS) {
  const partes = etapas.map((e) => ({ ...e, versiones: [] }));
  for (const v of versiones) partes.find((e) => comparar(v.version, e.desde) >= 0)?.versiones.push(v);
  return partes.filter((e) => e.versiones.length).map((e) => ({ ...e, hasta: e.versiones[0].version }));
}

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
export function fechaLarga(iso) {
  const [, m, d] = iso.split("-").map(Number);
  return `${d} de ${MESES[m - 1]}`;
}
