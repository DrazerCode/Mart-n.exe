// generos.js: entender un género aunque venga mal escrito (Martin, 30-12-2026). Los usan los bailes
// de la mascota y el ecualizador. No cambia el género guardado: solo cómo se interpreta.
import { plano } from "./formato.js";

// Palabras que se buscan en los géneros. Una que no está aquí, pero se parece mucho a una de estas,
// se toma por ella: «regueton», «reguetón», «reggueton» y «regaetton» son reggaeton.
const PALABRAS = `reggaeton reggae rocksteady dancehall dembow urbano urban grunge metal metalcore hardcore industrial
  alternativo alternativa alternative progresivo progresiva progressive independiente psicodelico argentino argentina chileno chilena
  electronica electronico electronic techno trance house dance dubstep synthpop ambient experimental
  folclor folklore folclorica cueca trova cantautor country ranchera corrido tonada andina bluegrass flamenco
  cumbia salsa bachata merengue bolero balada ballad romantica romantico samba bossa tango latin latina latino
  clasica clasico classic classical orquesta orchestral opera barroca sinfonica soundtrack
  jazz blues swing gospel disco anime vocaloid acustico acustica acoustic instrumental chill punky indie pop`.split(/\s+/);

const sinDobles = (s) => s.replace(/(.)\1+/g, "$1");
const CONOCIDAS = new Map(PALABRAS.map((p) => [sinDobles(p), p]));

// Cuántas letras hay que cambiar, agregar, quitar o dar vuelta para ir de a a b.
export function distancia(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[a.length][b.length];
}

const vistas = new Map(); // palabra → cómo quedó
function arreglarPalabra(p) {
  if (vistas.has(p)) return vistas.get(p);
  const corta = sinDobles(p);
  let mejor = CONOCIDAS.get(corta), a = corta.length >= 8 ? 2 : 1;
  // En una palabra corta, una letra distinta suele ser otra palabra: ahí no se adivina.
  if (!mejor && p.length >= 5) for (const [c, buena] of CONOCIDAS) {
    if (c.length < 5 || Math.abs(c.length - corta.length) > a) continue;
    const d = distancia(corta, c);
    if (d <= a) { mejor = buena; a = d - 1; }
    if (a < 0) break;
  }
  vistas.set(p, mejor || p);
  return mejor || p;
}

// «Regguetón Chileno» → «reggaeton chileno»: en minúsculas, sin tildes y con cada palabra bien escrita.
export const arreglarGenero = (g) => plano(g).replace(/[a-z]{4,}/g, arreglarPalabra);
// Un género con varios, «Funk/Rock Chileno» → ["funk", "rock chileno"], en su orden.
export const generosDe = (g) => arreglarGenero(g).split(/[/;,|]+/).map((x) => x.trim()).filter(Boolean);
