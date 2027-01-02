// periodos.js: mes, semestre y año de calendario para «Lo más escuchado». Sin pantalla: se prueba con node --test.
const MESES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
export const PERIODOS = { mes: "Mes", semestre: "Semestre", anio: "Año" };
const LARGO = { mes: 1, semestre: 6, anio: 12 }; // meses

// El período que acaba de terminar y da para una presentación: el año en enero y el semestre en julio. Si no, null.
export function recienTerminado(ahora = new Date()) {
  const tipo = { 0: "anio", 6: "semestre" }[ahora.getMonth()];
  return tipo ? { tipo, ...periodo(tipo, 1, ahora) } : null;
}

// atras: 0 es el actual, 1 el anterior… Devuelve { desde, hasta, nombre }, en segundos Unix; hasta no entra.
export function periodo(tipo, atras = 0, ahora = new Date()) {
  const n = LARGO[tipo], parte = Math.floor(ahora.getMonth() / n) * n - atras * n;
  const inicio = new Date(ahora.getFullYear(), parte, 1), fin = new Date(ahora.getFullYear(), parte + n, 1);
  const mes = inicio.getMonth(), anio = inicio.getFullYear();
  const nombre = tipo === "anio" ? `${anio}` : tipo === "mes" ? `${MESES[mes]} ${anio}` : `${MESES[mes]} a ${MESES[mes + 5].toLowerCase()} ${anio}`;
  return { desde: inicio / 1000, hasta: fin / 1000, nombre };
}
