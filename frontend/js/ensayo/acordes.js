// acordes.js: el diccionario de acordes (v0.9). Qué notas tiene un acorde, cómo se llama
// y en qué trastes se toca, calculado para cualquier afinación.
// Sin pantalla, audio ni Go: se prueba con node --test y lo usará también el Cancionero.
//
//   leerAcorde("F#m7/C#")          → { raiz: 6, tipo: "m7", bajo: 1 }
//   nombreAcorde(acorde)           → "F♯m7/C♯"
//   buscarAcordes("Cm")            → los que empiezan así, para el buscador
//   notasAcorde(acorde)            → [{ nota: "F♯", grado: "1", clase: 6 }, …]
//   posiciones(acorde, cuerdas)    → [{ trastes, dedos, cejilla }, …], la más cómoda primero
//   reconocer(trastes, cuerdas)    → "C/G": el nombre de lo que se está pisando
//
// Las notas van como «clase»: 0 = C, 1 = C♯/D♭ … 11 = B. Un traste −1 es cuerda muda y 0, al aire.

// ---------- Tipos de acorde ----------
// Los grados se escriben como en los cifrados. Con ? se puede omitir: es lo que se
// sacrifica cuando no alcanzan los dedos o las cuerdas (casi siempre la quinta).
const t = (id, nombre, grados, otros = "") => ({ id, nombre, grados: grados.split(" ").map((g) => ({ grado: g.replace("?", ""), falta: g.endsWith("?") })), otros: otros.split(" ").filter(Boolean) });

// id = lo que se escribe después de la nota. «otros» = más formas de escribir lo mismo.
export const TIPOS = [
  t("", "Mayor", "1 3 5", "M maj mayor"),
  t("m", "menor", "1 ♭3 5", "min - menor"),
  t("7", "7", "1 3 5? ♭7", "dom7"),
  t("maj7", "maj7", "1 3 5? 7", "M7 Δ Δ7 7M"),
  t("m7", "m7", "1 ♭3 5? ♭7", "min7 -7"),
  t("sus2", "sus2", "1 2 5"),
  t("sus4", "sus4", "1 4 5", "sus"),
  t("add9", "add9", "1 3 5 9", "add2"),
  t("5", "5", "1 5"),
  t("6", "6", "1 3 5? 6"),
  t("m6", "m6", "1 ♭3 5? 6", "min6 -6"),
  t("9", "9", "1 3 5? ♭7 9"),
  t("m9", "m9", "1 ♭3 5? ♭7 9", "min9 -9"),
  t("maj9", "maj9", "1 3 5? 7 9", "M9"),
  t("dim", "dim", "1 ♭3 ♭5", "° º o"),
  t("dim7", "dim7", "1 ♭3 ♭5 ♭♭7", "°7 º7 o7"),
  t("m7♭5", "m7♭5", "1 ♭3 ♭5 ♭7", "ø ø7 m7-5"),
  t("aug", "aug", "1 3 ♯5", "+ ♯5"),
  t("7sus4", "7sus4", "1 4 5? ♭7", "7sus"),
  t("madd9", "madd9", "1 ♭3 5 9", "m(add9) madd2"),
  t("6/9", "6/9", "1 3 5? 6 9", "69"),
  t("m(maj7)", "m(maj7)", "1 ♭3 5? 7", "mmaj7 mM7"),
  t("7♭5", "7♭5", "1 3 ♭5 ♭7"),
  t("7♯5", "7♯5", "1 3 ♯5 ♭7", "aug7 +7 7+"),
  t("7♭9", "7♭9", "1 3 5? ♭7 ♭9"),
  t("7♯9", "7♯9", "1 3 5? ♭7 ♯9"),
  t("11", "11", "1 3? 5? ♭7 9? 11"),
  t("13", "13", "1 3 5? ♭7 9? 13"),
];
export const tipoDe = (id) => TIPOS.find((x) => x.id === id) || null;

// Semitonos de cada grado natural sobre la raíz, y lo que suma cada alteración.
const SEMITONOS = { 1: 0, 2: 2, 3: 4, 4: 5, 5: 7, 6: 9, 7: 11, 9: 14, 11: 17, 13: 21 };
const alteracion = (s) => [...s].reduce((n, c) => n + (c === "♯" ? 1 : c === "♭" ? -1 : 0), 0);
const numero = (grado) => Number(grado.replace(/[♯♭]/g, ""));
const semitonos = (grado) => SEMITONOS[numero(grado)] + alteracion(grado);
const mod12 = (n) => ((n % 12) + 12) % 12;

// ---------- Nombres ----------
const LETRAS = ["C", "D", "E", "F", "G", "A", "B"];
const CLASES = [0, 2, 4, 5, 7, 9, 11];
// La escritura que evita alteraciones raras: D♭ mayor (5 bemoles) y no C♯ (7 sostenidos),
// pero C♯m y G♯m, que son los usuales en menor.
const RAIZ_MAYOR = ["C", "D♭", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B"];
const RAIZ_MENOR = ["C", "C♯", "D", "E♭", "E", "F", "F♯", "G", "G♯", "A", "B♭", "B"];
const SOSTENIDOS = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
const BEMOLES = ["C", "D♭", "D", "E♭", "E", "F", "G♭", "G", "A♭", "A", "B♭", "B"];

const esMenor = (tipo) => tipo.grados.some((g) => g.grado === "♭3");
export const nombreRaiz = (clase, idTipo = "") => (esMenor(tipoDe(idTipo)) ? RAIZ_MENOR : RAIZ_MAYOR)[clase];
// Las dos formas de escribir una nota: ["C♯", "D♭"], o ["C"] si es natural.
export const dosNombres = (clase) => [...new Set([SOSTENIDOS[clase], BEMOLES[clase]])];

// Las notas del acorde bien escritas: la tercera de C♯m es E y la de A♭ es C, y cada grado
// lleva su letra (la tercera de D es F♯, nunca G♭).
export function notasAcorde({ raiz, tipo, bajo = null }) {
  const nombre = nombreRaiz(raiz, tipo);
  const letra = LETRAS.indexOf(nombre[0]);
  const notas = tipoDe(tipo).grados.map(({ grado, falta }) => {
    const i = (letra + numero(grado) - 1) % 7;
    const clase = mod12(raiz + semitonos(grado));
    const alter = mod12(clase - CLASES[i] + 6) - 6; // −2 a 2
    return { nota: LETRAS[i] + (alter > 0 ? "♯".repeat(alter) : "♭".repeat(-alter)), grado, clase, falta };
  });
  if (bajo !== null && !notas.some((n) => n.clase === bajo)) {
    notas.unshift({ nota: (nombre.includes("♭") ? BEMOLES : SOSTENIDOS)[bajo], grado: "bajo", clase: bajo, falta: false });
  }
  return notas;
}

export function nombreAcorde(acorde) {
  const { raiz, tipo, bajo = null } = acorde;
  const base = nombreRaiz(raiz, tipo) + tipo;
  if (bajo === null || bajo === raiz) return base;
  return `${base}/${notasAcorde(acorde).find((n) => n.clase === bajo).nota}`;
}

// ---------- Leer un nombre escrito ----------
const LATINAS = { do: 0, re: 2, mi: 4, fa: 5, sol: 7, la: 9, si: 11 };
const limpiar = (s) => s.replace(/#/g, "♯").replace(/b/g, "♭").replace(/\s+/g, "");

// La nota del principio y lo que queda. Puede haber dos lecturas: «Fadd9» es F + add9 aunque
// empiece como Fa, y «Dom7» es Do menor séptima. Primero la latina.
function leerNota(texto) {
  const lecturas = [];
  const agregar = (m, natural) => m && lecturas.push({ clase: mod12(natural + alteracion(limpiar(m[2]))), resto: limpiar(texto.slice(m[0].length)) });
  const latina = /^(do|re|mi|fa|sol|la|si)([#♯b♭]?)/i.exec(texto);
  agregar(latina, LATINAS[latina?.[1].toLowerCase()]);
  const letra = /^([a-g])([#♯b♭]?)/i.exec(texto);
  agregar(letra, CLASES[LETRAS.indexOf(letra?.[1].toUpperCase())]);
  return lecturas;
}

function leerTipo(texto) {
  const s = limpiar(texto);
  return TIPOS.find((x) => x.id === s || x.otros.includes(s))
    // «Maj7», «MIN7», «SUS4»: con mayúsculas da igual, salvo M (mayor) y m (menor).
    || (/^m\d*$/i.test(s) ? null : TIPOS.find((x) => [x.id, ...x.otros].some((o) => o.length > 1 && o.toLowerCase() === s.toLowerCase())))
    || null;
}

// "Am", "F#m7", "Bb/D", "Solm", "La7"… → { raiz, tipo, bajo } o null si no se entiende.
export function leerAcorde(texto) {
  for (const { clase: raiz, resto } of leerNota(String(texto).trim())) {
    const entero = leerTipo(resto); // primero entero, por «6/9»
    if (entero) return { raiz, tipo: entero.id, bajo: null };
    const barra = resto.lastIndexOf("/");
    const tipo = barra >= 0 && leerTipo(resto.slice(0, barra));
    const bajo = barra >= 0 && leerNota(resto.slice(barra + 1)).find((n) => !n.resto);
    if (tipo && bajo) return { raiz, tipo: tipo.id, bajo: bajo.clase === raiz ? null : bajo.clase };
  }
  return null;
}

// Mientras se escribe en el buscador: el acorde escrito y los que empiezan igual
// («Cm» → Cm, Cmaj7, Cm7…).
export function buscarAcordes(texto) {
  const s = String(texto).trim();
  const exacto = leerAcorde(s);
  if (exacto && exacto.bajo !== null) return [exacto];
  const salida = exacto ? [exacto] : [];
  for (const { clase: raiz, resto } of leerNota(s)) {
    if (exacto && raiz !== exacto.raiz) continue;
    TIPOS.filter((x) => x.id.startsWith(resto)).forEach((x) => {
      if (!salida.some((a) => a.raiz === raiz && a.tipo === x.id)) salida.push({ raiz, tipo: x.id, bajo: null });
    });
  }
  return salida;
}

// ---------- Dedos ----------
// Qué dedo va en cada cuerda (1 índice … 4 meñique; 0 = ninguno) y si hay cejilla.
// Devuelve null si no alcanzan cuatro dedos.
export function digitar(trastes) {
  const pisadas = trastes.map((traste, cuerda) => ({ traste, cuerda })).filter((p) => p.traste > 0);
  const dedos = trastes.map(() => 0);
  if (!pisadas.length) return { dedos, cejilla: null };
  const min = Math.min(...pisadas.map((p) => p.traste));
  const enMin = pisadas.filter((p) => p.traste === min);
  const desde = enMin[0].cuerda;
  const hasta = enMin.at(-1).cuerda;
  const alAire = trastes.includes(0);
  // La cejilla tapa todo desde su primera cuerda: ahí no puede haber cuerdas al aire.
  const cabe = enMin.length > 1 && !trastes.slice(desde).includes(0);
  const cejilla = cabe && (!alAire || pisadas.length > 4) ? { traste: min, desde, hasta } : null;

  const sueltas = pisadas.filter((p) => !cejilla || p.traste > min).sort((a, b) => a.traste - b.traste || a.cuerda - b.cuerda);
  if (cejilla) enMin.forEach((p) => { dedos[p.cuerda] = 1; });
  let dedo = cejilla ? 1 : 0;
  if (sueltas.length > 4 - dedo) return null;
  sueltas.forEach((p, i) => {
    // Un dedo por traste, sin dejar cortos a los que faltan.
    dedo = Math.min(Math.max(dedo + 1, p.traste - min + 1), 4 - (sueltas.length - 1 - i));
    dedos[p.cuerda] = dedo;
  });
  return { dedos, cejilla };
}

// ---------- Posiciones ----------
const MAX_TRASTE = 12;
const ALCANCE = 4; // trastes que abarca la mano

// ¿Las cuerdas van de grave a aguda? El ukelele estándar no (Sol agudo): ahí no hay una
// «cuerda del bajo» y da lo mismo cuál nota quede más grave.
const enOrden = (cuerdas) => cuerdas.every((m, i) => !i || m > cuerdas[i - 1]);

// Formas que todo guitarrista conoce. El cálculo las encuentra solo, pero a veces pone antes
// otra igual de cómoda en el papel; esto las sube. Valen tal cual (E, A, Cadd9…) y corridas
// por el mástil con cejilla (022100 un traste arriba es 133211, F); más arriba, pesan menos.
// La clave son los semitonos entre cuerda y cuerda: sirven también medio tono o un tono abajo.
const CLASICAS = {
  "5 5 5 4 5": {
    "": ["022100", "x02220"], m: ["022000", "x02210"], 7: ["020100", "x02020"], maj7: ["021100", "x02120", "xx3210"],
    m7: ["020000", "x02010", "022030"], sus2: ["x02200"], sus4: ["022200", "x02230"], add9: ["x32030", "300203", "xx3213"],
    5: ["022xxx", "x022xx"], 6: ["x02222", "022120"], m6: ["022020", "x02212"], 9: ["020102", "x21222"], m9: ["020002", "x20222", "x02413"],
    "7sus4": ["020200", "x02030"], "m7♭5": ["x0101x"], madd9: ["x02410"], 13: ["020120"], "7♯9": ["x2123x"],
  },
  "5 5 5": { "": ["0221"], m: ["0220"], 5: ["022x", "x022"] }, // bajo
};
const intervalos = (cuerdas) => cuerdas.slice(1).map((m, i) => m - cuerdas[i]).join(" ");
const escrita = (trastes, corrida = 0) => trastes.map((f) => (f < 0 ? "x" : f - corrida)).join("");

// Todas las formas de tocar el acorde con esas cuerdas (MIDI, de la 6ª a la 1ª), de la más
// cómoda a la menos. Se prueba cada lugar del mástil: en cada cuerda, muda, al aire o los
// trastes del alcance de la mano cuya nota sea del acorde. Lo que no se puede pisar o no
// tiene las notas necesarias se bota, y al resto se le pone un costo.
export function posiciones(acorde, cuerdas, maximo = 12) {
  const notas = notasAcorde(acorde);
  const clases = new Set(notas.map((n) => n.clase));
  // Con cuatro cuerdas y cinco notas (ukelele) se omite la raíz: la pone el que canta o el bajo.
  const sinRaiz = !enOrden(cuerdas) && clases.size > cuerdas.length;
  const obligadas = notas.filter((n) => !n.falta && !(sinRaiz && n.clase === acorde.raiz)).map((n) => n.clase);
  const quinta = notas.find((n) => n.falta && numero(n.grado) === 5)?.clase;
  const bajo = acorde.bajo ?? acorde.raiz;
  const total = cuerdas.length;
  const conBajo = enOrden(cuerdas);
  const clasicas = (acorde.bajo ?? null) === null ? CLASICAS[intervalos(cuerdas)]?.[acorde.tipo] || [] : [];
  const pocas = clases.size === 2; // quintas: suenan 2 o 3 cuerdas
  const minimo = Math.min(total, Math.max(obligadas.length, pocas ? 3 : total >= 6 ? 4 : 3));

  const halladas = [];
  const trastes = new Array(total);

  function evaluar(inicio) {
    const suenan = [];
    for (let i = 0; i < total; i++) if (trastes[i] >= 0) suenan.push(i);
    if (suenan.length < minimo) return;
    const suena = suenan.map((i) => mod12(cuerdas[i] + trastes[i]));
    if (obligadas.some((c) => !suena.includes(c))) return;
    const digitacion = digitar(trastes);
    if (!digitacion) return;

    const { cejilla, dedos } = digitacion;
    const alAire = suenan.filter((i) => trastes[i] === 0).length;
    const pisadas = suenan.length - alAire;
    const cuantosDedos = new Set(dedos.filter(Boolean)).size;
    const maxTraste = Math.max(...trastes);
    const mudasDentro = suenan.at(-1) - suenan[0] + 1 - suenan.length;
    const mudasGraves = suenan[0];
    const mudasAgudas = total - 1 - suenan.at(-1);
    const bajoMal = conBajo && suena[0] !== bajo;
    let costo = 0;
    if (pisadas) costo += (inicio - 1) * 0.9 + [0, 0.6, 1.5, 4][maxTraste - inicio];
    costo += cuantosDedos * 0.8 + (cejilla ? 1.6 : 0) - alAire * 0.5;
    if (alAire && inicio > 3) costo += (inicio - 2) * 2; // al aire con la mano arriba: suena raro y es incómodo
    costo += mudasDentro * 5 + (pocas ? 0 : total >= 6 ? mudasGraves * 0.9 + mudasAgudas * 2 : (mudasGraves + mudasAgudas) * 5);
    // En una quinta se toca lo grave: mudas las agudas, no las de abajo.
    if (pocas) costo += suenan[0] + Math.max(0, suenan.length - 3) * 1.5;
    if (bajoMal) costo += 9;
    if (quinta !== undefined && !suena.includes(quinta)) costo += 1.5;
    if (sinRaiz && !suena.includes(acorde.raiz)) costo += 1.5;
    if (clasicas.includes(escrita(trastes)) || (cejilla && clasicas.includes(escrita(trastes, inicio)))) costo -= Math.max(1, 5.5 - inicio * 0.4);
    halladas.push({ trastes: [...trastes], dedos, cejilla, costo, bajoMal });
  }

  // cuerda por cuerda; arriba = pisadas por sobre el primer traste (la cejilla no ayuda ahí)
  function probar(i, inicio, conInicio, arriba) {
    if (i === total) { if (conInicio) evaluar(inicio); return; }
    trastes[i] = -1;
    probar(i + 1, inicio, conInicio, arriba);
    if (clases.has(mod12(cuerdas[i]))) {
      trastes[i] = 0;
      probar(i + 1, inicio, conInicio, arriba);
    }
    for (let f = inicio; f < inicio + ALCANCE; f++) {
      if (!clases.has(mod12(cuerdas[i] + f))) continue;
      const mas = arriba + (f > inicio ? 1 : 0);
      if (mas > 4) break;
      trastes[i] = f;
      probar(i + 1, inicio, conInicio || f === inicio, mas);
    }
  }
  // Todo al aire (Open G tiene un G entero sin pisar nada) y después cada lugar del mástil.
  cuerdas.forEach((m, i) => { trastes[i] = clases.has(mod12(m)) ? 0 : -1; });
  evaluar(1);
  for (let inicio = 1; inicio <= MAX_TRASTE; inicio++) probar(0, inicio, false, 0);

  halladas.sort((a, b) => a.costo - b.costo);
  // Con el bajo equivocado, solo si no hay de las otras.
  const buenas = halladas.some((p) => !p.bajoMal) ? halladas.filter((p) => !p.bajoMal) : halladas;
  // Fuera las que son otra ya elegida con menos cuerdas o con una sola distinta en el mismo lugar.
  const elegidas = [];
  for (const p of buenas) {
    if (elegidas.length >= maximo) break;
    if (!elegidas.some((q) => parecidas(p.trastes, q.trastes))) elegidas.push(p);
  }
  return elegidas.map(({ trastes: tr, dedos, cejilla }) => ({ trastes: tr, dedos, cejilla }));
}

function parecidas(a, b) {
  let distintas = 0;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i] && a[i] !== -1) distintas++;
  return distintas === 0 || (distintas === 1 && a.filter((f, i) => f !== b[i]).length <= 2);
}

// ---------- Lo que suena y cómo se llama ----------
// Notas MIDI que suenan, de la cuerda más grave a la más aguda.
export const notasQueSuenan = (trastes, cuerdas) => trastes.flatMap((f, i) => (f < 0 ? [] : [cuerdas[i] + f]));

// El nombre de una posición cualquiera, o "" si no es un acorde conocido. Se prueba cada nota
// como raíz; gana la que está en el bajo y, después, el tipo más común.
export function reconocer(trastes, cuerdas) {
  const midis = notasQueSuenan(trastes, cuerdas);
  const suenan = new Set(midis.map(mod12));
  if (suenan.size < 2) return "";
  const bajo = mod12(Math.min(...midis));
  let mejor = null;
  for (const raiz of suenan) {
    TIPOS.forEach((tipo, i) => {
      const clases = tipo.grados.map((g) => ({ clase: mod12(raiz + semitonos(g.grado)), falta: g.falta }));
      const faltan = clases.filter((c) => !suenan.has(c.clase));
      if (faltan.some((c) => !c.falta) || [...suenan].some((c) => !clases.some((x) => x.clase === c))) return;
      const costo = i + faltan.length * 6 + (raiz === bajo ? 0 : 12);
      if (!mejor || costo < mejor.costo) mejor = { costo, acorde: { raiz, tipo: tipo.id, bajo: raiz === bajo ? null : bajo } };
    });
  }
  return mejor ? nombreAcorde(mejor.acorde) : "";
}

// ---------- Acordes propios ----------
// Se guardan como [{ id, nombre, instrumento, cuerdas: [midi…], trastes: [−1…] }].
export function leerPropios(json) {
  try {
    const lista = JSON.parse(json || "[]");
    return Array.isArray(lista)
      ? lista.filter((p) => p && typeof p.id === "string" && typeof p.nombre === "string"
          && Array.isArray(p.cuerdas) && Array.isArray(p.trastes) && p.cuerdas.length === p.trastes.length
          && p.cuerdas.every(Number.isInteger) && p.trastes.every((f) => Number.isInteger(f) && f >= -1 && f <= 24))
      : [];
  } catch {
    return [];
  }
}
export const mismasCuerdas = (a, b) => a.length === b.length && a.every((m, i) => m === b[i]);
