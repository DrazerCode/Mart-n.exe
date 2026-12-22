// medidor.js: el dibujo de la aguja del Afinador. Lo usan la app de escritorio
// (paginas/ensayo.js) y el Remoto (remoto/afinador.js); sus colores están en css/medidor.css.
import { TOLERANCIA } from "./afinaciones.js";

// Medidor: arco de −50 a +50 cents. Ángulo máximo de la aguja = 70°.
const CX = 210, CY = 214, R = 178, ANGULO = 70;
const punto = (cents, r) => {
  const a = ((cents / 50) * ANGULO * Math.PI) / 180;
  return [CX + r * Math.sin(a), CY - r * Math.cos(a)].map((v) => v.toFixed(1));
};
const arco = (desde, hasta, r) => {
  const [x1, y1] = punto(desde, r);
  const [x2, y2] = punto(hasta, r);
  return `M${x1} ${y1} A${r} ${r} 0 0 1 ${x2} ${y2}`;
};

export function svgMedidor() {
  let marcas = "";
  for (let c = -50; c <= 50; c += 5) {
    const mayor = c % 25 === 0;
    const [x1, y1] = punto(c, R - 14);
    const [x2, y2] = punto(c, R - (mayor ? 40 : 26));
    marcas += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="${mayor ? "mayor" : ""}"/>`;
  }
  const [lx1, ly1] = punto(-50, R + 4);
  const [lx2, ly2] = punto(50, R + 4);
  return `
    <svg class="af-svg" viewBox="0 0 420 250" role="img" aria-label="Aguja del afinador">
      <path class="af-arco" d="${arco(-50, 50, R)}"/>
      <path class="af-arco-ok" d="${arco(-TOLERANCIA * 1.6, TOLERANCIA * 1.6, R)}"/>
      <g class="af-marcas">${marcas}</g>
      <text class="af-limite" x="${lx1}" y="${Number(ly1) + 34}" text-anchor="middle">−50</text>
      <text class="af-limite" x="${lx2}" y="${Number(ly2) + 34}" text-anchor="middle">+50</text>
      <text class="af-nota" id="af-nota" x="${CX}" y="${CY - 34}" text-anchor="middle"></text>
      <text class="af-octava" id="af-octava" x="${CX + 52}" y="${CY - 34}"></text>
      <g class="af-aguja" id="af-aguja"><line x1="${CX}" y1="${CY}" x2="${CX}" y2="${CY - R + 30}"/><circle cx="${CX}" cy="${CY}" r="13"/></g>
    </svg>`;
}

// Cuánto se inclina la aguja con ese desvío (para style.transform de #af-aguja).
export const giro = (cents) => `rotate(${((Math.max(-50, Math.min(50, cents)) / 50) * ANGULO).toFixed(2)}deg)`;
