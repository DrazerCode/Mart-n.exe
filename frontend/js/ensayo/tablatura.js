// tablatura.js: una tablatura y cómo se edita (v0.11). Sin pantalla ni audio: se prueba con node --test.
//
// Una tablatura es una lista de compases; un compás, una lista de pulsos; un pulso, lo que se toca
// de una vez:
//   { d: 8, p: true, t: true, n: [[cuerda, traste], …] }
//   d = duración (1 redonda, 2 blanca, 4 negra, 8 corchea, 16, 32), p = con puntillo, t = tresillo.
//   a: "Am7" = el nombre del acorde, que va arriba (0.10.19). r = rasgueo: "b" hacia abajo, de la
//   cuerda grave a la aguda, o "s" hacia arriba.
//   n vacío = silencio. La cuerda 0 es la más grave, como en las afinaciones.
//   Una nota puede llevar técnica (0.10.14): [cuerda, traste, "h"].
//     h = ligado a la nota siguiente de esa cuerda (hammer-on si sube, pull-off si baja)
//     s = slide a la siguiente; si en el pulso que sigue no hay otra nota, cae y se apaga
//     e = entra deslizando desde abajo
//     b1, b2, b3 = bend de ½, 1 o 1½ tonos; con r detrás (b2r), vuelve
//     v = vibrato
//     l = sigue sonando en la nota siguiente, que es la misma y no se pulsa (ligadura de duración)
//     x = apagada: un golpe sin nota. m = palm mute. d = se deja sonar hasta que la cuerda se pulsa de nuevo
//   Se juntan en este orden: x, m, d, e, bend, v y h, s o l. «b2rh» = bend con vuelta, ligado a la siguiente.
//   Para no andar mirando letras están leerTecnica() y escribirTecnica().
// Un compás puede llevar además su estructura: ver tablatura-estructura.js.
//
// Eso mismo se guarda como JSON en la columna «contenido» (internal/biblioteca/tablaturas.go).
//
// El cursor puede estar sobre un pulso o en el lugar libre que sigue al último, donde al escribir
// nace un pulso nuevo.
import { ACENTO, COMPASES, NORMAL } from "./metronomo.js";
import { heredar, leerEstructura, medidasDe, ordenDe } from "./tablatura-estructura.js";

const TECNICA = /^(x?)(m?)(d?)(e?)(?:b([123])(r?))?(v?)([hsl]?)$/;

// «b2rv» → { apagada, muda, suena, entra, bend: semitonos (0 = no), vuelta, vibra, une: "h", "s", "l" o "" }.
// null = no se entiende.
export function leerTecnica(texto) {
  const m = TECNICA.exec(texto || "");
  return m && {
    apagada: Boolean(m[1]), muda: Boolean(m[2]), suena: Boolean(m[3]),
    entra: Boolean(m[4]), bend: Number(m[5] || 0), vuelta: Boolean(m[6]), vibra: Boolean(m[7]), une: m[8],
  };
}
// Una apagada no tiene nota: de lo demás, solo puede llevar palm mute.
export const escribirTecnica = ({ apagada, muda, suena, entra, bend, vuelta, vibra, une }) => (apagada ? `x${muda ? "m" : ""}`
  : (muda ? "m" : "") + (suena ? "d" : "") + (entra ? "e" : "") + (bend ? `b${bend}${vuelta ? "r" : ""}` : "") + (vibra ? "v" : "") + (une || ""));
export const DURACIONES = [1, 2, 4, 8, 16, 32];
export const NOMBRES = { 1: "Redonda", 2: "Blanca", 4: "Negra", 8: "Corchea", 16: "Semicorchea", 32: "Fusa" };
export const TRASTE_MAXIMO = 24;
const REDONDA = 3840; // en «partes»: 960 por negra, para que tresillos y puntillos salgan enteros
const MINIMO = REDONDA / 32;
const PASOS_ATRAS = 200;
const DOS_CIFRAS = 900; // ms entre el 1 y el 2 para que sean un 12

export const partes = ({ d, p, t }) => (REDONDA / d) * (p ? 1.5 : 1) * (t ? 2 / 3 : 1);
export const partesDe = (compas) => compas.pulsos.reduce((s, x) => s + partes(x), 0);
export const capacidad = (compas) => { const [n, de] = compas.split("/").map(Number); return (REDONDA * n) / de; };

// Dónde parte cada tiempo del compás, para unir las corcheas: cada negra o, en los /8, cada acento.
export function tiemposDe(compas) {
  const [n, de] = compas.split("/").map(Number);
  const niveles = COMPASES.find((c) => c.id === compas)?.niveles || [];
  const pulso = REDONDA / de;
  return Array.from({ length: n }, (_, i) => i).filter((i) => de < 8 || !i || niveles[i] === ACENTO).map((i) => i * pulso);
}

const nombreLimpio = (a) => (typeof a === "string" ? a.trim().slice(0, 14) : "");
const pulsoLimpio = (x) => ({ d: x.d, ...(x.p ? { p: true } : {}), ...(x.t ? { t: true } : {}), ...(nombreLimpio(x.a) ? { a: nombreLimpio(x.a) } : {}), ...(x.r === "b" || x.r === "s" ? { r: x.r } : {}), n: x.n });
export const escribirContenido = (compases) => JSON.stringify(compases.map((c) => ({ ...leerEstructura(c), pulsos: c.pulsos.map(pulsoLimpio) })));

// Lo que no se entiende se descarta. Siempre hay al menos un compás.
export function leerContenido(json, cuerdas) {
  let datos = [];
  try { datos = JSON.parse(json); } catch { /* vacía */ }
  const nota = (x) => Array.isArray(x) && Number.isInteger(x[0]) && x[0] >= 0 && x[0] < cuerdas && Number.isInteger(x[1]) && x[1] >= 0 && x[1] <= TRASTE_MAXIMO;
  const limpia = ([c, f, tecnica]) => (tecnica && leerTecnica(tecnica) ? [c, f, tecnica] : [c, f]);
  const compases = (Array.isArray(datos) ? datos : []).map((c) => ({
    ...leerEstructura(c),
    pulsos: (Array.isArray(c?.pulsos) ? c.pulsos : []).filter((x) => DURACIONES.includes(x?.d))
      .map((x) => pulsoLimpio({ ...x, n: (Array.isArray(x.n) ? x.n : []).filter(nota).map(limpia) })),
  }));
  return compases.length ? compases : [{ pulsos: [] }];
}

// La nota a la que llega un ligado o un slide: la de la misma cuerda en el pulso que sigue, si es
// otro traste, o en una ligadura, si es el mismo. → { m, b, traste }, o null.
export function destinoDe(compases, m, b, cuerda) {
  const [, traste, tecnica] = compases[m].pulsos[b].n.find((x) => x[0] === cuerda) || [];
  const { une, apagada } = leerTecnica(tecnica) || {};
  if (!une || apagada) return null;
  const otro = compases[m].pulsos[b + 1] ? [m, b + 1] : [m + 1, 0];
  const nota = compases[otro[0]]?.pulsos[otro[1]]?.n.find((x) => x[0] === cuerda);
  if (!nota || leerTecnica(nota[2])?.apagada) return null;
  return (nota[1] === traste) === (une === "l") ? { m: otro[0], b: otro[1], traste: nota[1] } : null;
}

// Los acentos de fábrica de un compás (metronomo.js).
const nivelesDeFabrica = (compas) => COMPASES.find((c) => c.id === compas)?.niveles || Array.from({ length: Number(compas.split("/")[0]) }, (_, i) => (i ? NORMAL : ACENTO));

// Alarga las voces que se dejan sonar hasta que su cuerda se pulsa de nuevo. Al repetir, eso puede
// ser en la vuelta siguiente; si no, la última puede pasarse un poco del final.
const RESUENA = 4; // segundos, como mucho
function dejarSonar(pulsadas, total, repetir) {
  const proxima = new Map(); // cuerda → cuándo se pulsa de nuevo
  if (repetir) for (const { cuerda, voz } of pulsadas) if (!proxima.has(cuerda)) proxima.set(cuerda, voz.s + total);
  for (const { cuerda, voz } of [...pulsadas].reverse()) {
    const { suena } = voz;
    delete voz.suena;
    if (suena) {
      const dura = voz.tramos.reduce((s, x) => s + x.dura, 0);
      const hasta = Math.min(proxima.get(cuerda) ?? total + 2, voz.s + Math.max(dura, RESUENA));
      voz.tramos.at(-1).dura += Math.max(0, hasta - voz.s - dura);
    }
    proxima.set(cuerda, voz.s);
  }
}

// Rasgueo: cada cuerda entra un poco después de la otra. Segundos entre cuerda y cuerda; en un pulso
// muy corto se aprieta, para que alcance a sonar. Valor elegido de oído por Martin (28-12-2026).
export const RASGUEO = { separa: 0.02 };
function entradas({ n, r }, dura) {
  if (!r || n.length < 2) return () => 0;
  const separa = Math.min(RASGUEO.separa, (dura * 0.4) / (n.length - 1));
  const orden = n.map((x) => x[0]).sort((x, y) => (r === "b" ? x - y : y - x));
  return (cuerda) => orden.indexOf(cuerda) * separa;
}

// Cuándo suena cada pulso, en segundos. bpm cuenta negras. Un compás a medio escribir dura entero,
// y uno pasado, lo que tenga.
//   tramo { de, a }: solo esos compases (incluidos). Sin él, todo hasta el último con algo escrito.
//   repetir: el último compás también dura entero, para que la vuelta calce.
//   velocidad: 0,5 = a la mitad, también donde el tempo cambia.
//   nivelesDe(compas): los acentos del metrónomo, si no son los de fábrica.
// Las repeticiones se tocan, salvo dentro de un tramo: ahí los compases van uno tras otro.
//
// Devuelve eventos, uno por pulso: { s, dura, m, b, pasada, notas }; pasada = cuántas veces antes
// sonó ese compás. Además voces, lo que hace la cuerda: una nota, o varias unidas por ligados y
// slides, que se pulsan una sola vez: { s, tramos: [{ nota, dura, union, bend, vuelta, vibra, muda,
// apagada }], entra, cae }. union = cómo se llega ("h", "s" o "l"; null en la primera); entra y cae
// = cuántos trastes se desliza al empezar y al terminar. Y golpes, los del metrónomo.
export function guionDe({ compases, cuerdas, compas, bpm }, { tramo = null, repetir = false, velocidad = 1, nivelesDe = nivelesDeFabrica } = {}) {
  const medidas = medidasDe(compases, { compas, bpm });
  const ultimo = compases.findLastIndex((c) => c.pulsos.length || c.cierra);
  const orden = tramo ? Array.from({ length: tramo.a - tramo.de + 1 }, (_, i) => tramo.de + i) : ordenDe(compases.slice(0, ultimo + 1));
  const eventos = [], golpes = [];
  const pulsadas = []; // { cuerda, voz }, en orden
  const abiertas = new Map(); // «lugar en el orden|pulso|cuerda» de destino → la voz que llega ahí
  const pasadas = new Map();
  let inicio = 0; // segundos
  orden.forEach((m, k) => {
    const c = compases[m];
    const medida = medidas[m];
    const porParte = 60 / (medida.bpm * velocidad) / (REDONDA / 4);
    const pasada = pasadas.get(m) || 0;
    pasadas.set(m, pasada + 1);
    const escrito = partesDe(c);
    const entero = tramo || repetir || k < orden.length - 1;
    const largo = entero ? Math.max(escrito, capacidad(medida.compas)) : escrito;
    let en = 0;
    c.pulsos.forEach((x, b) => {
      const pulso = inicio + en * porParte;
      const largoPulso = partes(x) * porParte;
      const entraEn = entradas(x, largoPulso);
      eventos.push({ s: pulso, dura: largoPulso, m, b, pasada, notas: x.n.map(([cuerda, traste]) => cuerdas[cuerda] + traste) });
      for (const [cuerda, traste, tecnica] of x.n) {
        const { apagada, muda, suena, entra, bend, vuelta, vibra, une } = leerTecnica(tecnica);
        const s = pulso + entraEn(cuerda);
        const dura = largoPulso - entraEn(cuerda);
        const tramoVoz = { nota: cuerdas[cuerda] + traste, dura, union: null, bend, vuelta, vibra, muda, apagada };
        const viene = abiertas.get(`${k}|${b}|${cuerda}`);
        let voz = viene?.voz;
        if (voz) {
          // Si el compás anterior quedó a medio escribir, la nota sigue hasta aquí.
          voz.tramos.at(-1).dura = s - viene.s;
          voz.tramos.push({ ...tramoVoz, union: viene.union });
        } else pulsadas.push({ cuerda, voz: voz = { s, tramos: [tramoVoz], entra: entra ? Math.min(3, traste) : 0, cae: 0 } });
        voz.suena = suena;
        const va = destinoDe(compases, m, b, cuerda);
        // En una repetición, lo que sigue en el papel puede no ser lo que sigue al tocar.
        const kDestino = !va ? -1 : va.m === m ? k : orden[k + 1] === va.m ? k + 1 : -1;
        if (kDestino >= 0) abiertas.set(`${kDestino}|${va.b}|${cuerda}`, { voz, s, union: une });
        else if (une === "s" && !va) voz.cae = Math.min(5, traste);
      }
      en += partes(x);
    });
    const niveles = nivelesDe(medida.compas);
    const pulsoDelCompas = REDONDA / Number(medida.compas.split("/")[1]);
    for (let i = 0; i * pulsoDelCompas < largo; i++) golpes.push({ s: inicio + i * pulsoDelCompas * porParte, nivel: niveles[i % niveles.length] });
    inicio += largo * porParte;
  });
  dejarSonar(pulsadas, inicio, repetir);
  return { eventos, voces: pulsadas.map((x) => x.voz), golpes, total: inicio };
}

// Un compás de golpes antes de empezar, siempre con los acentos de fábrica: si Martin calló
// pulsos en el Metrónomo, la cuenta igual se oye.
export function entradaDe({ compas, bpm }) {
  const pulso = (60 / bpm) * (4 / Number(compas.split("/")[1]));
  const niveles = nivelesDeFabrica(compas);
  return { golpes: niveles.map((nivel, i) => ({ s: i * pulso, nivel })), total: niveles.length * pulso, pulso };
}

// El segundo del guion «a» donde está lo mismo que en ese segundo del guion «de»: al cambiar la
// velocidad o el tramo mientras suena. Si ya no está, el principio.
export function mismoLugar(de, a, segundo) {
  const e = de.eventos[eventoEn(de.eventos, segundo)];
  const igual = (x) => x.m === e.m && x.b === e.b;
  const otro = e && (a.eventos.find((x) => igual(x) && x.pasada === e.pasada) || a.eventos.find(igual));
  if (!otro) return 0;
  const s = otro.s + ((segundo - e.s) / e.dura) * otro.dura;
  return s < a.total ? s : 0;
}

// El evento que va en un segundo (−1 = ninguno todavía).
export function eventoEn(eventos, segundo) {
  let a = 0, z = eventos.length;
  while (a < z) { const k = (a + z) >> 1; if (eventos[k].s <= segundo) a = k + 1; else z = k; }
  return a - 1;
}

export class Editor {
  #atras = [];
  #adelante = [];
  #cifra = null; // la última escrita: { cuando, m, b, c }

  // datos: { cuerdas, afinacion, compas, contenido }
  constructor({ cuerdas, afinacion, compas, contenido }) {
    this.cuerdas = cuerdas;
    this.afinacion = afinacion;
    this.compas = compas;
    this.compases = leerContenido(contenido, cuerdas.length);
    this.cursor = { m: 0, b: 0, c: cuerdas.length - 1 }; // la más aguda, arriba
    this.duracion = { d: 4, p: false, t: false };
    this.#seguirDuracion();
  }

  get pulsos() { return this.compases[this.cursor.m].pulsos; }
  get pulso() { return this.pulsos[this.cursor.b] || null; }
  get contenido() { return escribirContenido(this.compases); }
  get puedeDeshacer() { return this.#atras.length > 0; }
  get puedeRehacer() { return this.#adelante.length > 0; }
  // El compás que rige en uno: el último cambio antes de él o, si no hay, el de la tablatura.
  compasEn(m) {
    for (let i = m; i >= 0; i--) if (this.compases[i].compas) return this.compases[i].compas;
    return this.compas;
  }
  libre(m) { return capacidad(this.compasEn(m)) - partesDe(this.compases[m]); }
  haySitio(m) { return this.libre(m) >= MINIMO; }

  // ---------- Deshacer ----------
  #foto() { return JSON.stringify({ compases: this.compases, cuerdas: this.cuerdas, afinacion: this.afinacion, compas: this.compas }); }
  #volverA({ foto, cursor }) { Object.assign(this, JSON.parse(foto)); this.cursor = { ...cursor }; this.#encajar(); }
  // Hace un cambio y lo anota. Devuelve si algo cambió. junto = parte del cambio anterior.
  #cambiar(hacer, { junto = false } = {}) {
    const foto = this.#foto();
    const cursor = { ...this.cursor };
    this.#cifra = null;
    hacer();
    this.#encajar();
    if (this.#foto() === foto) return false;
    if (!junto) this.#atras = [...this.#atras, { foto, cursor }].slice(-PASOS_ATRAS);
    this.#adelante = [];
    return true;
  }
  #paso(de, a) {
    if (!de.length) return false;
    a.push({ foto: this.#foto(), cursor: { ...this.cursor } });
    this.#volverA(de.pop());
    this.#cifra = null;
    return true;
  }
  deshacer() { return this.#paso(this.#atras, this.#adelante); }
  rehacer() { return this.#paso(this.#adelante, this.#atras); }

  // ---------- Moverse ----------
  // Deja el cursor en un lugar que existe.
  #encajar() {
    const k = this.cursor;
    k.m = Math.max(0, Math.min(k.m, this.compases.length - 1));
    const n = this.pulsos.length;
    k.b = Math.max(0, Math.min(k.b, this.haySitio(k.m) || !n ? n : n - 1));
    k.c = Math.max(0, Math.min(k.c, this.cuerdas.length - 1));
    this.#seguirDuracion();
  }
  // Sobre un pulso, la duración elegida es la suya; en un lugar libre sigue la última.
  #seguirDuracion() {
    if (this.pulso) this.duracion = { d: this.pulso.d, p: Boolean(this.pulso.p), t: Boolean(this.pulso.t) };
  }
  ir(m, b, c = this.cursor.c) {
    this.cursor = { m, b, c };
    this.#cifra = null;
    this.#encajar();
  }
  // Devuelve true si además agregó un compás: → al final del último, si tiene algo.
  mover(hacia) {
    const { m, b, c } = this.cursor;
    if (hacia === "arriba") this.ir(m, b, c + 1);
    else if (hacia === "abajo") this.ir(m, b, c - 1);
    else if (hacia === "inicio") this.ir(m, 0);
    else if (hacia === "fin") this.ir(m, this.pulsos.length);
    else if (hacia === "izquierda") {
      if (b > 0) this.ir(m, b - 1);
      else if (m > 0) this.ir(m - 1, Math.max(0, this.compases[m - 1].pulsos.length - 1));
    } else if (b < this.pulsos.length - 1 || (b === this.pulsos.length - 1 && this.haySitio(m))) this.ir(m, b + 1);
    else if (m < this.compases.length - 1) this.ir(m + 1, 0);
    else if (this.pulsos.length) return this.agregarCompas();
    return false;
  }

  // ---------- Escribir ----------
  // Un pulso nuevo con la duración elegida o, si no cabe, la más larga que quepa.
  #pulsoNuevo() {
    const libre = this.libre(this.cursor.m);
    if (partes(this.duracion) <= libre) return pulsoLimpio({ ...this.duracion, n: [] });
    return { d: DURACIONES.find((d) => partes({ d }) <= libre) || 32, n: [] };
  }
  #asegurarPulso() {
    if (!this.pulso) this.pulsos.push(this.#pulsoNuevo());
    return this.pulso;
  }
  escribirCifra(cifra, ahora = Date.now()) {
    const { m, b, c } = this.cursor;
    const u = this.#cifra;
    const antes = u && ahora - u.cuando < DOS_CIFRAS && u.m === m && u.b === b && u.c === c ? this.pulso.n.find((x) => x[0] === c)?.[1] : undefined;
    const junto = antes > 0 && antes * 10 + cifra <= TRASTE_MAXIMO;
    const traste = junto ? antes * 10 + cifra : cifra;
    const cambio = this.#cambiar(() => {
      const x = this.#asegurarPulso();
      // Corregir el traste no quita la técnica, salvo que estuviera apagada.
      const antes = leerTecnica(x.n.find((y) => y[0] === c)?.[2]);
      const tecnica = escribirTecnica({ ...antes, apagada: false });
      x.n = [...x.n.filter((y) => y[0] !== c), [c, traste, ...(tecnica ? [tecnica] : [])]].sort((y, z) => y[0] - z[0]);
    }, { junto });
    this.#cifra = junto ? null : { cuando: ahora, m, b, c };
    return cambio;
  }
  silencio() { return this.#cambiar(() => { const x = this.#asegurarPulso(); x.n = []; delete x.r; }); }

  // ---------- Acordes y rasgueo ----------
  // Pone un acorde en el pulso del cursor: su nombre y, si vienen trastes (−1 = no se toca), sus
  // notas en vez de las que haya.
  ponerAcorde(nombre, trastes = null) {
    if (!trastes && !this.pulso) return false;
    return this.#cambiar(() => {
      const x = this.#asegurarPulso();
      if (trastes) x.n = trastes.flatMap((f, c) => (f < 0 || f > TRASTE_MAXIMO ? [] : [[c, f]]));
      if (nombre) x.a = nombreLimpio(nombre); else delete x.a;
    });
  }
  // La forma que hay en el pulso, como la entiende el diccionario: un traste por cuerda, o −1.
  get trastes() {
    return this.cuerdas.map((_, c) => { const n = this.pulso?.n.find((x) => x[0] === c); return n && !leerTecnica(n[2]).apagada ? n[1] : -1; });
  }
  // hacia: "b" (abajo) o "s" (arriba). En el pulso o, si se pasa un tramo { de, a }, en todos los suyos
  // con más de una nota. Si todos lo tenían, se quita. En un lugar libre repite el pulso anterior con
  // ese rasgueo y avanza: así un ritmo se marca de corrido, ↓ ↓ ↑ ↓ ↑.
  rasguear(hacia, tramo = null) {
    if (!tramo && !this.pulso) return this.repetirPulso(hacia);
    const pulsos = (tramo ? this.compases.slice(tramo.de, tramo.a + 1).flatMap((c) => c.pulsos) : [this.pulso]).filter((x) => x?.n.length > 1);
    if (!pulsos.length) return false;
    const quita = pulsos.every((x) => x.r === hacia);
    return this.#cambiar(() => pulsos.forEach((x) => { if (quita) delete x.r; else x.r = hacia; }));
  }
  // Escribe aquí lo mismo que en el pulso anterior y avanza: para repetir un acorde. El nombre no se
  // copia, porque ya está escrito. hacia: el rasgueo, si es otro.
  repetirPulso(hacia = null) {
    const { m, b } = this.cursor;
    const antes = b ? this.pulsos[b - 1] : this.compases[m - 1]?.pulsos.at(-1);
    if (!antes?.n.length || (hacia && antes.n.length < 2)) return false;
    const cambio = this.#cambiar(() => {
      const x = this.#asegurarPulso();
      x.n = antes.n.map(([c, f, t]) => { const texto = escribirTecnica({ ...leerTecnica(t), une: "" }); return [c, f, ...(texto ? [texto] : [])]; });
      if (hacia || antes.r) x.r = hacia || antes.r;
    });
    this.mover("derecha");
    return cambio;
  }
  // que: { d } | { p } | { t }. En un lugar libre vale para lo próximo que se escriba.
  ponerDuracion(que) {
    const nueva = { ...this.duracion, ...que };
    const cambio = this.#cambiar(() => {
      if (this.pulso) this.pulsos[this.cursor.b] = pulsoLimpio({ ...this.pulso, ...nueva });
    });
    this.duracion = nueva;
    return cambio;
  }
  // paso 1 = más corta, −1 = más larga
  pasarDuracion(paso) {
    const d = DURACIONES[DURACIONES.indexOf(this.duracion.d) + paso];
    return d ? this.ponerDuracion({ d }) : false;
  }
  get nota() { return this.pulso?.n.find((x) => x[0] === this.cursor.c) || null; }
  // Cambia la técnica de la nota del cursor. cambio(tecnica) recibe la de ahora y devuelve lo que cambia.
  #ponerTecnica(cambio) {
    const { nota } = this;
    if (!nota) return false;
    return this.#cambiar(() => {
      const antes = leerTecnica(nota[2]);
      if (antes.apagada && !("apagada" in cambio(antes))) return; // no tiene nota que ligar ni estirar
      const texto = escribirTecnica({ ...antes, ...cambio(antes) });
      nota.splice(2, 1, ...(texto ? [texto] : []));
    });
  }
  // que: "m" (palm mute) o "d" (dejar sonar). Va en todas las notas del pulso o, si se pasa un tramo
  // { de, a }, en las de esos compases. Si todas lo tenían, se quita. No van juntas.
  alternarMarca(que, tramo = null) {
    const pulsos = tramo ? this.compases.slice(tramo.de, tramo.a + 1).flatMap((c) => c.pulsos) : [this.pulso].filter(Boolean);
    const notas = pulsos.flatMap((x) => x.n).filter((n) => que === "m" || !leerTecnica(n[2]).apagada);
    if (!notas.length) return false;
    const pone = !notas.every((n) => leerTecnica(n[2])[que === "m" ? "muda" : "suena"]);
    return this.#cambiar(() => notas.forEach((n) => {
      const texto = escribirTecnica({ ...leerTecnica(n[2]), muda: que === "m" && pone, suena: que === "d" && pone });
      n.splice(2, 1, ...(texto ? [texto] : []));
    }));
  }
  // Apaga la nota del cursor, o la devuelve. Si no hay nota, escribe una apagada.
  alternarApagada() {
    if (this.nota) return this.#ponerTecnica((t) => ({ apagada: !t.apagada }));
    return this.#cambiar(() => {
      const x = this.#asegurarPulso();
      x.n = [...x.n, [this.cursor.c, 0, "x"]].sort((y, z) => y[0] - z[0]);
    });
  }
  // Las notas del pulso anterior siguen sonando en este, sin pulsarse. Si ya era así, las separa.
  // En un lugar libre crea el pulso. Una cuerda que aquí tiene otra nota se deja como está.
  unirConAnterior() {
    const { m, b } = this.cursor;
    const antes = b ? this.pulsos[b - 1] : this.compases[m - 1]?.pulsos.at(-1);
    const notas = (antes?.n || []).filter((n) => !leerTecnica(n[2]).apagada);
    if (!notas.length) return false;
    const lugar = b ? [m, b - 1] : [m - 1, this.compases[m - 1].pulsos.length - 1];
    const aqui = (c) => this.pulso?.n.find((x) => x[0] === c);
    const libres = notas.filter(([c, f]) => !aqui(c) || (aqui(c)[1] === f && !leerTecnica(aqui(c)[2]).apagada));
    if (!libres.length) return false;
    const unidas = libres.every((n) => leerTecnica(n[2]).une === "l" && destinoDe(this.compases, ...lugar, n[0]));
    return this.#cambiar(() => {
      const x = this.#asegurarPulso();
      for (const n of libres) {
        const texto = escribirTecnica({ ...leerTecnica(n[2]), une: unidas ? "" : "l" });
        n.splice(2, 1, ...(texto ? [texto] : []));
        if (!x.n.some((y) => y[0] === n[0])) x.n = [...x.n, [n[0], n[1]]].sort((y, z) => y[0] - z[0]);
      }
    });
  }
  // ¿La nota de esta cuerda viene sonando del pulso anterior?
  vieneUnida(m = this.cursor.m, b = this.cursor.b, c = this.cursor.c) {
    const lugar = b ? [m, b - 1] : [m - 1, (this.compases[m - 1]?.pulsos.length || 0) - 1];
    const nota = this.compases[lugar[0]]?.pulsos[lugar[1]]?.n.find((x) => x[0] === c);
    return Boolean(nota) && leerTecnica(nota[2]).une === "l" && destinoDe(this.compases, ...lugar, c) !== null;
  }
  // que: "h" (ligado), "s" (slide), "e" (entrar deslizando) o "v" (vibrato). La pone o, si ya la
  // tenía, la quita. Un ligado y un slide no van juntos, y un slide tampoco con un bend. Se puede
  // poner antes de escribir la nota que sigue.
  alternarTecnica(que) {
    return this.#ponerTecnica((t) => {
      if (que === "e") return { entra: !t.entra };
      if (que === "v") return { vibra: !t.vibra };
      const une = t.une === que ? "" : que;
      return { une, ...(une === "s" ? { bend: 0, vuelta: false } : {}) };
    });
  }
  // bend: semitonos (0 = quitarlo).
  ponerBend(bend) { return this.#ponerTecnica((t) => ({ bend, vuelta: bend > 0 && t.vuelta, une: bend && t.une === "s" ? "" : t.une })); }
  // La tecla B: 1 tono, ½, 1½ y ninguno. El de un tono es el más común.
  pasarBend() { return this.ponerBend({ 0: 2, 2: 1, 1: 3, 3: 0 }[leerTecnica(this.nota?.[2])?.bend ?? 0]); }
  // Con vuelta o sin ella; si no había bend, pone uno de un tono.
  alternarVuelta() { return this.#ponerTecnica((t) => ({ bend: t.bend || 2, vuelta: !(t.bend && t.vuelta), une: t.une === "s" ? "" : t.une })); }
  // Supr: la nota de esta cuerda; si es un silencio, el pulso entero.
  borrarNota() {
    const x = this.pulso;
    if (!x) return false;
    if (!x.n.length) return this.#cambiar(() => { this.pulsos.splice(this.cursor.b, 1); });
    return this.#cambiar(() => { x.n = x.n.filter((y) => y[0] !== this.cursor.c); });
  }
  // Retroceso: el pulso entero o, en un lugar libre, el anterior. En un compás vacío, el compás.
  borrarPulso() {
    const { m, b } = this.cursor;
    if (!this.pulsos.length) {
      if (this.compases.length === 1) return false;
      return this.#cambiar(() => {
        heredar(this.compases, m);
        this.compases.splice(m, 1);
        if (m) this.cursor = { ...this.cursor, m: m - 1, b: this.compases[m - 1].pulsos.length };
      });
    }
    const cual = this.pulso ? b : b - 1;
    return this.#cambiar(() => { this.pulsos.splice(cual, 1); this.cursor.b = cual; });
  }
  insertarPulso() {
    return this.#cambiar(() => { this.pulsos.splice(this.cursor.b, 0, pulsoLimpio({ ...this.duracion, n: [] })); });
  }
  agregarCompas() {
    return this.#cambiar(() => {
      this.compases.splice(this.cursor.m + 1, 0, { pulsos: [] });
      this.cursor = { ...this.cursor, m: this.cursor.m + 1, b: 0 };
    });
  }
  // Pega compases después del actual o, si no hay nada escrito, en vez de lo que hay.
  insertarCompases(nuevos) {
    const vacia = this.compases.every((c) => !c.pulsos.length);
    return this.#cambiar(() => {
      this.compases.splice(vacia ? 0 : this.cursor.m + 1, vacia ? this.compases.length : 0, ...structuredClone(nuevos));
      this.cursor = { ...this.cursor, m: vacia ? 0 : this.cursor.m + 1, b: 0 };
    });
  }
  borrarCompas() {
    return this.#cambiar(() => {
      if (this.compases.length === 1) this.compases = [{ pulsos: [] }];
      else {
        heredar(this.compases, this.cursor.m);
        this.compases.splice(this.cursor.m, 1);
      }
      this.cursor.b = 0;
    });
  }

  // ---------- Compás y afinación ----------
  // Desde el compás del cursor hasta el próximo cambio. En el primero, es el de la tablatura.
  ponerCompas(compas) {
    const { m } = this.cursor;
    return this.#cambiar(() => {
      if (!m) { this.compas = compas; delete this.compases[0].compas; }
      else if (this.compasEn(m - 1) === compas) delete this.compases[m].compas;
      else this.compases[m].compas = compas;
    });
  }

  // ---------- Estructura (tablatura-estructura.js) ----------
  get estructura() { return leerEstructura(this.compases[this.cursor.m]); }
  // Cambia lo que lleva el compás del cursor. Un valor vacío lo quita.
  ponerEstructura(cambios) {
    return this.#cambiar(() => {
      const c = this.compases[this.cursor.m];
      const { pulsos } = c;
      this.compases[this.cursor.m] = { ...leerEstructura({ ...c, ...cambios }), pulsos };
    });
  }
  // Los compases de un tramo { de, a } se tocan tantas veces.
  repetirTramo({ de, a }, veces = 2) {
    return this.#cambiar(() => {
      for (let m = de; m <= a; m++) { delete this.compases[m].abre; delete this.compases[m].cierra; }
      this.compases[de].abre = true;
      this.compases[a].cierra = veces;
    });
  }
  // Los trastes se quedan. Si cambia la cantidad de cuerdas, se calza desde la más aguda (la 1ª).
  // Devuelve cuántas notas quedaron sin cuerda.
  ponerAfinacion({ nombre, cuerdas }) {
    const corre = cuerdas.length - this.cuerdas.length;
    let fuera = 0;
    this.#cambiar(() => {
      if (corre) {
        for (const x of this.compases.flatMap((c) => c.pulsos)) {
          const quedan = x.n.map(([c, ...resto]) => [c + corre, ...resto]).filter(([c]) => c >= 0);
          fuera += x.n.length - quedan.length;
          x.n = quedan;
        }
      }
      this.cuerdas = [...cuerdas];
      this.afinacion = nombre;
      this.cursor.c += corre;
    });
    return fuera;
  }
}
