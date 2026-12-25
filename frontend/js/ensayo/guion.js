// guion.js: en qué segundo de la canción va cada línea y cada acorde de una hoja (0.10.4).
// Sin pantalla ni Go: se prueba sola.
//
//   1. desplegar(lineas)          la hoja como se toca: «[Coro]» sin nada debajo repite el coro
//   2. tiemposDeLineas(pasos, letra)   cada línea con su segundo, según la letra sincronizada
//   3. buscadosDe(pasos, tiempos)      los acordes, con el rato en que puede empezar cada uno;
//                                      Go los ubica con el modelo (musica.Servicio.UbicarAcordes)
//   4. guionDe(…)                 todo junto, ordenado por tiempo
//   5. lugarEn(guion, t)          qué línea y qué acorde van en el segundo t
import { leerAcorde, tipoDe } from "./acordes.js";

const plano = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9ñ ]+/g, " ").trim();

// ---------- La hoja como se toca ----------
const VECES = /\(?\s*(?:x\s?(\d)|(\d)\s?x)\s*\)?\s*$/i;
const nombreDeParte = (s) => plano(s.replace(VECES, ""));

// Devuelve [{ i: lugar en la hoja, l: línea }]. Una parte sin contenido repite la última que se
// llame igual («Coro», o «Coro 2» si solo hay un «Coro»); «x2» la toca dos veces.
export function desplegar(lineas) {
  const partes = [{ titulo: null, pasos: [] }];
  lineas.forEach((l, i) => {
    if (l.tipo === "titulo") partes.push({ titulo: l.texto, pasos: [] });
    else if (l.tipo === "letra") partes.at(-1).pasos.push({ i, l });
  });
  const vistas = new Map();
  const salida = [];
  for (const p of partes) {
    const nombre = p.titulo === null ? "" : nombreDeParte(p.titulo);
    const raiz = nombre.replace(/\s*\d+$/, "");
    const pasos = p.pasos.length ? p.pasos : vistas.get(nombre) || vistas.get(raiz) || [];
    if (p.pasos.length && nombre) { vistas.set(nombre, pasos); vistas.set(raiz, pasos); }
    const m = p.titulo && VECES.exec(p.titulo);
    const veces = Math.min(4, Math.max(1, Number(m?.[1] || m?.[2]) || 1));
    for (let k = 0; k < veces; k++) salida.push(...pasos);
  }
  return salida;
}

// ---------- Líneas ----------
// Segundo en que se canta cada paso (o null). Se comparan las dos letras palabra por palabra,
// en orden, buscando la mayor coincidencia: así da igual si una página corta las líneas en otra
// parte, le falta una estrofa o tiene palabras distintas.
export function tiemposDeLineas(pasos, sincronizadas) {
  const cantadas = [];
  const conTiempo = (sincronizadas || []).filter((l) => l.t !== null);
  conTiempo.forEach((l, k) => {
    const ps = plano(l.texto).split(/\s+/).filter(Boolean);
    const dura = Math.min((conTiempo[k + 1]?.t ?? Infinity) - l.t, Math.max(2, ps.length * 0.5));
    ps.forEach((p, j) => cantadas.push({ p, t: l.t + (dura * j) / ps.length }));
  });
  const escritas = [];
  pasos.forEach(({ l }, k) => plano(l.letra).split(/\s+/).filter(Boolean).forEach((p) => escritas.push({ p, k })));
  const n = escritas.length, m = cantadas.length;
  const tiempos = pasos.map(() => null);
  if (!n || !m) return tiempos;
  // Subsecuencia común más larga.
  const largo = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let a = n - 1; a >= 0; a--) {
    for (let b = m - 1; b >= 0; b--) largo[a][b] = escritas[a].p === cantadas[b].p ? largo[a + 1][b + 1] + 1 : Math.max(largo[a + 1][b], largo[a][b + 1]);
  }
  const calzan = pasos.map(() => ({ hay: 0, total: 0, t: null }));
  for (const e of escritas) calzan[e.k].total++;
  for (let a = 0, b = 0; a < n && b < m;) {
    if (escritas[a].p === cantadas[b].p && largo[a][b] === largo[a + 1][b + 1] + 1) {
      const c = calzan[escritas[a].k];
      c.hay++;
      c.t ??= cantadas[b].t;
      a++; b++;
    } else if (largo[a + 1][b] >= largo[a][b + 1]) a++;
    else b++;
  }
  // Con menos de 6 de cada 10 palabras, la coincidencia puede ser casualidad.
  calzan.forEach((c, k) => { if (c.hay && c.hay >= c.total * 0.6) tiempos[k] = Math.round(c.t * 100) / 100; });
  return tiempos;
}

// ---------- Acordes ----------
function familiaDe(tipo) {
  const g = tipoDe(tipo).grados.map((x) => x.grado);
  if (g.includes("♭3")) return g.includes("♭5") ? "dim" : "m";
  if (g.includes("3")) return g.includes("♯5") ? "aug" : "M";
  return g.includes("4") || g.includes("2") ? "sus" : "5";
}

const ANTES = 2.5;   // s: el acorde puede entrar antes que la voz
const DESPUES = 1.5;

// Los acordes en el orden en que se tocan: { paso, linea, k (cuál de la línea), nombre } y lo que
// necesita Go: raiz, familia, desde y hasta.
export function buscadosDe(pasos, tiempos) {
  const lista = [];
  let desde = 0;
  pasos.forEach(({ i, l }, paso) => {
    if (tiempos[paso] !== null && tiempos[paso] !== undefined) desde = Math.max(0, tiempos[paso] - ANTES);
    const sigue = tiempos.findIndex((t, k) => k > paso && t !== null);
    const hasta = sigue < 0 ? 0 : tiempos[sigue] + DESPUES;
    [...l.acordes].sort((a, b) => a.pos - b.pos).forEach((a, k) => {
      const x = leerAcorde(a.nombre);
      if (x) lista.push({ paso, linea: i, k, nombre: a.nombre, raiz: x.raiz, familia: familiaDe(x.tipo), desde, hasta });
    });
  });
  // El mismo acorde dos veces seguidas no se distingue al oír: se busca una vez (igual = no se busca).
  lista.forEach((x, k) => { x.igual = k > 0 && x.raiz === lista[k - 1].raiz && x.familia === lista[k - 1].familia; });
  return lista;
}
const porBuscar = (acordes) => acordes.filter((a) => !a.igual);

// Para saber si unos tiempos guardados siguen sirviendo.
export const claveDe = (acordes) => porBuscar(acordes).map((b) => `${b.raiz}${b.familia}${b.hasta ? "'" : ""}`).join(" ");
export const paraGo = (acordes) => porBuscar(acordes).map(({ raiz, familia, desde, hasta }) => ({ raiz, familia, desde, hasta }));

// ---------- Todo junto ----------
// [{ t, linea, acorde }]: acorde = { linea, k } del último que empezó. La línea nunca retrocede
// porque un acorde de la anterior suene tarde.
// acordes: los de buscadosDe. ubicados: los segundos que encontró Go, en el orden de paraGo.
export function guionDe(pasos, tiempos, acordes = [], ubicados = []) {
  const hechos = [];
  tiempos.forEach((t, paso) => { if (t !== null) hechos.push({ t, paso, linea: pasos[paso].i }); });
  let j = 0;
  acordes.forEach((a, n) => { if (a.igual) return; const t = ubicados[j++]; if (t >= 0) hechos.push({ t, paso: a.paso, linea: a.linea, n }); });
  hechos.sort((a, b) => a.t - b.t || a.paso - b.paso);
  let paso = -1, linea = -1, n = -1;
  return hechos.map((x) => {
    if (x.n !== undefined) n = x.n;
    if (x.paso >= paso) { paso = x.paso; linea = x.linea; }
    // Si la línea nueva parte con el mismo acorde que ya sonaba, la marca pasa a esa línea.
    while (n >= 0 && acordes[n + 1]?.igual && acordes[n + 1].paso <= paso && acordes[n].paso < paso) n++;
    const a = acordes[n];
    return { t: x.t, linea, acorde: a ? { linea: a.linea, k: a.k } : null };
  });
}

export function lugarEn(guion, t) {
  let bajo = 0, alto = guion.length - 1, r = -1;
  while (bajo <= alto) {
    const medio = (bajo + alto) >> 1;
    if (guion[medio].t <= t) { r = medio; bajo = medio + 1; } else alto = medio - 1;
  }
  return r < 0 ? { linea: -1, acorde: null } : guion[r];
}
