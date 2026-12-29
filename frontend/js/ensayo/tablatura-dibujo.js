// tablatura-dibujo.js: dónde va cada cosa de una tablatura y su dibujo en SVG (v0.11).
// Recibe el Editor de tablatura.js. Los colores están en css/tablaturas.css.
//
// Cada fila de compases es un SVG aparte: al escribir se vuelve a dibujar solo la que cambió. El
// cursor y la línea que marca lo que suena van encima, y moverlos no dibuja nada.
import { capacidad, destinoDe, leerTecnica, partes, partesDe, tiemposDe } from "./tablatura.js";
import { texto as escapar } from "../formato.js";

export const ENTRE = 14;   // de una cuerda a la siguiente
const ARRIBA = 32;         // para el número del compás y los bends de la 1ª cuerda
const ABAJO = 46;          // para el ritmo
const MARCAS = 14;         // más, si hay palm mute o notas que se dejan sonar
const CABEZA = 18;         // más arriba, si hay partes, casillas o cambios de tempo
const ACORDES = 15;        // y si hay nombres de acordes
const RASGUEOS = 15;       // más abajo, si hay flechas de rasgueo
const IZQUIERDA = 30;      // para «TAB»
const MARGEN = 20;         // de la barra del compás al primer pulso
const LIBRE = 26;          // el lugar donde se escribe el próximo pulso
const ANCHOS = { 1: 66, 2: 52, 4: 40, 8: 31, 16: 25, 32: 22 };

const anchoPulso = (x) => Math.max(ANCHOS[x.d] * (x.p ? 1.15 : 1), x.a ? x.a.length * 8 + 8 : 0);
// Los renglones que solo ocupan lugar si la tablatura los usa: { marcas, cabeza, acordes, rasgueos }.
export const extrasDe = (ed) => ({
  marcas: ed.compases.some((c) => c.pulsos.some((p) => p.n.some((n) => /[md]/.test(n[2] || "")))),
  cabeza: ed.compases.some((c) => c.parte || c.bpm || c.casilla),
  acordes: ed.compases.some((c) => c.pulsos.some((p) => p.a)),
  rasgueos: ed.compases.some((c) => c.pulsos.some((p) => p.r)),
});
// Cuánto baja el dibujo por los renglones de arriba.
export const bajaDe = ({ cabeza, acordes } = {}) => (cabeza ? CABEZA : 0) + (acordes ? ACORDES : 0);
export const altoFila = (cuerdas, extras = {}) => bajaDe(extras) + ARRIBA + (cuerdas - 1) * ENTRE + ABAJO + (extras.rasgueos ? RASGUEOS : 0) + (extras.marcas ? MARCAS : 0);
export const yCuerda = (c, cuerdas) => ARRIBA + (cuerdas - 1 - c) * ENTRE;

// Reparte los compases en filas del ancho pedido: [[{ m, x, ancho, xs }]]. xs = el centro de cada
// pulso y, al final, el del lugar libre si lo hay. Las filas se estiran hasta el borde, menos la
// última: así lo que se está escribiendo no se corre a cada rato.
export function disponer(ed, ancho) {
  const util = Math.max(120, ancho - IZQUIERDA - 2);
  const filas = [[]];
  let usado = 0;
  const conCompas = ed.compases.some((c) => c.compas); // si cambia, se escribe donde empieza cada uno
  ed.compases.forEach((c, m) => {
    const libre = ed.haySitio(m) || !c.pulsos.length;
    const cifra = conCompas && (c.compas || !m);
    const antes = (cifra ? 18 : 0) + (c.abre ? 8 : 0);
    const natural = Math.max(84, antes + (c.cierra ? 8 : 0) + MARGEN + c.pulsos.reduce((s, x) => s + anchoPulso(x), 0) + (libre ? LIBRE : 0));
    if (usado && usado + natural > util) { filas.push([]); usado = 0; }
    filas.at(-1).push({ m, natural, libre, antes, cifra });
    usado += natural;
  });
  return filas.map((fila, f) => {
    const suma = fila.reduce((s, c) => s + c.natural, 0);
    const estira = f < filas.length - 1 || suma > util ? util / suma : 1;
    let x = IZQUIERDA;
    return fila.map(({ m, natural, libre, antes, cifra }) => {
      const puesto = { m, x, ancho: natural * estira, xs: [], cifra };
      let en = x + (antes + MARGEN) * estira;
      for (const p of ed.compases[m].pulsos) { puesto.xs.push(en); en += anchoPulso(p) * estira; }
      if (libre) puesto.xs.push(en);
      x += puesto.ancho;
      return puesto;
    });
  });
}

const red = (n) => Math.round(n * 10) / 10;
const linea = (x1, y1, x2, y2, clase) => `<line class="${clase}" x1="${red(x1)}" y1="${red(y1)}" x2="${red(x2)}" y2="${red(y2)}"/>`;
const colas = (d) => Math.max(0, Math.log2(d) - 2); // corchea 1, semicorchea 2, fusa 3

function silencio(d, x, y) {
  if (d <= 2) return `<rect class="tb-relleno" x="${red(x - 5)}" y="${d === 1 ? y - ENTRE / 2 : y - 5}" width="10" height="5"/>`;
  if (d === 4) return `<path class="tb-trazo" d="M${red(x - 2.5)} ${y - 9}l5 6-4 5 5 6q-6-3-5 3"/>`;
  const n = colas(d);
  const puntas = Array.from({ length: n }, (_, i) => `<circle class="tb-relleno" cx="${red(x - 3 - i)}" cy="${y - 5 + i * 5}" r="1.8"/><path class="tb-trazo" d="M${red(x - 3 - i)} ${y - 4 + i * 5}q4 2 ${7 - 0.4 * i} -1.5"/>`).join("");
  return `${puntas}<path class="tb-trazo" d="M${red(x + 4)} ${y - 6}l-4 ${11 + n * 3}"/>`;
}

// El ritmo bajo las cuerdas: palitos, uniones, puntillos y tresillos.
function ritmo(pulsos, xs, compas, y0) {
  const partidas = tiemposDe(compas);
  const largo = capacidad(compas);
  const y1 = y0 + 20;
  let en = 0;
  const grupo = pulsos.map((x) => { const g = partidas.findLastIndex((p) => p <= (en % largo) + 0.01) + Math.floor(en / largo + 1e-6) * partidas.length; en += partes(x); return g; });
  const s = [];
  const une = (i, k, nivel) => pulsos[k] && grupo[i] === grupo[k] && pulsos[k].n.length && colas(pulsos[k].d) >= nivel;
  pulsos.forEach((x, i) => {
    const px = xs[i];
    if (x.n.length && x.d > 1) s.push(linea(px, x.d === 2 ? y0 + 10 : y0, px, y1, "tb-palo"));
    if (x.p) s.push(`<circle class="tb-relleno" cx="${red(px + 5)}" cy="${y1 - 3}" r="1.7"/>`);
    if (!x.n.length) return;
    const solo = !une(i, i - 1, 1) && !une(i, i + 1, 1);
    for (let nivel = 1; nivel <= colas(x.d); nivel++) {
      const y = y1 - (nivel - 1) * 5;
      if (solo) s.push(`<path class="tb-trazo" d="M${red(px)} ${y}q6 -2 5 -8"/>`);
      else if (une(i, i + 1, nivel)) s.push(linea(px, y, xs[i + 1], y, "tb-union"));
      else if (!une(i, i - 1, nivel)) s.push(linea(px, y, px + (une(i, i + 1, 1) ? 7 : -7), y, "tb-union"));
    }
  });
  for (let i = 0; i < pulsos.length; i++) {
    if (!pulsos[i].t) continue;
    let k = i;
    while (k < i + 2 && pulsos[k + 1]?.t) k++;
    s.push(`<text class="tb-tres" x="${red((xs[i] + xs[k]) / 2)}" y="${y1 + 13}">3</text>`);
    i = k;
  }
  return s.join("");
}

const TONOS = { 1: "½", 2: "1", 3: "1½" };
// Ligados (un arco con H o P), bends (una flecha que sube, con los tonos), vibrato (una ola) y slides (una raya entre los números) de una nota. xDestino: dónde
// está la nota a la que llega, o null si no la hay o quedó en otra fila.
// sitio: hasta dónde puede llegar sin tapar el pulso que sigue. llega: ya viene unida desde otra, así que no entra deslizando (tampoco suena así).
function tecnica([, traste, texto], x, y, { destino, xDestino, borde, sitio, llega }) {
  const s = [];
  const { entra, bend, vuelta, vibra, une } = leerTecnica(texto);
  const medio = traste > 9 ? 9 : 6;
  let libre = x + medio + 2; // donde parte la ola
  if (bend) {
    const x1 = x + medio, x2 = Math.min(x1 + 10, sitio - 6), arriba = y - 14;
    s.push(`<path class="tb-arco" d="M${red(x1)} ${y - 3}Q${red(x2)} ${y - 3} ${red(x2)} ${arriba}"/><path class="tb-punta" d="M${red(x2)} ${arriba - 4}l-3 5h6z"/>`);
    s.push(`<text class="tb-letra" x="${red(x2)}" y="${arriba - 6}">${TONOS[bend]}</text>`);
    libre = x2 + 5;
    if (vuelta) {
      const x3 = Math.min(x2 + 9, sitio);
      s.push(`<path class="tb-arco" d="M${red(x2)} ${arriba}Q${red(x3)} ${arriba} ${red(x3)} ${y - 7}"/><path class="tb-punta" d="M${red(x3)} ${y - 3}l-3 -5h6z"/>`);
      libre = x3 + 5;
    }
  }
  if (vibra) {
    const olas = Math.max(2, Math.min(6, Math.floor((sitio - libre) / 6)));
    s.push(`<path class="tb-arco" d="M${red(libre)} ${y - 7}${"q1.5 -4 3 0t3 0".repeat(olas)}"/>`);
  }
  if (entra && !llega) s.push(linea(x - medio - 9, y + 5, x - medio - 1, y - 4, "tb-slide"));
  if (une === "h") {
    const x1 = x + 2, x2 = xDestino === null ? (destino ? borde : x + 20) : xDestino - 2;
    const cx = (x1 + x2) / 2;
    const lado = bend ? 1 : -1; // con un bend, arriba ya está la flecha: el arco va por abajo
    s.push(`<path class="tb-arco" d="M${red(x1)} ${y + 7 * lado}Q${red(cx)} ${y + 15 * lado} ${red(x2)} ${y + 7 * lado}"/>`);
    s.push(`<text class="tb-letra" x="${red(cx)}" y="${bend ? y + 19 : y - 12}">${destino && destino.traste < traste ? "P" : "H"}</text>`);
  }
  if (une === "l" && destino) {
    const x2 = xDestino === null ? borde : xDestino - 4;
    s.push(`<path class="tb-arco tb-ligadura" d="M${red(x + 4)} ${y + 7}Q${red((x + x2) / 2)} ${y + 14} ${red(x2)} ${y + 7}"/>`);
  }
  if (une === "s") {
    const x1 = x + medio + 1;
    if (!destino) s.push(linea(x1, y - 3, x1 + 9, y + 6, "tb-slide"));
    else {
      const x2 = xDestino === null ? borde : xDestino - (destino.traste > 9 ? 10 : 7);
      const sube = destino.traste > traste ? 4 : -4;
      s.push(linea(x1, y + sube, x2, y - sube, "tb-slide"));
    }
  }
  return s.join("");
}

// Bajo el ritmo, desde dónde hasta dónde va el palm mute o se deja sonar: «P.M. - - ⌋».
function marcas(ed, fila, y) {
  const s = [];
  const de = (p) => { const t = p.n.map((n) => leerTecnica(n[2])); return t.some((x) => x.muda) ? "P.M." : t.some((x) => x.suena) ? "sonar" : ""; };
  let va = null; // { que, x1, x2 }
  const cerrar = () => {
    if (!va) return;
    const largo = va.que === "P.M." ? 24 : 30;
    s.push(`<text class="tb-marca" x="${red(va.x1 - 5)}" y="${y + 3.5}">${va.que}</text>`);
    if (va.x2 > va.x1 + largo) s.push(`<path class="tb-raya" d="M${red(va.x1 + largo - 4)} ${y}H${red(va.x2 + 5)}"/><path class="tb-raya-fin" d="M${red(va.x2 + 5)} ${y - 4}v8"/>`);
    va = null;
  };
  for (const { m, xs } of fila) {
    ed.compases[m].pulsos.forEach((p, i) => {
      const que = de(p);
      if (!p.n.length && va) return; // un silencio entre medio no la corta
      if (va?.que !== que) { cerrar(); if (que) va = { que, x1: xs[i], x2: xs[i] }; }
      if (va) va.x2 = xs[i];
    });
  }
  cerrar();
  return s.join("");
}

// Las barras de repetición, el compás donde cambia y lo que va arriba: parte, casilla y tempo.
function estructura(ed, { m, x, ancho, cifra }, y0, y1, medio, conAcordes) {
  const c = ed.compases[m];
  const s = [];
  const fin = x + ancho;
  const puntos = (px) => `<circle class="tb-punto" cx="${red(px)}" cy="${red(medio - 7)}" r="2"/><circle class="tb-punto" cx="${red(px)}" cy="${red(medio + 7)}" r="2"/>`;
  if (c.abre) s.push(linea(x + 1.5, y0, x + 1.5, y1, "tb-barra gruesa"), linea(x + 5, y0, x + 5, y1, "tb-barra"), puntos(x + 9));
  if (c.cierra) {
    s.push(linea(fin - 1.5, y0, fin - 1.5, y1, "tb-barra gruesa"), linea(fin - 5, y0, fin - 5, y1, "tb-barra"), puntos(fin - 9));
    if (c.cierra > 2) s.push(`<text class="tb-veces" x="${red(fin - 9)}" y="${y0 - 9}">×${c.cierra}</text>`);
  }
  if (cifra) {
    const [n, de] = ed.compasEn(m).split("/");
    const px = x + (c.abre ? 22 : 13);
    s.push(`<text class="tb-cifra" x="${red(px)}" y="${red(medio - 2)}">${n}</text><text class="tb-cifra" x="${red(px)}" y="${red(medio + 13)}">${de}</text>`);
  }
  let px = x + 3;
  const arriba = y0 - 26 - (conAcordes ? ACORDES : 0);
  if (c.casilla) {
    // El corchete va cerrado donde termina la repetición.
    s.push(`<path class="tb-casilla" d="M${red(px)} ${arriba + 7}v-16H${red(fin - 3)}${c.cierra ? "v16" : ""}"/><text class="tb-letrero" x="${red(px + 4)}" y="${arriba + 3}">${c.casilla.join(", ")}.</text>`);
    px += 10 + c.casilla.length * 11;
  }
  if (c.parte) {
    s.push(`<text class="tb-parte" x="${red(px)}" y="${arriba + 3}">${escapar(c.parte)}</text>`);
    px += 10 + c.parte.length * 7.4;
  }
  if (c.bpm) s.push(`<text class="tb-letrero" x="${red(px)}" y="${arriba + 3}">♩ = ${c.bpm}</text>`);
  return s.join("");
}

// extras: los de extrasDe(), para no calcularlos en cada fila.
export function svgFila(ed, fila, ancho, extras = extrasDe(ed)) {
  const n = ed.cuerdas.length;
  const alto = altoFila(n, extras);
  const y0 = ARRIBA, y1 = yCuerda(0, n), medio = (y0 + y1) / 2;
  const fin = fila.at(-1).x + fila.at(-1).ancho;
  const s = [];
  for (let c = 0; c < n; c++) s.push(linea(1, yCuerda(c, n), fin, yCuerda(c, n), "tb-cuerda"));
  s.push(linea(1, y0, 1, y1, "tb-barra"));
  ["T", "A", "B"].forEach((l, i) => s.push(`<text class="tb-tab" x="14" y="${red(medio + (i - 1) * 13 + 4.5)}">${l}</text>`));
  for (const puesto of fila) {
    const { m, x, ancho: w, xs } = puesto;
    const { pulsos } = ed.compases[m];
    const compas = ed.compasEn(m);
    const resto = capacidad(compas) - partesDe(ed.compases[m]);
    // Le falta o le sobra: su número se marca. Uno vacío todavía no está mal.
    const mal = pulsos.length && Math.abs(resto) > 1;
    s.push(`<text class="tb-numero${mal ? (resto < 0 ? " sobra" : " falta") : ""}" x="${red(x + 4)}" y="${y0 - 9}">${m + 1}</text>`);
    s.push(linea(x + w, y0, x + w, y1, "tb-barra"));
    s.push(estructura(ed, puesto, y0, y1, medio, extras.acordes));
    pulsos.forEach((p, i) => {
      if (!p.n.length) s.push(silencio(p.d, xs[i], medio));
      if (p.a) s.push(`<text class="tb-acorde" x="${red(xs[i])}" y="${y0 - 28}">${escapar(p.a)}</text>`);
      // La flecha dice para dónde va la mano, como en los cancioneros.
      if (p.r) s.push(`<path class="tb-rasgueo" d="M${red(xs[i])} ${y1 + 45}v11${p.r === "b" ? "m-3.5 -4l3.5 4 3.5 -4" : "m-3.5 -7l3.5 -4 3.5 4"}"/>`);
      for (const nota of p.n) {
        const [c, traste] = nota;
        const y = yCuerda(c, n);
        const apagada = leerTecnica(nota[2]).apagada;
        const unida = !apagada && ed.vieneUnida(m, i, c); // no se pulsa: va entre paréntesis
        const a = (traste > 9 && !apagada ? 18 : 11) + (unida ? 9 : 0);
        if (nota[2]) {
          const destino = destinoDe(ed.compases, m, i, c);
          const xDestino = destino ? fila.find((q) => q.m === destino.m)?.xs[destino.b] ?? null : null;
          const [am, ab] = i ? [m, i - 1] : [m - 1, (ed.compases[m - 1]?.pulsos.length || 0) - 1];
          const llega = ab >= 0 && destinoDe(ed.compases, am, ab, c) !== null;
          s.push(tecnica(nota, xs[i], y, { destino, xDestino, borde: x + w, sitio: (xs[i + 1] ?? x + w) - 9, llega }));
        }
        s.push(`<rect class="tb-fondo" x="${red(xs[i] - a / 2)}" y="${y - 7}" width="${a}" height="14"/><text class="tb-traste${unida ? " unida" : ""}" x="${red(xs[i])}" y="${y + 4.7}">${apagada ? "×" : unida ? `(${traste})` : traste}</text>`);
      }
    });
    s.push(ritmo(pulsos, xs, compas, y1 + 9));
  }
  const baja = bajaDe(extras);
  if (extras.marcas) s.push(marcas(ed, fila, alto - baja - 9));
  return `<svg width="${ancho}" height="${alto}" viewBox="0 0 ${ancho} ${alto}" aria-hidden="true">${baja ? `<g transform="translate(0 ${baja})">${s.join("")}</g>` : s.join("")}</svg>`;
}

// Dónde está un pulso: { fila, x }, en píxeles dentro de su fila.
export function lugarDe(filas, m, b) {
  const fila = filas.findIndex((f) => f.some((c) => c.m === m));
  const puesto = filas[fila]?.find((c) => c.m === m);
  if (!puesto) return null;
  return { fila, x: puesto.xs[Math.min(b, puesto.xs.length - 1)] ?? puesto.x + MARGEN };
}

// Al revés: qué pulso y qué cuerda hay en un punto de una fila.
export function pulsoEn(fila, x, y, cuerdas) {
  const puesto = fila.find((c) => x < c.x + c.ancho) || fila.at(-1);
  let b = 0;
  puesto.xs.forEach((v, i) => { if (Math.abs(v - x) < Math.abs(puesto.xs[b] - x)) b = i; });
  const c = cuerdas - 1 - Math.round((y - ARRIBA) / ENTRE);
  return { m: puesto.m, b, c: Math.max(0, Math.min(cuerdas - 1, c)) };
}

// Los botones de duración.
export function notaSvg(d) {
  const cabeza = d < 4 ? `class="hueca"` : `class="llena"`;
  const palo = d > 1 ? `<path d="M12 18V4"/>` : "";
  const flecos = Array.from({ length: colas(d) }, (_, i) => `<path d="M12 ${4 + i * 4}q5 2 3.5 6.5"/>`).join("");
  return `<svg class="tb-nota" viewBox="0 0 20 22" aria-hidden="true"><ellipse ${cabeza} cx="8" cy="18" rx="4" ry="3"/>${palo}${flecos}</svg>`;
}
export const ligadoSvg = `<svg class="tb-nota" viewBox="0 0 20 22" aria-hidden="true"><path d="M3 15Q10 5 17 15"/></svg>`;
export const slideSvg = `<svg class="tb-nota" viewBox="0 0 20 22" aria-hidden="true"><path d="M4 17L16 6"/></svg>`;
export const entradaSvg = `<svg class="tb-nota" viewBox="0 0 20 22" aria-hidden="true"><path d="M3 18L11 10"/><circle class="llena" cx="15" cy="7" r="2.5"/></svg>`;
export const bendSvg = `<svg class="tb-nota" viewBox="0 0 20 22" aria-hidden="true"><path d="M3 18Q13 18 13 6M9.5 9.5L13 5l3.5 4.5"/></svg>`;
export const vibratoSvg = `<svg class="tb-nota" viewBox="0 0 20 22" aria-hidden="true"><path d="M2 12q2-6 4 0t4 0 4 0 4 0"/></svg>`;
export const unirSvg = `<svg class="tb-nota" viewBox="0 0 20 22" aria-hidden="true"><circle class="llena" cx="4" cy="8" r="2.4"/><circle cx="16" cy="8" r="2.4"/><path d="M4 13Q10 19 16 13"/></svg>`;
export const rasgueoSvg = (hacia) => `<svg class="tb-nota" viewBox="0 0 20 22" aria-hidden="true"><path d="${hacia === "b" ? "M10 4v14M5.5 13.5L10 18l4.5 -4.5" : "M10 18V4M5.5 8.5L10 4l4.5 4.5"}"/></svg>`;
export const silencioSvg = `<svg class="tb-nota" viewBox="0 0 20 22" aria-hidden="true"><path d="M8 3l5 6-4 5 5 6q-6-3-5 2"/></svg>`;
