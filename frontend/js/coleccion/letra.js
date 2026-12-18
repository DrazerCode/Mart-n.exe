// Letras (v0.7): leer el formato LRC («[01:23.45] texto») sin tocar la pantalla.
// Se prueba con node --test (letra.test.js).

const MARCA = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;

// leerLetra devuelve { sincronizada, lineas: [{ t (segundos, o null), texto }] }.
// Una línea con varias marcas («[00:10][00:40] coro») se repite en cada tiempo.
// [offset:+300] (ms) adelanta o atrasa todo, como en los reproductores.
export function leerLetra(textoLetra) {
  const crudo = String(textoLetra || "").replace(/\r\n?/g, "\n").trim();
  if (!crudo) return { sincronizada: false, lineas: [] };
  let desfase = 0;
  const conTiempo = [];
  const sinTiempo = [];
  for (const fila of crudo.split("\n")) {
    const off = fila.match(/^\s*\[offset:\s*([+-]?\d+)\]\s*$/i);
    if (off) { desfase = Number(off[1]) / 1000; continue; }
    if (/^\s*\[(ar|ti|al|by|au|length|re|ve|la|#):/i.test(fila)) continue; // etiquetas del LRC
    const tiempos = [];
    MARCA.lastIndex = 0;
    let m;
    let fin = 0;
    while ((m = MARCA.exec(fila)) && m.index === fin) {
      const frac = m[3] ? Number(m[3]) / 10 ** m[3].length : 0;
      tiempos.push(Number(m[1]) * 60 + Number(m[2]) + frac);
      fin = MARCA.lastIndex;
      while (fila[fin] === " ") fin++;
      MARCA.lastIndex = fin;
    }
    const texto = fila.slice(fin).trim();
    if (tiempos.length) for (const t of tiempos) conTiempo.push({ t, texto });
    else sinTiempo.push({ t: null, texto: fila.trim() });
  }
  if (!conTiempo.length) return { sincronizada: false, lineas: sinTiempo };
  conTiempo.sort((a, b) => a.t - b.t);
  // offset positivo = la letra aparece antes.
  for (const l of conTiempo) l.t = Math.max(0, l.t - desfase);
  return { sincronizada: true, lineas: conTiempo };
}

// lineaActual: índice de la línea que corresponde al segundo t (-1 = antes de la primera).
export function lineaActual(lineas, t) {
  let bajo = 0, alto = lineas.length - 1, r = -1;
  while (bajo <= alto) {
    const medio = (bajo + alto) >> 1;
    if (lineas[medio].t <= t) { r = medio; bajo = medio + 1; } else alto = medio - 1;
  }
  return r;
}
