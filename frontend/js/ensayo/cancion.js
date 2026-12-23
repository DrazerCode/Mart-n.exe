// cancion.js: entender y cambiar una canción con acordes (Cancionero, v0.10).
// Sin pantalla, audio ni Go: se prueba con node --test (cancion.test.js).
//
// Una canción se guarda en ChordPro: «[Am]Guardé la [F]tarde», con los acordes que suenan
// de verdad. Aquí se maneja como una lista de líneas:
//   { tipo: "letra", letra: "Guardé la tarde", acordes: [{ pos: 0, nombre: "Am" }, { pos: 10, nombre: "F" }] }
//   { tipo: "titulo", texto: "Coro" }      una parte de la canción
//   { tipo: "vacia" }
//
//   leerCancion(texto) / escribirCancion(lineas)   ida y vuelta
//   desdePegado(texto)      lo que se pega de una página, con los acordes en su propio renglón → ChordPro
//   transponerTexto(texto, semitonos, bemoles)
//   acordesDe(texto), estimarTono(acordes), diatonicos(tono)
//   ponerAcorde(lineas, i, pos, nombre)     nombre vacío = quitar
import { TIPOS, dosNombres, leerAcorde } from "./acordes.js";

const mod12 = (n) => ((n % 12) + 12) % 12;
const SIN_ACORDE = /^(n\.?c\.?|x)$/i; // «N.C.»: ahí no se toca

// ---------- Leer y escribir ----------
const esAcorde = (s) => SIN_ACORDE.test(s.trim()) || leerAcorde(s) !== null;
const PARTES = "intro(?:ducci[oó]n)?|verso|estrofa|coro|estribillo|pre-?\\s?coro|pre-?\\s?estribillo|puente|solo|interludio|instrumental|final|outro|chorus|verse|bridge";
const ES_PARTE = new RegExp(`^(?:${PARTES})(?:\\s*[\\dIVX]+)?(?:\\s*\\(?x\\s?\\d\\)?)?$`, "i");
const DIRECTIVAS = { soc: "Coro", start_of_chorus: "Coro", chorus: "Coro", sov: "Verso", start_of_verse: "Verso", sob: "Puente", start_of_bridge: "Puente", c: "", comment: "", ci: "", comment_italic: "" };

// Los datos que trae el ChordPro ({title: …}, {artist: …}, {key: …}, {capo: …}).
export function datosDe(texto) {
  const d = { titulo: "", artista: "", tono: "", cejilla: 0 };
  for (const m of String(texto || "").matchAll(/^\s*\{\s*(\w+)\s*:\s*(.*?)\s*\}\s*$/gm)) {
    const clave = m[1].toLowerCase();
    if (clave === "title" || clave === "t") d.titulo = m[2];
    else if (clave === "artist" || clave === "subtitle" || clave === "st") d.artista ||= m[2];
    else if (clave === "key" && leerAcorde(m[2])) d.tono = m[2];
    else if (clave === "capo") d.cejilla = Math.min(11, Math.max(0, parseInt(m[2], 10) || 0));
  }
  return d;
}

function leerLinea(fila) {
  const directiva = /^\s*\{\s*([\w-]+)\s*(?::\s*(.*?))?\s*\}\s*$/.exec(fila);
  if (directiva) {
    const clave = directiva[1].toLowerCase();
    return clave in DIRECTIVAS ? { tipo: "titulo", texto: directiva[2] || DIRECTIVAS[clave] } : null; // las demás no se ven
  }
  if (!fila.trim()) return { tipo: "vacia" };
  const sola = /^\s*\[([^\]]+)\]\s*$/.exec(fila);
  if (sola && !esAcorde(sola[1])) return { tipo: "titulo", texto: sola[1].trim() };
  const acordes = [];
  let letra = "";
  let desde = 0;
  for (const m of fila.matchAll(/\[([^\]]*)\]/g)) {
    if (!esAcorde(m[1])) continue; // un corchete cualquiera se queda en la letra
    letra += fila.slice(desde, m.index);
    acordes.push({ pos: letra.length, nombre: m[1].trim() });
    desde = m.index + m[0].length;
  }
  letra = (letra + fila.slice(desde)).trimEnd();
  for (const a of acordes) a.pos = Math.max(0, a.pos);
  return { tipo: "letra", letra, acordes };
}

export const leerCancion = (texto) => String(texto || "").replace(/\r\n?/g, "\n").replace(/\n+$/, "").split("\n").map(leerLinea).filter(Boolean);

function escribirLinea(l) {
  if (l.tipo === "vacia") return "";
  if (l.tipo === "titulo") return `[${l.texto}]`;
  let s = "";
  let desde = 0;
  for (const a of [...l.acordes].sort((x, y) => x.pos - y.pos)) {
    const letra = l.letra.slice(desde, a.pos);
    s += letra.padEnd(Math.max(0, a.pos - desde)) + `[${a.nombre}]`;
    desde = a.pos;
  }
  return s + l.letra.slice(desde);
}
export const escribirCancion = (lineas) => lineas.map(escribirLinea).join("\n").replace(/\n+$/, "");

export function ponerAcorde(lineas, i, pos, nombre) {
  return lineas.map((l, k) => {
    if (k !== i || l.tipo !== "letra") return l;
    const acordes = l.acordes.filter((a) => a.pos !== pos);
    if (nombre) acordes.push({ pos, nombre });
    return { ...l, acordes: acordes.sort((a, b) => a.pos - b.pos) };
  });
}

// ---------- Pegar una canción de otra parte ----------
// Casi todas las páginas ponen los acordes en el renglón de arriba, alineados con espacios.
const LATINA_SOLA = /^(do|re|mi|fa|sol|la|si)$/i;
function acordesDeRenglon(fila) {
  const trozos = [...fila.matchAll(/\S+/g)].map((m) => ({ pos: m.index, texto: m[0].replace(/^\(|\)$/g, "") }));
  const utiles = trozos.filter((x) => !/^(\||-+|\/|\.+|:|x\d+|\d+x|%)$/i.test(x.texto));
  if (!utiles.length || !utiles.every((x) => /^[A-GDRMFSLN]/.test(x.texto) && esAcorde(x.texto))) return null;
  // «La la la» y «Si» son letra, no acordes.
  const distintos = new Set(utiles.map((x) => x.texto.toLowerCase()));
  if (distintos.size === 1 && LATINA_SOLA.test(utiles[0].texto)) return null;
  return utiles.map((x) => ({ pos: x.pos, nombre: x.texto }));
}

export function desdePegado(texto) {
  const filas = String(texto || "").replace(/\r\n?/g, "\n").replace(/\t/g, "    ").replace(/\u00a0/g, " ").split("\n").map((f) => f.trimEnd());
  const salida = [];
  for (let i = 0; i < filas.length; i++) {
    const fila = filas[i];
    // «Coro:» o «Intro: Am F C G»
    const parte = /^\s*([^:[\]{}]{3,24}):\s*(.*)$/.exec(fila);
    if (parte && ES_PARTE.test(parte[1].trim())) {
      salida.push(`[${parte[1].trim()}]`);
      if (!parte[2]) continue;
      const suenan = acordesDeRenglon(parte[2]);
      salida.push(suenan ? suenan.map((a) => `[${a.nombre}]`).join(" ") : parte[2]);
      continue;
    }
    if (ES_PARTE.test(fila.trim())) { salida.push(`[${fila.trim()}]`); continue; }
    const acordes = acordesDeRenglon(fila);
    if (!acordes) { salida.push(fila); continue; }
    const letra = filas[i + 1];
    const conLetra = letra?.trim() && !/[[\]{}]/.test(letra) && !acordesDeRenglon(letra) && !ES_PARTE.test(letra.trim().replace(/:$/, ""));
    if (conLetra) {
      // Se quita la sangría que compartan los dos renglones.
      const sangria = Math.min(acordes[0].pos, letra.length - letra.trimStart().length);
      salida.push(escribirLinea({ letra: letra.slice(sangria), acordes: acordes.map((a) => ({ ...a, pos: a.pos - sangria })) }));
      i++;
    } else salida.push(acordes.map((a) => `[${a.nombre}]`).join(" "));
  }
  return salida.join("\n");
}

// ---------- Transponer ----------
const CON_BEMOLES = new Set(["F", "B♭", "E♭", "A♭", "D♭", "G♭", "Dm", "Gm", "Cm", "Fm", "B♭m", "E♭m"]);
const bonito = (s) => s.trim().replace(/#/g, "♯").replace(/^([A-Ga-g])b/, "$1♭").replace(/\/([A-Ga-g])b/, "/$1♭");
const nota = (clase, bemoles) => { const n = dosNombres(mod12(clase)); return n[bemoles ? n.length - 1 : 0]; };

// ¿El tono se escribe con bemoles? Fa sí (B♭); Sol no (F♯).
export function usaBemoles(tono) {
  const a = leerAcorde(tono || "");
  if (!a) return false;
  const menor = a.tipo === "m";
  return dosNombres(a.raiz).some((n) => CON_BEMOLES.has(n + (menor ? "m" : "")));
}

// Un acorde subido (o bajado) unos semitonos. Con 0 queda tal como se escribió.
export function transponer(nombre, semitonos, bemoles = false) {
  if (SIN_ACORDE.test(nombre.trim())) return "N.C.";
  if (!mod12(semitonos)) return bonito(nombre);
  const a = leerAcorde(nombre);
  if (!a) return bonito(nombre);
  return nota(a.raiz + semitonos, bemoles) + a.tipo + (a.bajo === null ? "" : `/${nota(a.bajo + semitonos, bemoles)}`);
}
export const transponerTono = (tono, semitonos) => {
  if (!tono) return "";
  if (!mod12(semitonos)) return bonito(tono);
  const a = leerAcorde(tono);
  return a ? nombreUsual({ raiz: mod12(a.raiz + semitonos), tipo: a.tipo }) : bonito(tono);
};

export const transponerLineas = (lineas, semitonos, bemoles) => lineas.map((l) => (l.tipo === "letra"
  ? { ...l, acordes: l.acordes.map((a) => ({ ...a, nombre: transponer(a.nombre, semitonos, bemoles) })) } : l));
export const transponerTexto = (texto, semitonos, bemoles) => (mod12(semitonos)
  ? escribirCancion(transponerLineas(leerCancion(texto), semitonos, bemoles)) : texto);

// ---------- Acordes y tono ----------
// Los distintos, en orden de aparición y con la misma escritura.
export function acordesDe(texto) {
  const vistos = new Set();
  for (const l of leerCancion(texto)) for (const a of l.acordes || []) if (!SIN_ACORDE.test(a.nombre)) vistos.add(bonito(a.nombre));
  return [...vistos];
}
const todosLosAcordes = (texto) => leerCancion(texto).flatMap((l) => (l.acordes || []).map((a) => a.nombre));

const MAYORES = [[0, ""], [2, "m"], [4, "m"], [5, ""], [7, ""], [9, "m"], [11, "dim"]];
const MENORES = [[0, "m"], [2, "dim"], [3, ""], [5, "m"], [7, "m"], [8, ""], [10, ""], [7, ""]]; // con el V mayor
const PESO = { 0: 1.3, 7: 1.1, 5: 1.05 };

// Familia de un acorde: mayor, menor o disminuido, según su tercera y su quinta.
function familia(a) {
  const grados = TIPOS.find((x) => x.id === a.tipo).grados.map((g) => g.grado);
  if (grados.includes("♭3")) return grados.includes("♭5") ? "dim" : "m";
  return "";
}

// El tono que mejor explica los acordes (repetidos incluidos): cuántos son de la tonalidad,
// y además con cuál empieza y termina, que casi siempre es la casa.
export function estimarTono(nombres) {
  const acordes = nombres.map(leerAcorde).filter(Boolean).map((a) => ({ raiz: a.raiz, familia: familia(a) }));
  if (!acordes.length) return "";
  let mejor = null;
  for (let raiz = 0; raiz < 12; raiz++) {
    for (const [menor, grados] of [["", MAYORES], ["m", MENORES]]) {
      const calza = (a) => grados.find(([g, f]) => mod12(raiz + g) === a.raiz && f === a.familia);
      let puntos = 0;
      for (const a of acordes) { const g = calza(a); puntos += g ? PESO[g[0]] || 1 : -0.6; }
      puntos /= acordes.length;
      const esCasa = (a) => a.raiz === raiz && a.familia === menor;
      if (esCasa(acordes[0])) puntos += 0.12;
      if (esCasa(acordes.at(-1))) puntos += 0.2;
      if (!mejor || puntos > mejor.puntos + 1e-9) mejor = { puntos, raiz, tipo: menor };
    }
  }
  return nombreUsual(mejor);
}
// E♭ y no D♯: la escritura con menos alteraciones.
function nombreUsual({ raiz, tipo }) {
  const [sostenido, bemol = sostenido] = dosNombres(raiz);
  const usaBemol = tipo === "m" ? [3, 10].includes(raiz) : [1, 3, 8, 10].includes(raiz);
  return (usaBemol ? bemol : sostenido) + tipo;
}
export const tonoDeTexto = (texto) => estimarTono(todosLosAcordes(texto));

// Los acordes propios de un tono, para ofrecerlos al editar.
export function diatonicos(tono) {
  const a = leerAcorde(tono || "");
  if (!a) return [];
  const bemoles = usaBemoles(tono);
  return (a.tipo === "m" ? MENORES : MAYORES).map(([g, f]) => nota(a.raiz + g, bemoles) + f);
}

// ---------- Letra de la Colección ----------
// La letra con tiempos (LRC, ver coleccion/letra.js) como punto de partida, sin los tiempos.
export const desdeLetra = (lineas) => lineas.map((l) => l.texto.replace(/[[\]]/g, "")).join("\n").replace(/\n{3,}/g, "\n\n").trim();

// ---------- En qué momento va cada línea ----------
const plano = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9ñ ]+/g, " ").replace(/\s+/g, " ").trim();

// Segundo en que se canta cada línea (o null), comparando con la letra sincronizada
// (coleccion/letra.js). Se avanza en orden: un coro repetido toma cada vez el tiempo que sigue.
export function emparejarTiempos(lineas, sincronizadas) {
  const cantadas = sincronizadas.filter((l) => l.t !== null).map((l) => ({ t: l.t, texto: plano(l.texto) }));
  let desde = 0;
  return lineas.map((l) => {
    const busca = l.tipo === "letra" ? plano(l.letra) : "";
    if (!busca) return null;
    const i = cantadas.findIndex((c, k) => k >= desde && c.texto === busca);
    if (i < 0) return null;
    desde = i + 1;
    return cantadas[i].t;
  });
}

// Índice de la línea que se canta en el segundo t (−1 = todavía ninguna).
export function lineaEn(tiempos, t) {
  let actual = -1;
  tiempos.forEach((x, i) => { if (x !== null && x <= t) actual = i; });
  return actual;
}

// ---------- Borrador con los acordes detectados ----------
const MINIMO = 0.7;      // un acorde más corto que esto (s) no se escribe
const POR_LETRA = 0.11;  // segundos que toma cantar cada letra, si no se sabe cuándo termina la línea

const enFilas = (nombres) => {
  const filas = [];
  for (let i = 0; i < nombres.length; i += 4) filas.push(nombres.slice(i, i + 4).map((a) => `[${a}]`).join(" "));
  return filas;
};

// Junta la letra (coleccion/letra.js) con los tramos detectados [{ t, a }].
//   - Con tiempos: cada acorde va sobre la palabra que se canta en ese momento, y las partes
//     sin voz quedan como filas de acordes.
//   - Letra sin tiempos: no se sabe dónde va cada uno; quedan los primeros arriba.
//   - Sin letra: solo los acordes.
export function borradorDetectado({ sincronizada, lineas }, tramos) {
  // Fuera los muy cortos; si al sacarlos queda dos veces seguidas el mismo, es uno solo.
  const acordes = [];
  tramos.forEach((x, i) => {
    if ((tramos[i + 1]?.t ?? Infinity) - x.t < MINIMO) return;
    if (acordes.at(-1)?.a !== x.a) acordes.push(x);
  });
  const nombres = acordes.map((x) => x.a).filter(Boolean);
  if (!nombres.length) return desdeLetra(lineas);
  if (!lineas.length) return enFilas(nombres).join("\n");
  if (!sincronizada) return `[Acordes]\n${enFilas(nombres.slice(0, 16)).join("\n")}\n\n${desdeLetra(lineas)}`;

  const salida = [];
  const vacia = () => { if (salida.length && salida.at(-1) !== "") salida.push(""); };
  const entre = (desde, hasta) => acordes.filter((x) => x.a && x.t >= desde && x.t < hasta);
  const cantadas = lineas.filter((l, i) => l.texto || i === lineas.length - 1);
  const ANTES = 0.35; // la voz suele entrar un poco después del cambio
  let hecho = 0; // hasta qué segundo ya se escribieron los acordes
  cantadas.forEach((l, i) => {
    const antes = entre(hecho, l.t - ANTES).map((x) => x.a);
    if (antes.length > 1) { vacia(); salida.push(...enFilas(antes), ""); }
    else if (lineas[lineas.indexOf(l) - 1]?.texto === "") vacia();
    if (!l.texto) { hecho = l.t - ANTES; return; }
    const letra = l.texto.replace(/[[\]{}]/g, "");
    const sigue = lineas[lineas.indexOf(l) + 1]?.t ?? Infinity;
    const fin = Math.min(sigue, l.t + Math.max(3, letra.length * POR_LETRA * 1.6));
    hecho = fin - (fin === sigue ? ANTES : 0);
    const palabras = [...letra.matchAll(/\S+/g)].map((m) => m.index);
    const sonando = acordes.findLast((x) => x.t <= l.t + ANTES);
    let linea = [{ tipo: "letra", letra, acordes: [] }];
    const usadas = new Set();
    const poner = (nombre, pos) => {
      const libre = palabras.filter((p) => !usadas.has(p)).sort((a, b) => Math.abs(a - pos) - Math.abs(b - pos))[0];
      const ultima = Math.max(-1, ...usadas);
      const donde = libre !== undefined && libre > ultima ? libre : palabras.find((p) => p > ultima) ?? Math.max(letra.length, ultima) + 1;
      usadas.add(donde);
      linea = ponerAcorde(linea, 0, donde, nombre);
    };
    if (sonando?.a) poner(sonando.a, 0);
    for (const x of entre(l.t + ANTES + 0.001, hecho)) poner(x.a, ((x.t - l.t) / (fin - l.t)) * letra.length);
    salida.push(escribirCancion(linea));
    if (i === cantadas.length - 1) {
      const final = entre(hecho, Infinity).map((x) => x.a);
      if (final.length) { vacia(); salida.push(...enFilas(final)); }
    }
  });
  return salida.join("\n").replace(/\n+$/, "");
}
