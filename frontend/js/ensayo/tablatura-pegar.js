// tablatura-pegar.js: entender una tablatura escrita como texto (0.10.14). Sin pantalla: se prueba sola.
//
//   e|-----0-----|     Una cuerda por renglón, la más aguda arriba. Los números son trastes, lo que
//   B|---1---1---|     va en la misma columna suena junto y | separa los compases.
//   G|-0-------0-|
//
// Lo que ese formato no dice es el ritmo. Se calcula del espacio entre los números: se busca la
// cuadrícula (negras, corcheas, tresillos…) que mejor calza con las columnas de cada compás.
//
// Si vienen, también lee los acordes escritos arriba, las repeticiones (|: :| y x2), las partes
// ([Coro]), el tempo y el compás.
//
// leerPegada(texto) → { compases, cuerdas, etiquetas, notas, tecnicas, bpm } o null si no hay
// tablatura. bpm = null si no lo dice.
import { DURACIONES, TRASTE_MAXIMO, capacidad, destinoDe, escribirTecnica, leerTecnica, partes } from "./tablatura.js";
import { MAX_VECES } from "./tablatura-estructura.js";
import { COMPASES, MAX_BPM, MIN_BPM } from "./metronomo.js";
import { acordesDeRenglon, parteDe } from "./pegar.js";
import { INSTRUMENTOS, afinacionesDe, midiDe } from "./afinaciones.js";

const RENGLON = /^\s*(?:([A-Ga-g][#b♯♭]?)\s*\d?\s*(?=[-|:‖[]))?([|:‖[]*)(.*)$/;
const PERMITIDO = /^[-\d|hpbrtsxogvw~/\\()<>[\]{}=*^.:+'"\s]*$/i;
// Las que el editor todavía no tiene: se saltan y se avisa.
const TECNICAS = { t: "tapping" };
const MINIMO = 120; // una fusa

const VECES = /x\s*(\d{1,2})\b|\b(\d{1,2})\s*x/i;

// Un renglón de tablatura: { etiqueta, cuerpo, corre, veces, abre }, o null si es otra cosa (letra, acordes, «PM----»).
function leerRenglon(linea) {
  const m = RENGLON.exec(linea.replace(/[–—−_]/g, "-").replace(/[│¦]/g, "|"));
  if (!m) return null;
  let cuerpo = m[3];
  let veces = 0;
  const fin = cuerpo.lastIndexOf("|");
  if (fin >= 0 && !/[-\d]/.test(cuerpo.slice(fin + 1).replace(/x\s*\d+|\d+\s*x/gi, ""))) {
    const v = VECES.exec(cuerpo.slice(fin + 1)); // «…--| x2»
    veces = v ? Number(v[1] || v[2]) : 0;
    cuerpo = cuerpo.slice(0, fin + 1);
  }
  if (!PERMITIDO.test(cuerpo) || (cuerpo.match(/-/g) || []).length < 3) return null;
  return (cuerpo.match(/[-\d|]/g) || []).length >= cuerpo.length * 0.6 ? { etiqueta: m[1] || "", cuerpo, veces, abre: m[2].includes(":"), corre: linea.length - m[3].length } : null;
}

// «P.M.- - -|» o «let ring---|» sobre un sistema: [{ que: "muda" | "suena", de, a }], en columnas del texto.
function leerMarcas(linea) {
  return [...linea.matchAll(/(p\.?\s?m\.?|let\s?ring|dejar sonar)[-\s.–—_]*[|⌋\]]?/gi)]
    .filter((m) => !/[a-z]/i.test(linea.slice(0, m.index).replace(/p\.?\s?m\.?|let\s?ring|dejar sonar/gi, "")))
    .map((m) => ({ que: /^p/i.test(m[1]) ? "muda" : "suena", de: m.index, a: m.index + m[0].trimEnd().length - 1 }));
}

// Junta los renglones en sistemas de tantas cuerdas (el tamaño que más se repite).
function sistemas(texto) {
  const armar = (saltarVacias) => {
    const grupos = [[]];
    let marcas = [];
    let parte = null; // el título que venía antes del sistema
    let acordes = null; // y los acordes del renglón de arriba
    for (const linea of texto.replace(/\r\n?/g, "\n").split("\n")) {
      const r = leerRenglon(linea);
      if (r) { grupos.at(-1).push({ ...r, ...(marcas.length ? { marcas } : {}), ...(parte ? { parte } : {}), ...(acordes ? { acordes } : {}) }); marcas = []; parte = acordes = null; continue; }
      if (linea.trim()) acordes = acordesDeRenglon(linea) || (leerMarcas(linea).length ? acordes : null);
      parte = parteDe(linea) || parte;
      if (linea.trim()) marcas = [...(grupos.at(-1).length ? [] : marcas), ...leerMarcas(linea)];
      if (!(saltarVacias && !linea.trim()) && grupos.at(-1).length) grupos.push([]);
    }
    return grupos.filter((g) => g.length);
  };
  let grupos = armar(false);
  if (grupos.length && grupos.filter((g) => g.length === 1).length > grupos.length / 2) grupos = armar(true); // copiada con renglones en blanco entre medio
  const votos = new Map();
  const tamanoDe = (g) => {
    if (g.length >= 4 && g.length <= 7) return g.length;
    return [6, 4, 7, 5].find((n) => g.length > n && g.length % n === 0 && g.every((r, i) => i < n || r.etiqueta === g[i - n].etiqueta)) || 0;
  };
  for (const g of grupos) { const n = tamanoDe(g); if (n) votos.set(n, (votos.get(n) || 0) + g.length); }
  const cuerdas = [...votos].sort((a, b) => b[1] - a[1])[0]?.[0];
  if (!cuerdas) return null;
  const buenos = grupos.filter((g) => tamanoDe(g) === cuerdas);
  return { cuerdas, sistemas: buenos.flatMap((g) => Array.from({ length: g.length / cuerdas }, (_, i) => g.slice(i * cuerdas, (i + 1) * cuerdas))) };
}

// Los tramos entre barras: [[inicio, fin], …]. Una barra lo es si la tiene al menos la mitad de las cuerdas.
function tramos(cuerpos) {
  const largo = Math.max(...cuerpos.map((c) => c.length));
  const salida = [];
  let desde = 0;
  for (let x = 0; x <= largo; x++) {
    if (x < largo && cuerpos.filter((c) => c[x] === "|").length < cuerpos.length / 2) continue;
    if (x - desde >= 3) salida.push([desde, x]);
    desde = x + 1;
  }
  return salida;
}

// Las notas de una cuerda en un tramo: [{ x, traste, ancho, tecnica }]. El destino de un bend (7b9) o
// su vuelta (7b9r7) no son notas que se pulsen: dicen cuánto se estira. Una apagada (x) no tiene
// traste (null). tecnica: la de leerTecnica() en tablatura.js, más cae: un slide que cae (7\\).
//   7b9 es un bend de 1 tono, 7b solo también, 7b9r7 vuelve, y 7~ es vibrato.
//   5h7 y 5p3 son ligados; 5/7, 7\\5 y 5s7, slides; /7 suelto entra deslizando.
const CERCA = 4; // columnas: en «5--/7» la raya une; más lejos, es una entrada
function notasDe(cuerpo, [desde, hasta], tecnicas) {
  const notas = [];
  let antes = "";
  let une = null; // lo que hay entre la última nota y la que viene: { que, x }
  for (let x = desde; x < Math.min(hasta, cuerpo.length); x++) {
    const c = cuerpo[x].toLowerCase();
    if (/\d/.test(c)) {
      const dos = x + 1 < hasta && /\d/.test(cuerpo[x + 1] || "") && Number(cuerpo.slice(x, x + 2)) <= TRASTE_MAXIMO && c !== "0";
      const ancho = dos ? 2 : 1;
      if (!["b", "r", "^"].includes(antes)) {
        const nueva = { x: x - desde, traste: Number(cuerpo.slice(x, x + ancho)), ancho, tecnica: {} };
        const u = notas.at(-1);
        if (cuerpo[x - 1] === "(") nueva.tecnica.viene = true; // «7---(7)»: la misma, que sigue sonando
        if (une) {
          const junta = u && u.traste !== null && u.traste !== nueva.traste && (une.pegada || nueva.x - u.x <= CERCA);
          if (junta) u.tecnica.une = une.que;
          else if (une.que === "s" && une.sube) nueva.tecnica.entra = true;
        }
        notas.push(nueva);
      } else if (antes !== "r" && notas.at(-1)?.tecnica?.bend) {
        const semis = Number(cuerpo.slice(x, x + ancho)) - notas.at(-1).traste;
        if (semis > 0) notas.at(-1).tecnica.bend = Math.min(3, semis);
      }
      une = null;
      x += ancho - 1;
      antes = "";
    } else {
      if (TECNICAS[c]) tecnicas.add(TECNICAS[c]);
      const que = { h: "h", p: "h", s: "s", "/": "s", "\\": "s" }[c];
      const u = notas.at(-1);
      if (que) une = { que, sube: c === "/", pegada: Boolean(u) && !cuerpo.slice(desde + u.x, x).includes("-"), x };
      // Una raya hacia abajo pegada a la nota, y sin otra cerca, es que cae.
      if (c === "\\" && une.pegada && !/^[-\\]{0,2}\d/.test(cuerpo.slice(x + 1, hasta))) { u.tecnica.cae = true; une = null; }
      // Bend, vuelta y vibrato son de la última nota, si no hay más de un guion entre medio.
      if (u?.tecnica && /^[^-]*-?$/.test(cuerpo.slice(desde + u.x + u.ancho, x))) {
        if ((c === "b" || c === "^") && !u.tecnica.bend) u.tecnica.bend = 2;
        if (c === "r" && u.tecnica.bend) u.tecnica.vuelta = true;
        if (c === "~" || c === "v") u.tecnica.vibra = true;
      }
      if (c === "x") notas.push({ x: x - desde, traste: null, ancho: 1, tecnica: { apagada: true } });
      if (!"(<[".includes(c)) antes = c; // «7b(9)»: lo que manda es la b
    }
  }
  return notas;
}

// Junta en pulsos lo que va en la misma columna: [{ x, n: [[cuerda, traste]] }]. Un 9 alineado a la
// derecha bajo un 10 queda una columna corrido, pero es el mismo acorde.
function pulsosDe(porCuerda) {
  const todas = porCuerda.flatMap((notas, c) => notas.map((y) => ({ ...y, c }))).sort((a, b) => a.x - b.x || a.c - b.c);
  const pulsos = [];
  for (const y of todas) {
    const u = pulsos.at(-1);
    if (u && !u.n.some(([c]) => c === y.c) && (y.x === u.x || (y.x === u.x + 1 && u.ancho === 2))) {
      u.n.push([y.c, y.traste, y.tecnica]);
      u.ancho = Math.max(u.ancho, y.ancho);
    } else pulsos.push({ x: y.x, ancho: y.ancho, n: [[y.c, y.traste, y.tecnica]] });
  }
  pulsos.forEach((p) => { p.n = p.n.map(([c, traste, tecnica]) => [c, traste ?? 0, tecnica]).sort((a, b) => a[0] - b[0]); });
  return pulsos;
}

// «|:--» y «--:|», con dos puntos, asteriscos o «o» pegados a la barra en al menos dos cuerdas.
function repeticionDe(cuerpos, [desde, hasta]) {
  const hay = (x) => cuerpos.filter((c) => /[:*o•]/i.test(c[x] || "")).length >= 2;
  return { ...(hay(desde) ? { abre: true } : {}), ...(hay(hasta - 1) ? { cierra: 2 } : {}) };
}

// Los acordes escritos arriba quedan en el pulso más cercano a su primera letra, con preferencia por
// el que abre un compás. Si el renglón parte antes que las notas, es que no contó el «e|»: se corre.
const LEJOS = 5; // columnas
function nombrar(compases, acordes, corre) {
  if (!acordes || !compases.some((c) => c.pulsos.length)) return;
  const pulsos = compases.flatMap((c) => c.pulsos.map((p, i) => ({ p, x: c.desde + p.x + corre, abre: i === 0 })));
  const corrido = acordes[0].pos < corre ? Math.min(3, pulsos[0].x - acordes[0].pos) : 0;
  for (const { pos, nombre } of acordes) {
    const lejos = ({ x }) => Math.abs(x - pos - corrido);
    const costo = (y) => lejos(y) - (y.abre ? 2 : 0);
    const cerca = pulsos.filter(({ p }) => !p.a).sort((a, b) => costo(a) - costo(b))[0];
    if (cerca && lejos(cerca) <= LEJOS) cerca.p.a = nombre;
  }
}

// Pone el palm mute y el dejar sonar que venían escritos arriba.
function marcar(pulsos, desde, marcas) {
  for (const { que, de, a } of marcas) {
    for (const p of pulsos) if (p.x + desde >= de && p.x + desde <= a) p.n.forEach((n) => { if (!n[2].muda && !n[2].suena) n[2][que] = true; });
  }
  return pulsos;
}

// Las uniones que quedaron sin nota en el pulso que sigue se quitan: si no, un slide caería.
function ordenarTecnicas(compases) {
  const notas = compases.flatMap((c, m) => c.pulsos.flatMap((p, b) => p.n.map((nota) => ({ m, b, nota, tecnica: nota[2] }))));
  const poner = ({ nota, tecnica }) => { nota[2] = escribirTecnica(tecnica); };
  // Una nota entre paréntesis sigue sonando desde la anterior, si es la misma y viene justo antes.
  const lineal = compases.flatMap((c) => c.pulsos);
  const enOrden = new Map(notas.map((x) => [x.nota, x]));
  lineal.forEach((p, i) => p.n.forEach((nota) => {
    const antes = nota[2].viene && lineal[i - 1]?.n.find((y) => y[0] === nota[0]);
    if (antes && antes[1] === nota[1] && !antes[2].une && !antes[2].apagada) enOrden.get(antes).tecnica.une = "l";
  }));
  notas.forEach(poner);
  for (const x of notas) if (x.tecnica.une && !destinoDe(compases, x.m, x.b, x.nota[0])) x.tecnica.une = "";
  for (const x of notas) {
    if (x.tecnica.cae && !x.tecnica.une) x.tecnica.une = "s";
    if (x.tecnica.une === "s") x.tecnica.bend = 0; // como en el editor
    poner(x);
    if (!x.nota[2]) x.nota.length = 2;
  }
}

const mcd = (a, b) => (b ? mcd(b, a % b) : a);

// En qué casilla cae cada columna y cuánto dura una casilla: { casillas, paso }.
// xs: columnas desde el comienzo útil del compás; ancho: el útil; cabe: lo que dura el compás.
export function cuadricula(xs, ancho, cabe) {
  const pasos = [960, 480, 240, MINIMO].filter((p) => Number.isInteger(cabe / p));
  const tresillos = [320, 160].filter((p) => Number.isInteger(cabe / p));
  // Separadas parejo: cada tantos caracteres, una casilla.
  const g = xs.reduce((a, x, i) => mcd(a, i ? x - xs[i - 1] : x), 0);
  if (g >= 2 && xs.length > 1) {
    const casillas = xs.map((x) => x / g);
    const mejor = [...pasos, ...tresillos].filter((p) => cabe / p > casillas.at(-1))
      .map((p) => ({ p, costo: Math.abs(Math.log2(ancho / g / (cabe / p))) + (tresillos.includes(p) ? 0.25 : 0) }))
      .sort((a, b) => a.costo - b.costo)[0];
    if (mejor?.costo <= 0.4) return { casillas, paso: mejor.p };
  }
  // Separadas a ojo: la cuadrícula más gruesa en que cada una cae cerca de su casilla.
  const probadas = pasos.map((paso, i) => {
    const n = cabe / paso;
    const justas = xs.map((x) => (x * n) / ancho);
    const casillas = justas.map((j) => Math.min(n - 1, Math.round(j)));
    const sirve = casillas.every((k, j) => !j || k > casillas[j - 1]);
    return { paso, casillas, costo: sirve ? Math.max(...justas.map((j, k) => Math.abs(j - casillas[k]))) + i * 0.12 : Infinity };
  }).sort((a, b) => a.costo - b.costo)[0];
  if (probadas && probadas.costo < Infinity) return probadas;
  // Muy apretadas: todas iguales, lo más largas que quepan (si no caben ni así, el compás se pasa).
  const paso = pasos.find((p) => xs.length * p <= cabe) || MINIMO;
  return { casillas: xs.map((_, i) => i), paso };
}

// Una duración partida en figuras, de la más larga a la más corta.
export function figuras(largo, conTresillo = false) {
  const todas = DURACIONES.flatMap((d) => [{ d }, ...(d < 32 ? [{ d, p: true }] : []), ...(conTresillo ? [{ d, t: true }] : [])])
    .sort((a, b) => partes(b) - partes(a));
  const r = [];
  for (let falta = largo; falta >= 80;) {
    const f = todas.find((x) => partes(x) <= falta + 0.01);
    if (!f) break;
    r.push(f);
    falta -= partes(f);
  }
  return r;
}

function compasDe(pulsos, ancho, margen, cabe) {
  if (!pulsos.length) return { pulsos: [] };
  // Uno o dos guiones al comienzo son margen, aunque otros compases traigan menos.
  const inicio = pulsos[0].x <= 2 ? pulsos[0].x : Math.min(margen, pulsos[0].x);
  const { casillas, paso } = cuadricula(pulsos.map((p) => p.x - inicio), ancho - inicio, cabe);
  const conTresillo = paso === 320 || paso === 160;
  const silencios = (largo) => figuras(largo, conTresillo).map((f) => ({ ...f, n: [] }));
  const salida = silencios(casillas[0] * paso);
  pulsos.forEach((p, i) => {
    const hasta = i + 1 < pulsos.length ? casillas[i + 1] * paso : Math.max(cabe, (casillas[i] + 1) * paso);
    const [figura, ...resto] = figuras(hasta - casillas[i] * paso, conTresillo);
    salida.push({ ...figura, ...(p.a ? { a: p.a } : {}), n: p.n }, ...resto.map((f) => ({ ...f, n: [] })));
  });
  return { pulsos: salida };
}

const clase = (etiqueta) => midiDe(`${etiqueta}4`) % 12;
const mismas = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

export function leerPegada(texto, { compas = "4/4" } = {}) {
  const hallado = sistemas(String(texto || ""));
  if (!hallado) return null;
  const { cuerdas } = hallado;
  // De la más grave a la más aguda, como en las afinaciones.
  let grupos = hallado.sistemas.map((s) => [...s].reverse());
  let etiquetas = grupos[0].every((r) => r.etiqueta) ? grupos[0].map((r) => r.etiqueta) : null;
  const conocida = (notas) => INSTRUMENTOS.some((i) => afinacionesDe(i.id).some((a) => mismas(a.cuerdas.map((m) => m % 12), notas)));
  if (etiquetas && !conocida(etiquetas.map(clase)) && conocida([...etiquetas].reverse().map(clase))) { // escrita con la grave arriba
    grupos = hallado.sistemas;
    etiquetas.reverse();
  }
  if (!etiquetas) { // «Tuning: D A D G B E»
    const m = /(?:tuning|afinaci[oó]n|afina[cç][aã]o)\s*:?\s*((?:[A-G][#b♯♭]?[\s-]*){4,7})(?![a-z])/i.exec(texto);
    const dichas = m?.[1].match(/[A-G][#b♯♭]?/gi);
    if (dichas?.length === cuerdas) etiquetas = dichas;
  }
  const tecnicas = new Set();
  const crudos = grupos.flatMap((s) => {
    const cuerpos = s.map((r) => r.cuerpo);
    const marcas = s.flatMap((r) => r.marcas || []).map((x) => ({ ...x, de: x.de - s[0].corre - 1, a: x.a - s[0].corre }));
    const lista = tramos(cuerpos).map((t) => ({ ...repeticionDe(cuerpos, t), desde: t[0], ancho: t[1] - t[0], pulsos: marcar(pulsosDe(cuerpos.map((c) => notasDe(c, t, tecnicas))), t[0], marcas) }));
    if (!lista.length) return lista;
    nombrar(lista, s.find((r) => r.acordes)?.acordes, s[0].corre);
    if (s.filter((r) => r.abre).length >= 2) lista[0].abre = true;
    const parte = s.find((r) => r.parte)?.parte;
    if (parte) lista[0].parte = parte;
    // «x4» al final del renglón: las veces de su repetición o, si no hay, del renglón entero.
    const veces = Math.max(...s.map((r) => r.veces));
    if (veces >= 2 && veces <= MAX_VECES) {
      const cierra = lista.findLast((c) => c.cierra);
      if (cierra) cierra.cierra = veces;
      else { lista[0].abre = true; lista.at(-1).cierra = veces; }
    }
    return lista;
  });
  const conNotas = crudos.filter((c) => c.pulsos.length);
  if (!conNotas.length) return null;
  // Los guiones que siempre van antes de la primera nota son margen, no silencio.
  const margen = Math.min(...conNotas.map((c) => c.pulsos[0].x));
  const compases = crudos.map(({ ancho, pulsos, desde, ...estructura }) => ({ ...estructura, ...compasDe(pulsos, ancho, margen, capacidad(compas)) }));
  while (!compases.at(-1).pulsos.length && !compases.at(-1).cierra) compases.pop();
  ordenarTecnicas(compases);
  return { compases, cuerdas, etiquetas, notas: conNotas.reduce((s, c) => s + c.pulsos.reduce((x, p) => x + p.n.length, 0), 0), tecnicas: [...tecnicas], bpm: tempoDe(texto) };
}

function tempoDe(texto) {
  const m = /(?:tempo|bpm|velocidad)\s*[:=]\s*(\d{2,3})\b|\b(\d{2,3})\s*bpm\b|♩\s*=\s*(\d{2,3})\b/i.exec(texto);
  const n = Number(m?.[1] || m?.[2] || m?.[3]);
  return n >= MIN_BPM && n <= MAX_BPM ? n : null;
}
// El compás, si el texto lo dice: «Time: 3/4», «Compás 6/8». null = no.
export function compasPegado(texto) {
  const m = /(?:time(?:\s+signature)?|comp[aá]s|compasso)\s*:?\s*(\d{1,2}\/\d{1,2})/i.exec(texto);
  return COMPASES.some((c) => c.id === m?.[1]) ? m[1] : null;
}

// Con qué instrumento y afinación se lee: la que calza con las letras de las cuerdas o, si no
// vienen, la estándar de esa cantidad. → { instrumento, afinacion }
export function afinacionPegada({ cuerdas, etiquetas }, { texto = "", plantillas = [] } = {}) {
  const todas = INSTRUMENTOS.flatMap((i) => afinacionesDe(i.id, plantillas).map((a) => ({ instrumento: i.id, afinacion: a }))).filter((x) => x.afinacion.cuerdas.length === cuerdas);
  const iguales = etiquetas && todas.find((x) => mismas(x.afinacion.cuerdas.map((m) => m % 12), etiquetas.map(clase)));
  const bajo = /\b(?:bass|bajo|baixo)\b/i.test(texto) && todas.find((x) => x.instrumento === "bajo");
  return iguales || bajo || todas[0] || null;
}
