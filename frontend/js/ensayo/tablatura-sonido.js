// tablatura-sonido.js: tocar una tablatura (v0.11), con el sonido de cuerda del Afinador (cuerda.js).
//
// Igual que el Metrónomo: no se lanza nota por nota con un temporizador, que se atrasa. Se arma el
// audio completo, con cada nota en su muestra exacta, y va como WAV en un <audio>; el cursor sale
// de su reloj. Con la música en un parlante de red, va por el motor.
//
// Lo que se oye son tres partes pegadas, sin huecos: la cuenta de entrada (si se pidió), la tablatura
// desde donde se parte y, si se repite, la vuelta entera una y otra vez. El metrónomo va dentro del
// mismo audio: no se puede correr.
import { frecuencia } from "./afinaciones.js";
import { cabeceraWav, muestrasCuerda } from "./cuerda.js";
import { SILENCIO, muestrasGolpe } from "./metronomo.js";

const MAS_LARGA = 4;     // segundos que suena una cuerda, como mucho
const APAGAR = 0.04;     // lo que tarda en callarse al terminar su duración
const VOLUMEN = 0.4;     // de cada nota: caben varias a la vez
const LARGA = 240;       // desde aquí (segundos), la mitad de muestras: ocupa menos memoria
const COLA = 0.3;        // después de la última nota
const HORA = 3600;       // cuánto se repite una vuelta, como el Metrónomo

export const tasaPara = (total) => (total > LARGA ? 22050 : 44100);

// ---------- Ligados y slides ----------
// Una voz se pulsa una sola vez. En un ligado la cuerda ya viene vibrando y solo cambia de altura:
// la nota nueva parte con el ataque ya pasado, sin púa, y releva a la anterior en un instante. Se le
// suma un golpecito, el del dedo que cae en el traste o que suelta la cuerda. En un slide es la
// misma vibración que cambia de altura: se lee la cuerda más rápido o más lento, como una cinta.
// Valores elegidos de oído por Martin (28-12-2026).
export const LIGADO = {
  salta: 0.025,   // segundos de ataque que se saltan
  releva: 0.008,  // lo que toma pasar de una nota a la otra
  separa: 0.012,  // la anterior se corta un poco antes, para que cada nota se despegue
  volumen: 1.25,
  sostiene: 1.6,  // cuánto se frena el apagado, por segundo (0 = nada); hasta el doble de volumen
  golpe: 1.5,     // volumen del dedo (0 = ninguno)
  dedo: 0.08,     // cuánto dura ese golpe
};
const POR_TRASTE = 0.045;  // segundos que toma pasar cada traste
const CAIDA = 0.22;        // lo que dura un slide que cae y se apaga
// Bend: la cuerda se estira, así que la altura sube pareja y sin escalones.
export const BEND = {
  espera: 0.05,    // segundos que suena la nota antes de empezar a estirar
  sube: 0.16,      // lo que toma llegar, más «porSemi» por cada semitono
  porSemi: 0.03,
};
// Vibrato: en la guitarra también se estira la cuerda, así que va de la nota hacia arriba y vuelve.
// En un bend, de la altura alcanzada hacia abajo. Ancho y velocidad elegidos de oído por Martin (28-12-2026).
export const VIBRATO = {
  espera: 0.12,    // segundos antes de empezar
  crece: 0.18,     // lo que tarda en llegar a su ancho
  porSegundo: 5.4, // vueltas
  ancho: 0.45,     // semitonos
};

// Cuánto tarda en deslizarse tantos trastes, sin comerse más de la mitad de la nota.
const deslizar = (trastes, dura) => Math.min(dura * 0.5, 0.05 + POR_TRASTE * Math.abs(trastes));
// La mano pasa por los trastes: la altura sube casi por escalones, no pareja como una sirena.
const escalon = (x) => { const k = Math.floor(x); return k + Math.max(0, Math.min(1, (x - k - 0.3) / 0.4)); };

// Separa una voz donde hay ligados: [{ s, suave, releva, dura,
// notas: [{ en, nota, dura, bend, vuelta, vibra }], entra, cae }].
// Lo que queda en cada parte son solo slides. suave = llega por ligado; releva = de ella sale uno.
export function partesDeVoz({ s, tramos, entra = 0, cae = 0 }) {
  const partes = [];
  let en = s;
  tramos.forEach(({ dura, union, ...nota }, i) => {
    if (union === "l" && !seEstira(nota)) { // la misma nota, que sigue
      partes.at(-1).notas.at(-1).dura += dura;
      partes.at(-1).dura += dura;
      en += dura;
      return;
    }
    if (union === "h") partes.at(-1).releva = true;
    if (union !== "s" && union !== "l") partes.push({ s: en, releva: false, suave: union === "h", dura: 0, notas: [], entra: i ? 0 : entra, cae: 0 });
    const u = partes.at(-1);
    u.notas.push({ ...nota, en: u.dura, dura });
    u.dura += dura;
    en += dura;
  });
  partes.at(-1).cae = cae;
  return partes;
}

const suave = (x) => { const v = Math.max(0, Math.min(1, x)); return v * v * (3 - 2 * v); };

// Cuánto estiran la cuerda el bend y el vibrato de una nota, en semitonos; t = desde que empezó.
export function estiraEn(t, { dura, bend = 0, vuelta = false, vibra = false }) {
  let altura = 0;
  if (bend) {
    // En una nota corta todo se aprieta: subir toma como mucho un tercio, y volver, otro.
    const sube = Math.min(dura / 3, BEND.sube + BEND.porSemi * bend);
    const espera = Math.min(dura / 10, BEND.espera);
    altura = bend * suave((t - espera) / sube);
    if (vuelta) altura *= 1 - suave((t - Math.max(espera + sube, dura * 0.5)) / sube);
  }
  if (vibra) {
    const desde = Math.min(dura / 4, VIBRATO.espera) + (bend ? Math.min(dura / 3, BEND.sube) : 0);
    const ola = (1 - Math.cos(2 * Math.PI * VIBRATO.porSegundo * (t - desde))) / 2;
    if (t > desde) altura += (bend && !vuelta ? -1 : 1) * VIBRATO.ancho * suave((t - desde) / VIBRATO.crece) * ola;
  }
  return altura;
}
const seEstira = (n) => Boolean(n.bend || n.vibra);

// ---------- Mano derecha ----------
// Palm mute: el canto de la mano apoyado en las cuerdas. Suena opaca y se apaga rápido.
// Valores elegidos de oído por Martin (28-12-2026).
export const PALMA = {
  brillo: 0.16,
  dura: 0.16,      // segundos en apagarse a un tercio
  volumen: 1.35,
};
// Apagada (x): la mano izquierda apenas toca la cuerda y casi no hay nota, solo el golpe.
export const APAGADA = { brillo: 0.3, dura: 0.022, volumen: 1.1 };

// La altura en un momento de una parte, en semitonos sobre su primera nota.
export function alturaEn(t, { notas, dura, entra, cae }) {
  const base = notas[0].nota;
  let i = notas.length - 1;
  while (i && t < notas[i].en) i--;
  let altura = notas[i].nota - base + (seEstira(notas[i]) ? estiraEn(t - notas[i].en, notas[i]) : 0);
  const sigue = notas[i + 1];
  if (sigue) { // el slide termina justo cuando empieza la nota que sigue
    const salto = sigue.nota - notas[i].nota;
    const tarda = deslizar(salto, sigue.en - notas[i].en);
    const va = (t - (sigue.en - tarda)) / tarda;
    if (va > 0) altura += Math.sign(salto) * escalon(Math.abs(salto) * va);
  }
  if (entra) {
    const tarda = Math.min(deslizar(entra, notas[1]?.en ?? dura), 0.16);
    if (t < tarda) altura -= entra - escalon(entra * (t / tarda));
  }
  if (cae) {
    const tarda = Math.min(CAIDA, (dura - notas.at(-1).en) * 0.6);
    const va = (t - (dura - tarda)) / tarda;
    if (va > 0) altura -= escalon(cae * va);
  }
  return altura;
}

// Lee la cuerda (muestras de la primera nota) siguiendo la altura.
function doblar(cuerda, parte, muestras, tasa, desde = 0) {
  const datos = new Float32Array(muestras);
  let pos = desde, razon = 1;
  for (let i = 0; i < muestras; i++) {
    if (i % 32 === 0) razon = 2 ** (alturaEn(i / tasa, parte) / 12); // cada 0,7 ms basta
    const k = Math.floor(pos);
    if (k + 1 >= cuerda.length) break;
    datos[i] = cuerda[k] + (cuerda[k + 1] - cuerda[k]) * (pos - k);
    pos += razon;
  }
  if (parte.cae) { // se va apagando mientras cae
    const n = Math.min(muestras, Math.round(CAIDA * tasa));
    for (let i = 0; i < n; i++) datos[muestras - 1 - i] *= Math.min(1, (i / n) * 1.3);
  }
  return datos;
}

// Los golpes de un metrónomo { sonido, volumen } sumados en su lugar. Lo que se pasa del final
// sigue al principio.
function sumarGolpes(datos, golpes, { sonido, volumen }, tasa) {
  const hechos = new Map();
  for (const { s, nivel } of golpes) {
    if (nivel === SILENCIO) continue;
    if (!hechos.has(nivel)) hechos.set(nivel, muestrasGolpe(sonido, nivel, tasa));
    const inicio = Math.round(s * tasa);
    hechos.get(nivel).forEach((v, k) => { datos[(inicio + k) % datos.length] += v * volumen; });
  }
}
const limitar = (datos) => {
  let max = 0;
  for (let i = 0; i < datos.length; i++) max = Math.max(max, Math.abs(datos[i]));
  if (max > 0.9) for (let i = 0; i < datos.length; i++) datos[i] *= 0.9 / max;
  return datos;
};

export function mezclarEntrada({ golpes, total }, metronomo, tasa = 44100) {
  const datos = new Float32Array(Math.round(total * tasa));
  sumarGolpes(datos, golpes, metronomo, tasa);
  return limitar(datos);
}

const vocesDe = (eventos) => eventos.flatMap((e) => e.notas.map((nota) => ({ s: e.s, tramos: [{ nota, dura: e.dura, union: null }] })));

// Todas las notas en un solo audio. repetir = que el final calce con el principio (sin él, queda
// una cola de silencio). metronomo = { sonido, volumen }, o null. respirar() se llama entre notas:
// deja que la pantalla se mueva, y si devuelve false se abandona (y se devuelve null).
export async function mezclar({ eventos, voces = vocesDe(eventos), golpes = [], total }, { tasa = 44100, la = 440, repetir = false, metronomo = null, respirar = async () => true } = {}) {
  const datos = new Float32Array(repetir ? Math.max(1, Math.round(total * tasa)) : Math.ceil((Math.max(total, ...voces.map((v) => v.s + v.tramos.reduce((s, x) => s + x.dura, 0))) + COLA) * tasa));
  const partes = voces.flatMap(partesDeVoz).sort((x, y) => x.s - y.s);
  // Cada cuerda pulsada se calcula una vez, tan larga como el uso más largo. Al subir deslizando se
  // gasta más rápido: por eso cuenta lo más agudo a lo que llega.
  // Con la palma o apagada, la cuerda es otra: más opaca.
  const toqueDe = (p) => (p.notas[0].apagada ? APAGADA : p.notas[0].muda ? PALMA : null);
  const clave = (p) => `${p.notas[0].nota}|${toqueDe(p)?.brillo ?? ""}`;
  const pide = (p) => Math.min(MAS_LARGA, p.dura) * 2 ** (Math.max(0, ...p.notas.map((x) => x.nota - p.notas[0].nota + (x.bend || 0) + (x.vibra ? VIBRATO.ancho : 0))) / 12);
  const largos = new Map();
  for (const p of partes) largos.set(clave(p), Math.max(largos.get(clave(p)) || 0, pide(p)));
  const cuerdas = new Map();
  const apagar = Math.round(APAGAR * tasa);
  for (const p of partes) {
    // 0,3 s más, porque muestrasCuerda apaga el final de lo que entrega.
    if (!cuerdas.has(clave(p))) cuerdas.set(clave(p), muestrasCuerda(frecuencia(p.notas[0].nota, la), tasa, largos.get(clave(p)) + APAGAR * 2 + LIGADO.salta + 0.3, toqueDe(p)?.brillo));
    const toque = toqueDe(p);
    const pulsada = cuerdas.get(clave(p));
    const salta = p.suave ? Math.round(LIGADO.salta * tasa) : 0;
    const entra = p.suave ? Math.round(LIGADO.releva * tasa) : 0;
    const sale = p.releva ? Math.round(LIGADO.releva * tasa) : apagar;
    const inicio = Math.round(p.s * tasa);
    const suena = Math.min(Math.round((p.dura - (p.releva ? Math.min(LIGADO.separa, p.dura / 4) : 0)) * tasa), Math.round(MAS_LARGA * tasa));
    const cuerda = p.notas.length > 1 || p.entra || p.cae || p.notas.some(seEstira) ? doblar(pulsada, p, suena + sale, tasa, salta) : pulsada.subarray(salta);
    const volumen = VOLUMEN * (p.suave ? LIGADO.volumen : 1) * (toque?.volumen ?? 1);
    const dedo = p.suave ? LIGADO.golpe * VOLUMEN : 0;
    for (let i = 0, k = inicio; i < suena + sale; i++, k++) {
      if (k === datos.length) { if (!repetir) break; k = 0; }
      const sostiene = toque ? Math.exp(-i / (toque.dura * tasa)) : p.suave ? Math.min(2, Math.exp((LIGADO.sostiene * i) / tasa)) : 1;
      datos[k] += volumen * sostiene * cuerda[i] * (i < entra ? i / entra : 1) * (i < suena ? 1 : 1 - (i - suena) / sale);
      if (dedo && i < LIGADO.dedo * 5 * tasa) datos[k] += dedo * pulsada[i] * Math.exp(-i / (LIGADO.dedo * tasa));
    }
    if (!(await respirar())) return null;
  }
  if (metronomo) sumarGolpes(datos, golpes, metronomo, tasa);
  return limitar(datos);
}

// Dónde va, según los segundos que lleva sonando: { entrada } mientras cuenta, y después { segundo }.
export function lugarDelAudio(lleva, { entrada, desde, vuelta, repetir }) {
  if (lleva < entrada) return { entrada: lleva, segundo: null };
  const s = desde + lleva - entrada;
  return { entrada: null, segundo: repetir ? s % vuelta : s };
}

// Con un for: Int16Array.from tarda casi 100 veces más, y en una tablatura larga eran 2 segundos.
function aEnteros(datos) {
  const enteros = new Int16Array(datos.length);
  for (let i = 0; i < datos.length; i++) enteros[i] = datos[i] * 32767;
  return enteros;
}

// salida: lo mismo que recibe metronomo.js (dispositivo, volumen, porMotor, alParar).
export class Toque {
  #salida;
  #turno = 0;
  #voz = null;      // lo que suena: { lugar(), callar(), ponerVolumen() }
  #hecho = null;    // el último audio armado: { clave, datos, enteros, tasa }

  constructor(salida = {}) { this.#salida = salida; }

  activo = false;
  alTerminar = null; // cuando llega al final

  // { entrada, segundo }: uno de los dos (null = todavía no suena).
  get lugar() { return this.#voz ? this.#voz.lugar() : null; }

  // desde: segundo del guion, o una función que lo dice justo antes de sonar. Lo que esté sonando
  // sigue hasta que lo nuevo está listo, así un cambio de velocidad no deja un hueco; ahí se llama
  // a alSonar. entrada = de entradaDe(), y conEntrada, con qué { sonido, volumen } se cuenta.
  async tocar(guion, { desde = () => 0, la = 440, repetir = false, metronomo = null, entrada = null, conEntrada = null, alSonar = null } = {}) {
    const turno = ++this.#turno;
    this.activo = true;
    const sigue = () => turno === this.#turno;
    let voz = null;
    try {
      const hecho = await this.#armar(guion, { la, repetir, metronomo }, sigue);
      if (!hecho || !sigue()) return;
      const partida = Math.max(0, Math.min(guion.total, desde()));
      const { tasa } = hecho;
      const cuenta = entrada ? mezclarEntrada(entrada, conEntrada, tasa) : new Float32Array(0);
      const pieza = { ...hecho, cuenta, corte: Math.min(hecho.datos.length - 1, Math.round(partida * tasa)), repetir };
      const reloj = { entrada: cuenta.length / tasa, desde: partida, vuelta: hecho.datos.length / tasa, repetir };
      const motor = this.#salida.porMotor?.();
      voz = motor ? await this.#conMotor(motor, pieza, reloj, turno) : await this.#conElemento(pieza, reloj, turno, () => desde() - partida);
      if (!sigue()) return voz.callar();
      this.#voz?.callar();
      this.#voz = voz;
      alSonar?.();
    } catch (e) {
      if (!sigue()) return;
      this.detener();
      throw e;
    }
  }

  detener() {
    this.#turno++;
    this.activo = false;
    const voz = this.#voz;
    this.#voz = null;
    voz?.callar();
    if (voz?.porMotor) this.#salida.alParar?.();
  }

  // El volumen de la música puede cambiar mientras suena.
  seguirVolumen() { this.#voz?.ponerVolumen?.(); }

  #fin(turno) {
    if (turno !== this.#turno) return;
    this.detener();
    this.alTerminar?.();
  }

  async #armar(guion, opciones, sigue) {
    const clave = JSON.stringify([guion, opciones]);
    if (this.#hecho?.clave === clave) return this.#hecho;
    const tasa = tasaPara(guion.total);
    let vuelta = performance.now();
    const datos = await mezclar(guion, { ...opciones, tasa, respirar: async () => {
      if (performance.now() - vuelta > 12) { await new Promise((ok) => setTimeout(ok)); vuelta = performance.now(); }
      return sigue();
    } });
    return datos && (this.#hecho = { clave, datos, enteros: aEnteros(datos), tasa });
  }

  // avanzo(): cuánto siguió lo que sonaba mientras esto se cargaba; se parte de ahí.
  async #conElemento({ enteros, tasa, cuenta, corte, repetir }, reloj, turno, avanzo) {
    // La vuelta se repite sin copiarla: es el mismo Blob varias veces.
    const veces = repetir ? Math.ceil((HORA * tasa) / enteros.length) : 0;
    const largo = cuenta.length + (enteros.length - corte) + veces * enteros.length;
    const vuelta = new Blob([enteros]);
    const partes = [cabeceraWav(largo, tasa), aEnteros(cuenta), enteros.subarray(corte), ...new Array(veces).fill(vuelta)];
    const url = URL.createObjectURL(new Blob(partes, { type: "audio/wav" }));
    const audio = new Audio();
    const ponerVolumen = () => { audio.volume = Math.max(0, Math.min(1, this.#salida.volumen?.() ?? 1)); };
    const callar = () => { audio.onended = null; audio.pause(); audio.removeAttribute("src"); audio.load(); URL.revokeObjectURL(url); };
    try {
      ponerVolumen();
      const listo = new Promise((ok, mal) => {
        audio.addEventListener("canplay", ok, { once: true });
        audio.addEventListener("error", () => mal(new Error(audio.error?.message || "audio ilegible")), { once: true });
      });
      audio.src = url;
      await listo;
      const id = this.#salida.dispositivo?.() || "";
      if (id && audio.setSinkId) await audio.setSinkId(id).catch(() => {});
      let salta = cuenta.length ? 0 : avanzo();
      if (salta < 0 && repetir) salta += reloj.vuelta; // pasó a la vuelta siguiente
      if (salta > 0.01) {
        const puesto = new Promise((ok) => { audio.addEventListener("seeked", ok, { once: true }); });
        audio.currentTime = salta;
        await puesto;
      }
      audio.onended = () => this.#fin(turno);
      await audio.play();
    } catch (e) { callar(); throw e; }
    return { lugar: () => lugarDelAudio(audio.currentTime, reloj), callar, ponerVolumen };
  }

  async #conMotor(tocar, { datos, tasa, cuenta, corte, repetir }, reloj, turno) {
    let inicio = 0;
    const primera = cuenta.length + datos.length - corte;
    const fuente = await tocar((ctx) => {
      const b = ctx.createBuffer(1, primera + (repetir ? datos.length : 0), tasa); // Web Audio ajusta la tasa al tocar
      b.copyToChannel(cuenta, 0);
      b.copyToChannel(datos.subarray(corte), 0, cuenta.length);
      if (repetir) b.copyToChannel(datos, 0, primera);
      inicio = ctx.currentTime;
      return b;
    });
    if (repetir) Object.assign(fuente, { loopStart: primera / tasa, loopEnd: (primera + datos.length) / tasa, loop: true });
    fuente.addEventListener("ended", () => this.#fin(turno));
    return { porMotor: true, lugar: () => lugarDelAudio(fuente.context.currentTime - inicio, reloj), callar: () => fuente.stop() };
  }
}
