// pegar.js: entender una canción copiada de otra parte (Cancionero). Sin pantalla: se prueba sola.
//
//   datosDe(texto)       título, artista, tono y cejilla, si vienen
//   desdePegado(texto)   → ChordPro. Casi todas las páginas (Ultimate Guitar, Cifra Club,
//                        LaCuerda…) ponen los acordes en el renglón de arriba, alineados con espacios.
//   arreglarAcorde(s)    las formas de escribir de cada sitio: «A7(4)» es A7sus4, «Bm7(5-)» es Bm7♭5
import { escribirLinea, esAcorde } from "./cancion.js";
import { leerAcorde } from "./acordes.js";

const PARTES = "intro(?:ducci[oó]n|du[cç][aã]o)?|verso|estrofa|coro|estribillo|refr[aã]o|pr[eé]-?\\s?(?:coro|estribillo|refr[aã]o|chorus)|post-?\\s?(?:coro|chorus)|puente|ponte|solo|riff|interludio|interlude|instrumental|final|outro|chorus|verse|bridge|break|(?:primera?|segunda|tercera|primeira|terceira)\\s+parte|parte";
const ES_PARTE = new RegExp(`^(?:${PARTES})(?:\\s*(?:\\d+|[IVX]+))?(?:\\s*\\(?x\\s?\\d\\)?)?$`, "i");
// «[Coro]», «Verso 1:» o «Intro (x2)» → el nombre de la parte. null = no es un título.
export function parteDe(renglon) {
  const s = renglon.trim();
  const entre = /^\[([^\]]{1,40})\]/.exec(s)?.[1].trim();
  const suelto = (entre ?? s).replace(/\s*:\s*$/, "").replace(/\s*\(?x\s?\d+\)?$/i, "").trim();
  return ES_PARTE.test(suelto) || (entre && !/^[A-G][#b♯♭]?m?\d?$/.test(entre)) ? suelto : null;
}
// Datos sueltos que no son letra: «Tom: G», «Capo on 2nd fret», «Afinación: E A D G B E».
const DE_DATOS = /^\s*(?:tom|tono|tonalidad|tonalidade|key|capo|capotraste|cejilla|cejuela|afinaci[oó]n|afina[cç][aã]o|tuning|tempo|bpm|difficulty|dificultad)\b\s*(?::|=|-|\d|(?:on|en|na|no)\b)/i;
// Renglón de tablatura: «e|--3--2--|» o «|-----|».
const DE_TABLATURA = /^\s*(?:[a-gA-G][#b♯♭]?\s*)?[|:].*-{3,}|^[\s\d|hpbrx/\\~()-]*-{5,}[\s\d|hpbrx/\\~()-]*$/;

export function datosDe(texto) {
  const d = { titulo: "", artista: "", tono: "", cejilla: 0 };
  const todo = String(texto || "");
  for (const m of todo.matchAll(/^\s*\{\s*(\w+)\s*:\s*(.*?)\s*\}\s*$/gm)) { // ChordPro
    const clave = m[1].toLowerCase();
    if (clave === "title" || clave === "t") d.titulo = m[2];
    else if (clave === "artist" || clave === "subtitle" || clave === "st") d.artista ||= m[2];
    else if (clave === "key" && leerAcorde(m[2])) d.tono = m[2];
    else if (clave === "capo") d.cejilla = traste(m[2]);
  }
  const suelta = /^.{0,12}\b(?:capo(?:traste)?|cejilla|cejuela)\b[^\d\n]{0,24}(\d{1,2})(?!\d).{0,24}$/im.exec(todo);
  if (!d.cejilla && suelta) d.cejilla = traste(suelta[1]);
  return d;
}
const traste = (s) => { const n = parseInt(s, 10) || 0; return n >= 0 && n <= 11 ? n : 0; };

// ---------- Nombres de acordes ----------
const CAMBIOS = [
  [/\((\d+)-\)|(\d+)-(?=$|\/)/, (_, a, b) => `b${a || b}`], [/\((\d+)\+\)|(\d+)\+(?=$|\/)/, (_, a, b) => `#${a || b}`], // Bm7(5-), C7(9+)
  [/\(([#b♯♭]\d+)\)/, "$1"],
  [/7M/, "maj7"], [/^([A-G][#b♯♭]?)7\(4\)|^([A-G][#b♯♭]?)7\/4$/, "$1$27sus4"], [/^([A-G][#b♯♭]?)\(?4\)?$/, "$1sus4"], [/^([A-G][#b♯♭]?)\(?2\)?$/, "$1sus2"],
  [/^([A-G][#b♯♭]?m?)7[(/](9|11|13)\)?$/, "$1$2"], [/^([A-G][#b♯♭]?m?)\(9\)$/, "$1add9"],
  [/[()]/g, ""],
];
const PARECE = /^(?:[A-G]|do|re|mi|fa|sol|la|si)[#b♯♭]?(?:m|M|maj|min|dim|aug|sus|add|º|°|ø|Δ|\+|-|\d|[#b♯♭]\d|\(|\)|,|\/(?:[A-G]|do|re|mi|fa|sol|la|si|\d)[#b♯♭]?)*$/i;

// Quita los paréntesis y marcas que rodean al acorde, sin tocar los suyos: «(Am» y «A7(4)».
function pelar(s) {
  s = s.replace(/[*'",]+$/, "");
  if (/^\(.*\)$/.test(s)) return s.slice(1, -1);
  if (s.startsWith("(") && !s.includes(")")) return s.slice(1);
  return s.endsWith(")") && !s.includes("(") ? s.slice(0, -1) : s;
}

// El nombre como lo entiende la app, o null si no es un acorde. Si es uno que la app no conoce,
// queda el más parecido: su nota, mayor o menor.
export function arreglarAcorde(texto) {
  let s = pelar(texto.trim());
  if (esAcorde(s)) return s;
  if (!PARECE.test(s)) return null;
  for (const [de, a] of CAMBIOS) {
    s = typeof a === "string" ? s.replace(de, (...m) => a.replace(/\$(\d)/g, (_, k) => m[k] ?? "")) : s.replace(de, a);
    if (esAcorde(s)) return s;
  }
  const simple = /^((?:do|re|mi|fa|sol|la|si|[A-G])[#b♯♭]?)(m(?!aj))?/i.exec(s);
  const nombre = simple[1] + (simple[2] || "");
  const septima = /maj7/.test(s) ? "maj7" : /7/.test(s) ? "7" : "";
  return [nombre + septima, nombre].find(esAcorde) || null;
}

const LATINA_SOLA = /^(do|re|mi|fa|sol|la|si)$/i;
const ADORNO = /^(?:\|+:?|:?\|+|-+|–|\/+|\.+|:|,|\(?x\s?\d+\)?|\(?\d+\s?x\)?|\(?bis\)?|%|n\.?c\.?)$/i;
// Un renglón que es solo acordes → [{ pos, nombre }], o null.
export function acordesDeRenglon(fila) {
  const trozos = [...fila.matchAll(/[^\s|]+|\|/g)].map((m) => ({ pos: m.index, texto: m[0] })).filter((x) => !ADORNO.test(x.texto));
  if (!trozos.length || !trozos.every((x) => /^[(]?[A-GDRMFSL]/.test(x.texto))) return null;
  const acordes = trozos.map((x) => ({ pos: x.pos, nombre: arreglarAcorde(x.texto) }));
  if (acordes.some((a) => !a.nombre)) return null;
  // «La la la», «Si» o «A» son letra, no acordes.
  const distintos = new Set(trozos.map((x) => x.texto.toLowerCase()));
  if (distintos.size === 1 && LATINA_SOLA.test(trozos[0].texto)) return null;
  return acordes;
}

const soloAcordes = (acordes) => acordes.map((a) => `[${a.nombre}]`).join(" ");

export function desdePegado(texto) {
  const filas = String(texto || "").replace(/\r\n?/g, "\n").replace(/\t/g, "    ").replace(/[\u00a0\u2007\u202f]/g, " ").replace(/[\u200b\ufeff]/g, "")
    .split("\n").map((f) => f.trimEnd()).filter((f) => !DE_TABLATURA.test(f) && !(f.length < 60 && DE_DATOS.test(f)));
  const salida = [];
  for (let i = 0; i < filas.length; i++) {
    const fila = filas[i];
    // «Coro:», «Intro: Am F C G» o «[Intro] Am F C G»
    const parte = /^\s*([^:[\]{}]{3,24}):\s*(.*)$/.exec(fila) || /^\s*\[([^\]]{3,24})\]\s*(\S.*)$/.exec(fila);
    if (parte && ES_PARTE.test(parte[1].trim())) {
      salida.push(`[${parte[1].trim()}]`);
      if (!parte[2]) continue;
      const suenan = acordesDeRenglon(parte[2]);
      salida.push(suenan ? soloAcordes(suenan) : parte[2]);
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
    } else salida.push(soloAcordes(acordes));
  }
  return salida.join("\n").replace(/\n{3,}/g, "\n\n").replace(/^\n+|\n+$/g, "");
}
