// diagrama.js: el dibujo de un acorde (cuerdas, trastes, dedos y cejilla) como texto SVG.
// Los colores están en css/app.css (.diagrama). Lo usará también el Cancionero.

const ANCHO_CUERDA = 14;
const ALTO_TRASTE = 21;
const X = 14;  // margen a los lados
const Y = 22;  // donde empieza la primera fila de trastes

// Primer traste que se dibuja y cuántos: desde la cejuela si cabe, o desde donde se pisa.
export function ventana(trastes) {
  const pisados = trastes.filter((f) => f > 0);
  const max = Math.max(0, ...pisados);
  const desde = max <= 4 ? 1 : Math.min(...pisados);
  return { desde, filas: Math.max(4, max - desde + 1) };
}

// dedos: número dentro de cada punto (en la cejilla, uno solo). Sin dedos salen solo los puntos.
export function svgDiagrama(trastes, { dedos = null, cejilla = null, nombre = "" } = {}) {
  const n = trastes.length;
  const { desde, filas } = ventana(trastes);
  const x = (i) => X + i * ANCHO_CUERDA;
  const y = (f) => Y + (f - desde + 0.5) * ALTO_TRASTE;
  const ancho = X * 2 + (n - 1) * ANCHO_CUERDA;
  const derecha = x(n - 1);
  const abajo = Y + filas * ALTO_TRASTE;
  const partes = [];
  for (let i = 0; i < n; i++) partes.push(`<line x1="${x(i)}" y1="${Y}" x2="${x(i)}" y2="${abajo}"/>`);
  for (let f = 0; f <= filas; f++) partes.push(`<line x1="${X}" y1="${Y + f * ALTO_TRASTE}" x2="${derecha}" y2="${Y + f * ALTO_TRASTE}"${!f && desde === 1 ? ` class="cejuela"` : ""}/>`);
  if (cejilla) partes.push(`<line class="barra" x1="${x(cejilla.desde)}" y1="${y(cejilla.traste)}" x2="${x(cejilla.hasta)}" y2="${y(cejilla.traste)}"/>`);
  trastes.forEach((f, i) => {
    if (f < 0) partes.push(`<text class="muda" x="${x(i)}" y="16">×</text>`);
    else if (f === 0) partes.push(`<circle class="aire" cx="${x(i)}" cy="12" r="4"/>`);
    else {
      partes.push(`<circle class="punto" cx="${x(i)}" cy="${y(f)}" r="5.8"/>`);
      if (dedos?.[i] && !(cejilla && f === cejilla.traste && i !== cejilla.desde)) partes.push(`<text class="dedo" x="${x(i)}" y="${y(f) + 3}">${dedos[i]}</text>`);
    }
  });
  if (desde > 1) partes.push(`<text class="traste" x="${derecha + 9}" y="${y(desde) + 3.5}">${desde}</text>`);
  // Espacio a la derecha para el número del traste, siempre, así todos quedan alineados.
  return `<svg class="diagrama" role="img" aria-label="Diagrama de ${nombre || "acorde"}" viewBox="0 0 ${ancho + 11} ${abajo + 6}">${partes.join("")}</svg>`;
}
